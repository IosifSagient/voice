# Spec: Notes list and note detail get their data through hooks

**Status:** In progress (device check pending)
**Branch:** `refactor/notes-data-hooks`

## Goal
Nothing changes for the person using the app. In the code, the Notes list and the note detail
screens stop calling `notesRepository` themselves and get their data through hooks, like every
other screen. That closes the last break of the layer rule ("screens hold only view-level state"),
removes three near-copies of the notes-loading code from `NotesListScreen`, and lets lint forbid a
screen from importing a service from now on.

## Context
- `NotesListScreen` loads notes in three places (`search`, the focus load, `onRefresh`), each
  calling `notesRepository.search` / `listAll` and setting `notes`, the chip snapshot and `error`.
- `NoteDetailScreen.saveEdit` calls `notesRepository.save(draft)` and then `applyReminderDiff`.
- `useNote` already loads one note for NoteDetail; `useDeleteNote`, `useNoteActions` are the
  existing pattern for note hooks.
- The list's entry animation bookkeeping (`computeEntryPlan`) must see each new result set before
  it renders (`ANIMATION_SPEC.md` NOTES).

## Constraints
- Behaviour-preserving: same notes, same order, same chips, same errors, same animations, same
  reminders after an edit. Existing screen tests keep passing without changing what they assert.
- The chip set still comes only from an unfiltered fetch, never from a search result
  (LOCKED DECISION 4), and the chip still narrows the fetched notes without a new query
  (LOCKED DECISION 1).
- Reminder cancelling after an edit stays in a hook (`reminders` skill, hooks-only scheduling).
- After the change, ESLint forbids `src/screens` from importing `src/services` and `src/db`.

