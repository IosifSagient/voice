import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useTasks } from '../src/hooks/useTasks';
import { notesRepository } from '../src/services/notesRepository';
import { removeReminder } from '../src/services/calendar';
import { cancelReminder, scheduleReminder } from '../src/services/notifications';
import { toLocalDateString } from '../src/lib/localDate';
import type { TaskFilter, TaskWithContext } from '../src/types/tasks';

jest.mock('../src/services/notesRepository', () => ({
  notesRepository: {
    getActionItems: jest.fn(),
    getTasksWithDueDates: jest.fn(),
    completeActionItem: jest.fn(),
    reopenActionItem: jest.fn(),
    deleteActionItem: jest.fn(),
    setNotificationId: jest.fn(),
  },
}));

jest.mock('../src/services/calendar', () => ({
  removeReminder: jest.fn(),
}));

jest.mock('../src/services/notifications', () => ({
  cancelReminder: jest.fn(),
  scheduleReminder: jest.fn(),
}));

// Fires on mount like the real hook; navigation behaviour is covered in
// useRefreshOnActive.test.ts.
let mockOnActive: () => void;
jest.mock('../src/hooks/useRefreshOnActive', () => {
  const ReactForMock = require('react');
  return {
    useRefreshOnActive: (callback: () => void) => {
      mockOnActive = callback;
      ReactForMock.useEffect(() => callback(), []);
    },
  };
});

// Real behaviour by default. Setting process.env.TZ doesn't change the zone
// inside a Jest worker, so the overdue test overrides this to act as a device
// whose local date differs from Athens.
jest.mock('../src/lib/localDate', () => ({
  toLocalDateString: jest.fn(jest.requireActual('../src/lib/localDate').toLocalDateString),
}));

const mockGetActionItems = notesRepository.getActionItems as jest.Mock;
const mockGetTasksWithDueDates = notesRepository.getTasksWithDueDates as jest.Mock;
const mockComplete = notesRepository.completeActionItem as jest.Mock;
const mockReopen = notesRepository.reopenActionItem as jest.Mock;
const mockDelete = notesRepository.deleteActionItem as jest.Mock;
const mockSetNotificationId = notesRepository.setNotificationId as jest.Mock;
const mockRemoveReminder = removeReminder as jest.Mock;
const mockCancelReminder = cancelReminder as jest.Mock;
const mockScheduleReminder = scheduleReminder as jest.Mock;

function mkTask(overrides: Partial<TaskWithContext> = {}): TaskWithContext {
  return {
    id: 't1',
    noteId: 'n1',
    text: 'Call the plumber',
    dueDate: null,
    dueTime: null,
    allDay: true,
    status: 'open',
    calendarEventId: null,
    notificationId: null,
    createdAt: 0,
    noteSummary: 'summary',
    notePeople: [],
    ...overrides,
  };
}

// Manual render-hook helper — no @testing-library/react-hooks is installed.
async function renderUseTasks(filter: TaskFilter) {
  let hookResult!: ReturnType<typeof useTasks>;
  function TestComponent({ filter }: { filter: TaskFilter }) {
    hookResult = useTasks(filter);
    return null;
  }
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(TestComponent, { filter }));
  });
  return {
    getResult: () => hookResult,
    rerender: async (newFilter: TaskFilter) => {
      await act(async () => {
        renderer.update(React.createElement(TestComponent, { filter: newFilter }));
      });
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActionItems.mockResolvedValue([]);
  mockGetTasksWithDueDates.mockResolvedValue([]);
});

