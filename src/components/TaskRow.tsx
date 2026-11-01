import { memo } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import type { AccessibilityActionEvent } from "react-native";
import { PressableScale } from "./PressableScale";
import { TaskCheckbox } from "./TaskCheckbox";
import { colors, spacing, taskCheckbox, type } from "../config/theme";
import { toLocalDateString } from "../lib/localDate";
import { formatTaskMeta, formatTaskMetaParts } from "../lib/taskMeta";
import type { TaskWithContext } from "../types/tasks";

type Props = {
  task: TaskWithContext;
  now: Date;
  onOpen: (task: TaskWithContext) => void;
  onToggle: (task: TaskWithContext) => void;
  onDelete: (task: TaskWithContext) => void;
};

const SEPARATOR = " · ";
const TODAY_DOT_SIZE = 6;
const VERTICAL_PADDING = spacing.md;
const TITLE_LINE_HEIGHT = type.task.lineHeight;
// The 44pt target overhangs the 22pt circle, so these keep the circle on the
// gutter and on the title's first line, with a 12 gap to the text.
const TARGET_OVERHANG = (taskCheckbox.hitTarget - taskCheckbox.size) / 2;

// DESIGN_SPEC.md section 5. The checkbox and content are siblings: an accessible
// parent would hide the checkbox from VoiceOver.
export const TaskRow = memo(function TaskRow({ task, now, onOpen, onToggle, onDelete }: Props) {
  const done = task.status === "done";
  const today = toLocalDateString(now);
  const overdue = !done && task.dueDate !== null && task.dueDate < today;
  const dueToday = !done && task.dueDate === today;
  const { date, rest } = formatTaskMetaParts(task, now);
  const meta = formatTaskMeta(task, now);

  const confirmDelete = () => {
    Alert.alert("Διαγραφή εργασίας;", undefined, [
      { text: "Άκυρο", style: "cancel" },
      { text: "Διαγραφή", style: "destructive", onPress: () => onDelete(task) },
    ]);
  };

  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === "delete") confirmDelete();
  };

  return (
    <View style={styles.row}>
      <View style={styles.checkbox}>
        <TaskCheckbox
          checked={done}
          tone={overdue ? "overdue" : "default"}
          label={done ? task.text : `Ολοκλήρωση: ${task.text}`}
          onPress={() => onToggle(task)}
        />
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={meta ? `${task.text}, ${meta}` : task.text}
        accessibilityActions={[{ name: "delete", label: "Διαγραφή" }]}
        onAccessibilityAction={handleAccessibilityAction}
        onPress={() => onOpen(task)}
        onLongPress={confirmDelete}
        style={styles.content}
        contentStyle={styles.text}
      >
        <Text style={[styles.title, done && styles.titleDone]} numberOfLines={2}>
          {task.text}
        </Text>
        {meta ? (
          <View style={styles.metaRow}>
            {dueToday ? <View testID="task-today-dot" style={styles.todayDot} /> : null}
            <Text style={[styles.meta, done && styles.metaDone]} numberOfLines={1}>
              {date ? (
                <Text testID="task-meta-date" style={overdue && styles.metaOverdue}>
                  {date}
                </Text>
              ) : null}
              {date && rest ? SEPARATOR : null}
              {rest}
            </Text>
          </View>
        ) : null}
      </PressableScale>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  checkbox: {
    marginLeft: -TARGET_OVERHANG,
    marginTop: VERTICAL_PADDING + (TITLE_LINE_HEIGHT - taskCheckbox.hitTarget) / 2,
  },
  content: {
    flex: 1,
    marginLeft: spacing.md - TARGET_OVERHANG,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  text: {
    paddingVertical: VERTICAL_PADDING,
  },
  title: {
    ...type.task,
    color: colors.text,
  },
  titleDone: {
    color: colors.faint,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  todayDot: {
    width: TODAY_DOT_SIZE,
    height: TODAY_DOT_SIZE,
    borderRadius: TODAY_DOT_SIZE / 2,
    backgroundColor: colors.today,
    marginRight: spacing.xs,
  },
  meta: {
    ...type.homeMeta,
    color: colors.textMuted,
    flexShrink: 1,
  },
  metaDone: {
    color: colors.faint,
  },
  metaOverdue: {
    color: colors.overdue,
  },
});
