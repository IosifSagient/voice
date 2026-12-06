// Setting process.env.TZ inside a Jest test has no effect, so these use the
// machine's timezone. Only the DST guard below needs Europe/Athens: it fails
// elsewhere, because the DST cases cross no transition there and prove nothing.
import { countDueBuckets, groupHomeTasks } from "../src/lib/groupHomeTasks";
import type { TaskWithContext } from "../src/types/tasks";

function mkTask(
  id: string,
  dueDate: string | null,
  overrides: Partial<TaskWithContext> = {},
): TaskWithContext {
  return {
    id,
    noteId: "n1",
    text: id,
    dueDate,
    dueTime: null,
    allDay: true,
    status: "open",
    calendarEventId: null,
    notificationId: null,
    createdAt: 0,
    starred: false,
    sortOrder: null,
    noteSummary: "",
    notePeople: [],
    ...overrides,
  };
}

// Every date of the two weeks around the week of 2 November 2026, in query
// order, so each section's edges show up.
const DATES = [
  "2026-11-01",
  "2026-11-02",
  "2026-11-03",
  "2026-11-04",
  "2026-11-05",
  "2026-11-06",
  "2026-11-07",
  "2026-11-08",
  "2026-11-09",
  "2026-11-10",
];
const FORTNIGHT = DATES.map((date) => mkTask(date, date));

function summary(tasks: TaskWithContext[], now: Date) {
  return Object.fromEntries(
    groupHomeTasks(tasks, now).map((s) => [s.key, s.data.map((t) => t.dueDate?.slice(8) ?? t.id)]),
  );
}

const keys = (tasks: TaskWithContext[], now: Date) => groupHomeTasks(tasks, now).map((s) => s.key);

describe("groupHomeTasks — each weekday as now (week of Monday 2 November 2026)", () => {
  it("Monday: five day sections, Wednesday to Sunday", () => {
    expect(summary(FORTNIGHT, new Date(2026, 10, 2, 10))).toEqual({
      overdue: ["01"],
      today: ["02"],
      tomorrow: ["03"],
      "day-2026-11-04": ["04"],
      "day-2026-11-05": ["05"],
      "day-2026-11-06": ["06"],
      "day-2026-11-07": ["07"],
      "day-2026-11-08": ["08"],
      later: ["09", "10"],
    });
  });

  it("Tuesday: four day sections", () => {
    expect(summary(FORTNIGHT, new Date(2026, 10, 3, 10))).toEqual({
      overdue: ["01", "02"],
      today: ["03"],
      tomorrow: ["04"],
      "day-2026-11-05": ["05"],
      "day-2026-11-06": ["06"],
      "day-2026-11-07": ["07"],
      "day-2026-11-08": ["08"],
      later: ["09", "10"],
    });
  });

  it("Wednesday: three day sections", () => {
    expect(summary(FORTNIGHT, new Date(2026, 10, 4, 10))).toEqual({
      overdue: ["01", "02", "03"],
      today: ["04"],
      tomorrow: ["05"],
      "day-2026-11-06": ["06"],
      "day-2026-11-07": ["07"],
      "day-2026-11-08": ["08"],
      later: ["09", "10"],
    });
  });

  it("Thursday: two day sections", () => {
    expect(summary(FORTNIGHT, new Date(2026, 10, 5, 10))).toEqual({
      overdue: ["01", "02", "03", "04"],
      today: ["05"],
      tomorrow: ["06"],
      "day-2026-11-07": ["07"],
      "day-2026-11-08": ["08"],
      later: ["09", "10"],
    });
  });

  it("Friday: one day section, for Sunday", () => {
    expect(summary(FORTNIGHT, new Date(2026, 10, 6, 10))).toEqual({
      overdue: ["01", "02", "03", "04", "05"],
      today: ["06"],
      tomorrow: ["07"],
      "day-2026-11-08": ["08"],
      later: ["09", "10"],
    });
  });

  it("Saturday: Sunday is Αύριο, no day sections", () => {
    expect(summary(FORTNIGHT, new Date(2026, 10, 7, 10))).toEqual({
      overdue: ["01", "02", "03", "04", "05", "06"],
      today: ["07"],
      tomorrow: ["08"],
      later: ["09", "10"],
    });
  });

  it("Sunday: Monday is Αύριο, everything after it is Αργότερα, no day sections", () => {
    expect(summary(FORTNIGHT, new Date(2026, 10, 8, 10))).toEqual({
      overdue: ["01", "02", "03", "04", "05", "06", "07"],
      today: ["08"],
      tomorrow: ["09"],
      later: ["10"],
    });
  });

  it("a Sunday just after midnight and just before the next one agree", () => {
    const tasks = [mkTask("wed", "2026-11-04")];
    const expected = { later: ["04"] };
    expect(summary(tasks, new Date(2026, 10, 1, 0, 0))).toEqual(expected);
    expect(summary(tasks, new Date(2026, 10, 1, 23, 59))).toEqual(expected);
  });
});

