import { notesRepository } from "../services/notesRepository";
import { cancelReminder, scheduleReminder } from "../services/notifications";

// The single complete/reopen path, shared by useTodayTasks, useTasks and
// useNoteActionItems so all three react identically. Both functions resolve
// false only when the status write itself fails and never reject: once the
// write has committed the task really did change, so a reminder bookkeeping
// failure after it is logged rather than reported as a failed completion.
// Widget sync fires from notesRepository's status write, once per call.
//
// `onWriteError` hands the failure to a caller that displays it in its own
// error state (useTodayTasks); other callers rely on the log.

export async function completeTask(
  task: { id: string; notificationId: string | null },
  onWriteError?: (e: unknown) => void,
): Promise<boolean> {
  try {
    await notesRepository.completeActionItem(task.id);
  } catch (e) {
    console.error("[taskCompletion:completeTask] status write failed", e);
    onWriteError?.(e);
    return false;
  }
  if (task.notificationId) {
    try {
      await cancelReminder(task.notificationId);
    } catch (e) {
      console.error("[taskCompletion:completeTask] failed to cancel reminder", e);
    }
  }
  try {
    await notesRepository.setNotificationId(task.id, null);
  } catch (e) {
    console.error("[taskCompletion:completeTask] failed to clear notification id", e);
  }
  return true;
}

export async function reopenTask(
  id: string,
  onWriteError?: (e: unknown) => void,
): Promise<boolean> {
  try {
    await notesRepository.reopenActionItem(id);
  } catch (e) {
    console.error("[taskCompletion:reopenTask] status write failed", e);
    onWriteError?.(e);
    return false;
  }
  try {
    // Re-fetched rather than read from a caller's state: complete()'s reload
    // has usually dropped the row by the time an undo fires. An undated task
    // isn't in this list, and has no reminder to restore.
    const rows = await notesRepository.getTasksWithDueDates();
    const task = rows.find((t) => t.id === id);
    if (!task) return true;
    const notificationId = await scheduleReminder({
      text: task.text,
      due_date: task.dueDate,
      due_time: task.dueTime,
      all_day: task.allDay,
      note_id: task.noteId,
      task_id: task.id,
    });
    if (notificationId) {
      try {
        await notesRepository.setNotificationId(id, notificationId);
      } catch (e) {
        console.error("[taskCompletion:reopenTask] failed to save notification id", e);
        // Unrecorded means uncancellable later, so cancel it now.
        await cancelReminder(notificationId);
      }
    } else {
      await notesRepository.setNotificationId(id, null);
    }
  } catch (e) {
    console.error("[taskCompletion:reopenTask] failed to restore reminder", e);
  }
  return true;
}