describe('useTasks — filter mapping', () => {
  it('pending filter requests open items', async () => {
    await renderUseTasks('pending');
    expect(mockGetActionItems).toHaveBeenCalledWith({ status: 'open' });
  });

  it('completed filter requests done items', async () => {
    await renderUseTasks('completed');
    expect(mockGetActionItems).toHaveBeenCalledWith({ status: 'done' });
  });

  it('overdue filter requests open items due before today', async () => {
    await renderUseTasks('overdue');
    expect(mockGetActionItems).toHaveBeenCalledWith({
      status: 'open',
      dueBefore: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
  });

  describe('overdue filter date', () => {
    const fakeDateOnly = (now: Date) =>
      jest.useFakeTimers({
        now,
        doNotFake: [
          'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame',
          'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate',
          'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
        ],
      });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('comes from the device-local helper, not Athens', async () => {
      // Athens "yesterday" here is 7 July; the device reports 8 July.
      fakeDateOnly(new Date('2026-07-08T12:00:00.000Z'));
      (toLocalDateString as jest.Mock).mockReturnValueOnce('2026-07-08');

      await renderUseTasks('overdue');

      expect(mockGetActionItems).toHaveBeenCalledWith({ status: 'open', dueBefore: '2026-07-08' });
    });

    it('is the previous local calendar day, across a month boundary', async () => {
      fakeDateOnly(new Date(2026, 6, 1, 0, 30));

      await renderUseTasks('overdue');

      expect(mockGetActionItems).toHaveBeenCalledWith({ status: 'open', dueBefore: '2026-06-30' });
    });
  });

  it('all filter requests everything', async () => {
    await renderUseTasks('all');
    expect(mockGetActionItems).toHaveBeenCalledWith({});
  });
});

describe('useTasks — refresh triggers', () => {
  it('loads exactly once on mount', async () => {
    await renderUseTasks('all');
    expect(mockGetActionItems).toHaveBeenCalledTimes(1);
  });

  it('loads exactly once per filter change', async () => {
    const { rerender } = await renderUseTasks('all');

    await rerender('completed');

    expect(mockGetActionItems).toHaveBeenCalledTimes(2);
    expect(mockGetActionItems).toHaveBeenLastCalledWith({ status: 'done' });
  });

  it('does not reload on a re-render with the same filter', async () => {
    const { rerender } = await renderUseTasks('all');

    await rerender('all');

    expect(mockGetActionItems).toHaveBeenCalledTimes(1);
  });

  it('reloads for the current filter when useRefreshOnActive fires (focus or foreground)', async () => {
    const { rerender } = await renderUseTasks('all');
    await rerender('pending');

    await act(async () => {
      mockOnActive();
    });

    expect(mockGetActionItems).toHaveBeenCalledTimes(3);
    expect(mockGetActionItems).toHaveBeenLastCalledWith({ status: 'open' });
  });
});

describe('useTasks — stale loads', () => {
  it('drops a load for a previous filter that settles after the current one', async () => {
    let resolveOlder!: (rows: TaskWithContext[]) => void;
    mockGetActionItems.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOlder = resolve;
      }),
    );
    const { getResult, rerender } = await renderUseTasks('pending');

    const newer = [mkTask({ id: 'newer', status: 'done' })];
    mockGetActionItems.mockResolvedValueOnce(newer);
    await rerender('completed');

    await act(async () => {
      resolveOlder([mkTask({ id: 'older' })]);
    });

    expect(getResult().tasks).toEqual(newer);
    expect(getResult().loading).toBe(false);
  });
});

describe('useTasks — loading and error state', () => {
  it('resolves loading false with fetched tasks', async () => {
    const tasks = [mkTask()];
    mockGetActionItems.mockResolvedValue(tasks);
    const { getResult } = await renderUseTasks('all');
    expect(getResult().loading).toBe(false);
    expect(getResult().error).toBeNull();
    expect(getResult().tasks).toEqual(tasks);
  });

  it('sets error and stops loading when the fetch rejects', async () => {
    mockGetActionItems.mockRejectedValueOnce(new Error('boom'));
    const { getResult } = await renderUseTasks('all');
    expect(getResult().loading).toBe(false);
    expect(getResult().error).toBe('boom');
    expect(getResult().tasks).toEqual([]);
  });
});

