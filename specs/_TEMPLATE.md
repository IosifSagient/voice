# Spec: [Short task title]

<!--
Copy to specs/NNN-short-name.md (next free number), or run /new-spec <name>.
Full flow (spec → plan → tests → review) for risky work: db migrations, reminders/notifications/calendar,
the note pipeline, auth/app-lock, share links, the widget contract, anything that touches users' saved notes.
Normal features: spec + plan only. Typos and small fixes: no spec.

YOU write Goal, Constraints, Out of scope and Acceptance criteria, in plain words, Greek or English.
The agent writes the Plan (via /plan-spec) and adds Open questions instead of guessing.
Keep it to one screen. A spec is refined context, not an essay.
-->

**Status:** Draft | Planned | In progress | Done
**Branch:** `feature/…`

## Goal
<!-- One or two sentences. What changes for the person using the app, and why. -->

## Context
<!-- Only what the agent can't find in the code or AGENTS.md. -->
- Relevant code: `src/...`
- Decisions already made: ...

## Constraints
<!-- Rules the solution must respect. Make them checkable. AGENTS.md rules apply anyway; list only the extra ones. -->
-

## Out of scope
<!-- What NOT to do. This stops invented behaviour. -->
-

## Acceptance criteria
<!-- Each one becomes at least one test. Concrete: in what state, the user does what, sees what. -->
- [ ] Given [state], when the user [does what], then [result]
- [ ] `npm run check` passes
- [ ] Verified on device (iOS dev build; Android doesn't break)

## Open questions
<!-- The agent adds unknowns here. Resolve them before /implement-spec. -->
-

## Plan
<!-- Filled in by the agent via /plan-spec. You read it, edit it, say "approved". -->

## Review notes
<!-- After /review-spec: what the reviewers caught that you'd have missed (helps decide if the flow pays off). -->

---

## Example (delete when copying)

**Goal:** The user can snooze an open task's reminder by one day from the notification, so a reminder
that fires at a bad moment doesn't have to be rescheduled by opening the note.

**Constraints**
- Scheduling stays hooks-only (AGENTS.md → Notifications); `db/` never imports expo-notifications.
- The task's `due_date` changes only through `updateNote`, so FTS and the widget stay in sync.
- A snooze on a task that was completed or deleted meanwhile does nothing.

**Out of scope**
- Custom snooze durations.
- Snoozing calendar events.

**Acceptance criteria**
- [ ] Given an open task due today at 10:00, when the user taps «Αναβολή» on its reminder, then the due date is tomorrow and one new reminder is scheduled (the old one cancelled).
- [ ] Given a task completed after its reminder fired, when the user taps «Αναβολή», then nothing changes and nothing is scheduled.
- [ ] Given notification permission is denied, when the user snoozes, then the due date still moves and nothing throws.
- [ ] `npm run check` passes
- [ ] Verified on device

**Open questions**
- Does a snoozed all-day task keep firing at 09:00?
