import { formatTaskMeta } from "../src/lib/taskMeta";
import type { TaskWithContext } from "../src/types/tasks";

// Built from local components, so this holds in any timezone.
const NOW = new Date(2026, 10, 3, 10, 0); // Tuesday 3 November 2026

function mkTask(overrides: Partial<TaskWithContext> = {}): TaskWithContext {
  return {
    id: "t1",
    noteId: "n1",
    text: "Task",
    dueDate: null,
    dueTime: null,
    allDay: true,
    status: "open",
    calendarEventId: null,
    notificationId: null,
    createdAt: 0,
    starred: false,
    sortOrder: null,
    noteSummary: "Never shown",
    notePeople: [],
    ...overrides,
  };
}

const TIMED = { dueTime: "14:30", allDay: false };

describe("formatTaskMeta — date, person, time combinations", () => {
  it.each<[string, Partial<TaskWithContext>, string]>([
    [
      "all three",
      { dueDate: "2026-11-03", notePeople: ["Μαρία"], ...TIMED },
      "Σήμερα · Μαρία · 14:30",
    ],
    ["date and person", { dueDate: "2026-11-03", notePeople: ["Μαρία"] }, "Σήμερα · Μαρία"],
    ["date and time", { dueDate: "2026-11-03", ...TIMED }, "Σήμερα · 14:30"],
    ["person and time", { notePeople: ["Μαρία"], ...TIMED }, "Μαρία · 14:30"],
    ["date only", { dueDate: "2026-11-03" }, "Σήμερα"],
    ["person only", { notePeople: ["Μαρία"] }, "Μαρία"],
    ["time only", { ...TIMED }, "14:30"],
    ["nothing", {}, ""],
  ])("%s", (_name, overrides, expected) => {
    expect(formatTaskMeta(mkTask(overrides), NOW)).toBe(expected);
  });
});

describe("formatTaskMeta — date label", () => {
  it.each([
    ["2026-11-03", "Σήμερα"],
    ["2026-11-04", "Αύριο"],
    ["2026-11-05", "5 Νοε"],
    ["2026-11-02", "2 Νοε"],
    ["2027-01-02", "2 Ιαν 2027"],
    ["2025-12-31", "31 Δεκ 2025"],
  ])("%s gives %s", (dueDate, expected) => {
    expect(formatTaskMeta(mkTask({ dueDate }), NOW)).toBe(expected);
  });

  it("finds Αύριο across a year end", () => {
    const task = mkTask({ dueDate: "2027-01-01" });
    expect(formatTaskMeta(task, new Date(2026, 11, 31, 23, 30))).toBe("Αύριο");
  });

  it("uses `now` for the year, not the system clock", () => {
    const task = mkTask({ dueDate: "2030-05-06" });
    expect(formatTaskMeta(task, new Date(2030, 0, 1))).toBe("6 Μαΐ");
  });
});

describe("formatTaskMeta — person", () => {
  it("shows only the first person", () => {
    const task = mkTask({ notePeople: ["Μαρία", "Γιώργος"] });
    expect(formatTaskMeta(task, NOW)).toBe("Μαρία");
  });

  it("never falls back to the note summary", () => {
    expect(formatTaskMeta(mkTask({ noteSummary: "Summary" }), NOW)).not.toContain("Summary");
  });
});

describe("formatTaskMeta — time", () => {
  it("hides the time on an all-day task that has a due_time", () => {
    const task = mkTask({ dueDate: "2026-11-03", dueTime: "14:30", allDay: true });
    expect(formatTaskMeta(task, NOW)).toBe("Σήμερα");
  });

  it("hides the time on a non-all-day task with no due_time", () => {
    const task = mkTask({ dueDate: "2026-11-03", dueTime: null, allDay: false });
    expect(formatTaskMeta(task, NOW)).toBe("Σήμερα");
  });

  it("pads a single-digit hour", () => {
    expect(formatTaskMeta(mkTask({ dueTime: "9:30", allDay: false }), NOW)).toBe("09:30");
  });

  it("leaves a two-digit hour as stored", () => {
    expect(formatTaskMeta(mkTask({ dueTime: "09:05", allDay: false }), NOW)).toBe("09:05");
  });
});
