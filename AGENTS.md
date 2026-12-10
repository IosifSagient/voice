# Ask Lisa — personal voice-note assistant

## What this is

An Expo (SDK 54) React Native + TypeScript mobile app. A **personal assistant for a
person's own life** — appointments, errands, people, reminders, ideas — not a
business or team tool. A user speaks → the app transcribes → extracts a structured
note → saves it locally → surfaces open to-dos → answers questions about notes via
an agent chat.

Pipeline: record (expo-audio) → transcribe (OpenAI `gpt-4o-transcribe`, Greek) →
extract structured note (`gpt-4o-mini`, JSON) → `saveNote()` → render note card.
All OpenAI calls go through a Supabase Edge Function proxy (`src/services/openaiClient.ts`),
authenticated with the user's Supabase session token — the OpenAI key is never on-device.

## Commands

```bash
npm run start:dev   # Metro for the DEV build (sets APP_VARIANT=development), see the dev-build skill
npm run check       # typecheck + lint + format check + tests: before every commit; pre-push hook and CI run it
npm run format      # Prettier, rewrites files
npm test            # jest only
npm run typecheck   # tsc --noEmit
npm run lint        # eslint, fails on any warning
```

`npm install` sets `core.hooksPath` to `.githooks/`, whose `pre-push` hook refuses a push when
`npm run check` fails (`git push --no-verify` for emergencies only; CI still runs).

## Workflow

- **One branch per change** (`feature/…`, `fix/…`, `chore/…`, `refactor/…`), never commit straight to
  `main`. Commit freely on the branch, one commit per plan step, with a message that says what and
  why. The owner merges after device verification. CI (`.github/workflows/ci.yml`) runs
  `npm run check` on every pull request and on `main`.
