// Real SQL through the app's real schema, same adapter as starredPersistence.test.js:
// the positions come from the statements themselves.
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
  reopenActionItem,
  setActionItemStarred,
  reorderStarredActionItems,
  getAllOpenTasks,
} = require("../src/db");
const { getDb } = require("../src/db/connection");

const sqlite = () => jest.requireMock("expo-sqlite");
let raw;

const item = (text) => ({ text, due_date: null, due_time: null, all_day: true });

// Saves one note with these task titles and returns their ids by title.
async function seed(...titles) {
  const noteId = await saveNote(
    { summary: "Περίληψη", people: [], topics: [], action_items: titles.map(item) },
    "t",
  );
  const rows = raw.prepare("SELECT id, text FROM action_items WHERE note_id = ?").all(noteId);
  return { noteId, ...Object.fromEntries(rows.map((r) => [r.text, r.id])) };
}

const orderOf = (id) =>
  raw.prepare("SELECT sort_order FROM action_items WHERE id = ?").get(id).sort_order;

// A starred row with no position, as every star made before 12b reads.
const starWithoutOrder = (id) =>
  raw.prepare("UPDATE action_items SET starred = 1, sort_order = NULL WHERE id = ?").run(id);

beforeAll(async () => {
  await initDb();
  raw = sqlite().raw;
});

beforeEach(() => {
  raw.exec("DELETE FROM action_items");
  raw.exec("DELETE FROM notes");
});

describe("migration", () => {
  it("adds a nullable INTEGER sort_order with no default, and leaves user_version at 5", () => {
    const column = raw
      .prepare("PRAGMA table_info(action_items)")
      .all()
      .find((c) => c.name === "sort_order");
    expect(column).toMatchObject({ type: "INTEGER", notnull: 0, dflt_value: null });
    expect(raw.prepare("PRAGMA user_version").get().user_version).toBe(5);
  });

  it("upgrades an existing DB in place with NULL positions, and a second run is a no-op", async () => {
    const adapter = await sqlite().openDatabaseAsync("legacy.db");
    const legacy = sqlite().raw;
    legacy.exec(`
      CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL, created_at INTEGER NOT NULL, transcript TEXT, summary TEXT);
      CREATE TABLE action_items (
        id TEXT PRIMARY KEY NOT NULL, note_id TEXT NOT NULL, text TEXT NOT NULL,
        due_date INTEGER, status TEXT NOT NULL DEFAULT 'open',
        calendar_event_id TEXT, created_at INTEGER NOT NULL,
        starred INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO action_items (id, note_id, text, created_at, starred) VALUES ('old', 'n', 'Παλιά', 0, 1);
      PRAGMA user_version = 5;
    `);

    await migrate(adapter);
    expect(legacy.prepare("SELECT starred, sort_order FROM action_items").get()).toEqual({
      starred: 1,
      sort_order: null,
    });

    legacy.exec("UPDATE action_items SET sort_order = 3");
    await expect(migrate(adapter)).resolves.toBeUndefined();
    expect(legacy.prepare("SELECT sort_order FROM action_items").get().sort_order).toBe(3);
  });
});

describe("setActionItemStarred positions", () => {
  it("puts the first star at 0 when the block is empty", async () => {
    const { A } = await seed("A");
    await setActionItemStarred(A, true);
    expect(orderOf(A)).toBe(0);
  });

  it("puts a star at 0 when the block holds only stars without a position", async () => {
    const { A, B } = await seed("A", "B");
    starWithoutOrder(A);
    await setActionItemStarred(B, true);
    expect([orderOf(A), orderOf(B)]).toEqual([null, 0]);
  });

  it("puts a star one above the lowest position, ignoring done rows", async () => {
    const { A, B, C, D } = await seed("A", "B", "C", "D");
    raw.prepare("UPDATE action_items SET starred = 1, sort_order = 5 WHERE id = ?").run(A);
    raw.prepare("UPDATE action_items SET starred = 1, sort_order = 2 WHERE id = ?").run(B);
    raw
      .prepare("UPDATE action_items SET starred = 1, sort_order = -9, status = 'done' WHERE id = ?")
      .run(C);

    await setActionItemStarred(D, true);
    expect(orderOf(D)).toBe(1);
  });

  it("keeps the place of a task that is already starred", async () => {
    const { A, B } = await seed("A", "B");
    await setActionItemStarred(A, true);
    await setActionItemStarred(B, true);
    expect([orderOf(A), orderOf(B)]).toEqual([0, -1]);

    await setActionItemStarred(A, true);
    expect(orderOf(A)).toBe(0);
  });

  it("clears the position on unstar, and a re-star gets a fresh top", async () => {
    const { A, B } = await seed("A", "B");
    await setActionItemStarred(A, true);
    await setActionItemStarred(B, true);

    await setActionItemStarred(B, false);
    expect(raw.prepare("SELECT starred, sort_order FROM action_items WHERE id = ?").get(B)).toEqual(
      {
        starred: 0,
        sort_order: null,
      },
    );

    await setActionItemStarred(B, true);
    expect([orderOf(A), orderOf(B)]).toEqual([0, -1]);
  });
});

