process.env.TZ = "Europe/Athens";

// Ordering and the missing LIMIT can only be verified by executing the SQL, so
// expo-sqlite is a thin adapter over in-memory node:sqlite, as in
// widgetSnapshot.test.js. getDb() runs the real SCHEMA + migrate() against it.
jest.mock("expo-sqlite", () => {
  const { DatabaseSync } = require("node:sqlite");
  const mock = { raw: null };
  const flat = (params) => (params.length === 1 && Array.isArray(params[0]) ? params[0] : params);
  mock.openDatabaseAsync = jest.fn(async () => {
    const raw = new DatabaseSync(":memory:");
    mock.raw = raw;
    return {
      async execAsync(sql) {
        raw.exec(sql);
      },
      async getFirstAsync(sql, ...params) {
        return raw.prepare(sql).get(...flat(params)) ?? null;
      },
      async getAllAsync(sql, ...params) {
        return raw.prepare(sql).all(...flat(params));
      },
      async runAsync(sql, ...params) {
        const r = raw.prepare(sql).run(...flat(params));
        return { changes: r.changes, lastInsertRowId: r.lastInsertRowid };
      },
    };
  });
  return mock;
});

const {
  initDb,
  parseDueDate,
  getAllOpenTasks,
  getAllDoneTasks,
  getActionItemsFiltered,
} = require("../src/db");

const raw = () => jest.requireMock("expo-sqlite").raw;

function seed({
  id,
  shortTitle = null,
  due = null,
  time = null,
  allDay = 1,
  status = "open",
  createdAt = 0,
}) {
  raw()
    .prepare(
      `INSERT INTO action_items (id, note_id, text, short_title, due_date, due_time, all_day, status, created_at)
       VALUES (?, 'n1', ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, id, shortTitle, parseDueDate(due), time, allDay, status, createdAt);
}

const ids = (rows) => rows.map((r) => r.id);

beforeAll(async () => {
  await initDb();
  raw().exec(
    `INSERT INTO notes (id, created_at, summary, people_json) VALUES ('n1', 0, 'Note summary', '["Μαρία"]')`,
  );
});

beforeEach(() => {
  raw().exec("DELETE FROM action_items");
});

describe("getAllOpenTasks — contents", () => {
  it("returns every open row above the agent's 50 cap", async () => {
    for (let i = 0; i < 60; i++) seed({ id: `t${i}`, due: "2026-07-09" });
    expect(await getAllOpenTasks()).toHaveLength(60);
  });

  it("leaves getActionItemsFiltered capped at 50", async () => {
    for (let i = 0; i < 60; i++) seed({ id: `t${i}`, due: "2026-07-09" });
    expect(await getActionItemsFiltered({ status: "open" })).toHaveLength(50);
  });

  it("includes undated rows, last", async () => {
    seed({ id: "undated" });
    seed({ id: "later", due: "2026-07-10" });
    seed({ id: "sooner", due: "2026-07-09" });
    expect(ids(await getAllOpenTasks())).toEqual(["sooner", "later", "undated"]);
  });

  it("excludes done rows", async () => {
    seed({ id: "open", due: "2026-07-09" });
    seed({ id: "done", due: "2026-07-09", status: "done" });
    expect(ids(await getAllOpenTasks())).toEqual(["open"]);
  });

  it("maps a row to TaskWithContext and never carries short_title", async () => {
    seed({
      id: "a",
      due: "2026-07-09",
      time: "14:30",
      allDay: 0,
      shortTitle: "Widget",
      createdAt: 5,
    });
    const [row] = await getAllOpenTasks();
    expect(row).toEqual({
      id: "a",
      noteId: "n1",
      text: "a",
      dueDate: "2026-07-09",
      dueTime: "14:30",
      allDay: false,
      status: "open",
      calendarEventId: null,
      notificationId: null,
      createdAt: 5,
      starred: false,
      sortOrder: null,
      noteSummary: "Note summary",
      notePeople: ["Μαρία"],
    });
    expect(JSON.stringify(row)).not.toContain("Widget");
  });
});

describe("getAllOpenTasks — ordering", () => {
  it("on one date: timed by time, then untimed, with an all_day/due_time mismatch counted as untimed", async () => {
    seed({ id: "all-day-with-time", due: "2026-07-09", time: "08:00", allDay: 1 });
    seed({ id: "timed-no-time", due: "2026-07-09", time: null, allDay: 0 });
    seed({ id: "all-day", due: "2026-07-09", time: null, allDay: 1, createdAt: 1 });
    seed({ id: "timed-14", due: "2026-07-09", time: "14:00", allDay: 0 });
    seed({ id: "timed-09", due: "2026-07-09", time: "09:00", allDay: 0 });

    // SQLite sorts NULL first under ASC, so among untimed rows a null due_time
    // comes before the stray "08:00".
    expect(ids(await getAllOpenTasks())).toEqual([
      "timed-09",
      "timed-14",
      "timed-no-time",
      "all-day",
      "all-day-with-time",
    ]);
  });

  it("breaks ties by created_at, then id", async () => {
    seed({ id: "b", due: "2026-07-09", createdAt: 1 });
    seed({ id: "a", due: "2026-07-09", createdAt: 1 });
    seed({ id: "z", due: "2026-07-09", createdAt: 0 });
    expect(ids(await getAllOpenTasks())).toEqual(["z", "a", "b"]);
  });

  it("orders undated rows by created_at, then id", async () => {
    seed({ id: "b", createdAt: 1 });
    seed({ id: "a", createdAt: 1 });
    seed({ id: "z", createdAt: 0 });
    expect(ids(await getAllOpenTasks())).toEqual(["z", "a", "b"]);
  });
});

describe("getAllDoneTasks", () => {
  it("returns every done row above the agent's 50 cap", async () => {
    for (let i = 0; i < 60; i++) seed({ id: `t${i}`, status: "done" });
    expect(await getAllDoneTasks()).toHaveLength(60);
  });

  it("excludes open rows", async () => {
    seed({ id: "open" });
    seed({ id: "done", status: "done" });
    expect(ids(await getAllDoneTasks())).toEqual(["done"]);
  });

  it("orders by created_at descending, then id descending for tasks from one note", async () => {
    seed({ id: "old", status: "done", createdAt: 1 });
    seed({ id: "a", status: "done", createdAt: 5 });
    seed({ id: "z", status: "done", createdAt: 5 });
    seed({ id: "new", status: "done", createdAt: 9 });
    expect(ids(await getAllDoneTasks())).toEqual(["new", "z", "a", "old"]);
  });

  it("maps a row to TaskWithContext and never carries short_title", async () => {
    seed({
      id: "a",
      due: "2026-07-09",
      time: "14:30",
      allDay: 0,
      status: "done",
      shortTitle: "Widget",
      createdAt: 5,
    });
    const [row] = await getAllDoneTasks();
    expect(row).toEqual({
      id: "a",
      noteId: "n1",
      text: "a",
      dueDate: "2026-07-09",
      dueTime: "14:30",
      allDay: false,
      status: "done",
      calendarEventId: null,
      notificationId: null,
      createdAt: 5,
      starred: false,
      sortOrder: null,
      noteSummary: "Note summary",
      notePeople: ["Μαρία"],
    });
    expect(JSON.stringify(row)).not.toContain("Widget");
  });
});