- **Risky changes: spec → plan → tests → review.** Risky = db schema or stored data, reminders /
  notifications / calendar, the note pipeline, auth / app-lock, share and deep links, the widget
  contract, anything that could lose or corrupt a user's saved notes. Normal features: steps 1–2,
  then implement. Typos and small fixes: skip.
  1. `/new-spec <name>` creates `specs/NNN-name.md` from `specs/_TEMPLATE.md`; the owner writes goal,
     constraints, out of scope, acceptance criteria. (Optional: `/review-spec-draft`.)
  2. `/plan-spec specs/NNN-…md` writes the plan into the spec and **stops**; the owner approves.
  3. `/implement-spec specs/NNN-…md`: tests first, then code, one commit per step.
  4. `/review-spec specs/NNN-…md`: `spec-checker`, `adversary` and `security-reviewer`
     (`.claude/agents/`, this app's versions) review in parallel and report; the owner decides what
     to fix.
- If a spec exists for the task, it is the source of truth. Don't invent behaviour: add to
  "Open questions".
- The spec skills live in the owner's global `~/.claude/skills/`; the reviewer agents in
  `.claude/agents/` are this app's own and override the global ones.

## Installed skills

Project skills (written for this repo, kept up to date with it):

- `add-feature`: build bottom-up through the layers, with the definition of done
- `db-change`: schema changes, `user_version` gates, FTS sync, migration tests
- `testing`: where tests go, db/hook/render test patterns, what every change covers
- `reminders`: notifications, calendar, widget and the single completion path
- `dev-build`: the DEV/PREVIEW/PROD variants and when a new dev build is needed
- `release`: version, EAS build and submit

Vendored skills (`.claude/skills/VENDORED.md`, do not edit) and all skills are advisory.
AGENTS.md, `src/ANIMATION_SPEC.md`, `DESIGN_SPEC.md`, and the current task prompt always
override them. Regardless of what a skill says:

- Never install or propose packages unless the task prompt asks.
- Never write files outside the task prompt's declared scope. Design decisions go
  into `DESIGN_SPEC.md`, not `MOBILE-DESIGN.md`, `design-baseline.json`, or new theme
  files. `src/config/theme.ts` is the single token source.
- Stack is fixed: Expo SDK 54, React Navigation (no Expo Router), plain StyleSheet
  with `theme.ts` tokens (no NativeWind or other styling library), Literata + Inter
  fonts, Reanimated 4.
- The redesign targets iOS, light mode only, in the "sand and plum" palette (`DESIGN_SPEC.md`). Android must not break, but is not a
  design target. Dark mode is deferred.
- Follow this repo's layout (`src/screens`, `src/components`, …), not a skill's `app/`
  or web conventions.
- `frontend-design` is web-oriented: apply its aesthetic principles (direction,
  typography, hierarchy, restraint) and ignore its web-specific code guidance (CSS,
  HTML, Tailwind, web fonts).
- Skill checklists (e.g. anti-pattern greps) may be run against this repo's actual
  folders; findings are reported, not auto-fixed.

## Design philosophy (do NOT violate)

- PERSONAL-UTILITY-FIRST. Features serve the individual user. NO manager dashboards,
  NO team views, NO analytics, NO "you are being watched" surfaces.
- The hook is follow-up capture: "what did I say I'd do." Keep action_items central.
- Don't guess data. Empty fields are fine; wrong fields destroy user trust.
- Notes and all app data live on-device (expo-sqlite via `src/db/`) — there is no
  server-side data store and no cloud sync of notes. Auth (Supabase) and the OpenAI
  proxy exist solely to keep the OpenAI API key off-device; they are not a general
  backend, and no note data is ever sent to or stored on the proxy.

## Stack

- Expo SDK 54 — PINNED. Do not bump it.
- React Native, single codebase. iOS is the design target; Android must not break.
- `@react-navigation` (native-stack + bottom-tabs) for navigation.
- expo-dev-client — custom development client backing the DEV build variant (see
  App config & build variants below).
- expo-audio (NOT the deprecated expo-av).
- expo-keep-awake — keeps the screen on while a take records. A native module:
  it shipped in Record 6c and needs a dev build that includes it.
- expo-sqlite ~16.x — async API. All DB access goes through `src/db/`.
- expo-calendar — device calendar reminders for action items.
- expo-notifications — local push reminders for action items (see Notifications below).
- expo-local-authentication + expo-secure-store — app-lock (biometric/PIN gate).
- react-native-gesture-handler ~2.28 — Home's starred-row drag (`DraggableStarredRow`).
  `GestureHandlerRootView` wraps the app in App.tsx, and its Jest setup file is in
  package.json's `setupFiles`. A native module: it shipped in Tasks 12c and needs a dev
  build that includes it.
- `@supabase/supabase-js` — auth session + the OpenAI proxy's auth token. No note
  data is stored in Supabase; it is not a second data layer.
- OpenAI: `gpt-4o-transcribe` (STT), `gpt-4o-mini` (extraction + agent).

## App config & build variants

Expo config is dynamic — `app.config.js`, driven by the `APP_VARIANT` env var.
`app.json` is deprecated and retained only as `app.json.backup`; it is not read by
the build. Do not treat `app.json`/`app.json.backup` as live config.

Two iOS variants coexist on one device:

- **DEV** — name "Ask Lisa Dev", bundle id `com.iosifsagient.heylisa.dev`, scheme
  `asklisa-dev`, EAS `development` profile, uses `expo-dev-client` + Metro, requires
  iOS Developer Mode.
- **PROD** — name "Ask Lisa", bundle id `com.iosifsagient.heylisa`, scheme `asklisa`
  (unchanged), EAS `production` profile, TestFlight, no Metro.

Slug stays `heylisa`; `extra.eas.projectId` is unchanged. `eas.json` defines three
profiles: `development` / `preview` / `production`.

Local dev loop: `npm run start:dev` (runs `expo start --dev-client --tunnel` with
`APP_VARIANT=development` set). That env var is REQUIRED for the dev app to identify itself as dev
at runtime (e.g. share links) — running plain `expo start`/`npx expo start --dev-client --tunnel`
without it makes the dev build behave as prod at the JS/manifest level.

## Extraction schema (exact — what the LLM returns; see `src/config/prompts.ts`)

```json
{
  "summary": "string",
  "actions": [
    {
      "title": "string",
      "short_title": "string",
      "date_reasoning": "string",
      "due_date": "YYYY-MM-DD or null",
      "due_time": "HH:MM 24h or null",
      "all_day": true,
      "add_to_calendar": true
    }
  ],
  "people": ["string"],
  "topics": ["string"]
}
```

`src/services/extraction.ts` maps this onto the app-level `Note`/`ActionItem` types
(`types/note.ts`): `actions[].title` → `ActionItem.text`, `due_date`/`due_time`/`all_day`
pass through as-is. `ActionItem` additionally carries `status` and `calendar_event_id`,
which are app-managed (never produced by the LLM).

`short_title` exists for the lock-screen widget only and is never shown in the app UI.
The prompt asks for 1–4 words, at most 20 characters. The parser (`extraction.ts`) trims
it and turns a non-string, empty, or over-24-character value into `null`, never
truncating. It lives on `ExtractedActionItem`, not `ActionItem`, so a hydrated `Note`
never carries it.

`topics` is a single general-purpose tag for subjects, things, or organizations
mentioned — it replaced an earlier `products`/`companies` split left over from a
medical-sales-rep version of this app. Never reintroduce a domain-specific tag field.

`decisions` exists on the stored `Note` type (kept so old notes still round-trip) but
is **not** produced by the current prompt and has no UI. Do not build prompt/UI support
for it unless a future task explicitly asks — it was evaluated and intentionally
dropped as unneeded for the personal-assistant use case.

## Persistence — `src/db/` (single data layer, split by responsibility)

Import ONLY via `"../db"` (the barrel, `db/index.js`) — never reach into a submodule
directly. `src/services/notesRepository.ts` is a thin async wrapper around that
barrel; do not add a second data layer.

- `connection.js` — schema (`notes`, `action_items`, `notes_fts`), `migrate()`,
  `backfill()`, `getDb()` / `initDb()`.
- `shared.js` — row helpers: `parseDueDate`, `hydrateNote`. The tag-key helpers
  (`normalizeAndDedupeNames`, `stemKey`, `canonicalizeTopics`) are pure and live in
  `lib/tagKeys.ts`, shared with the notes-list filter.
- `fts.js` — `searchNotes`, `searchNotesInRange` (FTS5 query build + execute),
  `searchNotesLiteral` (substring fallback behind the agent's clarification path).
- `notesRead.js` — `getNote`, `getRecentNotes`, `getNotesByDateRange`,
  `getNotesByTag`, `getRecentNotesByDays`.
- `notesWrite.js` — `saveNote`, `updateNote`, `deleteNote` — also responsible for
  keeping `notes_fts` in sync on every write.
- `actionItems.js` — `completeActionItem`, `setActionCalendarEvent`,
  `setActionNotificationId`, `setActionItemStarred`, `reorderStarredActionItems`,
  `reopenActionItem`, `deleteActionItem`.
- `agentQueries.js` — `getActionItemsFiltered`, `getTasksWithDueDates`,
  `getAllOpenTasks`, `getAllDoneTasks`, `countOpenActionItems`,
  `getOpenActionItemsForWidget`. `getAllOpenTasks` / `getAllDoneTasks` are the uncapped
  reads for app code; the agent keeps `getActionItemsFiltered` and its 50-row cap.
- `index.js` — barrel re-export; the only import path other code should use.

**`action_items.short_title` is widget-only.** It must never be selected by `getNote`,
written by `updateNote`'s insert path, carried in `ActionItem`/`Note`, the share payload,
notifications, calendar, or the agent. Editing a task's text clears it by design (delete
+ insert). Only `saveNote` writes it and only `getOpenActionItemsForWidget` reads it.

**`action_items.starred`** (`INTEGER NOT NULL DEFAULT 0`, added through the ALTER list) is the
user's star. `getNote`, `getAllOpenTasks`, `getAllDoneTasks` and `getTasksWithDueDates` read it
as a boolean; only `setActionItemStarred` and `updateNote`'s insert path write it, so an edited
title keeps its star. The agent, the widget, the share payload, notifications and calendar never
read it.

### Search is THREE mechanisms — do not conflate them

1. **Keyword search** (`searchNotes` / `searchNotesInRange`, backing the agent's
   `search_notes` / `search_notes_in_range` tools) — FTS5, external-content table
   `notes_fts` over `toKey()`-normalized transcript/summary text (accent-stripped,
   lowercase, final-sigma folded), `tokenize='unicode61'`. Query building
   (`buildFtsQuery` in `db/fts.js`) turns each word into a `stemGreekTerm`-based
   prefix token, dropping `GREEK_STOPWORDS` so articles/prepositions don't force a
   mandatory AND. Because `notes_fts` is external-content, it is **not** kept in
   sync automatically — every write path in `notesWrite.js` must explicitly
   delete+insert the FTS row alongside the base-table write.
2. **Topic tag lookup** (`getNotesByTag('topic', value)`) — no SQL LIKE/FTS
   involved. Fetches candidate notes, then matches in JS via `stemKey`
   (`lib/tagKeys.ts`): every stemmed word of the query must be a subset of the
   stemmed word set of a stored topic tag.
3. **Person tag lookup** (`getNotesByTag('person', value)`) — raw SQL
   `LIKE '%"key":"<value-key>"%'` against `people_normalized_json`. Depends on
   `key` serializing before `display` — see the field-order note below.

### The `people_normalized_json` schema and its LIKE-match dependency

Each note stores people twice: `people_json` (display strings, honorifics stripped)
and `people_normalized_json` — an array of `{key, display}` objects, where `key` is
the accent-free/lowercase/final-sigma-folded dedup key (`src/lib/normalizeName.ts`) and
`display` is the cleaned name shown in the UI. The person-tag LIKE match above
**depends on `key` serializing as the first field of the object.** Both the write
site (`normalizeAndDedupeNames` in `lib/tagKeys.ts`) and the read site
(`getNotesByTag` in `db/notesRead.js`) carry a comment noting this — do not reorder
those fields without checking both.

### Migration state

`db/connection.js`'s `migrate()` applies an idempotent `ALTER TABLE` list (safe to
re-run — "column already exists" errors are swallowed), then a series of one-time
rewrites gated behind SQLite's `user_version` PRAGMA. Current `user_version`: 5.

