import { useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { removeReminder } from "../services/calendar";
import { cancelReminder } from "../services/notifications";
import { notesRepository } from "../services/notesRepository";
import { completeTask, reopenTask } from "./taskCompletion";
import type { Note, ReminderIds } from "../types/note";
import type { TaskWithContext } from "../types/tasks";

// The note detail view's complete, reopen, remove, dismiss and star, fed to
// useHomeCompletion the way useAllTasks feeds Home. complete and remove leave
// the row in the note so the screen can animate it away, and dismiss is what
// takes it out. getNote() only ever returns open action items, so reopen
// re-reads the note to bring the row back with its fresh reminder.
export function useNoteActionItems(
  note: Note | null,
  setNote: Dispatch<SetStateAction<Note | null>>
) {
  // Bumped by every write, so a re-read that a newer write overtook drops its
  // result and can't put a completed row back (same approach as useAllTasks).
  const generation = useRef(0);

  const complete = async (task: TaskWithContext): Promise<boolean> => {
    const ok = await completeTask(task);
    if (ok) generation.current++;
    return ok;
  };

  const reopen = async (id: string): Promise<boolean> => {
    const ok = await reopenTask(id);
    if (!ok || !note) return ok;
    const current = ++generation.current;
    try {
      const fresh = await notesRepository.get(note.id);
      if (current === generation.current && fresh) setNote(fresh);
    } catch (e) {
      console.error("[useNoteActionItems:reopen] failed to re-read the note", e);
    }
    return true;
  };

  const dismiss = (id: string) => {
    setNote((prev) =>
      prev
        ? { ...prev, action_items: prev.action_items.filter((it) => it.id !== id) }
        : null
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
    generation.current++;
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
                it.id === task.id ? { ...it, starred: value } : it
              ),
            }
          : null
      );
    generation.current++;
    apply(starred);
    try {
      await notesRepository.setStarred(task.id, starred);
      return true;
    } catch (e) {
      console.error("[useNoteActionItems:star] write failed", e);
      generation.current++;
      apply(!starred);
      return false;
    }
  };

  return { complete, reopen, remove, dismiss, star };
}
