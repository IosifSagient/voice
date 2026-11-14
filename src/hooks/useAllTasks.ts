import { useState, useCallback, useEffect, useRef } from 'react';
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

// Where a newly starred task goes: one above the top of «Με αστέρι», or 0 when
// no other open starred task has a position (the rule setActionItemStarred applies).
function topStarredOrder(openTasks: TaskWithContext[], id: string): number {
  const orders = openTasks
    .filter((t) => t.id !== id && t.starred && t.sortOrder !== null)
    .map((t) => t.sortOrder as number);
  return orders.length === 0 ? 0 : Math.min(...orders) - 1;
}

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
// dismiss, star and reorderStarred. complete and remove leave the row in place so the screen can animate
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

  // The rows on screen, so star and reorderStarred can work out the new order
  // and the one to put back from what the user saw. Synced after each commit,
  // as useRefreshOnActive does: a tap only lands once those rows are drawn.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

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
  // A new star goes to the top of «Με αστέρι» and an unstar clears the position,
  // as the write does. Bumping the generation drops a load already in flight,
  // which may have read the task before this write.
  const star = useCallback(async (task: TaskWithContext, starred: boolean): Promise<boolean> => {
    const shown = [...latest.current.openTasks, ...latest.current.doneTasks].find(
      (t) => t.id === task.id,
    );
    const before = { starred: shown?.starred ?? task.starred, sortOrder: shown?.sortOrder ?? null };
    const after = {
      starred,
      sortOrder: !starred
        ? null
        : before.starred
          ? before.sortOrder
          : topStarredOrder(latest.current.openTasks, task.id),
    };
    const apply = (value: { starred: boolean; sortOrder: number | null }) =>
      setState((s) => ({
        ...s,
        openTasks: s.openTasks.map((t) => (t.id === task.id ? { ...t, ...value } : t)),
        doneTasks: s.doneTasks.map((t) => (t.id === task.id ? { ...t, ...value } : t)),
      }));
    generation.current++;
    apply(after);
    try {
      await notesRepository.setStarred(task.id, starred);
      return true;
    } catch (e) {
      console.error('[useAllTasks:star] write failed', e);
      generation.current++;
      apply(before);
      return false;
    }
  }, []);

  // «Με αστέρι»'s manual order: `ids` top first. Shows it at once, numbering the
  // open starred ids 0..n-1 as the write does, and puts the old positions back
  // if the write fails. Nothing calls it yet: the drag arrives in 12c.
  const reorderStarred = useCallback(async (ids: string[]): Promise<boolean> => {
    const starredOpen = new Set(
      latest.current.openTasks.filter((t) => t.starred).map((t) => t.id),
    );
    const next = new Map<string, number>();
    for (const id of ids) {
      if (starredOpen.has(id) && !next.has(id)) next.set(id, next.size);
    }
    const before = new Map(
      latest.current.openTasks.filter((t) => next.has(t.id)).map((t) => [t.id, t.sortOrder]),
    );
    const apply = (orders: Map<string, number | null>) =>
      setState((s) => ({
        ...s,
        openTasks: s.openTasks.map((t) =>
          orders.has(t.id) ? { ...t, sortOrder: orders.get(t.id) ?? null } : t,
        ),
      }));
    generation.current++;
    apply(next);
    try {
      await notesRepository.reorderStarred(ids);
      return true;
    } catch (e) {
      console.error('[useAllTasks:reorderStarred] write failed', e);
      generation.current++;
      apply(before);
      return false;
    }
  }, []);

  return { ...state, refresh, complete, reopen, remove, dismiss, star, reorderStarred };
}
