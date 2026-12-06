import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  AppState,
  StyleSheet,
  Text,
  View,
  ScrollView,
  ActivityIndicator,
  TextInput,
  KeyboardAvoidingView,
  Linking,
  Platform,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSpring,
} from "react-native-reanimated";
import { useHeaderHeight } from "@react-navigation/elements";
import { useIsFocused, usePreventRemove } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { useRecorder } from "../hooks/useRecorder";
import { usePipelineRun } from "../hooks/usePipelineRun";
import { useCalendarToggle } from "../hooks/useCalendarToggle";
import { NoteCard } from "../components/NoteCard";
import { ActionButton } from "../components/ActionButton";
import { PressableScale } from "../components/PressableScale";
import { RecordLevelMeter } from "../components/RecordLevelMeter";
import { colors, spacing, type, radii, recordButton } from "../config/theme";
import {
  duration,
  easing,
  spring,
  recordButtonRadius,
  recordTimerEntryTranslateY,
} from "../config/motion";
import { MAX_TAKE_MS, TAKE_WARNING_MS } from "../config/recording";
import { formatElapsed } from "../lib/dateFormat";
import { openSettingsLabel } from "../lib/openSettingsLabel";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";

const CHROME_MAX_FONT_SCALE = 1.3;
const DISABLED_OPACITY = 0.4;
// The 44pt minimum target (DESIGN_SPEC.md section 5).
const MIN_TARGET = 44;
const ERROR_TEXT = "Κάτι πήγε στραβά, δοκίμασε ξανά.";
const EMPTY_TEXT = "Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.";
// Spoken once per take when the countdown starts, and instead of
// "Μεταγραφή" when the take ends at the limit. Numbers are spelled out so
// VoiceOver reads them in the right case.
const WARNING_ANNOUNCEMENT = "Απομένουν 30 δευτερόλεπτα";
const LIMIT_ANNOUNCEMENT = "Έφτασες το όριο των τριών λεπτών. Μεταγραφή";
const MS_PER_SECOND = 1000;

// One status line per state (DESIGN_SPEC.md section 6, Record).
type Status =
  | "idle"
  | "recording"
  | "paused"
  | "transcribing"
  | "extracting"
  | "permission"
  | "startError"
  | "error"
  | "empty"
  | "done";

// Spoken once when the status changes to it. The ticking timer never is.
const ANNOUNCEMENTS: Partial<Record<Status, string>> = {
  recording: "Ηχογράφηση",
  paused: "Η ηχογράφηση διακόπηκε",
  transcribing: "Μεταγραφή",
  extracting: "Οργάνωση σημείωσης",
  done: "Η σημείωση αποθηκεύτηκε",
  error: ERROR_TEXT,
  empty: EMPTY_TEXT,
};

// Icon crossfade (ANIMATION_SPEC.md RECORD > Record Button Press / Stop
// Recording): mic<->stop, 200ms, instant under reduced motion. Stays inline
// with the button — tightly coupled to isRecording, same reasoning as the
// morph below.
function RecordIcon({
  isRecording,
  reducedMotion,
}: {
  isRecording: boolean;
  reducedMotion: boolean;
}) {
  const micOpacity = useSharedValue(isRecording ? 0 : 1);
  const stopOpacity = useSharedValue(isRecording ? 1 : 0);

  useEffect(() => {
    const mic = isRecording ? 0 : 1;
    const stop = isRecording ? 1 : 0;
    micOpacity.value = reducedMotion ? mic : withTiming(mic, { duration: duration.base });
    stopOpacity.value = reducedMotion ? stop : withTiming(stop, { duration: duration.base });
  }, [isRecording, reducedMotion, micOpacity, stopOpacity]);

  const micStyle = useAnimatedStyle(() => ({ opacity: micOpacity.value }));
  const stopStyle = useAnimatedStyle(() => ({ opacity: stopOpacity.value }));

  return (
    <View style={styles.iconStack}>
      <Animated.View style={[styles.iconLayer, micStyle]}>
        <Ionicons name="mic" size={56} color={colors.inverseBg} />
      </Animated.View>
      <Animated.View style={[styles.iconLayer, stopStyle]}>
        <Ionicons name="stop" size={56} color={colors.inverseBg} />
      </Animated.View>
    </View>
  );
}