describe("groupHomeTasks — DST weeks in Europe/Athens", () => {
  it("is really running in Athens, across a real transition", () => {
    expect(new Date(2026, 2, 29, 12).getTimezoneOffset()).not.toBe(
      new Date(2026, 2, 28, 12).getTimezoneOffset(),
    );
  });

  it("DST start, Saturday 28 March late at night: Sunday 29 March is Αύριο", () => {
    const tasks = ["2026-03-28", "2026-03-29", "2026-03-30"].map((d) => mkTask(d, d));
    expect(summary(tasks, new Date(2026, 2, 28, 23, 30))).toEqual({
      today: ["28"],
      tomorrow: ["29"],
      later: ["30"],
    });
  });

  it("DST start, the short Sunday just after midnight: Monday is still Αύριο", () => {
    const tasks = ["2026-03-29", "2026-03-30", "2026-03-31"].map((d) => mkTask(d, d));
    expect(summary(tasks, new Date(2026, 2, 29, 0, 30))).toEqual({
      today: ["29"],
      tomorrow: ["30"],
      later: ["31"],
    });
  });

  it("DST end, the long Sunday just after midnight: Monday is Αύριο, not Sunday itself", () => {
    const tasks = ["2026-10-25", "2026-10-26", "2026-10-27"].map((d) => mkTask(d, d));
    expect(summary(tasks, new Date(2026, 9, 25, 0, 30))).toEqual({
      today: ["25"],
      tomorrow: ["26"],
      later: ["27"],
    });
  });

  it("DST end week, Thursday: the long Sunday is a day section", () => {
    const tasks = ["2026-10-24", "2026-10-25", "2026-10-26"].map((d) => mkTask(d, d));
    expect(keys(tasks, new Date(2026, 9, 22, 12))).toEqual([
      "day-2026-10-24",
      "day-2026-10-25",
      "later",
    ]);
  });
});

describe("groupHomeTasks — month and year ends", () => {
  it("crosses a month end", () => {
    const tasks = ["2026-09-30", "2026-10-01", "2026-10-02", "2026-10-04", "2026-10-05"].map((d) =>
      mkTask(d, d),
    );
    expect(summary(tasks, new Date(2026, 8, 30, 10))).toEqual({
      today: ["30"],
      tomorrow: ["01"],
      "day-2026-10-02": ["02"],
      "day-2026-10-04": ["04"],
      later: ["05"],
    });
  });

  it("crosses a year end, in both directions", () => {
    const tasks = [
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
    ].map((d) => mkTask(d, d));
    expect(summary(tasks, new Date(2026, 11, 31, 10))).toEqual({
      overdue: ["30"],
      today: ["31"],
      tomorrow: ["01"],
      "day-2027-01-02": ["02"],
      "day-2027-01-03": ["03"],
      later: ["04"],
    });
  });

  it("a date from next year on Monday's week is Αργότερα, and one from last year overdue", () => {
    const tasks = [mkTask("old", "2025-11-03"), mkTask("next", "2027-11-03")];
    expect(summary(tasks, new Date(2026, 10, 2, 10))).toEqual({
      overdue: ["03"],
      later: ["03"],
    });
  });
});

