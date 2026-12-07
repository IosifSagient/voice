import { StyleSheet, Text, View } from "react-native";
import { CompletedLink } from "./CompletedLink";
import { HomeSectionLabel } from "./HomeSectionLabel";
import { PressableScale } from "./PressableScale";
import { Tag } from "./Tag";
import { TaskRow } from "./TaskRow";
import type { Note } from "../types/note";
import type { TaskPhase, TaskWithContext } from "../types/tasks";
import { colors, spacing, type } from "../config/theme";

// DESIGN_SPEC.md section 5: every touch target is at least 44pt.
const ACTION_MIN_HEIGHT = 44;

type Props = {
  note: Note;
  tasks: TaskWithContext[];
  // Taken with the tasks, so their date labels match the moment they were built.
  now: Date;
  phaseOf: (id: string) => TaskPhase;
  onTaskToggle: (task: TaskWithContext) => void;
  onTaskDelete: (task: TaskWithContext) => void;
  onTaskStar: (task: TaskWithContext) => void;
  onTaskCalendarToggle: (taskId: string, calendarEventId: string | null) => void;
  // Held by the screen, so an expanded transcript stays expanded after a trip
  // to edit mode, which unmounts this view.
  transcriptShown: boolean;
  onTranscriptToggle: () => void;
  // True while a task is mid-completion: both edits would save it back as open.
  editDisabled: boolean;
  onCopy: () => void;
  onShare: () => void;
  onSendToUser: () => void;
  onEdit: () => void;
  onEditTranscript: () => void;
  onDelete: () => void;
};

// NoteDetail's view mode (DESIGN_SPEC.md Note detail): summary, Εργασίες,
// Άτομα, Θέματα, Απομαγνητοφώνηση, actions.
export function NoteDetailView({
  note,
  tasks,
  now,
  phaseOf,
  onTaskToggle,
  onTaskDelete,
  onTaskStar,
  onTaskCalendarToggle,
  transcriptShown,
  onTranscriptToggle,
  editDisabled,
  onCopy,
  onShare,
  onSendToUser,
  onEdit,
  onEditTranscript,
  onDelete,
}: Props) {
  return (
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
              onToggle={onTaskToggle}
              onDelete={onTaskDelete}
              onStar={onTaskStar}
              calendar={
                task.dueDate
                  ? {
                      inCalendar: task.calendarEventId !== null,
                      onToggle: () => onTaskCalendarToggle(task.id, task.calendarEventId),
                    }
                  : undefined
              }
            />
          ))}
        </>
      )}

      <TagSection title="Άτομα" labels={note.people} variant="person" />
      <TagSection title="Θέματα" labels={note.topics} variant="topic" />

      {note.transcript ? (
        <>
          <CompletedLink
            label="Απομαγνητοφώνηση"
            expanded={transcriptShown}
            onPress={onTranscriptToggle}
          />
          {transcriptShown ? <Text style={styles.transcript}>{note.transcript}</Text> : null}
        </>
      ) : null}

      <View style={styles.actions}>
        <ActionRow label="Αντιγραφή" onPress={onCopy} />
        <ActionRow label="Κοινοποίηση" onPress={onShare} />
        <ActionRow label="Αποστολή σε…" onPress={onSendToUser} />
        <ActionRow
          testID="note-detail-edit"
          label="Επεξεργασία"
          disabled={editDisabled}
          onPress={onEdit}
        />
        <ActionRow
          testID="note-detail-transcript"
          label="Επεξεργασία κειμένου"
          disabled={editDisabled}
          onPress={onEditTranscript}
        />
        <ActionRow testID="note-detail-delete" label="Διαγραφή" destructive onPress={onDelete} />
      </View>
    </>
  );
}

// A labelled row of tags, or nothing when there are none. The index keys match
// what the screen used, so React keeps the same elements.
function TagSection({
  title,
  labels,
  variant,
}: {
  title: string;
  labels: string[];
  variant: "person" | "topic";
}) {
  if (labels.length === 0) return null;
  const keyPrefix = variant === "person" ? "pe" : "to";
  return (
    <>
      <HomeSectionLabel title={title} tone="default" />
      <View style={styles.chips}>
        {labels.map((label, i) => (
          <Tag key={`${keyPrefix}-${i}`} label={label} variant={variant} />
        ))}
      </View>
    </>
  );
}

// One full-width hairline action row. Private to this view, its only user; same
// convention as TagFilterSheet's FilterRow.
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
