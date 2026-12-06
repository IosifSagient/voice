import type { Dispatch, SetStateAction } from "react";
import { notesRepository } from "../services/notesRepository";
import { applyReminderDiff } from "./reminderDiff";
import type { Note, UpdateNoteDiff } from "../types/note";

// Saves NoteDetail's edited draft and brings device reminders in line with
// what the save changed (a hook, because reminder scheduling is hooks-only).
// Like completeTask, it resolves false only when the write itself fails and
// never rejects: once the note is saved, a failure after it is logged.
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
    setNote(await savedNote(draft));
    return true;
  };

  return { saveNote };
}

// The note as stored, not the draft: the save gives an edited title or an
// added task a new id, and the reminder step a new notification id, and the
// draft knows neither. Shown with the draft's ids, ticking such a task would
// complete a deleted row and leave its reminder to fire. The draft is the
// fallback only when the re-read fails.
async function savedNote(draft: Note): Promise<Note> {
  try {
    return (await notesRepository.get(draft.id)) ?? draft;
  } catch (e) {
    console.error("[useSaveNote:savedNote] re-read failed", e);
    return draft;
  }
}
