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
import { notesRepository } from "../services/notesRepository";
import { applyReminderDiff } from "../hooks/reminderDiff";
import { useCalendarToggle } from "../hooks/useCalendarToggle";
import { useHomeCompletion } from "../hooks/useHomeCompletion";
import { useNote } from "../hooks/useNote";
import { useRegenerateSummary } from "../hooks/useRegenerateSummary";
import { useNoteActionItems } from "../hooks/useNoteActionItems";
import { useNoteActions } from "../hooks/useNoteActions";
import { useDeleteNote } from "../hooks/useDeleteNote";
import { ActionButton } from "../components/ActionButton";
import { CompletedLink } from "../components/CompletedLink";
import { HomeEmptyState } from "../components/HomeEmptyState";
import { HomeSectionLabel } from "../components/HomeSectionLabel";
import { NoteEditForm } from "../components/NoteEditForm";
import { PressableScale } from "../components/PressableScale";
import { Snackbar } from "../components/Snackbar";
import { Tag } from "../components/Tag";
import { TaskRow } from "../components/TaskRow";
import { TextField } from "../components/TextField";
import { noteDetailTitle } from "../lib/noteDetailTitle";
import { noteTasks } from "../lib/noteTasks";
import type { Note, ActionItem } from "../types/note";
import { copyNote } from "../types/note";
import { colors, floatingBar, spacing, type } from "../config/theme";

type Props = NativeStackScreenProps<RootStackParamList, "NoteDetail">;
type Mode = "view" | "edit" | "transcript";
// Which message the one bottom snackbar is showing: the newest wins.
type SnackbarSource = "task" | "copy";

const COPY_SNACKBAR_MS = 1800;

// DESIGN_SPEC.md section 5: every touch target is at least 44pt.
const ACTION_MIN_HEIGHT = 44;
const TRANSCRIPT_MIN_HEIGHT = 220;

export function NoteDetailScreen({ route, navigation }: Props) {
  const { note, setNote, status, reload } = useNote(route.params.id);
  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState<Note | null>(null);
  const [transcriptDraft, setTranscriptDraft] = useState("");
  const [showTranscript, setShowTranscript] = useState(false);
  const [snackbarSource, setSnackbarSource] = useState<SnackbarSource>("task");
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

  // One snackbar, so a new message replaces the one showing. Replacing an undo
  // also drops its target, so a stale Αναίρεση can't fire later.
  useEffect(() => {
    if (!taskSnackbar.visible) return;
    setSnackbarSource("task");
    dismissCopySnackbar();
    // Keyed on the snackbar's restart key: each new task message, once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskSnackbar.key]);

  useEffect(() => {
    if (!copySnackbarVisible) return;
    setSnackbarSource("copy");
    dismissTaskSnackbar();
  }, [copySnackbarVisible, dismissTaskSnackbar]);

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

  // A row mid-completion is already done in the database but still in the
  // note, so an edit opened now would save it back as open.
  const completionRunning = tasks.some((task) => isCompleting(task.id));

  const enterEdit = () => {
    if (completionRunning) return;
    setDraft(copyNote(note));
    setMode("edit");
  };

  const saveEdit = async () => {
    if (!draft) return;
    const diff = await notesRepository.save(draft);
    await applyReminderDiff(diff, draft.id);
    setNote(draft);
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

  const enterTranscript = () => {
    if (completionRunning) return;
    setTranscriptDraft(note.transcript);
    setMode("transcript");
  };

  const cancelTranscript = () => {
    setTranscriptDraft("");
    setMode("view");
  };

  const handleRegenerate = () => {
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
              // Alert already shown by useRegenerateSummary
            }
          },
        },
      ],
    );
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

          {/* ── EDIT ─────────────────────────────────────────────────── */}
          {/* DESIGN_SPEC.md Note detail, edit mode: no card; buttons stacked so the
          labels fit at the largest Dynamic Type. */}
          {mode === "edit" && draft && (
            <>
              <NoteEditForm
                draft={draft}
                onSummaryChange={(s) => updateDraft((d) => ({ ...d, summary: s }))}
                onActionItemChange={(i, item: ActionItem) =>
                  updateDraft((d) => {
                    const items = [...d.action_items];
                    items[i] = item;
                    return { ...d, action_items: items };
                  })
                }
                onActionItemDelete={(i) =>
                  updateDraft((d) => ({
                    ...d,
                    action_items: d.action_items.filter((_, idx) => idx !== i),
                  }))
                }
                onActionItemAdd={() =>
                  updateDraft((d) => ({
                    ...d,
                    action_items: [...d.action_items, { text: "", due_date: null }],
                  }))
                }
                onPersonRemove={(i) =>
                  updateDraft((d) => ({
                    ...d,
                    people: d.people.filter((_, idx) => idx !== i),
                  }))
                }
                onPersonAdd={(p) => updateDraft((d) => ({ ...d, people: [...d.people, p] }))}
                onTopicRemove={(i) =>
                  updateDraft((d) => ({
                    ...d,
                    topics: d.topics.filter((_, idx) => idx !== i),
                  }))
                }
                onTopicAdd={(t) => updateDraft((d) => ({ ...d, topics: [...d.topics, t] }))}
              />
              <View style={styles.editActions}>
                <ActionButton
                  testID="note-detail-save"
                  label="Αποθήκευση"
                  variant="primary"
                  onPress={saveEdit}
                />
                <ActionButton label="Άκυρο" variant="secondary" onPress={cancelEdit} />
              </View>
            </>
          )}

          {/* ── TRANSCRIPT RE-GENERATE ───────────────────────────────── */}
          {/* DESIGN_SPEC.md Note detail, transcript-edit mode. Άκυρο is disabled
          while regenerating, since it can't stop the save already running. */}
          {mode === "transcript" && (
            <>
              <HomeSectionLabel title="Επεξεργασία απομαγνητοφώνησης" tone="default" />
              <TextField
                testID="note-detail-transcript-input"
                accessibilityLabel="Απομαγνητοφώνηση"
                value={transcriptDraft}
                onChangeText={setTranscriptDraft}
                multiline
                minHeight={TRANSCRIPT_MIN_HEIGHT}
                placeholder="Κείμενο απομαγνητοφώνησης…"
                style={styles.transcriptField}
              />
              <Text style={styles.transcriptWarning}>
                Θα ενημερωθούν μόνο η περίληψη και οι ετικέτες. Οι εργασίες παραμένουν όπως είναι.
              </Text>
              <View style={styles.editActions}>
                <ActionButton
                  testID="note-detail-regenerate"
                  label="Ενημέρωση περίληψης"
                  variant="primary"
                  loading={regenerating}
                  onPress={handleRegenerate}
                />
                <ActionButton
                  label="Άκυρο"
                  variant="secondary"
                  disabled={regenerating}
                  onPress={cancelTranscript}
                />
              </View>
            </>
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
  editActions: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  transcriptField: {
    marginTop: spacing.xs,
  },
  transcriptWarning: {
    ...type.homeMeta,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
});
