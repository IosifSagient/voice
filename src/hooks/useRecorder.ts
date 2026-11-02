import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  setAudioModeAsync,
} from "expo-audio";
import { ensurePermission, getPermissionStatus } from "../services/microphone";
import { deleteRecording } from "../services/recordingFiles";

export type RecorderState = {
  // The current take is capturing audio.
  isRecording: boolean;
  // The current take was paused by the system (a call, Siri, the background)
  // and can be resumed or stopped; it is neither finished nor discarded.
  paused: boolean;
  // Whole seconds recorded in the current take, from the recorder itself, so
  // a pause keeps the time.
  elapsed: number;
  uri: string | null;
  permissionGranted: boolean;
  // False once the OS has already determined the permission and won't
  // re-prompt — caller should send the user to Settings instead.
  canAskAgain: boolean;
  start: () => Promise<void>;
  // Resolves with the take's file, read after the native stop has finished,
  // or null when there is none.
  stop: () => Promise<string | null>;
  resume: () => void;
  discard: () => Promise<void>;
  requestPermission: () => Promise<void>;
};

// "active" from a successful start until stop or discard; "handedOff" once
// stop has begun, so the take can't be discarded, resumed or doubled.
type Take = "none" | "active" | "handedOff";

// Encapsulates all expo-audio concerns: permission, audio mode, recorder lifecycle,
// and the current take. Swap the audio library by editing only this file.
export function useRecorder(): RecorderState {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [take, setTakeState] = useState<Take>("none");
  const takeRef = useRef<Take>("none");
  // Set by start and resume until the 500ms state poll reports recording, so
  // the gap reads as recording rather than idle or paused.
  const [expecting, setExpecting] = useState(false);
  const startInFlight = useRef(false);
  const stopInFlight = useRef<Promise<string | null> | null>(null);

  const setTake = (next: Take) => {
    takeRef.current = next;
    setTakeState(next);
  };

  const refreshPermission = useCallback(async () => {
    const status = await getPermissionStatus();
    setPermissionGranted(status.granted);
    setCanAskAgain(status.canAskAgain);
    if (status.granted) {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    }
  }, []);

  useEffect(() => {
    (async () => {
      await ensurePermission();
      await refreshPermission();
    })();
  }, [refreshPermission]);

  // The mic may have been enabled in Settings while the app was away, and a
  // deep link can return to this same mounted screen rather than remount it.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") return;
      refreshPermission().catch((err) => {
        console.error("[useRecorder:refreshPermission] failed to refresh permission", err);
      });
    });
    return () => sub.remove();
  }, [refreshPermission]);

  const requestPermission = useCallback(async () => {
    await ensurePermission();
    await refreshPermission();
  }, [refreshPermission]);

  useEffect(() => {
    if (recorderState.isRecording) setExpecting(false);
  }, [recorderState.isRecording]);

  // A new take only starts from no take: never over one that is recording,
  // paused or still stopping.
  const start = async () => {
    if (startInFlight.current || takeRef.current === "active" || stopInFlight.current) return;
    startInFlight.current = true;
    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
      setExpecting(true);
      setTake("active");
    } finally {
      startInFlight.current = false;
    }
  };

  // A second call while one is in flight gets the same result and never runs a
  // second native stop.
  const stop = () => {
    if (stopInFlight.current) return stopInFlight.current;
    if (takeRef.current !== "active") return Promise.resolve(null);
    setTake("handedOff");
    setExpecting(false);
    const pending = (async () => {
      try {
        await recorder.stop();
        return recorder.uri ?? null;
      } finally {
        stopInFlight.current = null;
      }
    })();
    stopInFlight.current = pending;
    return pending;
  };

  // Continues the same take on the same recorder: no prepare, nothing reset or
  // overwritten.
  // Not wired to the UI: after an interruption, record() doesn't restart capture on iOS (device finding); see 6c.
  const resume = () => {
    if (takeRef.current !== "active" || recorderState.isRecording) return;
    recorder.record();
    setExpecting(true);
  };

  // Never rejects: the take is gone either way, so a failed native stop is
  // logged and the file is still deleted.
  const discard = async () => {
    if (takeRef.current !== "active") return;
    setTake("none");
    setExpecting(false);
    try {
      await recorder.stop();
    } catch (err) {
      console.error("[useRecorder:discard] failed to stop recording", err);
    }
    const uri = recorder.uri;
    if (uri) deleteRecording(uri);
  };

  const active = take === "active";
  const isRecording = active && (recorderState.isRecording || expecting);
  const paused =
    active && !recorderState.isRecording && !expecting && recorderState.durationMillis > 0;

  return {
    isRecording,
    paused,
    elapsed: active ? Math.floor(recorderState.durationMillis / 1000) : 0,
    uri: recorder.uri ?? null,
    permissionGranted,
    canAskAgain,
    start,
    stop,
    resume,
    discard,
    requestPermission,
  };
}