- `< 1` — re-derive `people_json` / `people_normalized_json` for every note.
- `< 2` — merge `companies_json` into `topics_json`, drop `companies_json`.
- `< 3` — backfill `notes_fts` for notes that predate the FTS5 table.
- `< 4` — drop and rebuild `notes_fts` with `toKey()`-normalized content.
- `< 5` — canonicalize each note's `topics_json` via `canonicalizeTopics`.

Follow this pattern for any future one-time repair: add the idempotent
`ALTER TABLE` (if needed) to the unconditional list, then gate the rewrite behind
the next `user_version`.

## Agent Q&A layer — `src/services/agent.ts`

Tool-use loop over `notesRepository`, seven tools:

- `search_notes(terms)` — FTS5 keyword search, ≤10 rows.
- `search_notes_in_range(terms, from, to)` — keyword search AND'd with a
  `created_at` range in one query, ≤50 rows; canonical tool whenever a question is
  BOTH date-scoped and keyword-scoped (don't split it into two tool calls).
- `get_note(id)` — full note including transcript and open action items.
- `get_action_items({status, due_before, due_after, overdue})` — ≤50 rows;
  `overdue:true` is resolved **in code**, against the Europe/Athens "today" from
  `buildAnchor()`, never computed by the model.
- `get_notes_by_tag(tag_type, value)` — person or topic, ≤20 rows.
- `get_notes_by_date_range(from, to)` — `created_at` range only, no keyword, ≤50 rows.
- `get_recent_notes(days)` — last N days (default 7), ≤50 rows.

These row caps are also spelled out in the agent's own system prompt so the model
can answer "at least N" instead of a false-exact count when a result set is capped.

Not model tools, but part of the loop: whenever `search_notes` returns no rows, the
loop itself runs `search_notes_literal` (`notesRepository.searchLiteral` →
`searchNotesLiteral`, logged as `search_notes_literal(auto)`). If it finds candidates,
`runAgent` returns `kind: 'clarification'` with a templated question
(`buildClarificationQuestion`) and the candidates — the "ask clarification" step,
which has no tool of its own. ChatScreen renders it with `ClarificationChips`; picking
a candidate sends a follow-up message, it doesn't navigate.

`buildAnchor()` (`src/lib/dateAnchor.ts`) returns `{iso, weekday, calendarBlock}` and
is injected into **both** prompt templates — the extraction prompt
(`buildSystemPrompt`) and the agent prompt (`buildAgentSystemPrompt`), both in
`config/prompts.ts` — via `{{CALENDAR_BLOCK}}`. Update both call sites together if
the anchor shape ever changes.

Every tool call is traced via `console.log('[agent:tool]', name, args, ...)` gated
behind `__DEV__` (row count on success, error string on failure) — `__DEV__` only,
never a separate flag or `NODE_ENV` check.

## Notifications — `src/services/notifications.ts`

- `action_items.notification_id` stores the expo-notifications scheduled-notification
  id, parallel to `calendar_event_id`; set via `db/actionItems.js`'s
  `setActionNotificationId`.
- Permission gate — `ensurePermission()` / `getPermissionStatus()`; a denied or
  undetermined permission makes scheduling silently no-op, never throw.
- Fire-time selection — `computeFireTime(item)`: local 09:00 on `due_date` for an
  all-day item, or `due_time` minus `REMINDER_OFFSET_MINUTES` for a timed one;
  returns `null` (no schedule, no immediate-fire fallback) if that instant has
  already passed.
- Tap routing — a notification's `data.noteId` round-trips through `navigationRef`
  to open `NoteDetail`, for both a warm tap
  (`addNotificationResponseReceivedListener`) and a cold start
  (`handleInitialNotification`, called from `NavigationContainer`'s `onReady`).

**Single completion path:** every task complete/reopen goes through `completeTask` /
`reopenTask` in `src/hooks/taskCompletion.ts`; nothing else calls the repository's
`completeActionItem` / `reopenActionItem`. They resolve `false` only when the status
write fails and never reject; failures after the write are logged.

**HOOKS-ONLY scheduling — a hard invariant, same weight as the layer rules below:**
`scheduleReminder` / `cancelReminder` are called only from hooks
(`useNotificationSettings`, `useAllTasks`, `src/hooks/taskCompletion.ts`, `useNoteActionItems`,
`PipelineRunProvider`, `useDeleteNote`, `src/hooks/reminderDiff.ts`, which `useSaveNote` and
`useRegenerateSummary` run after a save) —
**never** from `db/` and never from a service acting alone. `db/` write paths that
remove or replace an action item return `ReminderIds` (`notification_id` +
`calendar_event_id`) so the *caller* can cancel the device-side reminder; `db/`
itself never imports `expo-notifications` or `expo-calendar`.

## Code structure

```
/src
  /screens    — RecordScreen, NotesListScreen, NoteDetailScreen, HomeScreen (Tasks route),
                ChatScreen, AuthScreen, LockScreen, SettingsScreen
  /hooks      — useRecorder, PipelineRunProvider (the app-level note run, its
                message and the open-take flag), usePipelineRun (Record's view
                of it), reminderDiff.ts, useRegenerateSummary,
                useCalendarToggle, useCalendarSettings, useAllTasks, useHomeCompletion,
                useRefreshOnActive, useNoteActionItems, useNotificationSettings,
                useAgentChat, useAuth, useAppLock, useNote, useNotesList (the Notes
                list's notes, chip snapshot, load/search/refresh and entry plan),
                useSaveNote (NoteDetail's edit save + reminder diff),
                useNoteDetailMode (NoteDetail's view/edit/transcript mode and
                its drafts), useNoteDetailSnackbar (NoteDetail's one snackbar,
                newest message wins)
  /components — NoteCard, FollowUpRow, Tag, NoteEditForm, TaskRow, TaskCheckbox,
                SummaryChips, HomeHeader, HomeSectionLabel, CompletedLink,
                HomeEmptyState, Snackbar, PressableScale, StarButton,
                StarredTaskBlock («Με αστέρι» drawn as Home's list header, with
                its drag state), DraggableStarredRow (one starred row's hold,
                drag and drop gesture),
                RecordLevelMeter (Record's level bar),
                FloatingTabBar, CaptureButton (presentational; `MainTabBar` in
                App.tsx is the only navigation-aware piece of the bar),
                AvatarButton (Home header, the in-app Settings entry),
                TextField (light-surface input, `variant="inverse"` for plum
                screens; optional `ref` and multi-line `maxHeight`), ActionButton
                (primary/secondary and their inverse pair),
                ChatSendButton (Chat composer's send),
                NoteDetailView, NoteDetailEdit, NoteDetailTranscriptEdit
                (NoteDetail's three modes)
  /services   — transcription.ts, extraction.ts, agent.ts (tool-use loop),
                calendar.ts, calendarPrefs.ts, notifications.ts,
                authService.ts, openaiClient.ts (Supabase proxy client),
                notesRepository.ts (db/ wrapper), recordingFiles.ts (deletes a
                recording's audio file; never throws)
  /types      — note.ts (Note, ActionItem, ReminderIds, UpdateNoteDiff), agent.ts,
                tasks.ts, calendar.ts, navigation.ts, pipeline.ts (PipelinePhase,
                RetryableRun, PipelineMessage)
  /lib        — dateFormat.ts, dateAnchor.ts, textNormalize.ts (toKey),
                greekStem.ts (stemGreekTerm), normalizeName.ts (honorific stripping +
                name dedup key), tagKeys.ts (stemKey, normalizeAndDedupeNames,
                canonicalizeTopics), navigationRef.ts, supabase.ts (client init),
                floatingBar.ts (bar offset, scroll clearance, Chat dock, undoBottom),
                useKeyboardVisible.ts, avatarInitial.ts,
                markdownToPlainText.ts (a reply's Markdown as the text VoiceOver reads),
                authErrorMessage.ts (Auth's Greek error text, mapped from the error's code),
                starredReorder.ts (pure drag math for «Με αστέρι», worklets),
                confirmTaskDelete.ts (the one «Διαγραφή εργασίας;» confirmation),
                openSettingsLabel.ts (the open-settings button's text, per platform),
                noteEntryPlan.ts (which Notes rows animate in, and their stagger),
                noteDraft.ts (NoteDetail's edit-draft updates),
                restoreActionItem.ts (puts a reopened row back into NoteDetail's note)
  /config     — theme.ts, models.ts, prompts.ts, notifications.ts,
                supabase.ts (project URL/anon key), recording.ts (take limit,
                countdown start, meter poll and floor)
  /db         — expo-sqlite persistence, split by responsibility (see Persistence
                above); import ONLY via "../db"
```

Tasks is the first and initial tab, and renders HomeScreen. Its header avatar is the
only in-app Settings entry; Notes and Chat have none.

- One responsibility per file.
- Swap STT provider by editing `services/transcription.ts` only.
- Swap storage backend by editing `services/notesRepository.ts` + `db/` only.
- No premature abstractions. Justify anything beyond React state/context.
- Log convention: `console.error('[module:function] message', err)` — tag every
  caught error with its source so it's traceable from a device log.

### Layer dependency rule (this is what keeps it clean)

Imports point in ONE direction: downward. A file may import from layers below it,
NEVER from a layer above. Layers, top to bottom:

```
  screens
  hooks             components
  services
  db/
  lib               ← helpers: import only config, types and other lib files
  config   types    ← foundation, import nothing from /src
```

The import directions (and "db/ only through its barrel") are enforced by
`import/no-restricted-paths` in `eslint.config.js`; `npm run check` fails on a violation.

Hard invariants — a violation is a BUG, not a style choice:

- `components` NEVER import a service, hook, db/, or call fetch/OpenAI. Data comes
  in via props; events go out via callbacks. They may use `config` (theme), `types`,
  and `lib` (formatting) only.
- `hooks` are the ONLY place React state (`useState`/`useEffect`) touches the
  pipeline. They wrap services and expose `{ data, loading, error }` to screens.
  They import `services`, `types`, `config` — NEVER a component or screen.
- `services` NEVER import a hook, component, or screen. They orchestrate lib + db/
  and return typed results, framework-agnostic.
- `db/` imports only `config`, `types` and pure `lib` helpers (text normalization,
  stemming, tag keys). `lib` NEVER imports `db/`, a service, a hook, a component or a
  screen; `config` / `types` import nothing else from /src.
- Never use `useBottomTabBarHeight`: the custom tab bar doesn't report its height, so
  it returns the library default. Use `useFloatingBarLayout` from `lib/floatingBar.ts`.
- `useRefreshOnActive` is the standard refresh trigger for task lists (screen focus,
  background → active) and the only hook that imports `@react-navigation`.
  `useAllTasks` is Home's data hook: both uncapped task lists, complete, reopen, remove,
  dismiss and star. `star(task, starred)` shows the new star at once and puts it back if the
  write fails, resolving a boolean. `complete(task)` writes and adds the row to `doneTasks`,
  and `remove(task)` writes; both resolve a boolean and leave the row showing until `dismiss(id)` takes it
  out of `openTasks` (and out of `doneTasks` too after a delete). A refresh in that gap
  may remove the row early, which is accepted.
- `useHomeCompletion` owns Home's completion and delete timelines: per-task `TaskPhase`
  (declared in `types/tasks.ts`, so hooks and components can share it), JS timers, the
  haptic, VoiceOver announcements and the snackbar state, with no navigation or db imports.
  Its `onStar` adds the star toggle's haptic and failure snackbar, and ignores a row that is
  mid-completion or mid-delete. Its `onReorderStarred(ids, from, to)` writes the moved order
  through `useAllTasks.reorderStarred` (nothing when the order is unchanged) and shows the
  reorder failure snackbar; `onDragLift` is the lift's haptic. Both serve Home's «Με αστέρι»
  drag and its VoiceOver move actions. TaskRow and TaskCheckbox only draw the phase they're
  given and hold no timers. TaskRow's `longPress={false}` hands its long press to a parent
  gesture (only `DraggableStarredRow` does this), and `move` adds the «Μετακίνηση πάνω» /
  «Μετακίνηση κάτω» actions; every other row keeps long press = delete confirmation.
  `isAnyTaskBusy` is true while any row has a phase or a delete is in progress (from the
  confirmation, wider than the `deleting` phase); only NoteDetail reads it.
- NoteDetail never builds an edit draft or a regenerate from a note that can change under it
  (spec 003): both edit buttons are disabled while `isAnyTaskBusy` (a completion, an undo, a
  delete); opening either edit takes the task snackbar's «Αναίρεση» away; a new route id resets
  `useNoteDetailMode` to view mode with no drafts; and `useNote`'s `setNote` ignores a whole
  note for another id, so a late save or regenerate for the old note never shows under the new
  one. `useNoteActionItems.reopen` puts back only the reopened row from its re-read
  (`restoreActionItem`), only into the note it re-read, and reloads the note when it can't: a
  task open in the database but missing from the note would be deleted by the next save.
  `useNote`'s `reload` does nothing once its id is no longer the screen's.
- Chat's VoiceOver: ChatScreen announces each new assistant turn (the error turn
  included) once, through `markdownToPlainText`, by comparing the message count with
  the last one it saw: never on mount, on a re-render or for a user message. ChatBubble
  labels use the same helper.
- Auth errors: AuthScreen shows `authErrorMessage`'s Greek text and never `error.message`.
  It logs the raw error once per failed submit (`[AuthScreen:handleSubmit]`) and announces the
  shown text once per failed submit, from the submit handler, never on mount, a re-render or a
  mode switch.
- AuthScreen and LockScreen render above the unlocked branch's `SafeAreaProviderCompat`, so each
  mounts its own provider (Auth: `SafeAreaProvider`; Lock: `SafeAreaProviderCompat`, which also
  works where native reports no metrics, as under test). Nothing else may add a provider.
- `Snackbar` never positions itself: the caller floats it. Notes, NoteDetail and Chat
  keep it at the top; Home places it at `undoBottom` (`barBottom + 62 + 8`) from
  `useFloatingBarLayout`, above the bar and capture button.
- The note pipeline run lives in `PipelineRunProvider`, mounted by App.tsx above every
  branch (fonts, auth, lock), so a run outlives Record, the lock screen and the
  sign-in screen. Only one run at a time. Record tells it, through
  `usePipelineRun({ focused, takeOpen })`, whether Record is focused and whether a take
  is open — the provider never reads navigation. A run that finishes while Record is
  focused shows on Record; otherwise it leaves a message and never navigates. A failed
  run (and its audio file) stays until a retry saves it, a new take (`reset`) or
  sign-out; App.tsx calls `cancelForSignOut` when the session goes away, after which
  the run writes and schedules nothing. Notification permission is asked from the
  pipeline only while Record is focused.
- `PipelineMessageHost` (App.tsx) is the only app-level message. It renders only in
  the unlocked, signed-in branch, so it waits through the lock; it is hidden while
  Record is focused or the keyboard is open, and sits at `undoBottom` on a tab and
  16 above the safe-area inset on a pushed screen. The unlocked branch is wrapped in
  `SafeAreaProviderCompat`, which the navigators reuse — don't add a second
  safe-area provider.
- Recorder limits (6c): a take ends at `MAX_TAKE_MS` (3:00) and is saved, never
  discarded, through RecordScreen's own `handleStop`; never while paused or while
  the app isn't active. Never use expo-audio's native `forDuration`: it ends the
  take outside `useRecorder` and skips the hand-off. Limits and meter values live
  only in `config/recording.ts`.
- Keep-awake: `expo-keep-awake` is imported only by `useRecorder`, keyed on
  `isRecording` under its own tag, so a stop, discard, system pause, unmount or
  sign-out releases it. Nothing else may keep the screen on.
- App Lock deferral: `useAppLock`'s third argument is the open-take flag from
  `usePipelineShell()`. While a take is open, backgrounding doesn't lock (the lock
  screen would unmount the recorder); the next background after it ends does. Nothing
  else may defer the lock.
