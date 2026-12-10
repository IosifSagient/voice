import type { Dispatch, SetStateAction } from "react";
import { removeReminder } from "../services/calendar";
import { cancelReminder } from "../services/notifications";
import { notesRepository } from "../services/notesRepository";
import { restoreActionItem } from "../lib/restoreActionItem";
import { completeTask, reopenTask } from "./taskCompletion";
import type { Note, ReminderIds } from "../types/note";
import type { TaskWithContext } from "../types/tasks";

// The note detail view's complete, reopen, remove, dismiss and star, fed to
// useHomeCompletion the way useAllTasks feeds Home. complete and remove leave
// the row in the note so the screen can animate it away, and dismiss is what
// takes it out. getNote() only ever returns open action items, so reopen
// re-reads the note to bring the row back with its fresh reminder. `reload` is
// useNote's: the fallback when that row can't be brought back.
export function useNoteActionItems(
  note: Note | null,
  setNote: Dispatch<SetStateAction<Note | null>>,
  reload: () => Promise<void>,
) {
  const complete = (task: TaskWithContext): Promise<boolean> => completeTask(task);

  // Only the reopened row comes from the re-read, so a newer write that the read
  // predates (a completion, a delete, a star) keeps what it did. The row must
  // come back: open in the database but missing from the note, the next edit
  // save or regenerate would delete it. So if the read fails or lacks it, the
  // whole note is reloaded (a failed reload shows the load error, with nothing
  // to edit). Still true: the task is reopened either way. If another note took
  // the screen meanwhile, the row goes nowhere: it isn't that note's (spec 003),
  // and the reload, still the old note's, does nothing.
  const reopen = async (id: string): Promise<boolean> => {
    const ok = await reopenTask(id);
    if (!ok || !note) return ok;
    try {
      const fresh = await notesRepository.get(note.id);
      if (fresh?.action_items.some((item) => item.id === id)) {
        setNote((prev) => (prev?.id === fresh.id ? restoreActionItem(prev, fresh, id) : prev));
        return true;
      }
    } catch (e) {
      console.error("[useNoteActionItems:reopen] failed to re-read the note", e);
    }
    await reload();
    return true;
  };

  const dismiss = (id: string) => {
    setNote((prev) =>
      prev ? { ...prev, action_items: prev.action_items.filter((it) => it.id !== id) } : null,
    );
  };

  // Resolves false only when the delete itself fails: after that the task really
  // is gone, so a reminder cleanup failure is logged rather than reported.
  const remove = async (task: TaskWithContext): Promise<boolean> => {
    let reminderIds: ReminderIds | null;
    try {
      reminderIds = await notesRepository.deleteActionItem(task.id);
    } catch (e) {
      console.error("[useNoteActionItems:remove] delete failed", e);
      return false;
    }
    if (reminderIds?.calendarEventId) {
      try {
        await removeReminder(reminderIds.calendarEventId);
      } catch (e) {
        console.error("[useNoteActionItems:remove] failed to remove calendar reminder", e);
      }
    }
    if (reminderIds?.notificationId) {
      try {
        await cancelReminder(reminderIds.notificationId);
      } catch (e) {
        console.error("[useNoteActionItems:remove] failed to cancel reminder", e);
      }
    }
    return true;
  };

  // Shows the new star at once and puts the old one back if the write fails.
  const star = async (task: TaskWithContext, starred: boolean): Promise<boolean> => {
    const apply = (value: boolean) =>
      setNote((prev) =>
        prev
          ? {
              ...prev,
              action_items: prev.action_items.map((it) =>
                it.id === task.id ? { ...it, starred: value } : it,
              ),
            }
          : null,
      );
    apply(starred);
    try {
      await notesRepository.setStarred(task.id, starred);
      return true;
    } catch (e) {
      console.error("[useNoteActionItems:star] write failed", e);
      apply(!starred);
      return false;
    }
  };

  return { complete, reopen, remove, dismiss, star };
}