describe("groupHomeTasks — rules", () => {
  it("keeps a timed task from earlier today in Σήμερα", () => {
    const past = mkTask("past", "2026-11-03", { dueTime: "08:00", allDay: false });
    expect(summary([past], new Date(2026, 10, 3, 23, 0))).toEqual({ today: ["03"] });
  });

  it("reverses undated rows to newest first, and doesn't change the input", () => {
    const input = [
      mkTask("oldest", null, { createdAt: 1 }),
      mkTask("middle", null, { createdAt: 2 }),
      mkTask("newest", null, { createdAt: 3 }),
    ];
    const before = [...input];
    expect(summary(input, new Date(2026, 10, 3, 10))).toEqual({
      undated: ["newest", "middle", "oldest"],
    });
    expect(input).toEqual(before);
  });

  it("leaves dated rows in input order inside every section", () => {
    const order = (date: string) => [
      mkTask(`${date}-b`, date, { dueTime: "09:00", allDay: false }),
      mkTask(`${date}-a`, date, { dueTime: "17:00", allDay: false }),
      mkTask(`${date}-c`, date),
    ];
    const dates = ["2026-11-01", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-20"];
    const tasks = dates.flatMap(order);

    const sections = groupHomeTasks(tasks, new Date(2026, 10, 3, 10));

    expect(sections.flatMap((s) => s.data.map((t) => t.id))).toEqual(tasks.map((t) => t.id));
  });

  it("keeps overdue dates oldest first, as given", () => {
    const tasks = [mkTask("a", "2026-10-01"), mkTask("b", "2026-10-15")];
    expect(groupHomeTasks(tasks, new Date(2026, 10, 3, 10))[0].data.map((t) => t.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("returns nothing for no tasks", () => {
    expect(groupHomeTasks([], new Date(2026, 10, 3, 10))).toEqual([]);
  });

  it("omits sections with no rows", () => {
    expect(keys([mkTask("t", "2026-11-04")], new Date(2026, 10, 3, 10))).toEqual(["tomorrow"]);
  });

  it("orders sections as the spec lists them, with day sections ascending", () => {
    const tasks = [
      mkTask("undated", null),
      mkTask("later", "2026-11-20"),
      mkTask("sat", "2026-11-07"),
      mkTask("thu", "2026-11-05"),
      mkTask("tomorrow", "2026-11-04"),
      mkTask("today", "2026-11-03"),
      mkTask("overdue", "2026-11-01"),
    ];
    expect(keys(tasks, new Date(2026, 10, 3, 10))).toEqual([
      "overdue",
      "today",
      "tomorrow",
      "day-2026-11-05",
      "day-2026-11-07",
      "later",
      "undated",
    ]);
  });
});

describe("groupHomeTasks — titles and tones", () => {
  it("gives each section its Greek title, and only overdue the overdue tone", () => {
    const tasks = [
      mkTask("overdue", "2026-11-01"),
      mkTask("today", "2026-11-03"),
      mkTask("tomorrow", "2026-11-04"),
      mkTask("thu", "2026-11-05"),
      mkTask("later", "2026-11-20"),
      mkTask("undated", null),
    ];
    expect(
      groupHomeTasks(tasks, new Date(2026, 10, 3, 10)).map(({ key, title, tone }) => [
        key,
        title,
        tone,
      ]),
    ).toEqual([
      ["overdue", "Εκπρόθεσμες", "overdue"],
      ["today", "Σήμερα", "default"],
      ["tomorrow", "Αύριο", "default"],
      ["day-2026-11-05", "Πέμπτη 5 Νοεμβρίου", "default"],
      ["later", "Αργότερα", "default"],
      ["undated", "Χωρίς ημερομηνία", "default"],
    ]);
  });
});

describe("groupHomeTasks — starred", () => {
  const now = new Date(2026, 10, 3, 10); // Tuesday 3 November 2026
  // In getAllOpenTasks' order: dated by date, then undated.
  const tasks = [
    mkTask("late", "2026-11-01", { starred: true }),
    mkTask("late-plain", "2026-11-01"),
    mkTask("today", "2026-11-03", { starred: true }),
    mkTask("far", "2026-11-20", { starred: true }),
    mkTask("none-old", null, { starred: true, createdAt: 1 }),
    mkTask("none-new", null, { starred: true, createdAt: 2 }),
    mkTask("none-plain", null),
  ];

  it("puts «Με αστέρι» first, in the default tone", () => {
    const [first] = groupHomeTasks(tasks, now);
    expect([first.key, first.title, first.tone]).toEqual(["starred", "Με αστέρι", "default"]);
  });

  it("keeps the query's order inside it: dated first, undated last and not reversed", () => {
    expect(summary(tasks, now).starred).toEqual(["01", "03", "20", "none-old", "none-new"]);
  });

  it("shows a starred task only there, never in its date section too", () => {
    expect(summary(tasks, now)).toEqual({
      starred: ["01", "03", "20", "none-old", "none-new"],
      overdue: ["01"],
      undated: ["none-plain"],
    });
    const ids = groupHomeTasks(tasks, now).flatMap((s) => s.data.map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("leaves out an empty date section once its only task is starred", () => {
    expect(keys([mkTask("today", "2026-11-03", { starred: true })], now)).toEqual(["starred"]);
  });

  it("is absent when nothing is starred", () => {
    expect(keys(FORTNIGHT, now)).not.toContain("starred");
  });
});

describe("groupHomeTasks — starred order", () => {
  const now = new Date(2026, 10, 3, 10); // Tuesday 3 November 2026
  const starredIds = (tasks: TaskWithContext[]) =>
    groupHomeTasks(tasks, now)[0].data.map((t) => t.id);

  it("puts positioned tasks first, ascending, negative included", () => {
    expect(
      starredIds([
        mkTask("a", "2026-11-01", { starred: true, sortOrder: 2 }),
        mkTask("b", "2026-11-03", { starred: true, sortOrder: -1 }),
        mkTask("c", null, { starred: true, sortOrder: 0 }),
      ]),
    ).toEqual(["b", "c", "a"]);
  });

  it("puts tasks without a position after them, in the query's date order", () => {
    expect(
      starredIds([
        mkTask("dated-early", "2026-11-01", { starred: true }),
        mkTask("dated-late", "2026-11-20", { starred: true }),
        mkTask("manual", "2026-11-25", { starred: true, sortOrder: 5 }),
        mkTask("undated", null, { starred: true }),
      ]),
    ).toEqual(["manual", "dated-early", "dated-late", "undated"]);
  });

  it("breaks a tie between equal positions by the query's order", () => {
    expect(
      starredIds([
        mkTask("first", "2026-11-01", { starred: true, sortOrder: 0 }),
        mkTask("second", "2026-11-05", { starred: true, sortOrder: 0 }),
        mkTask("top", "2026-11-09", { starred: true, sortOrder: -1 }),
      ]),
    ).toEqual(["top", "first", "second"]);
  });

  it("leaves every other section as it was, whatever an unstarred task's sortOrder", () => {
    const plain = FORTNIGHT.map((t, i) => ({ ...t, sortOrder: FORTNIGHT.length - i }));
    expect(groupHomeTasks(plain, now)).toEqual(
      groupHomeTasks(
        plain.map((t) => ({ ...t, sortOrder: null })),
        now,
      ).map((section) => ({
        ...section,
        data: section.data.map((t) => plain.find((p) => p.id === t.id)),
      })),
    );
  });
});

describe("countDueBuckets", () => {
  const now = new Date(2026, 10, 3, 10);

  it("counts overdue and today, starred tasks included", () => {
    expect(
      countDueBuckets(
        [
          mkTask("late", "2026-11-01", { starred: true }),
          mkTask("late-plain", "2026-11-02"),
          mkTask("today", "2026-11-03", { starred: true }),
          mkTask("tomorrow", "2026-11-04"),
          mkTask("none", null, { starred: true }),
        ],
        now,
      ),
    ).toEqual({ overdue: 2, today: 1 });
  });

  it("matches the date sections when nothing is starred", () => {
    const sections = groupHomeTasks(FORTNIGHT, now);
    const size = (key: string) => sections.find((s) => s.key === key)?.data.length ?? 0;
    expect(countDueBuckets(FORTNIGHT, now)).toEqual({
      overdue: size("overdue"),
      today: size("today"),
    });
  });

  it("is zero for an empty list", () => {
    expect(countDueBuckets([], now)).toEqual({ overdue: 0, today: 0 });
  });
});
