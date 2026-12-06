// Real SQL through the app's real schema, same adapter as shortTitlePersistence.test.js:
// whether an edit keeps the star depends on which statement runs.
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
      async withTransactionAsync(fn) {
        raw.exec("BEGIN");
        try {
          await fn();
          raw.exec("COMMIT");
        } catch (err) {
          raw.exec("ROLLBACK");
          throw err;
        }
      },
    };
  });
  return mock;
});

const {
  initDb,
  migrate,
  saveNote,
  updateNote,
  getNote,
  completeActionItem,
  setActionItemStarred,
  getAllOpenTasks,
  getAllDoneTasks,
  getTasksWithDueDates,
} = require("../src/db");
const { getDb } = require("../src/db/connection");

const sqlite = () => jest.requireMock("expo-sqlite");
let raw;

const extraction = (actionItems) => ({
  summary: "Περίληψη",
  people: [],
  topics: [],
  action_items: actionItems,
});

const ITEM = { text: "Κάλεσε τη Μαρία", due_date: "2026-11-02", due_time: null, all_day: true };

const columnNames = (db, table) =>
  db
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .map((c) => c.name);

const storedRows = (noteId) =>
  raw
    .prepare(
      "SELECT id, text, starred FROM action_items WHERE note_id = ? ORDER BY created_at, text",
    )
    .all(noteId);

beforeAll(async () => {
  await initDb();
  raw = sqlite().raw;
});

beforeEach(() => {
  raw.exec("DELETE FROM action_items");
  raw.exec("DELETE FROM notes");
});

describe("migration", () => {
  it("adds a NOT NULL starred column defaulting to 0", () => {
    const column = raw
      .prepare("PRAGMA table_info(action_items)")
      .all()
      .find((c) => c.name === "starred");

    expect(column).toMatchObject({ type: "INTEGER", notnull: 1, dflt_value: "0" });
  });

  it("re-running migrate and initDb is safe and keeps the star", async () => {
    const noteId = await saveNote(extraction([ITEM]), "t");
    await setActionItemStarred(storedRows(noteId)[0].id, true);

    await migrate(await getDb());
    await initDb();

    expect(storedRows(noteId)[0].starred).toBe(1);
  });

  it("leaves user_version alone", () => {
    expect(raw.prepare("PRAGMA user_version").get().user_version).toBe(5);
  });

  it("upgrades an existing DB in place, old rows reading 0", async () => {
    const adapter = await sqlite().openDatabaseAsync("legacy.db");
    const legacy = sqlite().raw;
    legacy.exec(`
      CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL, created_at INTEGER NOT NULL, transcript TEXT, summary TEXT);
      CREATE TABLE action_items (
        id TEXT PRIMARY KEY NOT NULL, note_id TEXT NOT NULL, text TEXT NOT NULL,
        due_date INTEGER, status TEXT NOT NULL DEFAULT 'open',
        calendar_event_id TEXT, created_at INTEGER NOT NULL
      );
      INSERT INTO action_items (id, note_id, text, created_at) VALUES ('old', 'n', 'Παλιά εργασία', 0);
      PRAGMA user_version = 5;
    `);
    expect(columnNames(legacy, "action_items")).not.toContain("starred");

    await migrate(adapter);

    expect(legacy.prepare("SELECT text, starred FROM action_items").get()).toEqual({
      text: "Παλιά εργασία",
      starred: 0,
    });
  });
});

describe("setActionItemStarred and reads", () => {
  it("a new task is unstarred everywhere it is read", async () => {
    const noteId = await saveNote(extraction([ITEM]), "t");

    expect((await getNote(noteId)).action_items[0].starred).toBe(false);
    expect((await getAllOpenTasks())[0].starred).toBe(false);
    expect((await getTasksWithDueDates())[0].starred).toBe(false);
  });

  it("round-trips through getNote, getAllOpenTasks and getTasksWithDueDates", async () => {
    const noteId = await saveNote(extraction([ITEM]), "t");
    const id = storedRows(noteId)[0].id;

    await setActionItemStarred(id, true);
    expect(storedRows(noteId)[0].starred).toBe(1);
    expect((await getNote(noteId)).action_items[0].starred).toBe(true);
    expect((await getAllOpenTasks())[0].starred).toBe(true);
    expect((await getTasksWithDueDates())[0].starred).toBe(true);

    await setActionItemStarred(id, false);
    expect(storedRows(noteId)[0].starred).toBe(0);
    expect((await getAllOpenTasks())[0].starred).toBe(false);
  });

  it("keeps the star through completion, read back by getAllDoneTasks", async () => {
    const noteId = await saveNote(extraction([ITEM]), "t");
    const id = storedRows(noteId)[0].id;
    await setActionItemStarred(id, true);

    await completeActionItem(id);

    expect((await getAllDoneTasks())[0]).toMatchObject({ id, starred: true });
  });
});

describe("updateNote", () => {
  it("an edited title keeps the star on its new row", async () => {
    const noteId = await saveNote(extraction([ITEM]), "t");
    await setActionItemStarred(storedRows(noteId)[0].id, true);
    const note = await getNote(noteId);
    const oldId = note.action_items[0].id;

    await updateNote({
      ...note,
      action_items: [{ ...note.action_items[0], text: "Κάλεσε τον Γιώργο" }],
    });

    const [row] = storedRows(noteId);
    expect(row.id).not.toBe(oldId);
    expect(row.text).toBe("Κάλεσε τον Γιώργο");
    expect(row.starred).toBe(1);
  });

  it("a date-only edit keeps the star on the same row", async () => {
    const noteId = await saveNote(extraction([ITEM]), "t");
    await setActionItemStarred(storedRows(noteId)[0].id, true);
    const note = await getNote(noteId);

    await updateNote({
      ...note,
      action_items: [{ ...note.action_items[0], due_date: "2026-12-25" }],
    });

    expect(storedRows(noteId)[0]).toMatchObject({ id: note.action_items[0].id, starred: 1 });
  });

  it("a task added in the editor starts unstarred", async () => {
    const noteId = await saveNote(extraction([ITEM]), "t");
    const note = await getNote(noteId);

    await updateNote({
      ...note,
      action_items: [...note.action_items, { text: "Νέα εργασία", due_date: null }],
    });

    expect(storedRows(noteId).find((r) => r.text === "Νέα εργασία").starred).toBe(0);
  });
});
