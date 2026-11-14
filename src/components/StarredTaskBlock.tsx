import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useDerivedValue, useSharedValue } from "react-native-reanimated";
import { DraggableStarredRow } from "./DraggableStarredRow";
import { HomeSectionLabel } from "./HomeSectionLabel";
import { confirmTaskDelete } from "../lib/confirmTaskDelete";
import { reorderTargetIndex } from "../lib/starredReorder";
import type { TaskPhase, TaskWithContext } from "../types/tasks";

type Props = {
  tasks: TaskWithContext[];
  now: Date;
  phaseOf: (id: string) => TaskPhase;
  onOpen: (task: TaskWithContext) => void;
  onToggle: (task: TaskWithContext) => void;
  onDelete: (task: TaskWithContext) => void;
  onStar: (task: TaskWithContext) => void;
  // `ids` is the block's order on screen; the row at `from` goes to `to`.
  onReorder: (ids: string[], from: number, to: number) => void;
  onLift: () => void;
  // True from the lift until the drop, so the screen can hold its scroll still.
  onDragActiveChange: (active: boolean) => void;
};

// «Με αστέρι» on Home (DESIGN_SPEC.md section 6): its label and rows, drawn as
// the list's header rather than a SectionList section, so the rows can be
// dragged within the block. Nothing renders when no task is starred.
export function StarredTaskBlock({
  tasks,
  now,
  phaseOf,
  onOpen,
  onToggle,
  onDelete,
  onStar,
  onReorder,
  onLift,
  onDragActiveChange,
}: Props) {
  const activeIndex = useSharedValue(-1);
  const translationY = useSharedValue(0);
  const lifted = useSharedValue(0);
  const heights = useSharedValue<number[]>([]);
  const target = useDerivedValue(() =>
    activeIndex.value < 0
      ? -1
      : reorderTargetIndex(heights.value, activeIndex.value, translationY.value),
  );
  const drag = { activeIndex, translationY, lifted, heights, target };

  const [dragging, setDragging] = useState<number | null>(null);
  const measured = useRef<number[]>([]);
  // Set by a drop that moved a row: the offsets stay until the new order renders,
  // so the row doesn't jump back to its old place for a frame.
  const pendingReset = useRef(false);
  const ids = useMemo(() => tasks.map((task) => task.id), [tasks]);
  const order = ids.join("|");

  const resetDrag = useCallback(() => {
    activeIndex.value = -1;
    translationY.value = 0;
    lifted.value = 0;
  }, [activeIndex, translationY, lifted]);

  useLayoutEffect(() => {
    if (!pendingReset.current) return;
    pendingReset.current = false;
    resetDrag();
  }, [order, resetDrag]);

  const endDrag = useCallback(() => {
    setDragging(null);
    onDragActiveChange(false);
  }, [onDragActiveChange]);

  const handleHeight = useCallback(
    (index: number, height: number) => {
      measured.current[index] = height;
      heights.value = measured.current.slice(0, tasks.length);
    },
    [heights, tasks.length],
  );

  const handleLift = useCallback(
    (index: number) => {
      setDragging(index);
      onDragActiveChange(true);
      onLift();
    },
    [onDragActiveChange, onLift],
  );

  const handleReleaseInPlace = useCallback(
    (task: TaskWithContext) => {
      endDrag();
      confirmTaskDelete(() => onDelete(task));
    },
    [endDrag, onDelete],
  );

  const handleDrop = useCallback(
    (from: number, to: number) => {
      endDrag();
      if (from === to) {
        resetDrag();
        return;
      }
      pendingReset.current = true;
      onReorder(ids, from, to);
    },
    [endDrag, resetDrag, onReorder, ids],
  );

  if (tasks.length === 0) return null;

  return (
    <View testID="starred-block">
      <HomeSectionLabel title="Με αστέρι" tone="default" />
      {tasks.map((task, index) => (
        <DraggableStarredRow
          key={task.id}
          task={task}
          index={index}
          now={now}
          phase={phaseOf(task.id)}
          drag={drag}
          enabled={dragging === null || dragging === index}
          onOpen={onOpen}
          onToggle={onToggle}
          onDelete={onDelete}
          onStar={onStar}
          move={{
            up: index > 0 ? () => onReorder(ids, index, index - 1) : undefined,
            down: index < tasks.length - 1 ? () => onReorder(ids, index, index + 1) : undefined,
          }}
          onHeight={handleHeight}
          onLift={handleLift}
          onReleaseInPlace={handleReleaseInPlace}
          onDrop={handleDrop}
          onCancel={endDrag}
        />
      ))}
    </View>
  );
}
