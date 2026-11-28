# On-device error log (v1.7.0)

## Goal
Record every crash and exception in the installed app to a file on the phone, so problems can be diagnosed later without the Mac or the dev server attached.

## Decisions (owner)
- **Log everything:** caught errors as well as crashes.
- **View in the app:** Settings → Error Log, with Share and Clear. The file stays private inside the app, not exposed in the Files app, so the database can't be touched by accident.

## Design
- **`utils/errorLog.ts`** is the only module that touches the file, `<Documents>/logs/errors.log`.
  - **Entries:** one JSON line per entry `{ ts, source, name, message, stack?, fatal?, extra?, appVersion }`.
  - **Writes:** synchronous appends through `File.open()` with `writeBytes`, so a fatal error is on disk before the app dies.
  - **Rotation:** at 256KB the file moves to `errors.1.log`.
  - **Limits:** messages are capped at 2KB, stacks at 8KB and extra data at 4KB.
  - **Redaction:** `api_key` / `token` / `key=` values are removed.
  - **Safety:** it never throws.
- **`installGlobalErrorHandlers()`**, called at module scope in `app/_layout.tsx`:
  - It wraps `ErrorUtils` to log, then calls React Native's handler, so crash and redbox behaviour is unchanged.
  - Outside development it turns on Hermes' promise-rejection tracker. React Native only installs its own tracker in development.
- **ErrorBoundary:** `componentDidCatch` logs with `source: 'render'` and the component stack.
- **Route boundary:** `RouteErrorBoundary`, exported as `ErrorBoundary` from `app/_layout.tsx`, covers errors that expo-router catches in the layout and its providers. It logs with `source: 'route'`. Before this change those errors showed a blank screen.
- **No duplicate entries:** errors that ActiveWorkoutContext rethrows are logged once, by the screen that catches them.
- **Caught errors:** all 23 `console.error` call sites now call `logError(source, e)`.
- **Viewer:** `app/error-log.tsx` is a modal page sheet listing newest entries first. Tapping an entry shows its stack. Share produces `ironworkout-errors-YYYY-MM-DD.log`, and Clear asks for confirmation first.

## Out of scope
Native crashes, such as a SIGTRAP inside UIKit, can't be caught safely from JavaScript. iOS keeps them under Settings → Privacy & Security → Analytics & Improvements → Analytics Data, and the viewer's footnote says so.

## Verification
- `npx tsc --noEmit` is clean and `npx jest` passes: 29 suites, 194 tests, including `utils/__tests__/errorLog.test.ts`.
- **Simulator:** with a temporary trigger (not committed), a caught error and an uncaught error both appeared in Settings → Error Log, with the uncaught one marked `global · fatal`. The entries survived relaunches.
- **Promise rejections:** this path only runs in release builds. It's covered by a unit test (stubbed Hermes tracker with `__DEV__ = false`) but hasn't been triggered on a device.
