import { completeTask, reopenTask } from '../src/hooks/taskCompletion';
import * as db from '../src/db';
import { cancelReminder, scheduleReminder } from '../src/services/notifications';
import { scheduleWidgetSync } from '../src/services/widgetSync';

// The real notesRepository sits between these mocks, so widget sync is verified
// where it actually fires instead of being assumed.
jest.mock('../src/db', () => ({
  completeActionItem: jest.fn(),
  reopenActionItem: jest.fn(),
  setActionNotificationId: jest.fn(),
  getTasksWithDueDates: jest.fn(),
}));

jest.mock('../src/services/notifications', () => ({
  cancelReminder: jest.fn(),
  scheduleReminder: jest.fn(),
}));

jest.mock('../src/services/widgetSync', () => ({
  scheduleWidgetSync: jest.fn(),
}));

const mockCompleteWrite = db.completeActionItem as jest.Mock;
const mockReopenWrite = db.reopenActionItem as jest.Mock;
const mockSetId = db.setActionNotificationId as jest.Mock;
const mockGetTasks = db.getTasksWithDueDates as jest.Mock;
const mockCancel = cancelReminder as jest.Mock;
const mockSchedule = scheduleReminder as jest.Mock;
const mockWidgetSync = scheduleWidgetSync as jest.Mock;

const openTask = {
  id: 't1',
  noteId: 'n1',
  text: 'Call the plumber',
  dueDate: '2099-01-01',
  dueTime: '10:00',
  allDay: false,
};

// Records the order of every side effect, and stands in for the real calls.
let calls: string[];
let consoleError: jest.SpyInstance;

beforeEach(() => {
  jest.resetAllMocks();
  calls = [];
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  mockCompleteWrite.mockImplementation(async () => void calls.push('complete'));
  mockReopenWrite.mockImplementation(async () => void calls.push('reopen'));
  mockSetId.mockImplementation(async (_id, value) => void calls.push(`setId:${value}`));
  mockCancel.mockImplementation(async (id) => void calls.push(`cancel:${id}`));
  mockSchedule.mockImplementation(async () => {
    calls.push('schedule');
    return 'notif-new';
  });
  mockGetTasks.mockImplementation(async () => {
    calls.push('fetch');
    return [openTask];
  });
  mockWidgetSync.mockImplementation(() => void calls.push('widgetSync'));
});

afterEach(() => {
  consoleError.mockRestore();
});

describe('completeTask', () => {
  it('writes, syncs the widget, cancels the reminder, then clears the id', async () => {
    await expect(completeTask({ id: 't1', notificationId: 'notif-1' })).resolves.toBe(true);
    expect(calls).toEqual(['complete', 'widgetSync', 'cancel:notif-1', 'setId:null']);
  });

  it('skips the cancel but always clears the id when none is known', async () => {
    await expect(completeTask({ id: 't1', notificationId: null })).resolves.toBe(true);
    expect(calls).toEqual(['complete', 'widgetSync', 'setId:null']);
  });

  it('returns false with no side effects when the status write fails', async () => {
    const error = new Error('write failed');
    mockCompleteWrite.mockRejectedValue(error);
    const onWriteError = jest.fn();

    await expect(completeTask({ id: 't1', notificationId: 'notif-1' }, onWriteError)).resolves.toBe(false);

    expect(calls).toEqual([]);
    expect(onWriteError).toHaveBeenCalledWith(error);
    expect(consoleError).toHaveBeenCalled();
  });

  it('still clears the id and returns true when cancelling fails', async () => {
    mockCancel.mockRejectedValue(new Error('cancel failed'));

    await expect(completeTask({ id: 't1', notificationId: 'notif-1' })).resolves.toBe(true);

    expect(mockSetId).toHaveBeenCalledWith('t1', null);
    expect(consoleError).toHaveBeenCalled();
  });

  it('returns true when clearing the id fails, without reporting a write error', async () => {
    mockSetId.mockRejectedValue(new Error('clear failed'));
    const onWriteError = jest.fn();

    await expect(completeTask({ id: 't1', notificationId: null }, onWriteError)).resolves.toBe(true);

    expect(onWriteError).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
  });
});

describe('reopenTask', () => {
  it('writes, syncs the widget, re-fetches, schedules, then saves the new id', async () => {
    await expect(reopenTask('t1')).resolves.toBe(true);
    expect(calls).toEqual(['reopen', 'widgetSync', 'fetch', 'schedule', 'setId:notif-new']);
    expect(mockSchedule).toHaveBeenCalledWith({
      text: 'Call the plumber',
      due_date: '2099-01-01',
      due_time: '10:00',
      all_day: false,
      note_id: 'n1',
      task_id: 't1',
    });
  });

  it('saves null when scheduling no-ops', async () => {
    mockSchedule.mockResolvedValue(null);

    await expect(reopenTask('t1')).resolves.toBe(true);

    expect(mockSetId).toHaveBeenCalledWith('t1', null);
  });

  it('schedules and saves nothing when the task is not in the re-fetch', async () => {
    mockGetTasks.mockResolvedValue([]);

    await expect(reopenTask('t1')).resolves.toBe(true);

    expect(mockSchedule).not.toHaveBeenCalled();
    expect(mockSetId).not.toHaveBeenCalled();
  });

  it('returns false with no side effects when the status write fails', async () => {
    const error = new Error('write failed');
    mockReopenWrite.mockRejectedValue(error);
    const onWriteError = jest.fn();

    await expect(reopenTask('t1', onWriteError)).resolves.toBe(false);

    expect(calls).toEqual([]);
    expect(onWriteError).toHaveBeenCalledWith(error);
    expect(consoleError).toHaveBeenCalled();
  });

  it('returns true when the re-fetch fails', async () => {
    mockGetTasks.mockRejectedValue(new Error('fetch failed'));

    await expect(reopenTask('t1')).resolves.toBe(true);

    expect(mockSchedule).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
  });

  it('returns true when scheduleReminder rejects, leaving nothing to cancel', async () => {
    mockSchedule.mockRejectedValue(new Error('schedule failed'));

    await expect(reopenTask('t1')).resolves.toBe(true);

    expect(mockCancel).not.toHaveBeenCalled();
    expect(mockSetId).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
  });

  it('cancels the orphaned reminder and returns true when saving the new id fails', async () => {
    mockSetId.mockRejectedValue(new Error('save failed'));

    await expect(reopenTask('t1')).resolves.toBe(true);

    expect(mockCancel).toHaveBeenCalledWith('notif-new');
    expect(consoleError).toHaveBeenCalled();
  });

  it('returns true when cancelling the orphaned reminder also fails', async () => {
    mockSetId.mockRejectedValue(new Error('save failed'));
    mockCancel.mockRejectedValue(new Error('cancel failed'));

    await expect(reopenTask('t1')).resolves.toBe(true);
  });

  it('returns true when saving null fails', async () => {
    mockSchedule.mockResolvedValue(null);
    mockSetId.mockRejectedValue(new Error('save failed'));

    await expect(reopenTask('t1')).resolves.toBe(true);

    expect(consoleError).toHaveBeenCalled();
  });
});
