import { formatNoteMeta } from "../src/lib/noteMeta";

// Built from local components, so this holds in any timezone.
const NOW = new Date(2026, 10, 3, 10, 0); // Tuesday 3 November 2026

function at(...parts: [number, number, number, number, number]): number {
  return new Date(...parts).getTime();
}

describe("formatNoteMeta — date", () => {
  it("omits the date for a note from today (the Σήμερα section)", () => {
    expect(formatNoteMeta({ timestamp: at(2026, 10, 3, 9, 5) }, NOW)).toBe("09:05");
  });

  it("shows a short date for a note from another day this year", () => {
    expect(formatNoteMeta({ timestamp: at(2026, 10, 1, 14, 30) }, NOW)).toBe("1 Νοε · 14:30");
  });

  it("adds the year for a note from another year", () => {
    expect(formatNoteMeta({ timestamp: at(2025, 11, 31, 23, 59) }, NOW)).toBe(
      "31 Δεκ 2025 · 23:59",
    );
  });

  it("treats today's local midnight as today", () => {
    expect(formatNoteMeta({ timestamp: at(2026, 10, 3, 0, 0) }, NOW)).toBe("00:00");
  });
});

describe("formatNoteMeta — open task count", () => {
  const timestamp = at(2026, 10, 1, 14, 30);

  it.each<[string, number | undefined, string]>([
    ["undefined", undefined, "1 Νοε · 14:30"],
    ["0", 0, "1 Νοε · 14:30"],
    ["1, singular", 1, "1 Νοε · 14:30 · 1 εργασία"],
    ["N, plural", 3, "1 Νοε · 14:30 · 3 εργασίες"],
  ])("count %s", (_label, openActionCount, expected) => {
    expect(formatNoteMeta({ timestamp, openActionCount }, NOW)).toBe(expected);
  });
});

describe("formatNoteMeta — missing parts", () => {
  it("drops date and time for an invalid timestamp, keeping the count", () => {
    expect(formatNoteMeta({ timestamp: NaN, openActionCount: 2 }, NOW)).toBe("2 εργασίες");
  });

  it("returns an empty string when every part is missing", () => {
    expect(formatNoteMeta({ timestamp: NaN, openActionCount: 0 }, NOW)).toBe("");
  });
});
