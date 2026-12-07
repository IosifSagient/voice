import { useEffect, useState } from "react";
import type { HomeSnackbar } from "./useHomeCompletion";

// Which message NoteDetail's one bottom snackbar is showing.
export type NoteDetailSnackbarSource = "task" | "copy";

type Options = {
  taskSnackbar: HomeSnackbar;
  dismissTaskSnackbar: () => void;
  copyVisible: boolean;
  dismissCopySnackbar: () => void;
};

// One snackbar, so a new message replaces the one showing. Replacing an undo
// also drops its target, so a stale Αναίρεση can't fire later.
export function useNoteDetailSnackbar({
  taskSnackbar,
  dismissTaskSnackbar,
  copyVisible,
  dismissCopySnackbar,
}: Options): NoteDetailSnackbarSource {
  const [source, setSource] = useState<NoteDetailSnackbarSource>("task");

  useEffect(() => {
    if (!taskSnackbar.visible) return;
    setSource("task");
    dismissCopySnackbar();
    // Keyed on the snackbar's restart key: each new task message, once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskSnackbar.key]);

  useEffect(() => {
    if (!copyVisible) return;
    setSource("copy");
    dismissTaskSnackbar();
  }, [copyVisible, dismissTaskSnackbar]);

  return source;
}
