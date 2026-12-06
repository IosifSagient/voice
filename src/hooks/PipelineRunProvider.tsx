import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { transcribe } from "../services/transcription";
import { extractNote } from "../services/extraction";
import { notesRepository } from "../services/notesRepository";
import {
  getPermissionStatus,
  ensurePermission,
  scheduleReminder,
  cancelReminder,
} from "../services/notifications";
import { deleteRecording } from "../services/recordingFiles";
import type { Note } from "../types/note";
import type { PipelineMessage, PipelinePhase, RetryableRun } from "../types/pipeline";

type RunContextValue = {
  phase: PipelinePhase;
  note: Note | null;
  error: string | null;
  retryable: RetryableRun | null;
  setNote: React.Dispatch<React.SetStateAction<Note | null>>;
  runFromUri: (uri: string) => Promise<void>;
  runFromText: (text: string) => Promise<void>;
  retry: () => Promise<void>;
  reset: () => void;
  reportFocused: (focused: boolean) => void;
  reportTakeOpen: (takeOpen: boolean) => void;
  releaseRecord: () => void;
};

type ShellContextValue = {
  takeOpen: boolean;
  cancelForSignOut: () => void;
};

type MessageContextValue = {
  message: PipelineMessage | null;
  recordFocused: boolean;
  dismissMessage: () => void;
  retryFromMessage: () => void;
};

const RunContext = createContext<RunContextValue | null>(null);
const ShellContext = createContext<ShellContextValue | null>(null);
const MessageContext = createContext<MessageContextValue | null>(null);

function required<T>(value: T | null, hook: string): T {
  if (value === null) throw new Error(`${hook} must be used inside PipelineRunProvider`);
  return value;
}

