# Spec: Split NoteDetailScreen into hooks and components

**Status:** In progress (review pending)
**Branch:** `refactor/notes-detail-split`

## Goal
Nothing changes for the person using the app. `NoteDetailScreen` drops under ~300 lines: its logic
moves into hooks and each mode's JSX (view / edit / transcript) into components, so the screen is
safer and easier to change.

## Context
- `src/screens/NoteDetailScreen.tsx` is 537 lines, against AGENTS.md's ~300-line guideline. Spec 001
  moved its data loading and saving into hooks and left the rest for this spec.
- It holds three modes (`view` / `edit` / `transcript`) in one file. View mode has the summary, tasks,
  people, topics, the transcript toggle and six action rows. Edit mode is `NoteEditForm` plus nine
  inline draft-update callbacks. Transcript mode is the field plus the regenerate confirmation.
- Logic in the screen today: the edit draft (`draft`, `updateDraft`, enter/save/cancel), the
  transcript draft and regenerate flow, the delete and regenerate `Alert`s, `completionRunning`
  (blocks edit while a task is completing), the "one snackbar, newest wins" arbitration between task
  and copy messages, and the Android-only keyboard avoidance.
- `ActionRow` is a private subcomponent at the bottom of the screen file.
- Existing pattern: spec 001 (`useNotesList`, `useSaveNote`) and `HomeScreen` + `StarredTaskBlock`.

## Constraints
- Behaviour-preserving: same screens, Greek texts, testIDs and accessibility labels. The existing
  `__tests__/NoteDetailScreen.test.tsx` keeps passing without changing what it asserts.
- Saving stays where it is: the edit save and its reminder diff stay in `useSaveNote`, regenerate in
  `useRegenerateSummary`. No new path that writes a note or schedules a reminder.
- New components get everything through props and import no hook, service or `db/` (layer rules).
- `NoteDetailScreen.tsx` ends under 300 lines, and no new file is over 300.

## Out of scope
- Any change to how the screen looks, what it says, or its animations.
- `RecordScreen`, `SettingsScreen`, `NotesListScreen`'s action-sheet effect: later specs.
- `NoteEditForm`'s internals: it keeps its props and behaviour; only how the screen feeds it may change.
- What the existing hooks do and return: `useNote`, `useSaveNote`, `useRegenerateSummary`,
  `useHomeCompletion`, `useNoteActions`.

## Acceptance criteria
- [x] Given a note with a summary, tasks, people, topics and a transcript, when it opens, then all of
      them and the six action rows show as before.
- [x] Given a note id that doesn't exist, when the screen opens, then it shows «Η σημείωση δεν
      βρέθηκε».
- [x] Given view mode, when the user taps «Επεξεργασία», changes the note and taps «Αποθήκευση»,
      then the note is saved and the screen returns to view mode.
- [x] Given edit mode, when the save fails, then the draft stays open with what was typed.
- [x] Given edit mode, when the user taps «Άκυρο», then the draft is discarded and the note is
      unchanged.
- [x] Given transcript mode, when the user confirms «Ενημέρωση», then the summary and tags update
      and the screen returns to view mode.
- [x] Given transcript mode while regenerating, then «Άκυρο» is disabled.
- [x] Given a task is mid-completion, then «Επεξεργασία» and «Επεξεργασία κειμένου» are disabled.
- [x] Given a task snackbar is showing, when the copy snackbar appears (or the other way round), then
      the new message replaces the old one, and the replaced «Αναίρεση» can't fire later.