- `screens` wire hooks to components. They hold only view-level state (which tab,
  modal open) — anything touching the pipeline belongs in a hook. A screen NEVER imports a
  service or `db/` (not even the barrel): its data comes through hooks, and lint enforces it.
- Device-reminder scheduling (`scheduleReminder`/`cancelReminder`,
  `expo-calendar` equivalents) is HOOKS-ONLY — see Notifications above.
- notesRepository's six task-affecting write methods (`create`, `save`, `delete`,
  `completeActionItem`, `reopenActionItem`, `deleteActionItem`) call
  `scheduleWidgetSync()` after a successful write. This is the only sanctioned side
  effect in the repository. Any new method that changes the open-task set must do
  the same. `setStarred` doesn't: a star changes no open task, and the widget ignores it.

`targets/widget/` is native Swift (WidgetKit), outside the JS layering. WidgetSnapshot
v1 in `src/types/widget.ts` is a cross-language contract with
`targets/widget/WidgetSnapshot.swift`.

If you spot a violation, fix it; don't preserve it.

## Code style

Formatting is Prettier's job (`.prettierrc.json`: width 100, double quotes, semicolons, trailing
commas); `npm run format` fixes it and `npm run check` refuses unformatted code. Lint runs with
`--max-warnings 0`. Don't hand-format and don't argue with either tool: if a rule is wrong for a
case, disable it on that line with a comment saying why.

