import { useCallback, useEffect, useState } from "react";
import { notesRepository } from "../services/notesRepository";
import type { Note } from "../types/note";

export type NoteStatus = "loading" | "ready" | "notFound" | "error";

// Loads one note for NoteDetail. A missing note (deleted, or a stale link or
// notification) is "notFound"; a failed read is "error", logged and retryable
// through `reload`. `setNote` lets the screen's other hooks replace the note
// after a completion, delete, edit or regenerate.
export function useNote(id: string) {
  const [note, setNote] = useState<Note | null>(null);
  const [status, setStatus] = useState<NoteStatus>("loading");

  const reload = useCallback(async () => {
    setStatus("loading");
    try {
      const found = await notesRepository.get(id);
      setNote(found);
      setStatus(found ? "ready" : "notFound");
    } catch (e) {
      console.error("[useNote:reload] failed", e);
      setStatus("error");
    }
  }, [id]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { note, setNote, status, reload };
}
