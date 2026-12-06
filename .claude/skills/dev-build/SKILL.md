---
name: dev-build
description: Run Ask Lisa on a phone during development, and know when a new dev build is needed (the DEV/PREVIEW/PROD variants, APP_VARIANT, expo-dev-client, EAS profiles). Use when asked to run or try the app, when a native module is added or upgraded, or when the dev app behaves like prod.
---

# Running the app in development

Config is dynamic: `app.config.js`, driven by `APP_VARIANT`. `app.json.backup` is not read.

| Variant | `APP_VARIANT` | Name | iOS bundle id | Scheme | EAS profile |
|---|---|---|---|---|---|
| DEV | `development` | Ask Lisa Dev | `com.iosifsagient.heylisa.dev` | `asklisa-dev` | `development` (dev client + Metro) |
| PREVIEW | `preview` | Ask Lisa Preview | prod id on iOS; `.preview` package on Android (APK) | `asklisa` | `preview` |
| PROD | `production` | Ask Lisa | `com.iosifsagient.heylisa` | `asklisa` | `production` (TestFlight / Play) |

DEV and PROD install side by side on one iPhone. DEV needs iOS Developer Mode.

## Daily loop
```bash
npm run start:dev   # expo start --dev-client --tunnel with APP_VARIANT=development
```
Open "Ask Lisa Dev" on the phone. **Always use `start:dev`**: plain `expo start` leaves `APP_VARIANT`
unset, so the JS behaves as prod (share links, scheme) even inside the dev app.

Expo Go does not work: the app uses native modules Expo Go doesn't ship (widget, sqlite FTS, keep-awake,
gesture handler config).

## When a new dev build is needed
JS and asset changes reload through Metro. A new **dev build** is needed when:
- a package with native code is added, removed or upgraded (any `expo-*` module, gesture handler,
  reanimated, svg…),
- `app.config.js` changes anything native (permissions, entitlements, plugins, icons, bundle ids),
- `targets/widget/` (Swift) changes.

```bash
eas build --profile development --platform ios
```
Say clearly in the summary of any change that needs it: "needs a new dev build".

## Android
`eas build --profile preview --platform android` makes an installable APK that sits beside the Play
build. Android is not a design target, but it must not break: smoke-test record → note → task there for
changes to shared screens.

## Troubleshooting
- Dev app opens prod links or behaves like prod → Metro wasn't started with `start:dev`.
- "Native module not found" → the dev build predates a native dependency; rebuild.
- Expo SDK is pinned at 54: never run `expo upgrade` or bump `expo`.