describe('useTasks — toggle', () => {
  it('completes an open task and refreshes', async () => {
    const task = mkTask({ id: 't1', status: 'open' });
    mockGetActionItems.mockResolvedValue([task]);
    const { getResult } = await renderUseTasks('all');

    await act(async () => {
      await getResult().toggle('t1');
    });

    expect(mockComplete).toHaveBeenCalledWith('t1');
    expect(mockReopen).not.toHaveBeenCalled();
    expect(mockGetActionItems).toHaveBeenCalledTimes(2);
  });

  it('cancels the notification and clears its id when completing a task that has one', async () => {
    const task = mkTask({ id: 't1', status: 'open', notificationId: 'notif-1' });
    mockGetActionItems.mockResolvedValue([task]);
    const { getResult } = await renderUseTasks('all');

    await act(async () => {
      await getResult().toggle('t1');
    });

    expect(mockCancelReminder).toHaveBeenCalledWith('notif-1');
    expect(mockSetNotificationId).toHaveBeenCalledWith('t1', null);
  });

  it('reopens a done task and refreshes', async () => {
    const task = mkTask({ id: 't1', status: 'done' });
    mockGetActionItems.mockResolvedValue([task]);
    const { getResult } = await renderUseTasks('all');

    await act(async () => {
      await getResult().toggle('t1');
    });

    expect(mockReopen).toHaveBeenCalledWith('t1');
    expect(mockComplete).not.toHaveBeenCalled();
  });

  it('reschedules a reminder when reopening a done task and persists the new id', async () => {
    const task = mkTask({
      id: 't1', status: 'done', text: 'Call the plumber',
      dueDate: '2099-01-01', dueTime: '10:00', allDay: false,
    });
    mockGetActionItems.mockResolvedValue([task]);
    mockGetTasksWithDueDates.mockResolvedValue([task]);
    mockScheduleReminder.mockResolvedValue('notif-new');
    const { getResult } = await renderUseTasks('all');

    await act(async () => {
      await getResult().toggle('t1');
    });

    expect(mockScheduleReminder).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Call the plumber',
        due_date: '2099-01-01',
        due_time: '10:00',
        all_day: false,
        note_id: 'n1',
        task_id: 't1',
      }),
    );
    expect(mockSetNotificationId).toHaveBeenCalledWith('t1', 'notif-new');
  });

  it('persists null when reopening a task whose due date has already passed (R4 no-op)', async () => {
    const task = mkTask({ id: 't1', status: 'done', dueDate: '2020-01-01' });
    mockGetActionItems.mockResolvedValue([task]);
    mockGetTasksWithDueDates.mockResolvedValue([task]);
    mockScheduleReminder.mockResolvedValue(null);
    const { getResult } = await renderUseTasks('all');

    await act(async () => {
      await getResult().toggle('t1');
    });

    expect(mockSetNotificationId).toHaveBeenCalledWith('t1', null);
  });

  it('cancels the orphaned notification and still reloads when persisting the id fails after the reopen', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    const task = mkTask({ id: 't1', status: 'done' });
    mockGetActionItems.mockResolvedValue([task]);
    mockGetTasksWithDueDates.mockResolvedValue([task]);
    mockScheduleReminder.mockResolvedValue('notif-new');
    mockSetNotificationId.mockRejectedValueOnce(new Error('db write failed'));
    const { getResult } = await renderUseTasks('all');

    await act(async () => {
      await getResult().toggle('t1');
    });

    expect(mockCancelReminder).toHaveBeenCalledWith('notif-new');
    expect(mockGetActionItems).toHaveBeenCalledTimes(2);
    consoleError.mockRestore();
  });

  it('keeps the row open until the write resolves, then reloads', async () => {
    const task = mkTask({ id: 't1', status: 'open' });
    mockGetActionItems.mockResolvedValue([task]);
    let resolveWrite!: () => void;
    mockComplete.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveWrite = resolve;
      }),
    );
    const { getResult } = await renderUseTasks('all');

    let pending!: Promise<boolean>;
    await act(async () => {
      pending = getResult().toggle('t1');
    });
    expect(getResult().tasks[0].status).toBe('open');
    expect(mockGetActionItems).toHaveBeenCalledTimes(1);

    mockGetActionItems.mockResolvedValue([{ ...task, status: 'done' }]);
    let result: boolean | undefined;
    await act(async () => {
      resolveWrite();
      result = await pending;
    });

    expect(result).toBe(true);
    expect(mockGetActionItems).toHaveBeenCalledTimes(2);
    expect(getResult().tasks[0].status).toBe('done');
  });

  it('resolves false, logs, and neither reloads nor changes the row when the write fails', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    const task = mkTask({ id: 't1', status: 'open' });
    mockGetActionItems.mockResolvedValue([task]);
    mockComplete.mockRejectedValueOnce(new Error('fail'));
    const { getResult } = await renderUseTasks('all');
    let result: boolean | undefined;

    await act(async () => {
      result = await getResult().toggle('t1');
    });

    expect(result).toBe(false);
    expect(consoleError).toHaveBeenCalled();
    expect(getResult().tasks[0].status).toBe('open');
    expect(getResult().error).toBeNull();
    // Only the initial load ran — the failed toggle does not trigger a refresh.
    expect(mockGetActionItems).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it('is a no-op that resolves false for an unknown task id', async () => {
    mockGetActionItems.mockResolvedValue([mkTask({ id: 't1' })]);
    const { getResult } = await renderUseTasks('all');
    let result: boolean | undefined;

    await act(async () => {
      result = await getResult().toggle('missing');
    });

    expect(result).toBe(false);
    expect(mockComplete).not.toHaveBeenCalled();
    expect(mockReopen).not.toHaveBeenCalled();
  });
});

describe('useTasks — remove', () => {
  it('deletes the task, removes the calendar reminder, cancels the notification, and refreshes', async () => {
    mockGetActionItems.mockResolvedValue([mkTask({ id: 't1' })]);
    mockDelete.mockResolvedValue({ calendarEventId: 'event-123', notificationId: 'notif-123' });
    const { getResult } = await renderUseTasks('all');

    await act(async () => {
      await getResult().remove('t1');
    });

    expect(mockDelete).toHaveBeenCalledWith('t1');
    expect(mockRemoveReminder).toHaveBeenCalledWith('event-123');
    expect(mockCancelReminder).toHaveBeenCalledWith('notif-123');
    expect(mockGetActionItems).toHaveBeenCalledTimes(2);
  });

  it('skips removeReminder/cancelReminder when there is no calendar event or notification', async () => {
    mockGetActionItems.mockResolvedValue([mkTask({ id: 't1' })]);
    mockDelete.mockResolvedValue(null);
    const { getResult } = await renderUseTasks('all');

    await act(async () => {
      await getResult().remove('t1');
    });

    expect(mockRemoveReminder).not.toHaveBeenCalled();
    expect(mockCancelReminder).not.toHaveBeenCalled();
  });

  it('swallows errors from deleteActionItem without throwing', async () => {
    mockGetActionItems.mockResolvedValue([mkTask({ id: 't1' })]);
    mockDelete.mockRejectedValueOnce(new Error('fail'));
    const { getResult } = await renderUseTasks('all');

    await expect(
      act(async () => {
        await getResult().remove('t1');
      }),
    ).resolves.not.toThrow();
  });
});
