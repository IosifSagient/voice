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

// Home's data hook: both uncapped task lists, plus complete, reopen and remove.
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

  // No reload: the row moves from openTasks to doneTasks as soon as the write
  // succeeds. Bumping the generation drops any load already in flight, which may
  // have read the task before this write and would otherwise put it back.
  const complete = useCallback(async (task: TaskWithContext): Promise<boolean> => {
    const ok = await completeTask(task);
    if (!ok) return false;
    generation.current++;
    setState((s) => ({
      ...s,
      loading: false,
      openTasks: s.openTasks.filter((t) => t.id !== task.id),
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

  // Resolves false only when the delete itself fails: after that the task really
  // is gone, so a reminder cleanup failure is logged rather than reported.
  const remove = useCallback(async (task: TaskWithContext): Promise<boolean> => {
    let reminderIds: ReminderIds | null;
    try {
      reminderIds = await notesRepository.deleteActionItem(task.id);
    } catch (e) {
      console.error('[useAllTasks:remove] delete failed', e);
      return false;
    }
    generation.current++;
    setState((s) => ({
      ...s,
      openTasks: s.openTasks.filter((t) => t.id !== task.id),
      doneTasks: s.doneTasks.filter((t) => t.id !== task.id),
    }));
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

  return { ...state, refresh, complete, reopen, remove };
}