// Owns the transcribe → extract → save → reload pipeline above Record and the
// lock screen (App.tsx), so a run outlives both. Record reports whether it is
// focused and whether a take is open; a run that finishes while Record isn't
// focused leaves an app-level message instead of a Record state.
export function PipelineRunProvider({ children }: { children: ReactNode }) {
  const [phase, setPhaseState] = useState<PipelinePhase>("idle");
  const [note, setNote] = useState<Note | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryable, setRetryableState] = useState<RetryableRun | null>(null);
  const [message, setMessage] = useState<PipelineMessage | null>(null);
  const [recordFocused, setRecordFocused] = useState(false);
  const [takeOpen, setTakeOpen] = useState(false);

  // Read by the run's callbacks, which outlive the render that created them.
  const phaseRef = useRef<PipelinePhase>("idle");
  const retryableRef = useRef<RetryableRun | null>(null);
  const recordFocusedRef = useRef(false);
  const runningRef = useRef(false);
  // Bumped by sign-out: a run whose id is no longer current writes nothing.
  const runIdRef = useRef(0);
  const activeUriRef = useRef<string | null>(null);
  const messageKey = useRef(0);

  const setPhase = (next: PipelinePhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  };

  const setRetryable = (next: RetryableRun | null) => {
    retryableRef.current = next;
    setRetryableState(next);
  };

  const queueMessage = (kind: PipelineMessage["kind"]) => {
    messageKey.current += 1;
    setMessage({ kind, key: messageKey.current });
  };

  // Record shows the result if it's focused; otherwise the run goes back to
  // idle and leaves a message.
  const finish = (kind: "done" | "empty", saved: Note | null) => {
    if (recordFocusedRef.current) {
      setNote(saved);
      setPhase(kind);
      return;
    }
    setNote(null);
    setPhase("idle");
    queueMessage(kind === "done" ? "saved" : "empty");
  };

  // Automatic, independent of the calendar toggle: any due-dated action item
  // gets a local notification scheduled. Permission is asked only while Record
  // is focused; otherwise only an already-granted permission schedules.
  const scheduleDueReminders = async (
    saved: Note | null,
    noteId: string,
    isCurrent: () => boolean,
  ) => {
    const dueDatedItems = saved?.action_items.filter((item) => item.due_date) ?? [];
    if (dueDatedItems.length === 0) return;
    const { granted } = await getPermissionStatus();
    if (!granted && recordFocusedRef.current) {
      await ensurePermission();
    }
    for (const item of dueDatedItems) {
      if (!item.id || !isCurrent()) continue;
      const notificationId = await scheduleReminder({
        ...item,
        note_id: noteId,
        task_id: item.id,
      });
      if (notificationId) {
        try {
          await notesRepository.setNotificationId(item.id, notificationId);
          item.notification_id = notificationId;
        } catch {
          // The note itself is already saved — a bookkeeping failure here
          // must not fail the whole pipeline. Cancel the now-unrecorded
          // (and otherwise uncancellable) notification and move on.
          await cancelReminder(notificationId);
        }
      }
    }
  };

  // One run at a time. A new run abandons a previous failed one, deleting its
  // file unless the new run is that same file's retry. A refused run keeps its
  // file: a take is never deleted because of a guard.
  const run = async (input: RetryableRun) => {
    if (runningRef.current) {
      console.error("[PipelineRunProvider:run] a run is already in progress");
      return;
    }
    runningRef.current = true;
    const id = ++runIdRef.current;
    const isCurrent = () => runIdRef.current === id;

    const previous = retryableRef.current;
    if (previous?.uri && previous.uri !== input.uri) deleteRecording(previous.uri);
    setRetryable(null);
    activeUriRef.current = input.uri;
    setNote(null);
    setError(null);
    setMessage(null);

    let transcript = input.transcript;
    let created = false;
    let saved: Note | null = null;
    try {
      if (transcript === null && input.uri) {
        setPhase("transcribing");
        transcript = await transcribe(input.uri);
        if (!isCurrent()) return;
      }

      if (!transcript?.trim()) {
        if (input.uri) deleteRecording(input.uri);
        finish("empty", null);
        return;
      }

      setPhase("extracting");
      const extracted = await extractNote(transcript);
      if (!isCurrent()) return;
      const noteId = await notesRepository.create(extracted, transcript);
      created = true;
      if (input.uri) deleteRecording(input.uri);
      if (!isCurrent()) return;

      try {
        saved = await notesRepository.get(noteId);
      } catch (err) {
        console.error("[PipelineRunProvider:run] saved note could not be read back", err);
      }
      if (!isCurrent()) return;

      await scheduleDueReminders(saved, noteId, isCurrent);
      if (!isCurrent()) return;
      finish("done", saved);
    } catch (e: unknown) {
      if (!isCurrent()) return;
      // After create the note exists: a later failure is logged, never shown
      // as unsaved, and never retried (a retry would save it twice).
      if (created) {
        console.error("[PipelineRunProvider:run] post-save step failed", e);
        finish("done", saved);
        return;
      }
      setRetryable({ transcript, uri: input.uri });
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
      // Record logs the error it shows; a run nobody watched is logged here.
      if (!recordFocusedRef.current) {
        console.error("[PipelineRunProvider:run] note run failed", e);
        queueMessage("failed");
      }
    } finally {
      if (isCurrent()) {
        runningRef.current = false;
        activeUriRef.current = null;
      }
    }
  };

  // `run` reads only refs and state setters, so the first render's `run` stays
  // correct and these callbacks can stay stable for Record's effects.
  /* eslint-disable react-hooks/exhaustive-deps */
  const runFromUri = useCallback((uri: string) => run({ transcript: null, uri }), []);
  const runFromText = useCallback((text: string) => run({ transcript: text, uri: null }), []);

  const retry = useCallback(() => {
    const failed = retryableRef.current;
    if (!failed || runningRef.current) return Promise.resolve();
    return run(failed);
  }, []);
  /* eslint-enable react-hooks/exhaustive-deps */

  // Starting a new take abandons whatever the last run left behind.
  const reset = useCallback(() => {
    if (runningRef.current) return;
    const failed = retryableRef.current;
    if (failed?.uri) deleteRecording(failed.uri);
    setRetryable(null);
    setPhase("idle");
    setNote(null);
    setError(null);
    setMessage(null);
  }, []);

  const cancelForSignOut = useCallback(() => {
    runIdRef.current += 1;
    runningRef.current = false;
    const uri = activeUriRef.current ?? retryableRef.current?.uri ?? null;
    if (uri) deleteRecording(uri);
    activeUriRef.current = null;
    setRetryable(null);
    setPhase("idle");
    setNote(null);
    setError(null);
    setMessage(null);
  }, []);

  // A failed run's message is redundant once Record shows its error.
  const reportFocused = useCallback((focused: boolean) => {
    recordFocusedRef.current = focused;
    setRecordFocused(focused);
    if (focused) setMessage((current) => (current?.kind === "failed" ? null : current));
  }, []);

  const reportTakeOpen = useCallback((open: boolean) => setTakeOpen(open), []);

  // Record unmounting: a finished result isn't shown again on the next open; a
  // failed run stays until the user acts on it.
  const releaseRecord = useCallback(() => {
    recordFocusedRef.current = false;
    setRecordFocused(false);
    setTakeOpen(false);
    if (phaseRef.current === "done" || phaseRef.current === "empty") {
      setPhase("idle");
      setNote(null);
    }
  }, []);

  const dismissMessage = useCallback(() => setMessage(null), []);

  const retryFromMessage = useCallback(() => {
    setMessage(null);
    retry();
  }, [retry]);

  const runValue: RunContextValue = {
    phase,
    note,
    error,
    retryable,
    setNote,
    runFromUri,
    runFromText,
    retry,
    reset,
    reportFocused,
    reportTakeOpen,
    releaseRecord,
  };
  const shellValue = useMemo(
    () => ({ takeOpen, cancelForSignOut }),
    [takeOpen, cancelForSignOut],
  );
  const messageValue = useMemo(
    () => ({ message, recordFocused, dismissMessage, retryFromMessage }),
    [message, recordFocused, dismissMessage, retryFromMessage],
  );

  return (
    <RunContext.Provider value={runValue}>
      <ShellContext.Provider value={shellValue}>
        <MessageContext.Provider value={messageValue}>{children}</MessageContext.Provider>
      </ShellContext.Provider>
    </RunContext.Provider>
  );
}

export function usePipelineRunContext(): RunContextValue {
  return required(useContext(RunContext), "usePipelineRun");
}

// App: whether a take is open (defers App Lock) and the sign-out cancel.
export function usePipelineShell(): ShellContextValue {
  return required(useContext(ShellContext), "usePipelineShell");
}

// The app-level message host.
export function usePipelineMessage(): MessageContextValue {
  return required(useContext(MessageContext), "usePipelineMessage");
}
