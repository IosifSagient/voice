import { memo, useEffect, useRef } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import type { AccessibilityActionEvent, LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { PressableScale } from "./PressableScale";
import { TaskCheckbox } from "./TaskCheckbox";
import { duration, easing, taskDeleteScale, type TaskPhase } from "../config/motion";
import { colors, spacing, taskCheckbox, type } from "../config/theme";
import { toLocalDateString } from "../lib/localDate";
import { formatTaskMeta, formatTaskMetaParts } from "../lib/taskMeta";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";
import type { TaskWithContext } from "../types/tasks";

type Props = {
  task: TaskWithContext;
  now: Date;
  phase?: TaskPhase;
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
export const TaskRow = memo(function TaskRow({
  task,
  now,
  phase = "idle",
  onOpen,
  onToggle,
  onDelete,
}: Props) {
  const done = task.status === "done";
  const today = toLocalDateString(now);
  const overdue = !done && task.dueDate !== null && task.dueDate < today;
  const dueToday = !done && task.dueDate === today;
  const { date, rest } = formatTaskMetaParts(task, now);
  const meta = formatTaskMeta(task, now);

  const emptying = phase === "reversing" || phase === "undoing" || phase === "reopening";
  const completing = phase === "filling" || phase === "holding" || phase === "collapsing";
  const checked = !emptying && (done || completing);
  const collapsed = phase === "collapsing" || phase === "deleting";
  const deleting = phase === "deleting";

  const reducedMotion = useReducedMotionPreference();
  const progress = useSharedValue(1);
  const measuredHeight = useSharedValue(0);
  const collapsedScale = useSharedValue(1);
  const wasCollapsed = useRef(collapsed);

  useEffect(() => {
    if (wasCollapsed.current === collapsed) return;
    wasCollapsed.current = collapsed;
    const target = collapsed ? 0 : 1;
    if (collapsed) collapsedScale.value = deleting ? taskDeleteScale : 1;
    progress.value = reducedMotion
      ? target
      : withTiming(target, {
          duration: deleting ? duration.taskDelete : duration.completionCollapse,
          easing: easing.out,
        });
  }, [collapsed, deleting, reducedMotion, progress, collapsedScale]);

  // Height stays auto at rest, so a row never holds a stale measurement.
  const collapseStyle = useAnimatedStyle(() => ({
    height: progress.value === 1 ? ("auto" as const) : measuredHeight.value * progress.value,
    opacity: progress.value,
    transform: [{ scale: collapsedScale.value + (1 - collapsedScale.value) * progress.value }],
  }));

  const handleLayout = (event: LayoutChangeEvent) => {
    measuredHeight.value = event.nativeEvent.layout.height;
  };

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
    <Animated.View
      testID="task-row-collapse"
      style={[(collapsed || phase === "undoing") && styles.clip, collapseStyle]}
    >
      <View style={styles.row} onLayout={handleLayout}>
        <View style={styles.checkbox}>
          <TaskCheckbox
            checked={checked}
            showCheck={checked && phase !== "filling"}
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
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  // Only while folding: at rest it would clip the checkbox's overhanging target.
  clip: {
    overflow: "hidden",
  },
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
