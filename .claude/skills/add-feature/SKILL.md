---
name: add-feature
description: Build a new feature or extend one in the Ask Lisa app, bottom-up through the layers (types → config → db → services → hooks → components → screens), with the definition-of-done checks. Use when adding a screen, a pipeline step, an agent tool, a setting, or any behaviour that spans more than one file.
---

# Adding a feature

Read `AGENTS.md` first: the layer rule and the hard invariants are not optional.

## 0. Decide how much process
- Risky (db migration, reminders/notifications/calendar, the note pipeline, auth/app-lock, share links,
  the widget contract, anything touching saved notes): `/new-spec` → `/plan-spec` → `/implement-spec` →
  `/review-spec`.
- Normal feature: `/new-spec` + `/plan-spec`, then implement.
- Small fix: no spec. Still propose the files you'll touch before writing code.

Work on a branch (`feature/…`, `fix/…`, `chore/…`, `refactor/…`), never on `main`.

## 1. Build bottom-up, one layer per step
Each step is a reviewable commit with its tests.

1. **`src/types/`**: the shapes and contracts first. No `any`.
2. **`src/config/`**: prompts in `prompts.ts`, model names in `models.ts`, limits and timings in a named
   constant. Colours, spacing, type and motion only in `theme.ts`.
3. **`src/db/`**: persistence in the submodule that owns that responsibility, exported through
   `db/index.js`. Schema change? Follow the `db-change` skill.
4. **`src/services/`**: the logic, framework-agnostic, returning typed results. Test it before any UI
   exists. Data access only through `notesRepository`.
5. **`src/hooks/`**: wrap the service in state and expose `{ data, loading, error }` (or a small,
   named set of actions). Device reminders are scheduled here, never lower (`reminders` skill).
6. **`src/components/`**: presentational only. Props in, callbacks out. May import `config`, `types`,
   `lib`.
7. **`src/screens/`**: wire hooks to components. View state only (which sheet is open, focused field).

Import direction is always downward:
`screens → hooks | components → services → lib → config | types | db`.

## 2. Follow the existing pattern
Before writing anything, find the closest existing example and copy its shape:

| Adding… | Look at |
|---|---|
| a screen | `HomeScreen.tsx` (hook + components + `useFloatingBarLayout`) |
| a data hook for a list | `useAllTasks.ts` + `useRefreshOnActive` |
| a timeline/animation hook | `useHomeCompletion.ts` |
| an agent tool | `services/agent.ts` tool table + `__tests__/agentToolDefinitions.test.ts` |
| a setting | `useNotificationSettings.ts`, `SettingsScreen.tsx` |
| a presentational row | `TaskRow.tsx`, `NoteListRow.tsx` |
| a pure helper | `src/lib/*.ts` with its own test |

If nothing fits, say so and propose; don't invent a new pattern silently.

## 3. UI rules
- UI text is Greek; code, comments and identifiers are English.
- Tokens from `theme.ts` only. No numeric `fontWeight` (lint enforces it): pick the Inter/Literata family.
- Design direction comes from `DESIGN_SPEC.md` (sand and plum, iOS, light mode). Android must not break.
- Every touchable has an `accessibilityLabel`/`accessibilityRole`; VoiceOver announcements follow the
  patterns in `ChatScreen` and `useHomeCompletion`.
- Floating UI uses `useFloatingBarLayout`, never `useBottomTabBarHeight`.

## 4. Definition of done
- [ ] Serves the individual user (no team, manager or analytics surface).
- [ ] Every new file lives in one layer, no upward imports.
- [ ] Types end-to-end, no `any`.
- [ ] Errors logged as `console.error('[module:function] message', err)`, reusing the existing
      error-handling shape of the neighbouring code.
- [ ] Tests per the `testing` skill; `npm run check` is green.
- [ ] AGENTS.md updated if a rule, file or invariant changed (code structure list included).
- [ ] No dead code, no leftover scaffolding.
- [ ] A native module added? It needs a new dev build (`dev-build` skill). Say so.
