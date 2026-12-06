---
name: testing
description: How to write and structure tests in the Ask Lisa app (Jest via jest-expo, real-SQL db tests on node:sqlite, react-test-renderer render tests, hook tests). Use when adding, changing or fixing tests, or when turning a spec's acceptance criteria into tests.
---

# Testing conventions

Run: `npm test` (all), `npx jest __tests__/TaskRow.test.tsx` (one file), `npm run check` before done
(typecheck + lint + tests; the pre-push hook and CI run the same).

## Where tests live
All tests are in root-level `__tests__/`, one file per module or behaviour, named after it:
`<moduleName>.test.ts(x)`, or a behaviour name for cross-module flows (`personTagEndToEnd`,
`updateNoteActionItemWipe`). New tests are TypeScript.

## Kinds of test
- **Pure logic** (`src/lib`, `src/config`, parsing in services): plain input → output. Fastest; prefer
  pushing logic here so it can be tested this way.
- **db** (`src/db/`): real SQL through the real schema. Mock `expo-sqlite` with the shared
  in-memory `node:sqlite` adapter (Node ≥ 22.5):
  `jest.mock("expo-sqlite", () => require("./helpers/expoSqliteMock").createExpoSqliteMock());`
  and assert through `jest.requireMock("expo-sqlite").raw`; see `__tests__/starredPersistence.test.js`.
  Assert on what's in the tables, `notes_fts` included. Some older db tests use hand-written SQL
  fakes: don't copy them, new tests use the real adapter.
- **Shared test helpers** live in `__tests__/helpers/` (ignored as test files by Jest).
- **Services**: mock the edges only: `openaiClient`, `notesRepository`, `notifications`, `calendar`,
  `widgetSync`. Never mock the function under test or its pure helpers.
- **Hooks**: render a tiny harness component with `react-test-renderer`, drive it through `act()`,
  mock the services it calls; see `__tests__/useAllTasks.test.ts`.
- **Components and screens**: `react-test-renderer` + `act`. Find by `accessibilityLabel`/testID, press
  through `props.onPress`. Mock `@expo/vector-icons` (its font loads outside `act`) and
  `useReducedMotionPreference`; see `__tests__/TaskRow.test.tsx`.
- **Migrations**: each `user_version` gate has its own isolated test (`db-change` skill).

Native-only behaviour (gestures, haptics, VoiceOver focus, real notifications, the widget) can't be
proven here: list it in the spec under "Verified on device".

## Principles
- Tests come from the spec's acceptance criteria: at least one test per criterion, named so a reader can
  match it.
- Write the failing test first, run it, see it fail for the right reason, then implement.
- Test behaviour (what the user sees, what's in the database, what got scheduled), not private details.
- Greek test data (`"Να πάρω τον γιατρό"`, accented and unaccented names) is welcome: it catches
  normalization bugs.
- Fixed dates (`new Date(2026, 10, 3, 10, 0)`) and fake timers, never the real clock. Mind
  Europe/Athens vs UTC.

## Naming and shape
- `describe("<function or component>")`, then `it("<does what> when <state>")` in plain English.
- Arrange / act / assert. Several `expect`s on one result are fine.
- Mock variables used inside `jest.mock` factories must start with `mock` (Jest's hoisting rule).

## Always cover
- Happy path.
- Empty input: no notes, no tasks, empty and whitespace-only text.
- Failure: the service/db call rejects → the hook surfaces `error`, nothing is half-written, the
  failure is logged with its `[module:function]` tag.
- Permission denied/undetermined for notifications or calendar → no-op, never throws.
- Write paths: device reminders are cancelled for removed tasks; the widget sync is scheduled.

## Don'ts
- Don't delete or weaken an existing test to make new code pass. Flag it.
- Don't use real timeouts or sleeps. Await the promise or advance fake timers.
- Don't snapshot whole screens; assert the specific thing that matters.

## Baseline
AGENTS.md → Roadmap records the current suite/test count. A different count after your change must be
explained by the tests you added or removed; update the number in the same commit.
