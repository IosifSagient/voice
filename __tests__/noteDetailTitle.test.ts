import { noteDetailTitle } from "../src/lib/noteDetailTitle";

// Built from local components, so this holds in any timezone.
const NOW = new Date(2026, 10, 3, 10, 0); // Tuesday 3 November 2026

function at(...parts: [number, number, number, number, number]): number {
  return new Date(...parts).getTime();
}

describe("noteDetailTitle", () => {
  it("reads Σήμερα for a note from today", () => {
    expect(noteDetailTitle(at(2026, 10, 3, 14, 30), NOW)).toBe("Σήμερα, 14:30");
  });

  it("shows a short date for another day this year", () => {
    expect(noteDetailTitle(at(2026, 10, 1, 9, 5), NOW)).toBe("1 Νοε, 09:05");
  });

  it("adds the year for a note from another year", () => {
    expect(noteDetailTitle(at(2025, 11, 31, 23, 59), NOW)).toBe("31 Δεκ 2025, 23:59");
  });

  it("puts local midnight on the day it starts, and 23:59 on the day before", () => {
    expect(noteDetailTitle(at(2026, 10, 3, 0, 0), NOW)).toBe("Σήμερα, 00:00");
    expect(noteDetailTitle(at(2026, 10, 2, 23, 59), NOW)).toBe("2 Νοε, 23:59");
  });

  it("gives an empty title for an invalid timestamp", () => {
    expect(noteDetailTitle(NaN, NOW)).toBe("");
  });
});
