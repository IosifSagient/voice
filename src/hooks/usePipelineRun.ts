import { useEffect } from "react";
import { usePipelineRunContext } from "./PipelineRunProvider";
import type { Note } from "../types/note";
import type { PipelinePhase } from "../types/pipeline";

export type PipelineRunState = {
  phase: PipelinePhase;
  note: Note | null;
  error: string | null;
  // True while a failed run can run again: a transcription failure against a
  // kept file, or an extraction failure with a known transcript.
  canRetry: boolean;
  setNote: React.Dispatch<React.SetStateAction<Note | null>>;
  runFromUri: (uri: string) => Promise<void>;
  runFromText: (text: string) => Promise<void>;
  retry: () => Promise<void>;
  reset: () => void;
};

// What Record tells the provider, since hooks can't read navigation.
type RecordPresence = {
  focused: boolean;
  takeOpen: boolean;
};

// Record's view of the app-level pipeline run (PipelineRunProvider).
// runFromUri goes through STT first; runFromText skips straight to extraction.
export function usePipelineRun({ focused, takeOpen }: RecordPresence): PipelineRunState {
  const run = usePipelineRunContext();
  const { reportFocused, reportTakeOpen, releaseRecord } = run;

  useEffect(() => {
    reportFocused(focused);
  }, [focused, reportFocused]);

  useEffect(() => {
    reportTakeOpen(takeOpen);
  }, [takeOpen, reportTakeOpen]);

  useEffect(() => releaseRecord, [releaseRecord]);

  return {
    phase: run.phase,
    note: run.note,
    error: run.error,
    canRetry: run.retryable !== null,
    setNote: run.setNote,
    runFromUri: run.runFromUri,
    runFromText: run.runFromText,
    retry: run.retry,
    reset: run.reset,
  };
}
