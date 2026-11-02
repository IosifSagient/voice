export type PipelinePhase =
  | "idle"
  | "transcribing"
  | "extracting"
  | "done"
  | "error"
  // Transcription succeeded but produced nothing usable (silence / too-short
  // recording) — distinct from "error": nothing failed, there's just no note
  // to build. No DB write happens for this phase.
  | "empty";

// A failed run that can run again. With a transcript, retry goes straight to
// extraction; without one, it transcribes the same file again.
export type RetryableRun = {
  transcript: string | null;
  uri: string | null;
};

// The app-level message for a run that finished while Record wasn't focused.
// `key` changes with every message, so the same kind can show again.
export type PipelineMessage = {
  kind: "saved" | "failed" | "empty";
  key: number;
};
