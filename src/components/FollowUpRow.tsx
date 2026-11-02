import { View, Text, Pressable, Alert, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ActionItem } from "../types/note";
import type { TaskWithContext } from "../types/tasks";
import { colors, spacing, type, radii } from "../config/theme";
import { toLocalDateString } from "../lib/localDate";
import { formatTaskMetaParts } from "../lib/taskMeta";

type Props = {
  item: ActionItem;
  // The item as Home sees it, for TaskRow's date labels. Absent when the item
  // has no id yet, and then the row shows no meta line.
  task?: TaskWithContext;
  now: Date;
  onToggleCalendar?: () => void;
  onComplete?: () => void;
  onDelete?: () => void;
};

const SEPARATOR = " · ";
const TODAY_DOT_SIZE = 6;
// DESIGN_SPEC.md section 5 chip, as NoteDetail's TaskRow draws it.
const CHIP_HEIGHT = 32;
const CHIP_ICON_SIZE = 14;
const CHROME_MAX_FONT_SCALE = 1.3;

// TaskRow's text and meta look, without its checkbox (DESIGN_SPEC.md section 6,
// Record). The calendar chip matches NoteDetail's.
export function FollowUpRow({ item, task, now, onToggleCalendar, onComplete, onDelete }: Props) {
  const hasCalendar = !!item.calendar_event_id;
  const meta = task ? formatTaskMetaParts(task, now) : null;
  const open = task?.status !== "done";
  const today = toLocalDateString(now);
  const overdue = open && !!task?.dueDate && task.dueDate < today;
  const dueToday = open && task?.dueDate === today;

  const handleLongPress = () => {
    Alert.alert("Διαγραφή ενέργειας;", undefined, [
      { text: "Άκυρο", style: "cancel" },
      { text: "Διαγραφή", style: "destructive", onPress: onDelete },
    ]);
  };

  return (
    <Pressable
      style={styles.row}
      onLongPress={onDelete ? handleLongPress : undefined}
    >
      {onComplete ? (
        <Pressable
          style={styles.checkbox}
          onPress={onComplete}
          hitSlop={8}
        />
      ) : null}
      <View style={styles.textCol}>
        <Text style={styles.action}>{item.text}</Text>
        {meta && (meta.date || meta.rest) ? (
          <View style={styles.metaRow}>
            {dueToday ? <View testID="followup-today-dot" style={styles.todayDot} /> : null}
            <Text style={styles.meta}>
              {meta.date ? (
                <Text testID="followup-date" style={overdue && styles.metaOverdue}>
                  {meta.date}
                </Text>
              ) : null}
              {meta.date && meta.rest ? SEPARATOR : null}
              {meta.rest}
            </Text>
          </View>
        ) : null}
        {item.due_date && item.id && onToggleCalendar ? (
          <Pressable
            testID="followup-calendar"
            onPress={onToggleCalendar}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
          >
            <Ionicons
              name={hasCalendar ? "calendar" : "calendar-outline"}
              size={CHIP_ICON_SIZE}
              color={colors.textSecondary}
            />
            <Text style={styles.chipText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
              {hasCalendar ? "Στο ημερολόγιο" : "Προσθήκη στο ημερολόγιο"}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radii.full,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: "transparent",
    marginRight: spacing.md,
    marginTop: 1,
    flexShrink: 0,
  },
  textCol: {
    flex: 1,
  },
  action: {
    ...type.task,
    color: colors.text,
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
  metaOverdue: {
    color: colors.overdue,
  },
  // Hugs its text at the text edge, and may grow to the full width and wrap.
  chip: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: CHIP_HEIGHT,
    paddingVertical: (CHIP_HEIGHT - type.chip.lineHeight) / 2,
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
    borderRadius: radii.chip,
    backgroundColor: colors.fill,
  },
  chipText: {
    ...type.chip,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.6,
  },
});