- [x] `npm run check` passes
- [ ] Verified on device (iOS dev build; Android doesn't break)

## Open questions
All resolved by the owner on 2026-12-07 ("do the recommended"):
- ~~Where `ActionRow` goes.~~ **Resolved:** it stays a private subcomponent inside the new
  `NoteDetailView`, its only user. No shared component until a second screen needs it; merging it with
  `TagFilterSheet`'s `FilterRow` stays out of scope.
- ~~Where the transcript toggle's state lives.~~ **Resolved:** in the screen, not in `NoteDetailView`.
  Today an expanded transcript stays expanded after a trip to edit mode and back; state inside the view
  component would reset when edit mode unmounts it.
- Noticed, not planned: `useRegenerateSummary` shows the raw `error.message` in its «Σφάλμα» alert.
  Changing it would change an existing hook's behaviour (out of scope); a candidate for a later fix.

## Plan
Restated goal: move `NoteDetailScreen`'s logic into two hooks and a pure lib helper, and each mode's
JSX into three components, so the screen drops under 300 lines with nothing changing for the user.

### Files
- `src/lib/noteDraft.ts` (new): the nine edit-draft updates (summary, task replace/remove/add, person
  remove/add, topic remove/add) as pure `(draft, …) => Note` functions, out of the screen's inline
  callbacks.
- `src/hooks/useNoteDetailMode.ts` (new): `mode`, the edit draft, the transcript draft and their
  handlers: enter/save/cancel edit, `updateDraft`, enter/cancel transcript, and the «Ενημέρωση
  περίληψης» confirmation. Gets `note`, `completionRunning`, `saveNote` and `regenerate` as inputs, so
  `useSaveNote` and `useRegenerateSummary` stay exactly as they are.
- `src/hooks/useNoteDetailSnackbar.ts` (new): the "one snackbar, newest wins" arbitration (the two
  effects and `snackbarSource`), returning which source shows.
- `src/components/NoteDetailView.tsx` (new): view mode (summary, «Εργασίες» rows, «Άτομα», «Θέματα»,
  the transcript toggle, the six action rows), with `ActionRow` private inside it.
- `src/components/NoteDetailEdit.tsx` (new): `NoteEditForm` fed through `noteDraft`, plus
  «Αποθήκευση» / «Άκυρο».
- `src/components/NoteDetailTranscriptEdit.tsx` (new): the transcript field, the warning line,
  «Ενημέρωση περίληψης» / «Άκυρο».
- `src/screens/NoteDetailScreen.tsx`: keeps the header title, the load states, the delete
  confirmation (it navigates back), the Android keyboard wrapper, `showTranscript` and the snackbar
  float; wires hooks to the three components.
- `__tests__/NoteDetailScreen.test.tsx`: new tests only; no existing assertion changes.
- `__tests__/noteDraft.test.ts`, `__tests__/useNoteDetailMode.test.ts` (new).
- `AGENTS.md`: hooks / components / lib lists, test baseline.

### Steps (one commit each)
1. **Lock today's behaviour.** Add the screen tests below that the current suite lacks. They pass
   against today's screen; they're the safety net for the moves that follow.
2. **Draft updates to lib.** `__tests__/noteDraft.test.ts` first, then `lib/noteDraft.ts`; the
   screen's inline callbacks call it.
3. **Mode hook.** `__tests__/useNoteDetailMode.test.ts` first, then the hook; the screen uses it.
4. **Snackbar hook.** Move the arbitration into `useNoteDetailSnackbar` (covered by step 1's tests).
5. **Edit and transcript components.** `NoteDetailEdit`, `NoteDetailTranscriptEdit`.
6. **View component.** `NoteDetailView` with the private `ActionRow`; screen under 300 lines.
7. **Docs.** AGENTS.md lists and the test baseline; spec status and review notes.

### Tests per acceptance criterion
| Criterion | Test |
|---|---|
| View mode shows everything | new screen test: a note with summary, a task, people, topics and a transcript shows all of them, the transcript after «Απομαγνητοφώνηση» is tapped, and the six action rows by label |
| Missing note | existing: `shows "not found" for a note that no longer exists` |
| Edit, save, back to view | existing: `saveEdit applies the reminder diff` (both tests) |
| Failed save keeps the draft | existing `stays in edit mode…` + new: the typed summary is still in the field after the failure; hook test for the same |
| «Άκυρο» discards | existing `Άκυρο discards` + new: a typed summary is gone and the shown summary is the stored one |
| Regenerate updates and returns | existing `transcript edit regenerates…` + new: people/topics update and the screen is back in view mode |
| «Άκυρο» disabled while regenerating | existing: `primary button shows its loading state…` |
| Edits blocked mid-completion | existing (Επεξεργασία) + new: «Επεξεργασία κειμένου» also reads disabled and does nothing; hook test: `enterEdit`/`enterTranscript` no-op when `completionRunning` |
| Newest snackbar wins | existing (copy replaces undo) + new: a task message replaces the copy message, and after copy replaces an undo, `reopenActionItem` is never called and no «Αναίρεση» shows |
| Regenerate failure (not a criterion, current behaviour) | hook test: a rejecting `regenerate` keeps transcript mode and the draft |
| `npm run check` | every step |

Also on device: open a note, toggle the transcript, edit and save, edit the transcript and update,
complete a task (undo), copy, delete; Android: edit with the keyboard open.

### Risks
- **Hook order:** the new hooks must run before the screen's early return (loading / not found).
- **Transcript toggle reset:** see Open questions; `showTranscript` stays in the screen.
- **Stale closures:** ~~the regenerate confirmation reads the latest transcript draft and note when
  the alert's button is pressed; the hook test covers it.~~ Corrected by review: it uses the draft and
  note from the render that opened the alert, as the old screen did, and the hook test doesn't
  cover a change in between. Behaviour is unchanged; the resulting bug is in spec 003.
- **Tests that search the whole tree** (`findByProps({ label: "Άκυρο" })`, `findByType(ScrollView)`)
  keep working as long as each mode renders only its own buttons and there's still one ScrollView.
- No db, migration, stored data, reminder or widget change. No new dependencies.

### Out of scope, flagged not planned
- `useRegenerateSummary`'s raw error text (see Open questions).
- Sharing `ActionRow` with `TagFilterSheet`.

## Review notes
Implementation notes (2026-12-07):
- Done in the planned 7 steps, one commit each. `NoteDetailScreen.tsx` went from 537 to 236 lines;
  no new file is over 218 (`NoteDetailView`).
- Step 1's 8 screen tests passed against the screen before any move, as planned, and every later
  step kept them and the 21 existing NoteDetail tests green with no assertion changed.
- Small addition inside the planned `NoteDetailView`: the identical «Άτομα» and «Θέματα» blocks
  share a private `TagSection` with the same keys and styles.
- `completionRunning` is now computed before the loading return (the mode hook needs it there).
  With no note there are no tasks, so it is `false`, as before.
- Test baseline: 129 suites / 1527 tests → 131 / 1552 (+8 screen, +7 `noteDraft`, +10
  `useNoteDetailMode`), on both `npx jest` and `npx jest --no-cache`.
- Still to do: device verification (see the plan's on-device list).

Review (2026-12-07, `/review-spec`: spec-checker, adversary, security-reviewer):
- **Spec check:** every criterion, constraint and out-of-scope item met; only device verification
  open. Low: through the screen only the summary field's edit wiring is tested; the other seven
  handlers are tested as `noteDraft` functions.
- **Security:** no findings.
- **Adversary:** no regression from the split. It found four data bugs that already exist on
  `main`, in the code this spec moved, and reproduced each. They are left as they are here, because
  this spec preserves behaviour, and moved to spec 003:
  1. High: a notification tap for another note while NoteDetail is in transcript or edit mode keeps
     the old note's drafts; regenerate then writes note A's transcript into note B.
  2. High: «Αναίρεση» tapped in edit mode, then «Αποθήκευση», permanently deletes the restored task.
  3. Medium: «Αναίρεση» while a regenerate is running; the regenerate saves the note from before the
     undo and deletes the restored task.
  4. Medium: «Επεξεργασία» opened during a task delete brings the deleted task back on save.
- **What the flow caught that the implementation missed:** the stale-closure risk above was wrong
  in the plan, and only the adversary's tests showed it.
- Owner decision: merge spec 002 as a pure refactor after device verification; fix the four bugs in
  spec 003.
