import { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  ScrollView,
  ActivityIndicator,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSpring,
} from "react-native-reanimated";
import { useHeaderHeight } from "@react-navigation/elements";
import { useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { useRecorder } from "../hooks/useRecorder";
import { usePipelineRun } from "../hooks/usePipelineRun";
import { useCalendarToggle } from "../hooks/useCalendarToggle";
import { NoteCard } from "../components/NoteCard";
import { ActionButton } from "../components/ActionButton";
import { PulseRings, RotatingRing } from "../components/PulseRings";
import { colors, spacing, type, radii, recordButton } from "../config/theme";
import { duration, spring, recordButtonRadius } from "../config/motion";

// Icon crossfade (ANIMATION_SPEC.md RECORD > Record Button Press / Stop
// Recording): mic<->stop, 200ms. Stays inline with the button — tightly
// coupled to isRecording, same reasoning as the morph below.
function RecordIcon({ isRecording }: { isRecording: boolean }) {
  const micOpacity = useSharedValue(isRecording ? 0 : 1);
  const stopOpacity = useSharedValue(isRecording ? 1 : 0);

  useEffect(() => {
    micOpacity.value = withTiming(isRecording ? 0 : 1, { duration: duration.base });
    stopOpacity.value = withTiming(isRecording ? 1 : 0, { duration: duration.base });
  }, [isRecording, micOpacity, stopOpacity]);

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
// 0->1, translateY -8->0, 200ms — fires once per mount, same manual-shared-
// value technique ChatScreen's MessageBubble uses (not Reanimated's `entering`
// presets) so the -8px offset matches the spec exactly.
function RecordingTimerText({ elapsed }: { elapsed: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(1, { duration: duration.base, easing: Easing.out(Easing.ease) });
  }, [progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * -8 }],
  }));

  return (
    <Animated.View style={[styles.recordingRow, style]}>
      <View style={styles.recordingDot} />
      <Text style={styles.timerText}>Εγγραφή… {elapsed}s</Text>
    </Animated.View>
  );
}

type Props = NativeStackScreenProps<RootStackParamList, "Record">;