## Out of scope
- Changing what the screens look like or how search works.
- Splitting the rest of `NoteDetailScreen` (that's a later spec).
- `RecordScreen`, `App.tsx`, `PipelineRunProvider`.

## Acceptance criteria
- [ ] No file in `src/screens/` imports `notesRepository` (or any service / db module), and lint
      fails if one does.
- [ ] Given notes exist, when the Notes tab opens, gets focus again, or is pulled to refresh, then
      the list shows the same notes and chips as before, and pull-to-refresh replays the entry stagger.
- [ ] Given the user types a query, then the list shows the search results and the chips don't change;
      when the query is cleared, the full list and the chip snapshot come back.
- [ ] Given loading or searching fails, then the error shows as before and is logged with a
      `[useNotesList:…]` tag.
- [ ] Given the user edits a note and saves, then the note is saved, removed or changed tasks'
      reminders are cancelled/rescheduled exactly as before, and the screen returns to view mode.
- [ ] `npm run check` passes
- [ ] Verified on device (Notes tab: open, search, chip, pull to refresh; edit and save a note
      with a reminder)

## Open questions
All resolved by the owner on 2026-12-06 (recommendations approved):
- ~~Failed save in `saveEdit`.~~ **Resolved:** catch and log, following `completeTask`
  (`src/hooks/taskCompletion.ts`): `useSaveNote` resolves `false` only when the write itself fails
  (screen stays in edit mode, as today) and never rejects. If the save succeeds but
  `applyReminderDiff` throws, it logs `[useSaveNote:saveNote] reminders failed` and still returns to
  view mode, since the note is saved.
- ~~Log-tag assertions vs "tests keep passing unchanged".~~ **Resolved:** the two
  `toHaveBeenCalledWith` strings in `__tests__/NotesListScreen.test.tsx` change to the
  `[useNotesList:…]` tags; nothing else in either screen test changes.
- Existing behaviour kept as-is, noted so nobody "fixes" it inside this refactor: the focus load
  always fetches the full list even when the search box still holds a query; a refresh failure keeps
  the stale list while a load/search failure clears it; search-as-you-type has no guard against an
  older, slower query landing after a newer one.
- ~~File scope.~~ **Resolved:** `AGENTS.md` and `.claude/skills/reminders/SKILL.md` are updated in
  the same change so the docs stay true.

## Plan

### Files
- `src/lib/noteEntryPlan.ts` (new): the entry-stagger math lifted out of `computeEntryPlan` as a
  pure function (`notes`, ids already seen, first load / pull-to-refresh flag → delay map + new seen
  set). Pure logic belongs in `lib/` with a test (AGENTS.md → Functions).
- `src/hooks/useNotesList.ts` (new): owns `notes`, the chip snapshot, `error`, the initial-loading
  flag, `refreshing` and the entry-plan refs; exposes `load()` (focus), `search(q)`, `refresh(q)`,
  `entryDelayOf(id)`, `entryToken`. One private fetch helper replaces the three near-copies; the
  three callers differ only in restagger, clear-on-error and log tag (`[useNotesList:load|search|refresh]`).
  The plan and `setNotes` happen in the same function, so the new plan lands in the same render as
  the new notes (ANIMATION_SPEC NOTES). Imports no navigation (`useRefreshOnActive` stays the only
  hook that does): the screen keeps `useFocusEffect` and calls `load`.
- `src/hooks/useSaveNote.ts` (new): `useSaveNote(setNote)` → `saveNote(draft): Promise<boolean>`:
  `notesRepository.save` → `applyReminderDiff` → `setNote(draft)`. Same shape as
  `useRegenerateSummary(note, setNote)`; keeps reminder work in a hook.
- `src/screens/NotesListScreen.tsx`: drops `notesRepository`, the refs and the three loaders; keeps
  only view state (query, active chip, sheet open, pending action). Chip derivation and chip
  filtering stay here unchanged (LOCKED DECISIONS 1 and 4: the chip still narrows `notes` in memory).
- `src/screens/NoteDetailScreen.tsx`: drops `notesRepository` and `applyReminderDiff`; `saveEdit`
  calls `saveNote(draft)` and leaves edit mode only when it resolves `true`.
- `eslint.config.js`: new zone, target `./src/screens`, from `./src/services` and `./src/db` (barrel
  included); `./src/screens` comes out of the "db only through its barrel" zone's targets, now covered.
- `__tests__/NotesListScreen.test.tsx`: only the two log-tag strings change (see Open questions).
- `AGENTS.md`, `.claude/skills/reminders/SKILL.md`: layer rule, hooks/lib lists, HOOKS-ONLY caller
  list (the screens out, `useSaveNote` in), test baseline.

### Steps (one commit each)
1. **Entry plan to lib.** Write `__tests__/noteEntryPlan.test.ts` first, then
   `lib/noteEntryPlan.ts`; `NotesListScreen` calls it from its existing `computeEntryPlan`. No
   behaviour change; screen tests unchanged and green.
2. **`useNotesList`.** Write `__tests__/useNotesList.test.ts` first, then the hook, then switch
   `NotesListScreen` to it and update the two log-tag assertions. Screen tests green otherwise unchanged.
3. **`useSaveNote`.** Write `__tests__/useSaveNote.test.ts` first, then the hook, then switch
   `NoteDetailScreen.saveEdit`. Add the save-failure case to `NoteDetailScreen.test.tsx`
   (new test, existing ones untouched).
4. **Lint gate.** Add the zone; add `__tests__/layerRules.test.ts` that runs ESLint's Node API
   (`lintText` with a `src/screens/…` file path) on a screen importing `../services/notesRepository`
   and `../db`, expecting `import/no-restricted-paths` errors, and on one importing a hook, expecting
   none. If ESLint won't load under the `jest-expo` preset, drop the test and record a manual check
   (bad import added, `npm run lint` fails, reverted) in Review notes instead.
5. **Docs.** AGENTS.md and the reminders skill; new test-count baseline from `npx jest` and
   `npx jest --no-cache`.

### Tests per acceptance criterion
- *No screen imports a service/db; lint fails if one does:* `layerRules.test.ts` (step 4), plus
  `npm run lint` over the repo.
- *Open / focus / pull-to-refresh show the same notes and chips; refresh replays the stagger:*
  existing `NotesListScreen.test.tsx` (unchanged); `useNotesList.test.ts`: `load` sets notes and
  snapshot, `refresh` with an empty query updates the snapshot and gives the first 8 ids a staggered
  delay with a new token; `noteEntryPlan.test.ts`: first load / refresh stagger the first
  `STAGGERED_CARD_COUNT`, an incremental update animates only never-seen ids with delay 0, empty input.
- *Search shows results, chips don't change; clearing restores list and snapshot:* existing tag-filter
  tests ("the sheet does not change while searching"); `useNotesList.test.ts`: `search("…")` leaves
  the snapshot untouched, `search("")` and `search("   ")` call `listAll` and reset it; refresh mid-search
  keeps the snapshot.
- *Load/search failure shows the error and logs `[useNotesList:…]`:* existing failure tests with the
  new tags; `useNotesList.test.ts`: load and search failures clear `notes` and set `error`, refresh
  failure keeps `notes`, each logs its own tag; `notesLoading` turns false after a failed load.
- *Edit + save: saved, reminders cancelled/rescheduled as before, back to view mode:* existing
  `saveEdit` screen tests (unchanged); `useSaveNote.test.ts`: save then diff applied in order, then
  `setNote(draft)`, resolves `true`; save rejects → resolves `false`, no reminder calls, no `setNote`,
  logged; diff fails after save → per the open question.
- *`npm run check` passes:* run at every step.
- *Verified on device:* owner, after step 5 (gestures, the stagger itself and real reminders can't be
  proven under Jest).

### Risks
- **Stagger timing.** If the plan and `setNotes` end up in different renders, rows animate a frame
  late or not at all. Mitigated by computing both in the same hook function; step 1's pure tests pin
  the math, on-device check pins the feel.
- **Stale closures.** `search(query)` is called from the delete callback inside an effect and from
  the retry button; the hook's functions must be stable (`useCallback` over refs) so
  `useFocusEffect` doesn't refire every render and the delete callback doesn't use an old query.
- **Edit save path (stored data, reminders).** The diff/reminder sequence moves verbatim; only the
  error handling changes, per the open question. A wrong order (e.g. `setNote` before the diff) would
  not lose data but could show a note whose reminders weren't cleaned; the hook test pins the order.
- **Lint zone overlap.** Removing `./src/screens` from the barrel zone must not loosen anything for
  hooks/services/App.tsx; `layerRules.test.ts` and a full `npm run lint` cover it.
- No migration, no schema or stored-data change, no new native module (no new dev build needed).

### New dependencies
None.

### Out of scope, flagged not planned
- The behaviours listed under Open questions (focus load ignoring the query, no out-of-order
  guard on search) stay as they are.
- The rest of `NoteDetailScreen` (538 lines, over the ~300 guideline) and `NotesListScreen`'s
  action-sheet effect: a later spec.

## Review notes
Implementation notes (2026-12-06):
- Small deviation inside step 2: instead of entry-plan refs, `useNotesList` keeps the notes, their
  entry delays and the entry token in one state value. Same behaviour; it makes "the plan lands in
  the same render as the notes" true by construction and avoids reading refs during render.
- `layerRules.test.ts` runs ESLint under Jest (node environment) with the repo config passed in, so
  no manual lint check was needed.
- Not verified yet: on device (Notes tab: open, search, chip, pull to refresh; edit and save a note
  with a reminder).

Review (2026-12-06, `/review-spec`, range `dad43c0..HEAD`: spec-checker, adversary, security-reviewer):
- **spec-checker:** every acceptance criterion MET except the device check. Caught two stale
  comments (`NotesListScreen` still named `entryPlanRef`; `reminderDiff.ts` still named
  NoteDetailScreen's save handler): **fixed**. Noted the hook returns an `entryDelays` Map rather
  than the planned `entryDelayOf(id)`: same behaviour, kept. Noted two doc edits beyond the spec
  (`useDeleteNote` added to the reminder-caller list, a stale AGENTS.md note removed): both correct, kept.
- **adversary (High, pre-existing, carried into `useSaveNote`):** after an edit the screen showed the
  draft, whose ids the save had made stale. Ticking a task with an edited title completed a deleted
  row and left the real one open on Home and in the widget; ticking a task with an edited due date
  cleared the new notification's id, so it fired for a done task; an added task didn't show until
  reopen. **Fixed on this branch at the owner's request:** `useSaveNote` re-reads the note after
  the reminder step and shows that (the draft only if the re-read fails or finds nothing, logged
  `[useSaveNote:savedNote]`). `__tests__/editThenCompleteTask.test.ts` reproduces all three on the
  real schema. This is a behaviour change beyond the pure refactor: after a save, tasks show in
  stored order (`created_at`), as they do on reopen.
- **adversary (Medium, pre-existing, not fixed):** if a reminder call fails partway through
  `applyReminderDiff`, the rest of the diff is skipped and saving again won't redo it (the diff is
  empty). Now logged instead of an unhandled rejection. Candidate for its own spec.
- **security-reviewer:** no issues: nothing new leaves the device, logs carry no note text, the
  lint change loosens nothing.
- Also seen: Jest prints "A worker process has failed to exit gracefully" (the run still passes);
  first seen after step 1, not checked against `dad43c0`. A same-millisecond ordering flake in the
  new end-to-end test was found by repeated `--no-cache` runs and fixed before the commit was pushed.
