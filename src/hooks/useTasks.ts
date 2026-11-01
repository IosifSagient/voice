import { useState, useEffect, useCallback, useRef } from 'react';
import { notesRepository } from '../services/notesRepository';
import { removeReminder } from '../services/calendar';
import { cancelReminder } from '../services/notifications';
import { toLocalDateString } from '../lib/localDate';
import { completeTask, reopenTask } from './taskCompletion';
import { useRefreshOnActive } from './useRefreshOnActive';
import type { TaskFilter, TaskWithContext } from '../types/tasks';

type State = {
  tasks: TaskWithContext[];
  loading: boolean;
  error: string | null;
};

// Returns yesterday's date in device-local time as YYYY-MM-DD.
// Passed as dueBefore to getActionItemsFiltered so only items strictly before
// today are returned (the DB treats dueBefore as end-of-day inclusive).
function yesterdayLocal(): string {
  const now = new Date();
  return toLocalDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
}

async function fetchForFilter(filter: TaskFilter): Promise<TaskWithContext[]> {
  switch (filter) {
    case 'pending':
      return notesRepository.getActionItems({ status: 'open' });
    case 'completed':
      return notesRepository.getActionItems({ status: 'done' });
    case 'overdue':
      return notesRepository.getActionItems({ status: 'open', dueBefore: yesterdayLocal() });
    default: // 'all'
      return notesRepository.getActionItems({});
  }
}

export function useTasks(filter: TaskFilter) {
  const [state, setState] = useState<State>({
    tasks: [],
    loading: true,
    error: null,
  });

  // Bumped by every load, so a slow load that was overtaken (including one for
  // a previous filter) drops its result and can't overwrite newer data (same
  // approach as services/widgetSync.ts).
  const generation = useRef(0);

  const load = useCallback(async () => {
    const current = ++generation.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const tasks = await fetchForFilter(filter);
      if (current !== generation.current) return;
      setState({ tasks, loading: false, error: null });
    } catch (e) {
      if (current !== generation.current) return;
      const msg = e instanceof Error ? e.message : String(e);
      setState((s) => ({ ...s, loading: false, error: msg }));
    }
  }, [filter]);

  // Also covers the initial load: focus fires on mount.
  useRefreshOnActive(load);

  // `load` only changes with the filter, and a filter change isn't a focus
  // event. The first run is skipped because the line above already loaded.
  const isFirstRun = useRef(true);
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    load();
  }, [load]);

  const toggle = async (id: string): Promise<boolean> => {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return false;

    const ok = task.status === 'done' ? await reopenTask(id) : await completeTask(task);
    if (ok) await load();
    return ok;
  };

  const remove = async (id: string) => {
    try {
      const reminderIds = await notesRepository.deleteActionItem(id);
      if (reminderIds?.calendarEventId) {
        await removeReminder(reminderIds.calendarEventId);
      }
      if (reminderIds?.notificationId) {
        await cancelReminder(reminderIds.notificationId);
      }
      await load();
    } catch {
      // Alert already shown by TaskRow — swallow here to avoid double-alerting
    }
  };

  return { ...state, refresh: load, toggle, remove };
}
