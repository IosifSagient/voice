import { useState, useCallback, useRef } from 'react';
import { removeReminder } from '../services/calendar';
import { cancelReminder } from '../services/notifications';
import { notesRepository } from '../services/notesRepository';
import { completeTask, reopenTask } from './taskCompletion';
import { useRefreshOnActive } from './useRefreshOnActive';
import type { ReminderIds } from '../types/note';
import type { TaskWithContext } from '../types/tasks';

type State = {
  openTasks: TaskWithContext[];
  doneTasks: TaskWithContext[];
  loadedAt: Date | null;
  loading: boolean;
  error: string | null;
};

// getAllDoneTasks' order: created_at DESC, id DESC.
function insertDone(doneTasks: TaskWithContext[], task: TaskWithContext): TaskWithContext[] {
  const index = doneTasks.findIndex(
    (t) =>
      t.createdAt < task.createdAt ||
      (t.createdAt === task.createdAt && t.id < task.id),
  );
  if (index === -1) return [...doneTasks, task];
  return [...doneTasks.slice(0, index), task, ...doneTasks.slice(index)];
}

// Home's data hook: both uncapped task lists, plus complete, reopen, remove,
// dismiss and star. complete and remove leave the row in place so the screen can animate
// it away, and dismiss is what takes it out. A refresh in that gap may remove the
// row early, which is accepted.
export function useAllTasks() {
  const [state, setState] = useState<State>({
    openTasks: [],
    doneTasks: [],
    loadedAt: null,
    loading: true,
    error: null,
  });

  // Bumped by every load, so a slow load that was overtaken drops its result
  // and can't overwrite newer data (same approach as services/widgetSync.ts).
  const generation = useRef(0);

  // Deleted rows waiting for dismiss, which also takes these out of doneTasks.
  // A completed row has to stay there.
  const deleted = useRef(new Set<string>());

  // `loading` is only ever true for the first load, and the lists stay in place
  // during later ones, so a refresh causes no visible change until it lands.
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    try {
      const [openTasks, doneTasks] = await Promise.all([
        notesRepository.getAllOpenTasks(),
        notesRepository.getAllDoneTasks(),
      ]);
      if (current !== generation.current) return;
      setState({ openTasks, doneTasks, loadedAt: new Date(), loading: false, error: null });
    } catch (e) {
      if (current !== generation.current) return;
      const msg = e instanceof Error ? e.message : String(e);
      setState((s) => ({ ...s, loading: false, error: msg }));
    }
  }, []);

  useRefreshOnActive(refresh);

  // No reload: the row joins doneTasks as soon as the write succeeds, and stays
  // in openTasks until dismiss. Bumping the generation drops any load already in
  // flight, which may have read the task before this write and would otherwise
  // put it back.
  const complete = useCallback(async (task: TaskWithContext): Promise<boolean> => {
    const ok = await completeTask(task);
    if (!ok) return false;
    generation.current++;
    setState((s) => ({
      ...s,
      loading: false,
      doneTasks: s.doneTasks.some((t) => t.id === task.id)
        ? s.doneTasks
        : insertDone(s.doneTasks, { ...task, status: 'done', notificationId: null }),
    }));
    return true;
  }, []);

  const reopen = useCallback(async (id: string): Promise<boolean> => {
    const ok = await reopenTask(id);
    if (ok) await refresh();
    return ok;
  }, [refresh]);

  const dismiss = useCallback((id: string) => {
    const wasDeleted = deleted.current.delete(id);
    setState((s) => ({
      ...s,
      openTasks: s.openTasks.filter((t) => t.id !== id),
      doneTasks: wasDeleted ? s.doneTasks.filter((t) => t.id !== id) : s.doneTasks,
    }));
  }, []);

  // Resolves false only when the delete itself fails: after that the task really
  // is gone, so a reminder cleanup failure is logged rather than reported. The
  // row stays in its list until dismiss.
  const remove = useCallback(async (task: TaskWithContext): Promise<boolean> => {
    let reminderIds: ReminderIds | null;
    try {
      reminderIds = await notesRepository.deleteActionItem(task.id);
    } catch (e) {
      console.error('[useAllTasks:remove] delete failed', e);
      return false;
    }
    generation.current++;
    deleted.current.add(task.id);
    if (reminderIds?.calendarEventId) {
      try {
        await removeReminder(reminderIds.calendarEventId);
      } catch (e) {
        console.error('[useAllTasks:remove] failed to remove calendar reminder', e);
      }
    }
    if (reminderIds?.notificationId) {
      try {
        await cancelReminder(reminderIds.notificationId);
      } catch (e) {
        console.error('[useAllTasks:remove] failed to cancel reminder', e);
      }
    }
    return true;
  }, []);

  // Shows the new star at once and puts the old one back if the write fails.
  // Bumping the generation drops a load already in flight, which may have read
  // the task before this write.
  const star = useCallback(async (task: TaskWithContext, starred: boolean): Promise<boolean> => {
    const apply = (value: boolean) =>
      setState((s) => ({
        ...s,
        openTasks: s.openTasks.map((t) => (t.id === task.id ? { ...t, starred: value } : t)),
        doneTasks: s.doneTasks.map((t) => (t.id === task.id ? { ...t, starred: value } : t)),
      }));
    generation.current++;
    apply(starred);
    try {
      await notesRepository.setStarred(task.id, starred);
      return true;
    } catch (e) {
      console.error('[useAllTasks:star] write failed', e);
      generation.current++;
      apply(!starred);
      return false;
    }
  }, []);

  return { ...state, refresh, complete, reopen, remove, dismiss, star };
}
