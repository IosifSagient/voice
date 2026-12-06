// expo-sqlite's async API over an in-memory node:sqlite database (Node >= 22.5),
// so db tests run the app's real schema, migrations and SQL.
//
//   jest.mock("expo-sqlite", () => require("./helpers/expoSqliteMock").createExpoSqliteMock());
//   const raw = () => jest.requireMock("expo-sqlite").raw; // the DatabaseSync, for assertions
//
// `raw` is the most recently opened database.
function createExpoSqliteMock() {
  const { DatabaseSync } = require("node:sqlite");
  const mock = { raw: null };
  // expo-sqlite accepts params spread or as one array.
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
}

module.exports = { createExpoSqliteMock };
