import { useEffect, useMemo, useState, type ReactElement } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  Text,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { useCalendarToggle } from "../hooks/useCalendarToggle";
import { useHomeCompletion } from "../hooks/useHomeCompletion";
import { useNote } from "../hooks/useNote";
import { useNoteDetailMode } from "../hooks/useNoteDetailMode";
import { useNoteDetailSnackbar } from "../hooks/useNoteDetailSnackbar";
import { useRegenerateSummary } from "../hooks/useRegenerateSummary";
import { useNoteActionItems } from "../hooks/useNoteActionItems";
import { useNoteActions } from "../hooks/useNoteActions";
import { useDeleteNote } from "../hooks/useDeleteNote";
import { useSaveNote } from "../hooks/useSaveNote";
import { CompletedLink } from "../components/CompletedLink";
import { HomeEmptyState } from "../components/HomeEmptyState";
import { HomeSectionLabel } from "../components/HomeSectionLabel";
import { NoteDetailEdit } from "../components/NoteDetailEdit";
import { NoteDetailTranscriptEdit } from "../components/NoteDetailTranscriptEdit";
import { PressableScale } from "../components/PressableScale";
import { Snackbar } from "../components/Snackbar";
import { Tag } from "../components/Tag";
import { TaskRow } from "../components/TaskRow";
import { noteDetailTitle } from "../lib/noteDetailTitle";
import { noteTasks } from "../lib/noteTasks";
import { colors, floatingBar, spacing, type } from "../config/theme";

type Props = NativeStackScreenProps<RootStackParamList, "NoteDetail">;

const COPY_SNACKBAR_MS = 1800;

// DESIGN_SPEC.md section 5: every touch target is at least 44pt.
const ACTION_MIN_HEIGHT = 44;