export function RecordScreen({ navigation }: Props) {
  const {
    isRecording,
    elapsed,
    uri: recordingUri,
    permissionGranted,
    canAskAgain,
    start,
    stop,
    requestPermission,
  } = useRecorder();
  const { phase, note, error, canRetry, setNote, runFromUri, runFromText, retry, reset } =
    usePipelineRun();
  const [showTextEntry, setShowTextEntry] = useState(false);
  const [textEntry, setTextEntry] = useState("");
  const [startError, setStartError] = useState<string | null>(null);
  const headerHeight = useHeaderHeight();
  const isFocused = useIsFocused();
  const handleToggleCalendar = useCalendarToggle(note, setNote);

  // Button morph (ANIMATION_SPEC.md RECORD > Record Button Press / Stop
  // Recording): borderRadius spring between idle (full circle) and
  // recording (rounded square). Stays inline — tightly coupled to
  // isRecording, shared by both the button's wrapper and its fill-clip mask
  // below so the two never animate out of sync.
  const morphRadius = useSharedValue(
    isRecording ? recordButtonRadius.recording : recordButtonRadius.idle
  );

  useEffect(() => {
    morphRadius.value = withSpring(
      isRecording ? recordButtonRadius.recording : recordButtonRadius.idle,
      spring.recordMorph
    );
  }, [isRecording, morphRadius]);

  const morphStyle = useAnimatedStyle(() => ({
    borderRadius: morphRadius.value,
  }));

  const handleStart = async () => {
    if (busy) return;
    reset();
    setShowTextEntry(false);
    setTextEntry("");
    setStartError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await start();
    } catch (err: any) {
      console.error("[RecordScreen:handleStart] failed to start recording", err);
      setStartError("Δεν ήταν δυνατή η έναρξη της ηχογράφησης.");
    }
  };

  const handleStop = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await stop();
    if (!recordingUri) return;
    await runFromUri(recordingUri);
  };

  const handleTextBuild = async () => {
    const trimmed = textEntry.trim();
    if (!trimmed) return;
    await runFromText(trimmed);
    setShowTextEntry(false);
    setTextEntry("");
  };

  const busy = phase === "transcribing" || phase === "extracting";
  const startDisabled = !isRecording && !permissionGranted;

  return (
    <View testID="record-ground" style={styles.root}>
      {/* Only while focused: a screen pushed on top (NoteDetail) keeps its
          own status bar, since unmounting this restores the default. */}
      {isFocused && <StatusBar style="light" />}
      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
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
            {/* Centered mic cluster — status label + hero button own the
                vertically-centered space; centerRegion's flex:1 is what makes
                that centering real (see bottomRegion below for the other half
                of the split). alignItems/justifyContent live on this wrapper,
                never on buttonStage — buttonStage's fixed 176x176 is
                load-bearing for the rings' absolute top:50%/left:50%
                anchoring inside it. */}
            <View style={styles.centerRegion}>
              {/* Status line */}
              <View style={styles.statusBox}>
                {isRecording ? (
                  <RecordingTimerText elapsed={elapsed} />
                ) : busy ? (
                  <>
                    <ActivityIndicator size="small" color={colors.inverseText} style={styles.spinner} />
                    <Text style={styles.statusText}>
                      {phase === "transcribing" ? "Απομαγνητοφώνηση…" : "Δόμηση σημείωσης…"}
                    </Text>
                  </>
                ) : !permissionGranted ? (
                  <Text style={styles.statusText}>Δεν επιτρέπεται η πρόσβαση στο μικρόφωνο</Text>
                ) : (
                  <Text style={styles.statusText}>
                    {phase === "done"
                      ? "Έτοιμο"
                      : phase === "error"
                        ? "Σφάλμα"
                        : phase === "empty"
                          ? "Δεν καταγράφηκε ομιλία"
                          : "Πάτησε για ηχογράφηση"}
                  </Text>
                )}
              </View>

              {/* Hero record button */}
              <View style={styles.buttonStage}>
                {/* Render order is the stacking order: the ring layer, then
                    the button — both share buttonStage as their positioning
                    parent so top:50%/left:50% anchors to the button's actual
                    center, not the screen's. */}
                <View style={styles.ringLayer} pointerEvents="none">
                  {isRecording ? <RotatingRing /> : <PulseRings />}
                </View>
                <Animated.View style={[styles.buttonMorph, morphStyle]}>
                  <Pressable
                    onPress={isRecording ? handleStop : handleStart}
                    disabled={busy || startDisabled}
                    accessibilityRole="button"
                    accessibilityLabel={isRecording ? "Διακοπή ηχογράφησης" : "Έναρξη ηχογράφησης"}
                    style={({ pressed }) => [
                      styles.buttonInner,
                      pressed && styles.buttonPressed,
                      (busy || startDisabled) && styles.buttonDisabled,
                    ]}
                  >
                    <Animated.View style={[styles.buttonFillClip, morphStyle]}>
                      <View
                        testID="record-button-fill"
                        style={[styles.buttonFill, isRecording && styles.buttonFillRecording]}
                      />
                    </Animated.View>
                    <RecordIcon isRecording={isRecording} />
                  </Pressable>
                </Animated.View>
              </View>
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
              {!isRecording && !busy && phase !== "done" && (
                <Pressable
                  onPress={() => setShowTextEntry(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Γράψε σημείωση με πληκτρολόγιο"
                  hitSlop={{ top: spacing.xs, bottom: spacing.xs }}
                  style={({ pressed }) => [styles.textToggle, pressed && styles.buttonPressed]}
                >
                  <Ionicons name="pencil-outline" size={16} color={colors.inverseText} />
                  <Text style={styles.textToggleText}>Γράψε σημείωση</Text>
                </Pressable>
              )}

              {!isRecording && !busy && !permissionGranted && (
                <View style={styles.permissionBox}>
                  <Text style={styles.permissionHint}>
                    {canAskAgain
                      ? "Χρειάζεται πρόσβαση στο μικρόφωνο για να ηχογραφήσεις σημειώσεις."
                      : "Η πρόσβαση στο μικρόφωνο έχει απορριφθεί. Ενεργοποίησέ την από τις Ρυθμίσεις."}
                  </Text>
                  <ActionButton
                    testID="record-permission-action"
                    variant="inverseSecondary"
                    label={canAskAgain ? "Παραχώρηση πρόσβασης" : "Άνοιγμα Ρυθμίσεων"}
                    onPress={canAskAgain ? requestPermission : () => Linking.openSettings()}
                  />
                </View>
              )}

              {phase === "empty" && (
                <Text style={styles.emptyText}>Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.</Text>
              )}

              {startError && <Text style={styles.errorText}>{startError}</Text>}

              {error && (
                <>
                  <Text style={styles.errorText}>{error}</Text>
                  {canRetry && (
                    <ActionButton
                      testID="record-retry"
                      variant="inverseSecondary"
                      label="Δοκιμάστε ξανά"
                      onPress={retry}
                      style={styles.retryBtn}
                    />
                  )}
                </>
              )}
            </View>

            {phase === "done" && note && (
              <Pressable
                testID="record-note-card"
                onPress={() => navigation.navigate("NoteDetail", { id: note.id })}
                style={({ pressed }) => [styles.cardWrapper, pressed && styles.buttonPressed]}
              >
                <NoteCard note={note} onToggleCalendar={handleToggleCalendar} />
              </Pressable>
            )}
          </ScrollView>
        )}

        {/* ── TEXT MODE ───────────────────────────────────────────── */}
        {showTextEntry && (
          <View style={styles.textModeContainer}>
            {busy ? (
              <View style={styles.textModeBusy}>
                <ActivityIndicator size="small" color={colors.inverseText} />
                <Text style={styles.statusText}>Δόμηση σημείωσης…</Text>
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
                    onPress={() => { setShowTextEntry(false); setTextEntry(""); }}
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
    alignItems: "center",
    justifyContent: "center",
  },
  bottomRegion: {
    alignItems: "center",
    alignSelf: "stretch",
  },
  statusBox: {
    flexDirection: "row",
    alignItems: "center",
    height: 22,
    marginBottom: spacing.xl,
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: radii.full,
    backgroundColor: colors.inverseError,
    marginRight: spacing.sm,
  },
  spinner: { marginRight: spacing.sm },
  statusText: {
    ...type.homeMeta,
    color: colors.inverseMuted,
  },
  timerText: {
    ...type.homeMeta,
    color: colors.inverseText,
  },
  buttonStage: {
    width: recordButton.outerSize,
    height: recordButton.outerSize,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: spacing.lg,
  },
  ringLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  // borderRadius is animated (morphStyle), so the wrapper carries no static
  // radius of its own.
  buttonMorph: {
    width: recordButton.innerSize,
    height: recordButton.innerSize,
  },
  buttonInner: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPressed: { opacity: 0.72 },
  buttonDisabled: { opacity: 0.4 },
  buttonFillClip: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  buttonFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.inverseText,
  },
  buttonFillRecording: {
    backgroundColor: colors.inverseError,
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
  recordingRow: {
    flexDirection: "row",
    alignItems: "center",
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
  errorText: {
    ...type.homeMeta,
    color: colors.inverseError,
    marginTop: spacing.xl,
    textAlign: "center",
    paddingHorizontal: spacing.xl,
  },
  emptyText: {
    ...type.homeMeta,
    color: colors.inverseMuted,
    marginTop: spacing.xl,
    textAlign: "center",
    paddingHorizontal: spacing.xl,
  },
  retryBtn: {
    marginTop: spacing.md,
  },
  permissionBox: {
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  permissionHint: {
    ...type.homeMeta,
    color: colors.inverseMuted,
    textAlign: "center",
    paddingHorizontal: spacing.xl,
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