describe("reorderStarredActionItems", () => {
  it("writes 0..n-1 in the order given and reads back through getAllOpenTasks", async () => {
    const { A, B, C } = await seed("A", "B", "C");
    for (const id of [A, B, C]) await setActionItemStarred(id, true);

    await expect(reorderStarredActionItems([C, A, B])).resolves.toEqual({
      updated: [C, A, B],
      ignored: [],
    });
    expect([orderOf(C), orderOf(A), orderOf(B)]).toEqual([0, 1, 2]);
    const open = await getAllOpenTasks();
    expect(Object.fromEntries(open.map((t) => [t.id, t.sortOrder]))).toEqual({
      [A]: 1,
      [B]: 2,
      [C]: 0,
    });
  });

  it("skips and reports unstarred, done, unknown and repeated ids, and leaves other rows alone", async () => {
    const { A, B, plain, done, other } = await seed("A", "B", "plain", "done", "other");
    for (const id of [A, B, done, other]) await setActionItemStarred(id, true);
    await completeActionItem(done);
    const before = { done: orderOf(done), other: orderOf(other) };

    const result = await reorderStarredActionItems([B, plain, done, "missing", A, B]);

    expect(result).toEqual({ updated: [B, A], ignored: [plain, done, "missing", B] });
    expect([orderOf(B), orderOf(A)]).toEqual([0, 1]);
    expect(orderOf(plain)).toBeNull();
    expect(orderOf(done)).toBe(before.done);
    expect(orderOf(other)).toBe(before.other);
  });

  it("runs in one transaction: a failed write leaves every position as it was", async () => {
    const { A, B } = await seed("A", "B");
    await setActionItemStarred(A, true);
    await setActionItemStarred(B, true);
    const db = await getDb();
    const real = db.runAsync.bind(db);
    let writes = 0;
    const spy = jest.spyOn(db, "runAsync").mockImplementation(async (sql, ...params) => {
      if (sql.includes("SET sort_order = ?") && ++writes === 2) throw new Error("disk");
      return real(sql, ...params);
    });

    await expect(reorderStarredActionItems([B, A])).rejects.toThrow("disk");
    spy.mockRestore();
    expect([orderOf(A), orderOf(B)]).toEqual([0, -1]);
  });
});

describe("positions through completion and edits", () => {
  it("complete then reopen keeps the position", async () => {
    const { A, B } = await seed("A", "B");
    await setActionItemStarred(A, true);
    await setActionItemStarred(B, true);
    await reorderStarredActionItems([A, B]);

    await completeActionItem(A);
    expect(orderOf(A)).toBe(0);
    await reopenActionItem(A);
    expect(orderOf(A)).toBe(0);
  });

  it("round-trips through getNote, and an edited title keeps the position on its new row", async () => {
    const { noteId, A, B } = await seed("A", "B");
    await setActionItemStarred(A, true);
    await setActionItemStarred(B, true);
    await reorderStarredActionItems([B, A]);
    const note = await getNote(noteId);
    expect(Object.fromEntries(note.action_items.map((i) => [i.text, i.sort_order]))).toEqual({
      A: 1,
      B: 0,
    });

    await updateNote({
      ...note,
      action_items: note.action_items.map((i) => (i.text === "A" ? { ...i, text: "A2" } : i)),
    });

    const edited = raw
      .prepare("SELECT id, starred, sort_order FROM action_items WHERE text = 'A2'")
      .get();
    expect(edited.id).not.toBe(A);
    expect(edited).toMatchObject({ starred: 1, sort_order: 1 });
    expect(orderOf(B)).toBe(0);
  });

  it("a date-only edit keeps the position on the same row, and an unstarred task stays without one", async () => {
    const { noteId, A } = await seed("A", "plain");
    await setActionItemStarred(A, true);
    const note = await getNote(noteId);

    await updateNote({
      ...note,
      action_items: note.action_items.map((i) => ({ ...i, due_date: "2026-12-25" })),
    });

    expect(orderOf(A)).toBe(0);
    expect(
      raw.prepare("SELECT sort_order FROM action_items WHERE text = 'plain'").get().sort_order,
    ).toBeNull();
  });
});