export function NoteDetailScreen({ route, navigation }: Props) {
  const { note, setNote, status, reload } = useNote(route.params.id);
  const [showTranscript, setShowTranscript] = useState(false);
  const insets = useSafeAreaInsets();
  // Read on every platform (a hook can't be conditional); used only on Android.
  const headerHeight = useHeaderHeight();

  const timestamp = note?.timestamp;
  useEffect(() => {
    if (timestamp === undefined) return;
    navigation.setOptions({ title: noteDetailTitle(timestamp, new Date()) });
  }, [timestamp, navigation]);

  // `now` is taken with the tasks, so their date labels match the moment they
  // were built.
  const { tasks, now } = useMemo(
    () => ({ tasks: note ? noteTasks(note) : [], now: new Date() }),
    [note],
  );

  // Must be called before the early return so the hooks run unconditionally.
  const { regenerating, regenerate } = useRegenerateSummary(note, setNote);
  const handleToggleCalendar = useCalendarToggle(note, setNote);
  const { complete, reopen, remove, dismiss, star } = useNoteActionItems(note, setNote);
  // Home's completion and delete timelines, fed the way useAllTasks feeds Home.
  const {
    phaseOf,
    isCompleting,
    onToggle,
    onDelete,
    onStar,
    undo,
    snackbar: taskSnackbar,
    dismissSnackbar: dismissTaskSnackbar,
  } = useHomeCompletion({ complete, reopen, remove, dismiss, star });
  const {
    handleCopy,
    handleShare,
    handleSendToUser,
    snackbarVisible: copySnackbarVisible,
    snackbarMessage: copySnackbarMessage,
    dismissSnackbar: dismissCopySnackbar,
  } = useNoteActions(note);
  const { deleteNote } = useDeleteNote();
  const { saveNote } = useSaveNote(setNote);
  const completionRunning = tasks.some((task) => isCompleting(task.id));
  const {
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
  } = useNoteDetailMode({ note, completionRunning, saveNote, regenerate });

  const snackbarSource = useNoteDetailSnackbar({
    taskSnackbar,
    dismissTaskSnackbar,
    copyVisible: copySnackbarVisible,
    dismissCopySnackbar,
  });

  if (status !== "ready" || !note) {
    return (
      <View style={styles.screen}>
        <View style={styles.container}>
          {status === "notFound" ? (
            <HomeEmptyState title="Η σημείωση δεν βρέθηκε" hint="Μπορεί να έχει διαγραφεί." />
          ) : status === "error" ? (
            <HomeEmptyState
              title="Δεν φορτώθηκε η σημείωση"
              action={{ label: "Δοκίμασε ξανά", onPress: reload }}
            />
          ) : null}
        </View>
      </View>
    );
  }

  const handleDelete = () => {
    Alert.alert("Διαγραφή σημείωσης;", undefined, [
      { text: "Άκυρο", style: "cancel" },
      {
        text: "Διαγραφή",
        style: "destructive",
        onPress: async () => {
          await deleteNote(note.id, { onDeleted: () => navigation.goBack() });
        },
      },
    ]);
  };

  // automaticallyAdjustKeyboardInsets is iOS-only, and an edge-to-edge Android
  // window doesn't resize for the keyboard. Android alone gets the avoiding
  // view; iOS keeps the bare ScrollView.
  const avoidKeyboardOnAndroid = (scroll: ReactElement) =>
    Platform.OS === "android" ? (
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior="padding"
        keyboardVerticalOffset={headerHeight}
      >
        {scroll}
      </KeyboardAvoidingView>
    ) : (
      scroll
    );

  return (
    <View style={styles.screen}>
      {avoidKeyboardOnAndroid(
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {/* ── VIEW ─────────────────────────────────────────────────── */}
          {/* DESIGN_SPEC.md Note detail: summary, Εργασίες, Άτομα, Θέματα,
          Απομαγνητοφώνηση, actions. */}
          {mode === "view" && (
            <>
              {note.summary ? <Text style={styles.summary}>{note.summary}</Text> : null}

              {tasks.length > 0 && (
                <>
                  <HomeSectionLabel title="Εργασίες" tone="default" />
                  {tasks.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      now={now}
                      phase={phaseOf(task.id)}
                      onToggle={onToggle}
                      onDelete={onDelete}
                      onStar={onStar}
                      calendar={
                        task.dueDate
                          ? {
                              inCalendar: task.calendarEventId !== null,
                              onToggle: () => handleToggleCalendar(task.id, task.calendarEventId),
                            }
                          : undefined
                      }
                    />
                  ))}
                </>
              )}

              {note.people.length > 0 && (
                <>
                  <HomeSectionLabel title="Άτομα" tone="default" />
                  <View style={styles.chips}>
                    {note.people.map((p, i) => (
                      <Tag key={`pe-${i}`} label={p} variant="person" />
                    ))}
                  </View>
                </>
              )}

              {note.topics.length > 0 && (
                <>
                  <HomeSectionLabel title="Θέματα" tone="default" />
                  <View style={styles.chips}>
                    {note.topics.map((t, i) => (
                      <Tag key={`to-${i}`} label={t} variant="topic" />
                    ))}
                  </View>
                </>
              )}

              {note.transcript ? (
                <>
                  <CompletedLink
                    label="Απομαγνητοφώνηση"
                    expanded={showTranscript}
                    onPress={() => setShowTranscript((shown) => !shown)}
                  />
                  {showTranscript ? <Text style={styles.transcript}>{note.transcript}</Text> : null}
                </>
              ) : null}

              <View style={styles.actions}>
                <ActionRow label="Αντιγραφή" onPress={handleCopy} />
                <ActionRow label="Κοινοποίηση" onPress={handleShare} />
                <ActionRow label="Αποστολή σε…" onPress={handleSendToUser} />
                <ActionRow
                  testID="note-detail-edit"
                  label="Επεξεργασία"
                  disabled={completionRunning}
                  onPress={enterEdit}
                />
                <ActionRow
                  testID="note-detail-transcript"
                  label="Επεξεργασία κειμένου"
                  disabled={completionRunning}
                  onPress={enterTranscript}
                />
                <ActionRow
                  testID="note-detail-delete"
                  label="Διαγραφή"
                  destructive
                  onPress={handleDelete}
                />
              </View>
            </>
          )}

          {mode === "edit" && draft && (
            <NoteDetailEdit
              draft={draft}
              onChange={updateDraft}
              onSave={saveEdit}
              onCancel={cancelEdit}
            />
          )}

          {mode === "transcript" && (
            <NoteDetailTranscriptEdit
              value={transcriptDraft}
              onChangeText={setTranscriptDraft}
              regenerating={regenerating}
              onRegenerate={confirmRegenerate}
              onCancel={cancelTranscript}
            />
          )}
        </ScrollView>,
      )}
      <View
        testID="note-detail-snackbar"
        pointerEvents="box-none"
        style={[styles.snackbarFloat, { bottom: insets.bottom + spacing.base }]}
      >
        {snackbarSource === "task" ? (
          <Snackbar
            visible={taskSnackbar.visible}
            message={taskSnackbar.message}
            actionLabel={taskSnackbar.actionLabel}
            onAction={undo}
            onDismiss={dismissTaskSnackbar}
            restartKey={`task-${taskSnackbar.key}`}
          />
        ) : (
          <Snackbar
            visible={copySnackbarVisible}
            message={copySnackbarMessage}
            durationMs={COPY_SNACKBAR_MS}
            onDismiss={dismissCopySnackbar}
            restartKey="copy"
          />
        )}
      </View>
    </View>
  );
}

// One full-width hairline action row. Local to this screen — same convention
// as TagFilterSheet's FilterRow.
function ActionRow({
  label,
  onPress,
  destructive = false,
  disabled = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={disabled ? { disabled: true } : undefined}
      onPress={onPress}
      style={styles.actionRow}
      contentStyle={styles.actionContent}
    >
      <Text style={destructive ? styles.actionDestructive : styles.actionLabel}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  keyboardAvoid: { flex: 1 },
  container: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.base,
    paddingBottom: spacing.listBottomInset,
  },
  // Bottom slot, as on Home: NoteDetail has no floating bar to clear, so it
  // sits 16 above the safe-area inset.
  snackbarFloat: {
    position: "absolute",
    left: floatingBar.sideMargin,
    right: floatingBar.sideMargin,
  },
  summary: {
    ...type.homeBody,
    color: colors.text,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  transcript: {
    ...type.homeBody,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  // The hairlines stay on the unscaled hit areas, as in TaskRow.
  actions: {
    marginTop: spacing.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  actionRow: {
    minHeight: ACTION_MIN_HEIGHT,
    justifyContent: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  actionContent: {
    paddingVertical: spacing.md,
  },
  actionLabel: {
    ...type.homeBody,
    color: colors.text,
  },
  actionDestructive: {
    ...type.button,
    color: colors.overdue,
  },
});
