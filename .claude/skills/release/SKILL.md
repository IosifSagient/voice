---
name: release
description: Ship a new version of Ask Lisa to TestFlight (iOS) or Google Play (Android) with EAS. Use when asked to release, publish, cut a version, bump the version, or submit a build.
---

# Releasing

Only the owner decides to release. Never run `eas submit` without being asked in this conversation.

## 1. Ready?
- All work merged to `main`, CI green, `npm run check` green locally.
- Every change in the release was verified on a device (spec acceptance criteria ticked).
- A change that touched the database was tried over an existing install with real notes.

## 2. Version
- `version` in `app.config.js` is the user-visible version (`1.1.0` → `1.2.0` for features,
  `1.1.1` for fixes). Build numbers are managed remotely (`appVersionSource: "remote"`,
  `autoIncrement` in the production profile): don't set them by hand.
- Commit on a `chore/release-x.y.z` branch as `Release x.y.z`, merge, then tag `vx.y.z` on `main`.

## 3. Build and submit
```bash
eas build --profile production --platform ios        # then
eas submit --profile production --platform ios       # → TestFlight
eas build --profile production --platform android    # Play (AAB)
```
The production build uses `APP_VARIANT=production` from `eas.json`; nothing to set locally.

## 4. After
- Install from TestFlight on the phone, open existing notes, record one note end to end, check a
  reminder fires and the widget updates.
- Note anything surprising in AGENTS.md → Roadmap.

## Rollback
There is no server to roll back. Ship a fix as the next version; in TestFlight, expire the bad build.