**Naming**
- Components and screens: `PascalCase.tsx`, one exported component per file, named after the file.
  Hooks: `useThing.ts(x)`. Everything else: `camelCase.ts`.
- Named exports only, no `export default`.
- Booleans read as questions (`isRecording`, `hasMessages`, `canSave`); handlers are `handleX`
  inside a component and `onX` as props.
- Module constants `UPPER_SNAKE_CASE`; UI strings shown to the user are Greek, everything in code
  (identifiers, comments, logs) is English.

**Types**
- `type`, not `interface`. A component's props are a local `type Props`.
- No `any`. Use `unknown` and narrow; a cast needs a comment saying why it's safe.
- `T[]`, not `Array<T>`. `import type` for type-only imports.

**Components and screens**
- `export function Name(props: Props)`, not arrow-function components.
- File order: imports → constants → `type Props` → the component → small private subcomponents →
  `StyleSheet.create` at the bottom. Values from `theme.ts` only.
- A screen reads like a table of contents: hooks at the top, handlers, then JSX. When a screen grows
  past ~300 lines, move logic into a hook and repeated JSX into a component, not into helper
  functions inside the screen file.
- Keep JSX shallow: a conditional block of more than a few lines becomes a named component.
- `useCallback`/`useMemo` only where identity matters (props of memoized children, effect deps,
  list `renderItem`); don't wrap everything.

