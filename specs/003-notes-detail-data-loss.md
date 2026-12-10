# Spec: NoteDetail edits never delete, restore or cross-write the user's data

**Status:** In progress (reviews passed; device check and merge pending)
**Branch:** `fix/notes-detail-data-loss` (rebased onto `main` after spec 002 was merged)

## Goal
A user editing a note on NoteDetail never loses a task they just restored, never gets a deleted task
back, and never has one note's transcript written into another. Today four tap sequences do exactly
that, silently, and the user only notices later, if at all.

## Context
Found by spec 002's adversarial review (see its Review notes). All four already exist on `main`; spec
002 moved the code into `src/hooks/useNoteDetailMode.ts` unchanged. Each was reproduced with a
screen-level test (react-test-renderer, `NoteDetailScreen`, mocked `notesRepository`), written down
here so they can become this spec's first failing tests:

1. **Another note's id while editing (High).** Render NoteDetail with `id: "A"`, press
   `note-detail-transcript`, then re-render the same screen with `id: "B"` (what a notification tap or
   a `note/<B>` link does: `navigationRef.navigate("NoteDetail", …)` reuses the focused route because
   NoteDetail has no `getId`, see `src/lib/linking.ts`). The field still holds A's transcript;
   confirming «Ενημέρωση» saves `{ id: "B", transcript: <A's text> }`. Edit mode is the same: the draft
   of A is saved, then shown under B.
2. **Undo in edit mode, then save (High).** Tick a task, wait 800 ms (the row is gone, the snackbar
   offers «Αναίρεση»), press `note-detail-edit` (enabled), press «Αναίρεση» (the snackbar still shows in
   edit mode; `reopenActionItem` runs and the task is back in `note`), press `note-detail-save`. The
   saved draft has no task, so `updateNote` (`src/db/notesWrite.js`) deletes the open row and its
   reminders are cancelled.
3. **Undo while a regenerate runs (Medium).** Tick a task, wait 800 ms, open transcript edit, confirm
   «Ενημέρωση» with `extractNote` held, press «Αναίρεση», then let `extractNote` resolve.
   `useRegenerateSummary` saves `{ ...note }` from before the undo, without the task, which deletes it.
4. **Edit during a task delete (Medium).** Call a task row's `onDelete`, press `note-detail-edit` while
   the delete runs (enabled: `isCompleting` counts completion phases only, not delete), wait 400 ms,
   save. The draft still has the deleted task, so `updateNote` inserts it again under a new id.

