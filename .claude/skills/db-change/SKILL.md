---
name: db-change
description: Safely change the on-device SQLite schema or repair stored data in the Ask Lisa app (new column, new table, data backfill, FTS change). Use whenever src/db/connection.js, a stored JSON shape, or notes_fts changes. Users' notes exist only on their phones, so a broken migration loses data that can't be restored.
---

# Changing the database

The database lives only on the user's phone. There is no server copy and no backup. Treat every change
as risky: use the full spec flow (`/new-spec` → `/plan-spec` → `/implement-spec` → `/review-spec`).

## Where things are
- `src/db/connection.js`: schema (`notes`, `action_items`, `notes_fts`), `migrate()`, `backfill()`,
  `getDb()` / `initDb()`.
- Other submodules by responsibility (see AGENTS.md → Persistence). Everything is exported through
  `src/db/index.js`; nothing outside `db/` imports a submodule directly.
- `src/services/notesRepository.ts` is the only caller from app code.

## Adding a column
1. Add the idempotent `ALTER TABLE … ADD COLUMN …` to the unconditional list in `migrate()`. It runs on
   every launch; "column already exists" is swallowed. Give it a `DEFAULT` that old rows can live with.
2. Add the column to `CREATE TABLE` too, so a fresh install gets it without the ALTER.
3. Update the read path (`hydrateNote` in `shared.js`, or the query's `SELECT`) and the write path.
4. Old rows have `NULL` (or the default): every reader must handle it.

## Rewriting existing data (one-time repair or backfill)
1. Put it behind the next `user_version` (currently 5 → the next gate is `< 6`), after the existing gates.
2. Do the rewrite, then `PRAGMA user_version = N` as the last statement of the gate.
3. It must be safe to run on a database where it half-ran (the app was killed mid-way).
4. Bump "Current `user_version`" and the gate list in AGENTS.md → Migration state.

## Search index (`notes_fts`)
`notes_fts` is an external-content FTS5 table: it is **not** updated automatically. Every write path in
`notesWrite.js` that inserts, updates or deletes a note must delete + insert the FTS row with
`toKey()`-normalized text in the same transaction. Changing what's indexed needs a `user_version` gate
that rebuilds the index (see gate `< 4`).

## Invariants to keep
- `people_normalized_json`: `key` must serialize before `display` (the person-tag `LIKE` depends on it).
- `action_items.short_title`: only `saveNote` writes it, only `getOpenActionItemsForWidget` reads it.
- `action_items.starred`/`sort_order`: written only by `setActionItemStarred`,
  `reorderStarredActionItems` and `updateNote`'s insert path.
- A write that removes or replaces an action item returns `ReminderIds` so the caller can cancel the
  device reminder. `db/` never imports expo-notifications or expo-calendar.
- A method in `notesRepository` that changes the open-task set calls `scheduleWidgetSync()`.

## Tests (required)
- Each `user_version` gate gets its own isolated test: open a database at the previous `user_version`,
  insert rows in the old shape, run `migrate()`, assert the rewrite and the new `user_version`. Run
  `migrate()` twice to prove it's idempotent. See `__tests__/topicsMigration.test.js` and
  `__tests__/ftsMigration.test.js`.
- Write paths: assert the base table and `notes_fts` agree after insert, update and delete
  (`__tests__/ftsSync.test.js`).
- db tests run real SQL through `node:sqlite` (Node ≥ 22.5); see the `testing` skill.

## Before merging
`npm run check`, then on device: install the build over an existing install that has real notes (not a
fresh install) and check old notes, tasks, reminders and search still work.