**Functions**
- One job per function, named for what it does. Prefer early returns to nested `if`s.
- Pure logic (formatting, grouping, parsing, date math) lives in `lib/` as plain functions with a
  test, not inside a component or hook.
- No magic numbers or strings: timings, limits and keys are named constants in `config/` (or at
  the top of the file when only that file uses them).

**Errors and logs**
- `console.error("[module:function] what failed", err)` on every caught error. The module is the
  file name, the function the enclosing function or handler.
- `console.log` only behind `__DEV__`. Never log transcripts, note text, names or tokens outside
  `__DEV__`.
- Never swallow an error silently: log it, or comment why ignoring it is correct.

**Comments**
- Explain *why* (a constraint, a platform bug, a decision), never *what* the next line does.
  Delete a comment that only restates the code.

## Adding a feature (build bottom-up)

Build the foundation first and the UI last. Each step is small enough to review on
its own and ends with a way to verify on-device.

1. `types` — define the shapes / contract first.
2. `config` — add any prompt to `prompts.ts` and pin the model name in `models.ts`.
   No magic strings anywhere else.
3. `db/` — add or extend persistence functions in the relevant submodule if the
   feature stores data.
4. `services` — write the logic. Pure and verifiable with a script BEFORE any UI exists.
5. `hooks` — wrap the service in state (`{ data, loading, error }`).
6. `components` — presentational pieces, fed entirely by props.
7. `screens` — wire the hook to the components.