What they share: an edit draft or a regenerate is built from a note that changes underneath it (a
different note, an undo, a delete), and `updateNote` treats the draft as the whole truth (it deletes
open rows the draft lacks and inserts items it can't match).

## Constraints
- No db or schema change: `updateNote`'s "the draft is the whole list" rule stays. The fix is that
  NoteDetail never hands it a stale draft.
- No new path that writes a note or schedules a reminder (`reminders` skill, hooks-only).
- Home keeps its behaviour: anything changed in `useHomeCompletion` is additive.
- Spec 002's screen and hook tests keep passing; any assertion that has to change is listed and
  explained in the plan.

## Out of scope
- Changing how `updateNote` matches, deletes or inserts rows.
- `useRegenerateSummary`'s raw error text in its «Σφάλμα» alert.
- Home's own completion, undo and delete behaviour.

## Acceptance criteria
- [ ] Given NoteDetail in transcript-edit or edit mode for note A, when the screen switches to note B,
      then it shows note B in view mode, and nothing typed for A can be saved into B.
- [ ] Given a task was just completed and its «Αναίρεση» is on offer, when the user opens edit or
      transcript edit and then saves, then the task ends up as the user left it (done, or open if they
      undid it), never deleted.
- [ ] Given a regenerate is running, when a task of the note is restored meanwhile, then the
      regenerate's save keeps that task open.
- [ ] Given a task delete is running, then «Επεξεργασία» and «Επεξεργασία κειμένου» are disabled,
      and no edit saved afterwards brings the deleted task back.
- [ ] `npm run check` passes
- [ ] Verified on device (each of the four sequences above; iOS dev build, Android doesn't break)

## Open questions
All resolved by the owner on 2026-12-07: the suggested goal, constraints, out of scope and
acceptance criteria are accepted as written, and every recommendation below is approved.

- **Bug 1, how to handle another note arriving.** (a) `useNoteDetailMode` drops its mode and drafts
  when the note id changes: small and testable, but unsaved text for A is lost without a word.
  (b) Give NoteDetail a `getId` so each note gets its own screen and A's edit stays on the back stack:
  no lost text, but it changes navigation (`App.tsx`, `linking.ts`'s comment, back behaviour after a
  notification tap). **Resolved: (a)**; (b) stays a possible later navigation spec.
- **Bugs 2 and 3, the undo and an open edit.** (a) Opening edit or transcript edit dismisses the task
  snackbar, so its undo can't run under a draft (the completion simply stands). (b) Keep the undo but
  disable both edit buttons while it's on offer (about 4 s of "the button doesn't work"). (c) Rebuild
  the draft when the note changes (merging what the user typed: complex). **Resolved: (a)**; it
  closes bug 3 too, since transcript edit can't start with an undo pending and tasks aren't tappable
  there.
- **Bug 3, belt and braces.** Should `useRegenerateSummary` also save onto the latest note rather than
  the one it captured (it would touch an existing hook)? **Resolved: no**, since (a) above is chosen;
  revisit if another path can change the note during a regenerate.
- **Bug 4, how long "a delete is running" is.** It starts at the confirmation tap, before the
  `deleting` phase, because the write is awaited first. **Resolved:** `useHomeCompletion` exposes a
  busy check covering the whole delete (additive), and NoteDetail disables both edits with it, the
  same way it does for a completion.

Added by `/plan-spec` (2026-12-07):

- **Bug 1, a write for A that lands after the switch.** Resetting the mode doesn't stop a save or
  regenerate for A that is already running (both take seconds; regenerate calls OpenAI), nor an
  «Αναίρεση» re-read for A. Each one writes to A, which is correct, but then calls `setNote` with
  note A, so screen B shows A's content under B's route until it's reloaded. Nothing is written to the
  wrong note, but the first criterion ("it shows note B") fails. (a) `useNote` ignores a note whose
  id isn't the current route id, and drops a load result for an id it has left: small, inside one
  existing hook. (b) Leave it, as a display-only issue. **Resolved by the owner on 2026-12-07: (a)**,
  step 4 below is in.

## Plan
Restated goal: NoteDetail never builds an edit draft or a regenerate from a note that can change
underneath it (another note arriving, an undo, a delete), so `updateNote` is never handed a stale list.

### Files
- `src/hooks/useHomeCompletion.ts`: additive. A `deletingIds` state, set when `onDelete` starts a
  delete (after its "already busy" guard) and cleared when the row is dismissed or the delete fails;
  a new returned `isDeleting(id)`. Home doesn't read it.
- `src/hooks/useNoteDetailMode.ts`: three changes. The option `completionRunning` becomes `taskBusy`
  (a completion or a delete). A new `dropUndo` option is called whenever edit or transcript edit
  actually opens. A new `noteId` option: when it changes, mode, draft and transcript draft go back to
  view / empty in the same render.
- `src/screens/NoteDetailScreen.tsx`: `taskBusy = tasks.some(t => isCompleting(t.id) ||
  isDeleting(t.id))` feeds both the mode hook and `editDisabled`; passes `dropUndo:
  dismissTaskSnackbar` and `noteId: route.params.id`.
- `src/hooks/useNote.ts` (step 4): `setNote` drops a note whose id isn't the
  current `id`; `reload` drops a result for an id it has since left.
- Tests: `__tests__/useHomeCompletion.test.tsx`, `__tests__/useNoteDetailMode.test.ts`,
  `__tests__/NoteDetailScreen.test.tsx`, `__tests__/useNote.test.ts`; added by the review fixes,
  `__tests__/useNoteActionItems.test.ts` and `__tests__/restoreActionItem.test.ts`.
- `AGENTS.md`: `useHomeCompletion`'s `isDeleting`, the test baseline.
- Added by the review fixes: `src/hooks/useNoteActionItems.ts` and the new
  `src/lib/restoreActionItem.ts` (step 7), `useNote`'s `reload` id check (step 8).

No change to `db/`, `notesRepository`, `useSaveNote`, `useRegenerateSummary`, any component, Home,
or navigation.

### Steps (one commit each; each starts with its failing tests, run red, then the fix)
1. **Bug 4: no edit while a delete runs.** Hook tests for `isDeleting`, then the screen repro (bug 4
   in Context), run red. Add `isDeleting`, rename `completionRunning` → `taskBusy`, wire the screen.
2. **Bugs 2 and 3: opening an edit drops the undo.** Screen repros for bugs 2 and 3 and a hook test
   for `dropUndo`, run red. Add `dropUndo`; the screen passes `dismissTaskSnackbar`.
3. **Bug 1: another note resets the mode.** Screen repro for bug 1 (transcript and edit) and hook
   tests for `noteId`, run red. Add the reset to `useNoteDetailMode`.
4. **Bug 1, late writes.** `useNote` tests and a screen
   test for a regenerate for A that lands after the switch, run red. Add the guard to `useNote`.
5. **Docs.** AGENTS.md (`isDeleting`, test baseline on `npx jest` and `npx jest --no-cache`), this
   spec's Status and Review notes.

### Tests per acceptance criterion
| Criterion | Test |
|---|---|
| 1. Another note while editing | screen: transcript mode for A, re-render with `id: "B"` → B's summary in view mode, no transcript field; open transcript edit → B's transcript; confirm → saved `{ id: "B", transcript: B's text }`, never A's text. Same for edit mode with a typed summary: back in view showing B, a new edit holds B's fields. Hook: a new `noteId` drops edit mode and its draft, and transcript mode and its draft. Step 4: a regenerate for A held across the switch saves to A, and the screen still shows B; `useNote` ignores `setNote` with another id and a late load for the old id |
| 2. Undo on offer, then edit and save | screen (bug 2 repro): tick, 800 ms, open edit → no «Αναίρεση» on screen, save → `reopenActionItem` never called, the task isn't in the saved draft (done, so `updateNote` leaves the row alone: it only deletes open rows, `updateNoteActionItemWipe` covers that). Same through transcript edit. Undo *before* opening edit → the saved draft still holds the open task. Hook: `dropUndo` is called when either mode opens, and not when `taskBusy` or a missing note blocks it |
| 3. Restore during a regenerate | screen (bug 3 repro): tick, 800 ms, transcript edit, confirm with `extractNote` held → no «Αναίρεση» can be pressed while it runs; resolve → `reopenActionItem` never called and the save holds the note as it was when transcript edit opened. Met by making the restore impossible, as the open question decided |
| 4. Edit during a delete | screen (bug 4 repro): `onDelete` with `deleteActionItem` held → «Επεξεργασία» and «Επεξεργασία κειμένου» read disabled and do nothing; resolve, 300 ms → enabled, the task is gone, and an edit saved now has no task. A failed delete re-enables both with the task still there. Hook: `isDeleting` is true from `onDelete` to the dismiss, also while waiting on a mid-completion write; false after a failure; with reduced motion, false once the write resolves; a repeated delete changes nothing |
| `npm run check` | every step |

Existing tests: no assertion changes. The `useNoteDetailMode` tests' harness passes the renamed
`taskBusy` and the two new options (`noteId`, `dropUndo`); the test named "…mid-completion" keeps its
assertions with `taskBusy: true`.

On device (iOS dev build; Android doesn't break): each of the four Context sequences. Bug 1 through
a scheduled reminder notification for note B tapped while note A is in transcript edit; the step-4
case by tapping it while A's «Ενημέρωση» is running.

### Risks
- **Lost undo:** opening an edit within ~4 s of ticking a task now takes the «Αναίρεση» away. That is
  the decision (open question 2, (a)); the task stays done, nothing is deleted.
- **Lost text on a note switch:** unsaved text for A is dropped without a word (decision (a), bug 1).
- **Reset in render:** the `noteId` reset uses React's "adjust state when a prop changes" pattern
  (compare with the previous id held in state, set state during render), so no frame shows A's draft
  under B. If the React Compiler lint rules refuse it, fall back to an effect plus a guard that hides
  and refuses a draft opened for another id; I'll say so in the commit.
- **Home:** `isDeleting` adds one state update per delete to Home's hook but nothing reads it there;
  Home's 30+ `useHomeCompletion` tests and its screen tests must stay green unchanged.
- **Stale alert:** the regenerate alert keeps the `regenerate` from the render that opened it, so a
  confirm tapped after a switch saves A's text into A, never into B (spec 002's corrected risk). With
  step 4 the screen keeps showing B.
- No db, migration, stored-data or widget change; no new write or reminder path (the `reminders`
  skill's hooks-only rule holds). No new dependencies.

### Out of scope, flagged not planned
- `showTranscript` (the view-mode transcript toggle) carries over from A to B. View-only, no data.
- An undo snackbar for A's task still showing after a switch to B: its undo reopens A's task in the
  database and re-reads B, which is correct; it only reads oddly.
- Giving NoteDetail a `getId` (the other option for bug 1), as the open question decided.

### Review fixes (added 2026-12-07, after `/review-spec`; the owner asked for findings 1 and 2)
6. **Finding 1: no edit while any task is busy.** Screen test first: tick, 800 ms, «Αναίρεση» with
   the reopen held, then «Επεξεργασία» (and «Επεξεργασία κειμένου») must read disabled and do
   nothing; once the reopen lands, an edit saved keeps the task open. Then `useHomeCompletion`'s
   `isDeleting(id)` becomes `isAnyTaskBusy` (any row with a phase, or a delete in progress): with it
   the undo of a task no longer in the note counts too. NoteDetail's `taskBusy` is that boolean.
   Step 1's `isDeleting` tests become `isAnyTaskBusy` tests (they're this branch's own), plus undo
   and completion cases. `isDeleting` goes, since nothing else would read it.
7. **Finding 2: a restored task always comes back into the note.** Tests first (`lib` helper, hook,
   screen: the adversary's star-during-re-read sequence, and a failed re-read). `reopen` stops
   replacing the whole note with its re-read, which is why a newer write had to make it drop the
   result; it puts back only the reopened item, from the re-read, in its stored order, and keeps
   every other item as the screen has it. A new pure `lib/restoreActionItem.ts` does that merge.
   With nothing left to protect, `useNoteActionItems`' `generation` counter goes. If the re-read
   fails, or doesn't hold the task, `reopen` calls `useNote`'s `reload` (passed in by the screen):
   the screen reloads, and if that fails too it shows the load error, so no stale note can be
   edited. `reopen` still resolves true: the task is reopened in the database.

### Second review fixes (added 2026-12-10; the two must-fixes)
8. **An undo for A that lands after B arrives.** Tests first: the screen sequence (hold the
   reopen, render `nA`, tick, 800 ms, «Αναίρεση», show `nB`, release) with A's re-read holding the
   task, failing, and lacking it: B shows, without `a1`, and an edit save of B has no `a1`. Plus a
   hook test (`reopen` leaves another note alone) and a `useNote` test (a reload kept from the old
   id neither reads nor sets "loading"). Then `reopen` restores only when `prev.id === fresh.id`,
   and `useNote`'s `reload` returns before touching status when its id is no longer current, which
   makes the fallback reload a no-op for a note the screen has left.

## Review notes
Implementation notes (2026-12-07):
- Done in the planned 5 steps, one commit each. Every fix step started from its failing tests, run
  red first for the reason in Context: step 1, «Επεξεργασία» enabled during the delete; step 2,
  «Αναίρεση» still on offer after an edit opened (with that check removed, the undo ran and reopened
  the task the save then dropped); step 3, A's transcript field and edit form still showing under
  B; step 4, A's content shown under B after a late regenerate or save.
- Step 3: the reset during render passed the React Compiler lint rules, so the planned fallback
  wasn't needed.
- Step 4, a small change from the plan: a failed load for an id the screen has left is still
  logged (`[useNote:reload] failed`, per AGENTS.md "never swallow an error"), it just sets no error
  status. Also added beyond the plan's list: a screen test for an edit save for A landing after the
  switch (the plan named only the regenerate case), since `useSaveNote` re-reads and calls
  `setNote` the same way.
- AGENTS.md: `isDeleting`, a NoteDetail invariant bullet for the four guards, the test baseline.
- No existing assertion changed. `useNoteDetailMode`'s harness passes `taskBusy` (renamed from
  `completionRunning`), `noteId` and `dropUndo`, and can re-render with new options; `useNote`'s
  harness can change the id.
- Test baseline: 131 suites / 1552 tests → 131 / 1577 (+6 `useHomeCompletion`, +5
  `useNoteDetailMode`, +4 `useNote`, +10 screen), on both `npx jest` and `npx jest --no-cache`.
- Still open: device verification (the four Context sequences, plus a notification tap for B while
  A's «Ενημέρωση» runs).

Review (2026-12-07, `/review-spec`: spec-checker, adversary, security-reviewer):
- **Security:** no findings. No data leaves the device, no new logs, no new packages.
- **Spec check:** every criterion, constraint and out-of-scope item met on the tested sequences;
  only device verification open. Low: criterion 4's "no edit saved afterwards" is tested through an
  edit save, not a regenerate (same code path).
- **Adversary**, each reproduced with a screen test and checked against the code:
  1. High, breaks criterion 2: «Αναίρεση» tapped first, then «Επεξεργασία» before the reopen lands.
     The edit was enabled, because `taskBusy` only asked about tasks in the note and the task being
     undone had already been dismissed; saving deleted the restored task and cancelled its new
     reminder. Same through transcript edit. Not covered by the plan's tests, which used the
     other tap order.
  2. Medium, older than this spec: an undo whose re-read is overtaken by another write (a star or a
     completion of another task of the note) or fails leaves the restored task open in the database
     but missing from the note; the next edit save or regenerate deletes it.
  3. Low (also raised by spec-checker): a save or regenerate for A that lands after the switch to B
     closes B's open edit and drops what was typed for B; B's transcript edit shows A's regenerate
     as running, and A's failure alert shows over B. Nothing stored is lost.
  4. Low (also raised by spec-checker): the first render after the switch still shows A in view
     mode, edits enabled, until `useNote`'s effect runs; a tap there edits A and saves to A.
  5. Low, older than this spec: B's "not found" / error screen keeps A's date in the header.
- **What the flow caught that the implementation missed:** finding 1, the reverse tap order of bug 2,
  which the plan's tests didn't try.
- Owner decision: fix 1 and 2 on this branch (steps 6 and 7 below); 3–5 left for a follow-up.

Review fixes (2026-12-07, steps 6 and 7, one commit each, tests run red first):
- Step 6: `useHomeCompletion`'s `isDeleting(id)` became `isAnyTaskBusy` (any row with a phase, or a
  delete in progress), and NoteDetail disables both edits with it. Red first: «Επεξεργασία» enabled
  while an undo's reopen was held. Step 1's `isDeleting` tests moved to it, with completion and undo
  cases.
- Step 7: `reopen` puts back only the reopened row (new `lib/restoreActionItem.ts`), drops the
  `generation` counter, and calls `useNote`'s `reload` when the re-read fails or lacks the task.
  Red first: the task missing from the screen after a star during the re-read, after a failed
  re-read, and no error screen when the reload failed too.
- Assertion changes in tests that existed before step 6, all where the old assertion encoded the
  bug: `useNoteActionItems` "reopens the task and re-reads the note" compares with `toEqual` (the
  note is now a merged copy); "drops a re-read that a newer completion overtook" became "a re-read
  that a newer completion overtook brings back only the reopened row" (a1 now comes back, a dismissed
  a2 still doesn't). Setup only: `editThenCompleteTask`'s harness passes `reload`.
- Test baseline: 131 / 1577 → 132 suites / 1592 tests (+6 `restoreActionItem`, +2 net
  `useHomeCompletion`, +3 net `useNoteActionItems`, +4 screen), on both `npx jest` and
  `npx jest --no-cache`.
- Left for a follow-up, as decided: review findings 3–5.
- Still open: device verification. Add to the list: tick a task, tap «Αναίρεση», then tap
  «Επεξεργασία» at once (it should do nothing until the row is back).


Second review (2026-12-07, `/review-spec` after steps 6 and 7): **not passed, do not merge yet.**
- **Security:** no findings.
- **Must fix 1 (spec-checker + adversary, reproduced):** an «Αναίρεση» on note A whose re-read lands
  after note B has loaded puts A's task into B. `reopen` writes through an updater
  (`setNote(prev => restoreActionItem(prev, freshA, id))`) and `useNote.setNote` lets every
  updater through, so `prev` is B. Saving an edit or regenerate of B then inserts the task under B
  (`updateNote` can't match it). Breaks criterion 1; step 7 reopened what step 4 had closed.
  Fix direction: in `reopen`, restore only when `prev.id === fresh.id`.
- **Must fix 2 (adversary, reproduced):** same sequence, but A's re-read fails or lacks the task:
  `reopen` calls the `reload` it captured (A's). `reload` sets status "loading" before its id
  check, then returns early because the screen is on B, so B stays blank with no retry. Fix
  direction: `reopen` reloads only when the screen still shows the re-read note, and `reload`
  checks the id before touching status (or sets "loading" only for the current id).
- Low: an undo for A tapped after B fully loaded (A's snackbar carried over) makes B reload and
  flash blank; no data touched. Low: the plan's Files list still says `useNoteActionItems` is
  unchanged (step 7 changed it).
- Next: step 8 for the two must-fixes, failing tests first (the adversary's repro: hold
  `reopenActionItem`, render `nA`, tick, 800 ms, «Αναίρεση», re-render `nB`, resolve; expect B has
  no `a1` and an edit save of B has no `a1`; and the failing-re-read variant, expect B's summary
  still shows), then `npm run check`, a short re-review, push, PR, merge after CI and device check.

Second review fixes (2026-12-10, step 8, one commit, tests run red first):
- Red first, for the reviewed reasons: `a1` shown under B after the re-read (must fix 1); B blank
  ("loading") after a failed re-read or one without the task (must fix 2); the hook test's note
  replaced by the restored copy; the `useNote` test's status "loading".
- `reopen`'s updater restores only into the note it re-read (`prev?.id === fresh.id`), otherwise
  leaves the note as it is. The reload fallback is unchanged in `reopen`: `useNote`'s `reload`
  now returns at once when its id is no longer the screen's, before setting "loading", so the old
  note's reload can't touch B. A reload for the current id (the retry button, the fallback while
  A is still shown) behaves as before.
- The plan's Files list now names `useNoteActionItems` and `restoreActionItem` (the low finding).
- Still left, low: an undo for A tapped only after B fully loaded (A's snackbar carried over)
  re-reads B, finds no `a1` and reloads B, a short blank flash; no data touched.
- No existing assertion changed. Harness only: `useNoteActionItems`' harness can show another note;
  the screen tests' `showNote` / `renderNoteA` moved up to the spec 003 describe, unchanged.
- Test baseline: 132 / 1592 → 132 suites / 1597 tests (+1 `useNote`, +1 `useNoteActionItems`,
  +3 screen), on both `npx jest` and `npx jest --no-cache`.
- Next: a short re-review, then push, PR, merge after CI and device check.

Step 8 re-review (2026-12-10, spec-checker and adversary on `bee2e54`): **passed.**
- **Spec check:** both must-fixes met, each covered on its own (with either fix reverted, only
  its tests fail); checks green, 132 / 1597 on both jest runs; no existing assertion changed;
  constraints and out of scope respected. Low, docs: the plan's Tests list missed two files (fixed).
- **Adversary:** nothing breaks. Passing scratch tests for A → B → A (re-read with the task, and
  failed), a re-read landing while B still loads, and B's load failing then retried; mount, id
  change, StrictMode, the retry button and step 7's fallback reasoned through unaffected.
- Low, by choice: `reopen` still calls `reload` every time; only `reload`'s id check guards it
  (one of the review's two suggested guards, enough per the tests). An undo tapped in the very
  first render after a switch, with a failed re-read, makes B reload and flash blank; no data.
- Low, theoretical, not a regression (before step 8 the same sequence lost the row too): undo on A
  with the reopen held, switch to B, back to A, and A's load reads before the reopen write but
  resolves after the re-read. A then shows without `a1`, and an edit save would delete it. Needs
  out-of-order reads, which one expo-sqlite connection likely doesn't do (not confirmed). Fix
  direction if ever wanted: drop a load result older than a newer `setNote` for the same id.
- Left for a follow-up with review findings 3–5: both lows above and the carried-over undo flash.
- Next: push, PR, merge after CI and the device check.
