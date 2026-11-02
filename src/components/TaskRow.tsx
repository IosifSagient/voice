import { memo, useEffect, useRef } from "react";
import { ActionSheetIOS, Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { AccessibilityActionEvent, LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "./PressableScale";
import { TaskCheckbox } from "./TaskCheckbox";
import { duration, easing, taskDeleteScale } from "../config/motion";
import { colors, radii, spacing, taskCheckbox, type } from "../config/theme";
import { toLocalDateString } from "../lib/localDate";
import { formatTaskMeta, formatTaskMetaParts } from "../lib/taskMeta";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";
import type { TaskPhase, TaskWithContext } from "../types/tasks";

type Props = {
  task: TaskWithContext;
  now: Date;
  phase?: TaskPhase;
  // Without it the body is a plain, unscaled long-press target with no button
  // role (NoteDetail, where the row has nowhere to open).
  onOpen?: (task: TaskWithContext) => void;
  onToggle: (task: TaskWithContext) => void;
  onDelete: (task: TaskWithContext) => void;
  // With it, an open row's long-press opens a star and delete menu.
  onStar?: (task: TaskWithContext) => void;
  // A calendar chip under the meta line, with a matching accessibility action.
  calendar?: { inCalendar: boolean; onToggle: () => void };
};

const SEPARATOR = " · ";
const TODAY_DOT_SIZE = 6;
const VERTICAL_PADDING = spacing.md;
const TITLE_LINE_HEIGHT = type.task.lineHeight;
// The 44pt target overhangs the 22pt circle, so these keep the circle on the
// gutter and on the title's first line, with a 12 gap to the text.
const TARGET_OVERHANG = (taskCheckbox.hitTarget - taskCheckbox.size) / 2;
// DESIGN_SPEC.md section 5 chip: 32 high, its target stretched to 44.
const CHIP_HEIGHT = 32;
const CHIP_HIT_SLOP = (taskCheckbox.hitTarget - CHIP_HEIGHT) / 2;
const CHIP_ICON_SIZE = 14;
const CHROME_MAX_FONT_SCALE = 1.3;
const STAR_ICON_SIZE = 14;
const DELETE_ACTION = { name: "delete", label: "Διαγραφή" };

// DESIGN_SPEC.md section 5. The checkbox and content are siblings: an accessible
// parent would hide the checkbox from VoiceOver.
export const TaskRow = memo(function TaskRow({
  task,
  now,
  phase = "idle",
  onOpen,
  onToggle,
  onDelete,
  onStar,
  calendar,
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
  // A done row has no star and keeps the plain delete confirmation.
  const starred = !done && task.starred;
  const canStar = !done && onStar !== undefined;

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

  const starLabel = task.starred ? "Αφαίρεση αστεριού" : "Προσθήκη αστεριού";

  // Διαγραφή leads on to the same confirmation as before.
  const openMenu = () => {
    if (!canStar) {
      confirmDelete();
      return;
    }
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [starLabel, "Διαγραφή", "Άκυρο"],
          destructiveButtonIndex: 1,
          cancelButtonIndex: 2,
        },
        (buttonIndex) => {
          if (buttonIndex === 0) onStar(task);
          else if (buttonIndex === 1) confirmDelete();
        },
      );
      return;
    }
    Alert.alert(task.text, undefined, [
      { text: starLabel, onPress: () => onStar(task) },
      { text: "Διαγραφή", style: "destructive", onPress: confirmDelete },
      { text: "Άκυρο", style: "cancel" },
    ]);
  };

  // The chip says where the task is; the row's action says what it will do.
  const chipText = calendar?.inCalendar ? "Στο ημερολόγιο" : "Προσθήκη στο ημερολόγιο";
  const calendarAction = calendar?.inCalendar
    ? "Αφαίρεση από το ημερολόγιο"
    : "Προσθήκη στο ημερολόγιο";
  const accessibilityActions = [
    ...(canStar ? [{ name: "star", label: starLabel }] : []),
    DELETE_ACTION,
    ...(calendar ? [{ name: "calendar", label: calendarAction }] : []),
  ];

  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === "star") onStar?.(task);
    else if (event.nativeEvent.actionName === "delete") confirmDelete();
    else if (event.nativeEvent.actionName === "calendar") calendar?.onToggle();
  };

  const title = starred ? `${task.text}, με αστέρι` : task.text;
  const accessibilityLabel = meta ? `${title}, ${meta}` : title;
  const text = (
    <>
      <View style={styles.titleRow}>
        <Text style={[styles.title, done && styles.titleDone]} numberOfLines={2}>
          {task.text}
        </Text>
        {starred ? (
          <View testID="task-star" style={styles.star}>
            <Ionicons name="star" size={STAR_ICON_SIZE} color={colors.accent} />
          </View>
        ) : null}
      </View>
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
      {calendar ? (
        <PressableScale
          testID="task-calendar"
          accessibilityRole="button"
          accessibilityLabel={chipText}
          accessibilityState={{ selected: calendar.inCalendar }}
          onPress={calendar.onToggle}
          hitSlop={CHIP_HIT_SLOP}
          style={styles.chipTarget}
          contentStyle={styles.chip}
        >
          <Ionicons
            name={calendar.inCalendar ? "calendar" : "calendar-outline"}
            size={CHIP_ICON_SIZE}
            color={colors.textSecondary}
          />
          <Text style={styles.chipText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
            {chipText}
          </Text>
        </PressableScale>
      ) : null}
    </>
  );

  const body = onOpen ? (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={handleAccessibilityAction}
      onPress={() => onOpen(task)}
      onLongPress={openMenu}
      style={styles.content}
      contentStyle={styles.text}
    >
      {text}
    </PressableScale>
  ) : (
    <Pressable
      testID="task-row-body"
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={handleAccessibilityAction}
      onLongPress={openMenu}
      style={styles.content}
    >
      <View style={styles.text}>{text}</View>
    </Pressable>
  );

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
        {body}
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
  // Hugs its text at the text edge, and may grow to the full width and wrap.
  chipTarget: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    marginTop: spacing.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: CHIP_HEIGHT,
    paddingVertical: (CHIP_HEIGHT - type.chip.lineHeight) / 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.chip,
    backgroundColor: colors.fill,
  },
  chipText: {
    ...type.chip,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  title: {
    ...type.task,
    color: colors.text,
    flex: 1,
  },
  // At the trailing edge, centred on the title's first line, however many lines it wraps to.
  star: {
    height: TITLE_LINE_HEIGHT,
    justifyContent: "center",
    marginLeft: spacing.sm,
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