Example of this in practice: agent Q&A was built as `types/agent.ts` (tool/message
shapes) → `prompts.ts` (agent system prompt) → `services/agent.ts` (tool-use loop
over `notesRepository` methods) → `useAgentChat` hook → `ChatScreen`.

Definition of done — every feature checks:

- [ ] Serves the individual user (no manager / team / analytics surface).
- [ ] Every new file lives in ONE layer, with no upward imports.
- [ ] Types end-to-end, no `any` in the pipeline.
- [ ] Reuses the existing error-handling pattern — doesn't invent a new one.
- [ ] `npm run check` (typecheck + lint + tests) is green.
- [ ] No dead code or leftover scaffolding from the attempt.

## Testing

Tests live in root-level `__tests__/` (not under `src/`), named after the module or
behavior under test. `npm test` runs `jest` via the `jest-expo` preset. A one-time
data-repair migration gate gets its own isolated test (open a DB at a lower
`user_version`, run `migrate()`, assert the rewrite) rather than being exercised
only incidentally through other tests. The suite must be green before a feature
is done.

## Roadmap

Built: persistence + schema generalisation, notes list + open to-dos UI, calendar
reminders (`expo-calendar`), local push reminders (`expo-notifications`) with
notification-tap routing to `NoteDetail`, agent Q&A (tool-use loop over notes/action
items), Supabase auth + app-lock, and the OpenAI proxy (key is off-device).

