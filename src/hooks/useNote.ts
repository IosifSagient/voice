import { useCallback, useEffect, useRef, useState } from "react";
import type { SetStateAction } from "react";
import { notesRepository } from "../services/notesRepository";
import type { Note } from "../types/note";

export type NoteStatus = "loading" | "ready" | "notFound" | "error";

// Loads one note for NoteDetail. A missing note (deleted, or a stale link or
// notification) is "notFound"; a failed read is "error", logged and retryable
// through `reload`. `setNote` lets the screen's other hooks replace the note
// after a completion, delete, edit or regenerate.
//
// The id can change under the same screen (a notification tap or a note link
// reuses NoteDetail). A save, regenerate or load for the old id that lands
// after that still went to the right note, but must not be shown under the new
// id, so both are dropped (spec 003).
export function useNote(id: string) {
  const [note, setNoteState] = useState<Note | null>(null);
  const [status, setStatus] = useState<NoteStatus>("loading");
  const currentId = useRef(id);

  // Declared before the load effect, so a reload for the new id already sees it.
  useEffect(() => {
    currentId.current = id;
  }, [id]);

  // A reload kept from the old id (an undo's fallback that lands after the switch)
  // must not touch the new note's status: it would stay "loading" for good.
  const reload = useCallback(async () => {
    if (currentId.current !== id) return;
    setStatus("loading");
    try {
      const found = await notesRepository.get(id);
      if (currentId.current !== id) return;
      setNoteState(found);
      setStatus(found ? "ready" : "notFound");
    } catch (e) {
      console.error("[useNote:reload] failed", e);
      // A failed read for a note the screen has left is no longer its error.
      if (currentId.current !== id) return;
      setStatus("error");
    }
  }, [id]);

  useEffect(() => {
    reload();
  }, [reload]);

  // Only a whole note can belong to another id: an updater maps the note
  // already on screen.
  const setNote = useCallback((action: SetStateAction<Note | null>) => {
    if (action && typeof action !== "function" && action.id !== currentId.current) return;
    setNoteState(action);
  }, []);

  return { note, setNote, status, reload };
}
