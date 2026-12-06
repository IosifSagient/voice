// Pure reorder math for dragging a row of «Με αστέρι» (ANIMATION_SPEC.md TASKS,
// Starred Drag). `heights` are the rows' measured heights, top first, in the
// block's current order. The worklet directives let the drag call these on the
// UI thread every frame; they are plain functions everywhere else.

// The index the dragged row would land on: the number of other rows whose
// middle is above the dragged row's middle. A move that crosses no neighbour's
// middle keeps the row where it is.
export function reorderTargetIndex(heights: number[], from: number, translationY: number): number {
  "worklet";
  if (from < 0 || from >= heights.length) return from;
  let top = 0;
  for (let i = 0; i < from; i++) top += heights[i];
  const middle = top + heights[from] / 2 + translationY;

  let target = 0;
  let edge = 0;
  for (let i = 0; i < heights.length; i++) {
    const rowMiddle = edge + heights[i] / 2;
    edge += heights[i];
    if (i !== from && rowMiddle < middle) target++;
  }
  return target;
}

// How far another row moves to make space while `from` hovers over `target`:
// the dragged row's height, up or down, for the rows between the two.
export function shiftForRow(
  index: number,
  from: number,
  target: number,
  draggedHeight: number,
): number {
  "worklet";
  if (index === from) return 0;
  if (from < target && index > from && index <= target) return -draggedHeight;
  if (target < from && index >= target && index < from) return draggedHeight;
  return 0;
}

// Where the dragged row settles, relative to its own starting place: past the
// heights of the rows it moved over.
export function dropOffset(heights: number[], from: number, target: number): number {
  "worklet";
  let offset = 0;
  if (target > from) for (let i = from + 1; i <= target; i++) offset += heights[i];
  if (target < from) for (let i = target; i < from; i++) offset -= heights[i];
  return offset;
}

// `items` with the one at `from` moved to `to`. The same array when nothing
// moves or an index is out of range, so a caller can tell "no change" apart.
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
