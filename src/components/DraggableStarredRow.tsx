import { useMemo } from "react";
import { StyleSheet } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { TaskRow } from "./TaskRow";
import { duration, easing, starredDrag } from "../config/motion";
import { colors, shadows } from "../config/theme";
import { dropOffset, reorderTargetIndex, shiftForRow } from "../lib/starredReorder";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";
import type { TaskPhase, TaskWithContext } from "../types/tasks";

// The block's drag state, shared by every row: which row is lifted (-1 for
// none), how far it has moved, its lift (0 at rest, 1 lifted), every row's
// measured height, and the index the lifted row would land on.
export type StarredDragState = {
  activeIndex: SharedValue<number>;
  translationY: SharedValue<number>;
  lifted: SharedValue<number>;
  heights: SharedValue<number[]>;
  target: SharedValue<number>;
};

type Props = {
  task: TaskWithContext;
  index: number;
  now: Date;
  phase: TaskPhase;
  drag: StarredDragState;
  // False while another row is lifted, so two rows can't lift at once.
  enabled: boolean;
  onOpen: (task: TaskWithContext) => void;
  onToggle: (task: TaskWithContext) => void;
  onDelete: (task: TaskWithContext) => void;
  onStar: (task: TaskWithContext) => void;
  move: { up?: () => void; down?: () => void };
  onHeight: (index: number, height: number) => void;
  onLift: (index: number) => void;
  onReleaseInPlace: (task: TaskWithContext) => void;
  onDrop: (from: number, to: number) => void;
  onCancel: () => void;
};

// One row of «Με αστέρι» on Home (ANIMATION_SPEC.md TASKS, Starred Drag): hold
// to lift it, move to drag it, release in place for the delete confirmation.
// Everything else on the row works as on any TaskRow while it isn't lifted.
export function DraggableStarredRow({
  task,
  index,
  now,
  phase,
  drag,
  enabled,
  onOpen,
  onToggle,
  onDelete,
  onStar,
  move,
  onHeight,
  onLift,
  onReleaseInPlace,
  onDrop,
  onCancel,
}: Props) {
  const reducedMotion = useReducedMotionPreference();
  const { activeIndex, translationY, lifted, heights, target } = drag;

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .withTestId(`starred-drag-${task.id}`)
        .enabled(enabled && phase === "idle")
        .activateAfterLongPress(starredDrag.holdMs)
        .onStart(() => {
          activeIndex.value = index;
          translationY.value = 0;
          lifted.value = reducedMotion
            ? 1
            : withTiming(1, { duration: duration.starredLift, easing: easing.out });
          runOnJS(onLift)(index);
        })
        .onUpdate((event) => {
          translationY.value = event.translationY;
        })
        .onEnd((event, success) => {
          const reset = () => {
            activeIndex.value = -1;
            translationY.value = 0;
            lifted.value = 0;
          };
          if (!success) {
            reset();
            runOnJS(onCancel)();
            return;
          }
          const distance = Math.sqrt(event.translationX ** 2 + event.translationY ** 2);
          if (distance < starredDrag.tapSlop) {
            reset();
            runOnJS(onReleaseInPlace)(task);
            return;
          }
          const to = reorderTargetIndex(heights.value, index, event.translationY);
          const offset = dropOffset(heights.value, index, to);
          if (reducedMotion) {
            translationY.value = offset;
            runOnJS(onDrop)(index, to);
            return;
          }
          translationY.value = withTiming(
            offset,
            { duration: duration.starredDrop, easing: easing.out },
            () => runOnJS(onDrop)(index, to),
          );
        }),
    [
      enabled,
      phase,
      index,
      task,
      reducedMotion,
      activeIndex,
      translationY,
      lifted,
      heights,
      onLift,
      onReleaseInPlace,
      onDrop,
      onCancel,
    ],
  );

  // Under reduced motion the lift has no scale or shadow and the other rows
  // jump to their new places.
  const animatedStyle = useAnimatedStyle(() => {
    const active = activeIndex.value;
    if (active === index) {
      const lift = reducedMotion ? 0 : lifted.value;
      return {
        zIndex: 1,
        shadowOpacity: shadows.floating.shadowOpacity * lift,
        transform: [
          { translateY: translationY.value },
          { scale: 1 + (starredDrag.liftScale - 1) * lift },
        ],
      };
    }
    const shift =
      active < 0 ? 0 : shiftForRow(index, active, target.value, heights.value[active] ?? 0);
    return {
      zIndex: 0,
      shadowOpacity: 0,
      transform: [
        {
          translateY:
            active < 0 || reducedMotion
              ? shift
              : withTiming(shift, { duration: duration.starredShift, easing: easing.out }),
        },
        { scale: 1 },
      ],
    };
  });

  const handleLayout = (event: LayoutChangeEvent) =>
    onHeight(index, event.nativeEvent.layout.height);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        testID="starred-row"
        onLayout={handleLayout}
        style={[styles.row, animatedStyle]}
      >
        <TaskRow
          task={task}
          now={now}
          phase={phase}
          onOpen={onOpen}
          onToggle={onToggle}
          onDelete={onDelete}
          onStar={onStar}
          longPress={false}
          move={move}
        />
      </Animated.View>
    </GestureDetector>
  );
}

// The ground and shadow show only while lifted: the ground matches the screen,
// and the shadow's opacity is animated from 0.
const styles = StyleSheet.create({
  row: {
    backgroundColor: colors.bg,
    shadowColor: shadows.floating.shadowColor,
    shadowOffset: shadows.floating.shadowOffset,
    shadowRadius: shadows.floating.shadowRadius,
    shadowOpacity: 0,
  },
});
