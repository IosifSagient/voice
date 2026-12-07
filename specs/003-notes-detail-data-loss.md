# Spec: NoteDetail edits never delete, restore or cross-write the user's data

**Status:** Draft
**Branch:** `fix/notes-detail-data-loss` (from `refactor/notes-detail-split`; rebase onto `main` once
spec 002 is merged)

## Goal
<!-- Owner: suggested wording, change it freely. -->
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
<!-- Owner: suggested, keep / change / drop. -->
- No db or schema change: `updateNote`'s "the draft is the whole list" rule stays. The fix is that
  NoteDetail never hands it a stale draft.
- No new path that writes a note or schedules a reminder (`reminders` skill, hooks-only).
- Home keeps its behaviour: anything changed in `useHomeCompletion` is additive.
- Spec 002's screen and hook tests keep passing; any assertion that has to change is listed and
  explained in the plan.

## Out of scope
<!-- Owner: suggested. -->
- Changing how `updateNote` matches, deletes or inserts rows.
- `useRegenerateSummary`'s raw error text in its «Σφάλμα» alert.
- Home's own completion, undo and delete behaviour.

## Acceptance criteria
<!-- Owner: suggested; each becomes at least one test, starting from the reproductions above. -->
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
<!-- Each has a recommended answer; resolve before /plan-spec. -->
- **Bug 1, how to handle another note arriving.** (a) `useNoteDetailMode` drops its mode and drafts
  when the note id changes: small and testable, but unsaved text for A is lost without a word.
  (b) Give NoteDetail a `getId` so each note gets its own screen and A's edit stays on the back stack:
  no lost text, but it changes navigation (`App.tsx`, `linking.ts`'s comment, back behaviour after a
  notification tap). **Recommended: (a)** now, (b) as a later navigation spec if lost drafts matter.
- **Bugs 2 and 3, the undo and an open edit.** (a) Opening edit or transcript edit dismisses the task
  snackbar, so its undo can't run under a draft (the completion simply stands). (b) Keep the undo but
  disable both edit buttons while it's on offer (about 4 s of "the button doesn't work"). (c) Rebuild
  the draft when the note changes (merging what the user typed: complex). **Recommended: (a)**; it
  closes bug 3 too, since transcript edit can't start with an undo pending and tasks aren't tappable
  there.
- **Bug 3, belt and braces.** Should `useRegenerateSummary` also save onto the latest note rather than
  the one it captured (it would touch an existing hook)? **Recommended: no**, if (a) above is chosen;
  revisit if another path can change the note during a regenerate.
- **Bug 4, how long "a delete is running" is.** It starts at the confirmation tap, before the
  `deleting` phase, because the write is awaited first. **Recommended:** `useHomeCompletion` exposes a
  busy check covering the whole delete (additive), and NoteDetail disables both edits with it, the
  same way it does for a completion.

## Plan
<!-- Filled in by the agent via /plan-spec. -->

## Review notes
