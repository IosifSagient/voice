import { useState, useCallback, useRef } from 'react';
import { notesRepository } from '../services/notesRepository';
import { completeTask, reopenTask } from './taskCompletion';
import { useRefreshOnActive } from './useRefreshOnActive';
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

// Home's data hook: both uncapped task lists, plus complete and reopen.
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

  // No reload: the caller controls when the row leaves the screen. Bumping the
  // generation drops any load already in flight, which may have read the task
  // before this write and would otherwise put it back in openTasks.
  const complete = async (task: TaskWithContext): Promise<boolean> => {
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
  };

  const reopen = async (id: string): Promise<boolean> => {
    const ok = await reopenTask(id);
    if (ok) await refresh();
    return ok;
  };

  return { ...state, refresh, complete, reopen };
}
