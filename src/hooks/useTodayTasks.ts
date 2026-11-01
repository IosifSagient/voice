import { useState, useCallback, useRef } from "react";
import { notesRepository } from "../services/notesRepository";
import { bucketTasksByDueDate } from "../services/taskBuckets";
import { completeTask, reopenTask } from "./taskCompletion";
import { useRefreshOnActive } from "./useRefreshOnActive";
import type { TaskWithDueDate } from "../types/tasks";

type State = {
  overdue: TaskWithDueDate[];
  today: TaskWithDueDate[];
  upcoming: TaskWithDueDate[];
  loading: boolean;
  error: string | null;
};

const EMPTY: Omit<State, "loading" | "error"> = {
  overdue: [],
  today: [],
  upcoming: [],
};

export function useTodayTasks() {
  const [state, setState] = useState<State>({
    ...EMPTY,
    loading: true,
    error: null,
  });

  // Bumped by every load, so a slow load that was overtaken drops its result
  // and can't overwrite newer data (same approach as services/widgetSync.ts).
  const generation = useRef(0);

  const load = useCallback(async () => {
    const current = ++generation.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const rows = await notesRepository.getTasksWithDueDates();
      if (current !== generation.current) return;
      // `now` must be captured fresh on every call so refresh() reflects the
      // current moment, not the Date the hook first mounted with.
      const buckets = bucketTasksByDueDate(rows, new Date());
      setState({ ...buckets, loading: false, error: null });
    } catch (e) {
      if (current !== generation.current) return;
      const msg = e instanceof Error ? e.message : String(e);
      setState((s) => ({ ...s, loading: false, error: msg }));
    }
  }, []);

  // Also covers the initial load: focus fires on mount.
  useRefreshOnActive(load);

  // Only the current (pre-reload) buckets ever hold this item — getTasksWithDueDates
  // only returns open rows, so once complete() reloads, a just-completed item is
  // gone from state and can't be looked up here again.
  const findTask = (id: string): TaskWithDueDate | undefined =>
    state.overdue.find((t) => t.id === id) ??
    state.today.find((t) => t.id === id) ??
    state.upcoming.find((t) => t.id === id);

  const setWriteError = (e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e);
    setState((s) => ({ ...s, error: msg }));
  };

  const complete = async (id: string): Promise<boolean> => {
    const notificationId = findTask(id)?.notificationId ?? null;
    const ok = await completeTask({ id, notificationId }, setWriteError);
    if (ok) await load();
    return ok;
  };

  const reopen = async (id: string): Promise<boolean> => {
    const ok = await reopenTask(id, setWriteError);
    if (ok) await load();
    return ok;
  };

  return { ...state, refresh: load, complete, reopen };
}
