# Security dependency upgrades (v1.6.2)

## Why
The `/app-security-hardening` audit found no Critical or High issues in the app's own code. The app has no backend, accounts, payments or AI, and its data stays on the phone. The findings that could be fixed in code were all dependency upgrades:
- drizzle-orm 0.45.1 had advisory GHSA-gpj5-g38j-94v9, about escaping SQL identifiers.
- `npm audit` reported 39 issues, 2 of them critical (`tar` and `shell-quote`, both in development tooling).

## Changes
- Upgraded `drizzle-orm` to `^0.45.4`.
- Ran `npm audit fix` without `--force`. `--force` would install a new major version of expo-router.
- Added `"overrides": { "expo": "$expo" }`. Review found that `npm audit fix` met `@expo/cli`'s `expo: "*"` peer dependency by nesting a second Expo (SDK 57), so the dev server would have run SDK 57 autolinking and Metro 0.84 against an SDK 54 app. The lockfile was rebuilt from main's, and there is now a single copy of expo (54.0.38) and metro 0.83.3.
- Added `babel-preset-expo` and `expo-asset` as direct dependencies so tests and Metro always find them.
- Aligned the expo-* patch versions using `npx expo install`.

## Manual follow-ups (owner)
- In the Vercel dashboard, delete the retired `workout-tracker-api` project.
- In GitHub, revoke the token that project used.

## Verification
- `npx tsc --noEmit` is clean and `npx jest` passes (28 suites, 182 tests).
- `npm ls expo --all` shows only 54.0.38, and the lockfile has no nested `node_modules/expo/node_modules/expo` entry.
- `npm audit --omit=dev` shows 22 issues (5 high, 0 critical), and drizzle-orm is no longer listed.
- In the simulator, logging a workout and a meal still works and History loads.
