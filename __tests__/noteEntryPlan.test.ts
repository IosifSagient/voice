import { planNoteEntry, STAGGERED_CARD_COUNT } from "../src/lib/noteEntryPlan";
import { duration } from "../src/config/motion";

function ids(...values: string[]): { id: string }[] {
  return values.map((id) => ({ id }));
}

function manyIds(count: number): { id: string }[] {
  return Array.from({ length: count }, (_, i) => ({ id: `n${i}` }));
}

describe("planNoteEntry", () => {
  it("staggers the first STAGGERED_CARD_COUNT notes when restaggering", () => {
    const notes = manyIds(STAGGERED_CARD_COUNT + 3);

    const { delays } = planNoteEntry(notes, new Set(), true);

    expect(delays.size).toBe(STAGGERED_CARD_COUNT);
    notes.slice(0, STAGGERED_CARD_COUNT).forEach((n, i) => {
      expect(delays.get(n.id)).toBe(i * duration.cardEntryStagger);
    });
    expect(delays.has(notes[STAGGERED_CARD_COUNT].id)).toBe(false);
  });

  it("restaggers notes that were already seen when restaggering (pull-to-refresh)", () => {
    const { delays } = planNoteEntry(ids("a", "b"), new Set(["a", "b"]), true);

    expect(delays.get("a")).toBe(0);
    expect(delays.get("b")).toBe(duration.cardEntryStagger);
  });

  it("animates only never-seen notes, with no stagger, on an incremental update", () => {
    const { delays } = planNoteEntry(ids("a", "new1", "b", "new2"), new Set(["a", "b"]), false);

    expect([...delays.entries()]).toEqual([
      ["new1", 0],
      ["new2", 0],
    ]);
  });

  it("animates nothing when an incremental update brings only seen notes", () => {
    const { delays } = planNoteEntry(ids("a", "b"), new Set(["a", "b", "c"]), false);

    expect(delays.size).toBe(0);
  });

  it("adds every note to the seen set without changing the one passed in", () => {
    const before = new Set(["a"]);

    const { seen } = planNoteEntry(ids("b", "c"), before, false);

    expect([...seen].sort()).toEqual(["a", "b", "c"]);
    expect([...before]).toEqual(["a"]);
  });

  it("returns an empty plan and the same seen ids for an empty list", () => {
    const { delays, seen } = planNoteEntry([], new Set(["a"]), true);

    expect(delays.size).toBe(0);
    expect([...seen]).toEqual(["a"]);
  });
});