Known deferred:
- `react-test-renderer` (used by every render test) is deprecated as of React 19;
  the eventual migration target is `@testing-library/react-native` — not started,
  no timeline set.
- `supabase/functions/` is Deno code: excluded from `tsconfig.json` (and lint), so
  `npm run typecheck` reports 0 errors. Any error is a regression.
- `npx jest` baseline: 132 suites / 1597 tests passing, 0 failures — ground truth as of
  2026-12-10 (after spec 003, NoteDetail data-loss fixes and both rounds of review fixes); a future run producing a different count signals drift to investigate.
  The baseline must hold on both `npx jest` and `npx jest --no-cache`.
- db tests use `node:sqlite` (real in-memory SQLite) and require Node ≥ 22.5.

## Rules — DO NOT

- Reintroduce a domain-specific tag field (e.g. a medical/sales "product" or
  "company" field) — general subjects/entities belong under `topics`.
- Add a `decisions` prompt/UI — it was evaluated and intentionally left unimplemented.
- Add vector DB (keyword search is enough at this scale).
- Send note data (transcripts, summaries, tags) to Supabase or any other server —
  it stays on-device; Supabase is auth + an OpenAI-proxy relay only.
- Create a second data layer beside `db/`.

## Working agreement

- For any new feature: propose file structure + approach, then WAIT for approval
  before writing code.
- Find the EXISTING pattern for what you're doing and follow it. Do NOT introduce a
  new approach, library, or abstraction when one already exists. If nothing fits,
  say so and propose — don't improvise silently.
- Explain structural decisions briefly as you go.
