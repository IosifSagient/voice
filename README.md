# Ask Lisa

A personal voice-note assistant for Greek speakers. You speak, it transcribes,
extracts a structured note (people mentioned, topics, action items with due dates),
saves it on-device, and lets you ask questions about your notes later ("τι έχω να
κάνω αυτή την εβδομάδα;"). It is a personal-utility app — appointments, errands,
people, reminders, ideas — not a business or team tool. See [AGENTS.md](AGENTS.md)
for the full design philosophy, rules and conventions.

## Architecture

Expo (SDK 54) + React Native + TypeScript, single codebase; iOS is the design target,
Android must not break. All app data (transcripts, notes, action items) lives on-device
in SQLite — there is no server-side data store.

Code is organized in strict layers. Imports only point downward, and ESLint enforces it:

```
  screens       — wire hooks to components; hold only view-level state
  hooks         components   — state + side effects | presentational, props in, callbacks out
  services      — pipeline logic (transcription, extraction, agent, reminders, repository)
  db/           — expo-sqlite persistence, imported only through src/db/index.js
  lib           — helpers (formatting, dates, Greek text normalization)
  config  types — tokens, prompts, constants | shared shapes
```

## Data flow

```
record (expo-audio)
  → transcribe (gpt-4o-transcribe, Greek)       src/services/transcription.ts
  → extract a structured note (gpt-4o-mini)     src/services/extraction.ts
  → save on-device                              src/db/ via src/services/notesRepository.ts
  → reminders, calendar, widget                 src/hooks/PipelineRunProvider.tsx
  → Tasks (Home), Notes, NoteDetail screens
  → Chat agent: tool-use loop over the notes    src/services/agent.ts
```

Every OpenAI call goes through `src/services/openaiClient.ts`, which posts to a
Supabase Edge Function proxy authenticated with the user's Supabase session token.
**The OpenAI API key is never present on the device** — see "Environment setup" below.

## Running the app

The app needs a development build (Expo Go lacks its native modules). With the
"Ask Lisa Dev" build installed on the phone:

```bash
npm install
npm run start:dev
```

`start:dev` sets `APP_VARIANT=development`; plain `expo start` makes the dev build
behave as prod. Building the dev client, the variants and releases are described in
`.claude/skills/dev-build/` and `.claude/skills/release/`.

Sign-in (Supabase auth) is required before recording — the OpenAI proxy authenticates
every call with your session token.

## Checks

```bash
npm run check    # typecheck + lint + format check + tests
npm run format   # apply Prettier
```

`npm install` installs a pre-push hook that runs `npm run check`; CI runs it on every
pull request. Tests live in `__tests__/` (Jest, `jest-expo` preset); db tests run real
SQL on Node's built-in `node:sqlite` and need Node ≥ 22.5.

## Working on it

Changes go on a branch (`feature/…`, `fix/…`, `chore/…`, `refactor/…`). Risky ones
(database, reminders, the note pipeline, auth, links, the widget) go through a spec
in `specs/`: write it, plan it, implement it test-first, then review it with the
reviewer agents in `.claude/agents/`. See AGENTS.md → Workflow.

## Environment setup

No `.env` file or client-side OpenAI key is needed — `src/config/supabase.ts` holds
the Supabase project URL and a public anon key (safe to commit; Supabase anon keys
are designed to be public, access is enforced server-side). The actual OpenAI API
key lives only in the Supabase Edge Function (`supabase/functions/openai-proxy/`),
never in the mobile app bundle.

If you need to point the app at a different Supabase project (e.g. your own dev
project), update `SUPABASE_URL`/`SUPABASE_ANON_KEY` in `src/config/supabase.ts` and
deploy `supabase/functions/openai-proxy` with an `OPENAI_API_KEY` secret set on that
project.
