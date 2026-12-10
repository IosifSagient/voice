import { useState } from "react";
import { Alert } from "react-native";
import { copyNote, type Note } from "../types/note";

export type NoteDetailMode = "view" | "edit" | "transcript";

type Options = {
  // The route's note id. It changes under an open edit when a notification tap
  // or a note link reuses this screen for another note.
  noteId: string;
  note: Note | null;
  // A row mid-completion is already done in the database, and a row mid-delete
  // already gone, but both are still in the note; a row mid-undo is open again
  // but not yet back in it. An edit opened now would save the first back as
  // open, the second back as new, and delete the third.
  taskBusy: boolean;
  // Takes down the task snackbar and its «Αναίρεση». An undo run under an open
  // draft would reopen a task the draft doesn't hold, and saving the draft (or
  // the regenerate's note) would then delete it.
  dropUndo: () => void;
  // useSaveNote's saveNote: false only when the write itself failed.
  saveNote: (draft: Note) => Promise<boolean>;
  // useRegenerateSummary's regenerate: rejects after showing its own alert.
  regenerate: (transcript: string) => Promise<void>;
};

// NoteDetail's three modes and the two drafts behind them. Saving stays in
// useSaveNote and regenerating in useRegenerateSummary; this hook only decides
// when to call them and which mode follows.
export function useNoteDetailMode({
  noteId,
  note,
  taskBusy,
  dropUndo,
  saveNote,
  regenerate,
}: Options) {
  const [mode, setMode] = useState<NoteDetailMode>("view");
  const [draft, setDraft] = useState<Note | null>(null);
  const [transcriptDraft, setTranscriptDraft] = useState("");

  // Another note drops both drafts in this same render, so no frame shows the
  // old note's draft under the new id and nothing typed for it can be saved
  // into the new note. Unsaved text is lost (spec 003, bug 1).
  const [modeNoteId, setModeNoteId] = useState(noteId);
  if (modeNoteId !== noteId) {
    setModeNoteId(noteId);
    setMode("view");
    setDraft(null);
    setTranscriptDraft("");
  }

  const enterEdit = () => {
    if (!note || taskBusy) return;
    dropUndo();
    setDraft(copyNote(note));
    setMode("edit");
  };

  const saveEdit = async () => {
    if (!draft) return;
    // A failed write keeps the draft open, so nothing typed is lost.
    if (!(await saveNote(draft))) return;
    setDraft(null);
    setMode("view");
  };

  const cancelEdit = () => {
    setDraft(null);
    setMode("view");
  };

  const updateDraft = (updater: (d: Note) => Note) => {
    setDraft((prev) => (prev ? updater(prev) : null));
  };

  const enterTranscript = () => {
    if (!note || taskBusy) return;
    dropUndo();
    setTranscriptDraft(note.transcript);
    setMode("transcript");
  };

  const cancelTranscript = () => {
    setTranscriptDraft("");
    setMode("view");
  };

  const confirmRegenerate = () => {
    Alert.alert(
      "Ενημέρωση περίληψης",
      "Η περίληψη και οι ετικέτες θα ενημερωθούν από το νέο κείμενο. Οι εργασίες δεν επηρεάζονται. Συνέχεια;",
      [
        { text: "Άκυρο", style: "cancel" },
        {
          text: "Ενημέρωση",
          style: "destructive",
          onPress: async () => {
            try {
              await regenerate(transcriptDraft);
              setTranscriptDraft("");
              setMode("view");
            } catch {
              // useRegenerateSummary has already shown the alert; staying in
              // transcript mode keeps the edited text for another try.
            }
          },
        },
      ],
    );
  };

  return {
    mode,
    draft,
    transcriptDraft,
    setTranscriptDraft,
    updateDraft,
    enterEdit,
    saveEdit,
    cancelEdit,
    enterTranscript,
    cancelTranscript,
    confirmRegenerate,
  };
}
