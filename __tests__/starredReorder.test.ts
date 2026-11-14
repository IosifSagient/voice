import { dropOffset, moveItem, reorderTargetIndex, shiftForRow } from "../src/lib/starredReorder";

// Five 50pt rows: middles at 25, 75, 125, 175, 225.
const EVEN = [50, 50, 50, 50, 50];

describe("reorderTargetIndex", () => {
  it("keeps the row in place with no movement", () => {
    expect(EVEN.map((_, i) => reorderTargetIndex(EVEN, i, 0))).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps the row in place for a small move that crosses no neighbour's middle", () => {
    expect(reorderTargetIndex(EVEN, 2, 24)).toBe(2);
    expect(reorderTargetIndex(EVEN, 2, -24)).toBe(2);
  });

  it("moves down one place once past the next row's middle", () => {
    expect(reorderTargetIndex(EVEN, 1, 49)).toBe(1);
    expect(reorderTargetIndex(EVEN, 1, 51)).toBe(2);
  });

  it("moves up one place once past the previous row's middle", () => {
    expect(reorderTargetIndex(EVEN, 3, -49)).toBe(3);
    expect(reorderTargetIndex(EVEN, 3, -51)).toBe(2);
  });

  it("goes to first and last, and no further", () => {
    expect(reorderTargetIndex(EVEN, 3, -500)).toBe(0);
    expect(reorderTargetIndex(EVEN, 1, 500)).toBe(4);
  });

  it("uses each row's own height: a two-line row takes a longer move to pass", () => {
    // Middles at 22, 88 (the tall row), 154.
    const mixed = [44, 88, 44];
    expect(reorderTargetIndex(mixed, 0, 60)).toBe(0);
    expect(reorderTargetIndex(mixed, 0, 70)).toBe(1);
    expect(reorderTargetIndex(mixed, 2, -60)).toBe(2);
    expect(reorderTargetIndex(mixed, 2, -70)).toBe(1);
  });

  it("handles a single row and an empty block", () => {
    expect(reorderTargetIndex([60], 0, 300)).toBe(0);
    expect(reorderTargetIndex([60], 0, -300)).toBe(0);
    expect(reorderTargetIndex([], 0, 10)).toBe(0);
  });
});

describe("shiftForRow", () => {
  it("moves the rows between up when dragging down, and leaves the rest", () => {
    expect([0, 1, 2, 3, 4].map((i) => shiftForRow(i, 1, 3, 50))).toEqual([0, 0, -50, -50, 0]);
  });

  it("moves the rows between down when dragging up", () => {
    expect([0, 1, 2, 3, 4].map((i) => shiftForRow(i, 3, 1, 60))).toEqual([0, 60, 60, 0, 0]);
  });

  it("moves nothing while the row is over its own place", () => {
    expect([0, 1, 2].map((i) => shiftForRow(i, 1, 1, 50))).toEqual([0, 0, 0]);
  });
});

describe("dropOffset", () => {
  it("is the heights passed over, down or up, and 0 in place", () => {
    const mixed = [44, 88, 44, 60];
    expect(dropOffset(mixed, 0, 2)).toBe(132);
    expect(dropOffset(mixed, 3, 1)).toBe(-132);
    expect(dropOffset(mixed, 2, 2)).toBe(0);
  });
});

describe("moveItem", () => {
  const ids = ["a", "b", "c", "d"];

  it("moves an item down, up, to first and to last", () => {
    expect(moveItem(ids, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(ids, 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(moveItem(ids, 2, 0)).toEqual(["c", "a", "b", "d"]);
    expect(moveItem(ids, 0, 3)).toEqual(["b", "c", "d", "a"]);
    expect(ids).toEqual(["a", "b", "c", "d"]);
  });

  it("returns the same array when nothing moves or an index is out of range", () => {
    expect(moveItem(ids, 1, 1)).toBe(ids);
    expect(moveItem(ids, -1, 2)).toBe(ids);
    expect(moveItem(ids, 1, 4)).toBe(ids);
    expect(moveItem([], 0, 0)).toEqual([]);
  });
});
