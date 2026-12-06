import type { Dispatch, SetStateAction } from "react";
import { notesRepository } from "../services/notesRepository";
import { applyReminderDiff } from "./reminderDiff";
import type { Note, UpdateNoteDiff } from "../types/note";

// Saves NoteDetail's edited draft and brings device reminders in line with
// what the save changed (a hook, because reminder scheduling is hooks-only).
// Like completeTask, it resolves false only when the write itself fails and
// never rejects: once the note is saved, a reminder failure after it is
// logged and the draft still becomes the shown note.
export function useSaveNote(setNote: Dispatch<SetStateAction<Note | null>>) {
  const saveNote = async (draft: Note): Promise<boolean> => {
    let diff: UpdateNoteDiff;
    try {
      diff = await notesRepository.save(draft);
    } catch (e) {
      console.error("[useSaveNote:saveNote] save failed", e);
      return false;
    }
    try {
      await applyReminderDiff(diff, draft.id);
    } catch (e) {
      console.error("[useSaveNote:saveNote] reminders failed", e);
    }
    setNote(draft);
    return true;
  };

  return { saveNote };
}