// Timer text entry (ANIMATION_SPEC.md RECORD > Recording State): opacity
// 0->1, translateY -8->0, 200ms — fires once per mount, and not at all under
// reduced motion. Same manual-shared-value technique ChatScreen's
// MessageBubble uses (not Reanimated's `entering` presets) so the -8px
// offset matches the spec exactly.
function RecordingTimerText({
  elapsed,
  paused,
  reducedMotion,
}: {
  elapsed: number;
  paused: boolean;
  reducedMotion: boolean;
}) {
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) return;
    progress.value = withTiming(1, { duration: duration.base, easing: easing.out });
  }, [progress, reducedMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * recordTimerEntryTranslateY }],
  }));

  return (
    <Animated.View style={[styles.statusRow, style]}>
      {paused ? null : <View testID="record-dot" style={styles.recordingDot} />}
      <Text
        style={[styles.statusText, styles.timerText]}
        maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
      >
        {paused ? "Η ηχογράφηση διακόπηκε · " : "Ηχογράφηση "}
        {formatElapsed(elapsed)}
      </Text>
    </Animated.View>
  );
}

type Props = NativeStackScreenProps<RootStackParamList, "Record">;

export function RecordScreen({ navigation }: Props) {
  const {
    isRecording,
    paused,
    elapsed,
    elapsedMs,
    level,
    permissionGranted,
    canAskAgain,
    start,
    stop,
    discard,
    requestPermission,
  } = useRecorder();
  const headerHeight = useHeaderHeight();
  const isFocused = useIsFocused();
  // A take that is recording or paused hasn't been handed to the pipeline yet.
  const takeOpen = isRecording || paused;
  const { phase, note, error, canRetry, setNote, runFromUri, runFromText, retry, reset } =
    usePipelineRun({ focused: isFocused, takeOpen });
  const [showTextEntry, setShowTextEntry] = useState(false);
  const [textEntry, setTextEntry] = useState("");
  const [startError, setStartError] = useState<string | null>(null);
  const reducedMotion = useReducedMotionPreference();
  const handleToggleCalendar = useCalendarToggle(note, setNote);
  const openNoteRef = useRef<View>(null);
  // From the stop tap until the take is handed to the pipeline: a second tap
  // does nothing, and the hero reads as busy.
  const [stopping, setStopping] = useState(false);
  const stoppingRef = useRef(false);
  // Set when the take ended at MAX_TAKE_MS rather than by a tap, until the
  // next take starts.
  const autoStoppedRef = useRef(false);
  // The last seconds of a take: whole seconds left, shown from TAKE_WARNING_MS
  // while recording.
  const remainingSeconds =
    isRecording && elapsedMs >= TAKE_WARNING_MS
      ? Math.max(0, Math.ceil((MAX_TAKE_MS - elapsedMs) / MS_PER_SECOND))
      : null;

  const busy = phase === "transcribing" || phase === "extracting" || stopping;
  const startDisabled = !takeOpen && !permissionGranted;
  const heroBlocked = busy || startDisabled;

  // Stopping already reads as transcribing: it's the next step, so the
  // pipeline entering it later isn't announced twice.
  const status: Status = isRecording
    ? "recording"
    : paused
      ? "paused"
      : stopping
        ? "transcribing"
        : phase === "transcribing" || phase === "extracting"
          ? phase
          : !permissionGranted
            ? "permission"
            : startError
              ? "startError"
              : error
                ? "error"
                : phase === "empty" || phase === "done"
                  ? phase
                  : "idle";

  // Announced once per status change, never on mount or a re-render: the
  // ref starts at the mount status, as ChatScreen does with its message count.
  const announcedStatus = useRef(status);
  useEffect(() => {
    if (announcedStatus.current === status) return;
    announcedStatus.current = status;
    const message =
      status === "startError"
        ? startError
        : status === "transcribing" && autoStoppedRef.current
          ? LIMIT_ANNOUNCEMENT
          : ANNOUNCEMENTS[status];
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [status, startError]);

  // The countdown is announced once per take, never again after a pause or a
  // re-render; a new take can announce it again.
  const warnedRef = useRef(false);
  const warning = remainingSeconds !== null;
  useEffect(() => {
    if (!takeOpen) {
      warnedRef.current = false;
      return;
    }
    if (!warning || warnedRef.current) return;
    warnedRef.current = true;
    AccessibilityInfo.announceForAccessibility(WARNING_ANNOUNCEMENT);
  }, [takeOpen, warning]);

  // After a save, VoiceOver focus moves to the card's open-note element,
  // once per note and only once the card is on screen.
  const focusedNoteId = useRef<string | null>(null);
  const cardShown = phase === "done" && !!note && !showTextEntry;
  useEffect(() => {
    if (!cardShown || !note || focusedNoteId.current === note.id) return;
    const target = openNoteRef.current;
    if (!target) return;
    focusedNoteId.current = note.id;
    AccessibilityInfo.sendAccessibilityEvent(target, "focus");
  }, [cardShown, note]);

  // Button morph (ANIMATION_SPEC.md RECORD > Record Button Press / Stop
  // Recording): borderRadius spring between idle (full circle) and
  // recording (rounded square), instant under reduced motion. Stays inline —
  // tightly coupled to the open take (recording or paused).
  const morphRadius = useSharedValue(
    takeOpen ? recordButtonRadius.recording : recordButtonRadius.idle,
  );

  useEffect(() => {
    const target = takeOpen ? recordButtonRadius.recording : recordButtonRadius.idle;
    morphRadius.value = reducedMotion ? target : withSpring(target, spring.recordMorph);
  }, [takeOpen, reducedMotion, morphRadius]);

  const morphStyle = useAnimatedStyle(() => ({
    borderRadius: morphRadius.value,
  }));

  const handleStart = async () => {
    if (busy) return;
    reset();
    setShowTextEntry(false);
    setTextEntry("");
    setStartError(null);
    autoStoppedRef.current = false;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await start();
    } catch (err) {
      console.error("[RecordScreen:handleStart] failed to start recording", err);
      setStartError("Δεν ήταν δυνατή η έναρξη της ηχογράφησης.");
    }
  };

  const handleStop = async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    setStopping(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      let uri: string | null;
      try {
        uri = await stop();
      } catch (err) {
        console.error("[RecordScreen:handleStop] failed to stop recording", err);
        setStartError(ERROR_TEXT);
        return;
      }
      if (!uri) {
        console.error("[RecordScreen:handleStop] no recording file after stop");
        setStartError(ERROR_TEXT);
        return;
      }
      setStopping(false);
      await runFromUri(uri);
    } finally {
      stoppingRef.current = false;
      setStopping(false);
    }
  };

  // At MAX_TAKE_MS the take is stopped and saved through the stop tap's own
  // path, so a tap at the same moment changes nothing. Never while paused (the
  // time stands still) or while the app isn't active: going to the background
  // pauses the take, and the user saves it on return.
  useEffect(() => {
    if (!isRecording || elapsedMs < MAX_TAKE_MS || AppState.currentState !== "active") return;
    if (!stoppingRef.current) autoStoppedRef.current = true;
    handleStop();
    // Runs on the tick that crosses the limit, with that render's handleStop;
    // re-running whenever handleStop is recreated (every render) would not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording, elapsedMs]);

  // Discarding loses the take, so it always asks first. `after` runs once the
  // file is gone: the blocked navigation, when leaving.
  const confirmDiscard = (after?: () => void) => {
    Alert.alert("Απόρριψη ηχογράφησης;", "Η ηχογράφηση θα χαθεί.", [
      { text: "Άκυρο", style: "cancel" },
      {
        text: "Απόρριψη",
        style: "destructive",
        onPress: async () => {
          await discard();
          after?.();
        },
      },
    ]);
  };

  // Back and swipe ask before an unsaved take is lost. Off once the take is
  // handed to the pipeline: leaving while it processes is allowed.
  usePreventRemove(takeOpen, ({ data }) => {
    confirmDiscard(() => navigation.dispatch(data.action));
  });

  const handleTextBuild = async () => {
    const trimmed = textEntry.trim();
    if (!trimmed) return;
    await runFromText(trimmed);
    setShowTextEntry(false);
    setTextEntry("");
  };

  // The raw pipeline error goes to the log, never the screen.
  useEffect(() => {
    if (error) console.error("[RecordScreen:pipeline] note run failed", error);
  }, [error]);

  const statusText =
    status === "permission"
      ? canAskAgain
        ? "Χρειάζεται πρόσβαση στο μικρόφωνο για να ηχογραφήσεις σημειώσεις."
        : Platform.OS === "android"
          ? "Η πρόσβαση στο μικρόφωνο έχει απορριφθεί. Ενεργοποίησέ την από τις Ρυθμίσεις."
          : "Η πρόσβαση στο μικρόφωνο έχει απορριφθεί. Ενεργοποίησέ την από τις Ρυθμίσεις iPhone."
      : status === "startError"
        ? startError
        : status === "error"
          ? ERROR_TEXT
          : status === "empty"
            ? EMPTY_TEXT
            : status === "done"
              ? "Έτοιμο"
              : status === "transcribing"
                ? "Μεταγραφή…"
                : status === "extracting"
                  ? "Οργάνωση σημείωσης…"
                  : "Πάτα για ηχογράφηση";
  const statusTone = status === "error" || status === "startError" ? styles.statusError : null;

  return (
    <View testID="record-ground" style={styles.root}>
      {/* Only while focused: a screen pushed on top (NoteDetail) keeps its
          own status bar, since unmounting this restores the default. */}
      {isFocused && <StatusBar style="light" />}
      <KeyboardAvoidingView
        style={styles.kav}
        behavior="padding"
        keyboardVerticalOffset={headerHeight}
      >
        <Text style={styles.title} accessibilityRole="header">
          Νέα σημείωση
        </Text>

        {/* ── VOICE MODE ──────────────────────────────────────────── */}
        {!showTextEntry && (
          <ScrollView
            style={styles.screen}
            contentContainerStyle={styles.voiceContainer}
            keyboardShouldPersistTaps="handled"
          >
            {/* Centered mic cluster — status line + hero button own the
                vertically-centered space; centerRegion's flex:1 is what makes
                that centering real (see bottomRegion below for the other half
                of the split). */}
            <View style={styles.centerRegion}>
              {/* Status line: one place for every state, and it grows with
                  the text size. Not a live region: state changes are
                  announced once above. */}
              <View testID="record-status" style={styles.statusLine}>
                {status === "recording" || status === "paused" ? (
                  <RecordingTimerText
                    elapsed={elapsed}
                    paused={status === "paused"}
                    reducedMotion={reducedMotion}
                  />
                ) : null}
                {/* After a system pause the take can be kept or discarded; it
                    can't be continued yet (ANIMATION_SPEC.md RECORD > Paused). */}
                {status === "paused" ? (
                  <Text
                    testID="record-paused-hint"
                    style={[styles.statusText, styles.statusHint]}
                    maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
                  >
                    Πάτα το κουμπί για να κρατήσεις όσα είπες.
                  </Text>
                ) : status === "recording" ? (
                  remainingSeconds !== null ? (
                    <Text
                      testID="record-countdown"
                      style={[styles.statusText, styles.timerText, styles.statusHint]}
                      maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
                    >
                      Απομένουν {formatElapsed(remainingSeconds)}
                    </Text>
                  ) : null
                ) : (
                  <View style={styles.statusRow}>
                    {busy ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.inverseText}
                        style={styles.spinner}
                      />
                    ) : null}
                    <Text
                      style={[styles.statusText, statusTone]}
                      maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
                    >
                      {statusText}
                    </Text>
                  </View>
                )}
                {takeOpen ? (
                  <View style={styles.meter}>
                    <RecordLevelMeter level={level} paused={paused} reducedMotion={reducedMotion} />
                  </View>
                ) : null}
              </View>

              {/* Hero record button. The hit area keeps the size; the morph
                  and the press scale act on the contents. */}
              <PressableScale
                testID="record-button"
                onPress={takeOpen ? handleStop : handleStart}
                disabled={heroBlocked}
                accessibilityRole="button"
                accessibilityLabel={
                  paused
                    ? "Αποθήκευση ηχογράφησης"
                    : takeOpen
                      ? "Διακοπή ηχογράφησης"
                      : "Έναρξη ηχογράφησης"
                }
                accessibilityState={{ disabled: heroBlocked, busy }}
                style={styles.button}
                contentStyle={[styles.buttonInner, heroBlocked && styles.buttonDisabled]}
              >
                <Animated.View style={[styles.buttonFillClip, morphStyle]}>
                  <View
                    testID="record-button-fill"
                    style={[styles.buttonFill, takeOpen && styles.buttonFillRecording]}
                  />
                </Animated.View>
                <RecordIcon isRecording={takeOpen} reducedMotion={reducedMotion} />
              </PressableScale>

              {takeOpen && (
                <PressableScale
                  testID="record-discard"
                  onPress={() => confirmDiscard()}
                  accessibilityRole="button"
                  accessibilityLabel="Απόρριψη"
                  style={styles.discardTarget}
                >
                  <Text style={styles.discardText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
                    Απόρριψη
                  </Text>
                </PressableScale>
              )}
            </View>

            {/* Bottom-anchored region — sibling after centerRegion, not
                inside it: centerRegion's flex:1 leaves this pinned to the
                bottom of voiceContainer's flexGrow:1 space. voiceContainer's
                paddingBottom is the bottom gap — do not add another one here,
                it would stack. */}
            <View style={styles.bottomRegion}>
              {/* Text entry toggle — only when idle. Drawn locally in the
                  inverseSecondary look: ActionButton has no icon and reads
                  its visible label, and this one's VoiceOver label is longer. */}
              {!takeOpen && !busy && phase !== "done" && (
                <PressableScale
                  testID="record-text-toggle"
                  onPress={() => setShowTextEntry(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Γράψε σημείωση με πληκτρολόγιο"
                  hitSlop={{ top: spacing.xs, bottom: spacing.xs }}
                  contentStyle={styles.textToggle}
                >
                  <Ionicons name="pencil-outline" size={16} color={colors.inverseText} />
                  <Text style={styles.textToggleText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
                    Γράψε σημείωση
                  </Text>
                </PressableScale>
              )}

              {!takeOpen && !busy && !permissionGranted && (
                <ActionButton
                  testID="record-permission-action"
                  variant="inverseSecondary"
                  label={canAskAgain ? "Παραχώρηση πρόσβασης" : openSettingsLabel()}
                  onPress={canAskAgain ? requestPermission : () => Linking.openSettings()}
                  style={styles.bottomAction}
                />
              )}

              {error && canRetry && (
                <ActionButton
                  testID="record-retry"
                  variant="inverseSecondary"
                  label="Δοκίμασε ξανά"
                  onPress={retry}
                  style={styles.bottomAction}
                />
              )}
            </View>

            {/* The card's whole surface opens the note for a tap, but it isn't
                one VoiceOver element: NoteCard's own open-note element, its
                chips and its transcript toggle are reached separately. */}
            {cardShown && note && (
              <PressableScale
                testID="record-note-card"
                accessible={false}
                onPress={() => navigation.navigate("NoteDetail", { id: note.id })}
                style={styles.cardWrapper}
              >
                <NoteCard
                  note={note}
                  onToggleCalendar={handleToggleCalendar}
                  onOpen={() => navigation.navigate("NoteDetail", { id: note.id })}
                  openRef={openNoteRef}
                />
              </PressableScale>
            )}
          </ScrollView>
        )}

        {/* ── TEXT MODE ───────────────────────────────────────────── */}
        {showTextEntry && (
          <View style={styles.textModeContainer}>
            {busy ? (
              <View style={styles.textModeBusy}>
                <ActivityIndicator size="small" color={colors.inverseText} />
                <Text style={styles.statusText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
                  Οργάνωση σημείωσης…
                </Text>
              </View>
            ) : (
              <>
                <TextInput
                  style={styles.textInput}
                  value={textEntry}
                  onChangeText={setTextEntry}
                  multiline
                  scrollEnabled
                  autoFocus
                  textAlignVertical="top"
                  accessibilityLabel="Κείμενο σημείωσης"
                  placeholder="Γράψε τη σημείωσή σου εδώ…"
                  placeholderTextColor={colors.inverseMuted}
                />
                <View style={styles.textModeActions}>
                  <ActionButton
                    variant="inversePrimary"
                    label="Δόμηση"
                    onPress={handleTextBuild}
                    disabled={!textEntry.trim()}
                  />
                  <ActionButton
                    variant="inverseSecondary"
                    label="Άκυρο"
                    onPress={() => {
                      setShowTextEntry(false);
                      setTextEntry("");
                    }}
                  />
                </View>
              </>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.inverseBg },
  kav: { flex: 1 },
  title: {
    ...type.displaySmall,
    color: colors.inverseText,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },

  // ── Voice mode ──────────────────────────────────────────────────
  screen: { flex: 1 },
  voiceContainer: {
    flexGrow: 1,
    alignItems: "center",
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.listBottomInset,
  },
  centerRegion: {
    flex: 1,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
  },
  bottomRegion: {
    alignItems: "center",
    alignSelf: "stretch",
    gap: spacing.md,
  },
  statusLine: {
    alignSelf: "stretch",
    alignItems: "center",
    marginBottom: spacing.xl,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: radii.full,
    backgroundColor: colors.inverseRecording,
    marginRight: spacing.sm,
  },
  spinner: { marginRight: spacing.sm },
  statusText: {
    ...type.homeMeta,
    color: colors.inverseMuted,
    textAlign: "center",
    flexShrink: 1,
  },
  timerText: {
    color: colors.inverseText,
    fontVariant: ["tabular-nums"],
  },
  statusError: {
    color: colors.inverseError,
  },
  statusHint: {
    marginTop: spacing.xs,
  },
  meter: {
    marginTop: spacing.sm,
  },
  button: {
    width: recordButton.innerSize,
    height: recordButton.innerSize,
    marginVertical: spacing.xl,
  },
  buttonInner: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonDisabled: { opacity: DISABLED_OPACITY },
  // A text button under the hero, with the 44pt minimum target.
  discardTarget: {
    minHeight: MIN_TARGET,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    marginTop: -spacing.sm,
  },
  discardText: {
    ...type.button,
    color: colors.inverseMuted,
  },
  buttonFillClip: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  buttonFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.inverseText,
  },
  buttonFillRecording: {
    backgroundColor: colors.inverseRecording,
  },
  iconStack: {
    width: 56,
    height: 56,
  },
  iconLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  // ActionButton's inverseSecondary look (DESIGN_SPEC.md section 5 Buttons).
  textToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: 50,
    paddingHorizontal: spacing.xl,
    borderWidth: 1,
    borderColor: colors.inverseHairline,
    borderRadius: radii.activeTab,
  },
  textToggleText: {
    ...type.button,
    color: colors.inverseText,
  },
  bottomAction: {
    alignSelf: "center",
  },
  cardWrapper: {
    width: "100%",
    marginTop: spacing.xl,
  },

  // ── Text mode ───────────────────────────────────────────────────
  textModeContainer: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.base,
  },
  textModeBusy: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  textInput: {
    ...type.homeBody,
    flex: 1,
    color: colors.inverseText,
    backgroundColor: colors.inverseFill,
    borderRadius: radii.fieldMultiline,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.inverseHairline,
  },
  textModeActions: {
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
});
