import { useEffect, useMemo, useState, type ReactElement } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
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
import { HomeEmptyState } from "../components/HomeEmptyState";
import { NoteDetailEdit } from "../components/NoteDetailEdit";
import { NoteDetailView } from "../components/NoteDetailView";
import { NoteDetailTranscriptEdit } from "../components/NoteDetailTranscriptEdit";
import { Snackbar } from "../components/Snackbar";
import { noteDetailTitle } from "../lib/noteDetailTitle";
import { noteTasks } from "../lib/noteTasks";
import { colors, floatingBar, spacing } from "../config/theme";

type Props = NativeStackScreenProps<RootStackParamList, "NoteDetail">;

const COPY_SNACKBAR_MS = 1800;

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
    isDeleting,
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
  const taskBusy = tasks.some((task) => isCompleting(task.id) || isDeleting(task.id));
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
  } = useNoteDetailMode({
    noteId: route.params.id,
    note,
    taskBusy,
    dropUndo: dismissTaskSnackbar,
    saveNote,
    regenerate,
  });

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
          {mode === "view" && (
            <NoteDetailView
              note={note}
              tasks={tasks}
              now={now}
              phaseOf={phaseOf}
              onTaskToggle={onToggle}
              onTaskDelete={onDelete}
              onTaskStar={onStar}
              onTaskCalendarToggle={handleToggleCalendar}
              transcriptShown={showTranscript}
              onTranscriptToggle={() => setShowTranscript((shown) => !shown)}
              editDisabled={taskBusy}
              onCopy={handleCopy}
              onShare={handleShare}
              onSendToUser={handleSendToUser}
              onEdit={enterEdit}
              onEditTranscript={enterTranscript}
              onDelete={handleDelete}
            />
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
});
