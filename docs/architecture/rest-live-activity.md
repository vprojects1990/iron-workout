# Rest Live Activity: architecture

Requirements: [docs/plans/rest-live-activity.md](../plans/rest-live-activity.md).

## Pieces

| Piece | Where | What it does |
|---|---|---|
| Widget extension | `targets/rest-activity/` (SwiftUI) | Draws the Lock Screen banner and the Dynamic Island (compact, minimal, expanded). Built into the app by `@bacons/apple-targets` at prebuild as `RestLiveActivity.appex` (`com.vprojects1990.ironworkout.RestLiveActivity`) |
| Native module | `modules/rest-activity/` (Swift, Expo Modules API) | `isSupported()`, `start(options)`, `update(startedAtMs, endsAtMs)`, `end()` through ActivityKit. Local only: `pushType: nil` |
| Shared type | `RestAttributes.swift`, in both folders | ActivityKit pairs the app's activity with the widget by this type's name and fields, so **the two copies must stay identical** |
| Sync | `utils/restActivity.ts` | Keeps the activity in step with the in-app timer. Queued like `utils/restNotification.ts`; does nothing when the module or the feature is unavailable |
| Text | `utils/restActivityInfo.ts` | Builds "Next: …", "Last time …" and "Time for …" from the workout state and last session's sets |
| Wiring | `contexts/ActiveWorkoutContext.tsx`, `app/workout/[id].tsx` | `startRestTimer(seconds, info)` records when the rest began and its text; an effect on `restEndTime` calls `syncRestActivity` |

## Data flow
```
log a set ─► [id].tsx buildRestInfo() ─► startRestTimer(rest, info)
                                              │ restEndTime + restMeta
                                              ▼
                          effect ─► syncRestActivity(target | null)
                                              │ queued
                         start / update / end ▼
                         RestActivity module ─► ActivityKit ─► RestLiveActivity widget
```
- **The countdown runs without the app.** It uses `Text(timerInterval:)` and `ProgressView(timerInterval:)`, which iOS draws by itself.
- **The end needs no app either.** `staleDate` is the end time, and the view shows "Rest over" when `context.isStale`.
- **±15** calls `update` on the same activity. A new rest calls `start`, which ends any earlier activity first.
- **No rest** (Skip, finish, discard, rest ran out in the app, or a launch with nothing running) calls `end`, which ends every rest activity. That also clears one left from a killed app, once per launch.
- **A rest that runs out while the app is in the background** is not ended. JS can still run for a few seconds after locking, and ending it there would hide "Rest over". Instead it stays until the app comes back (`onAppActive`, called from the context's foreground handler) or the next rest starts.
- **Banner text from the latest state.** `startRestTimer` takes a builder, run against the context's latest exercises (`activeWorkoutRef`), so a change during the set's database write isn't missed.

## Decisions and trade-offs
- **Why `@bacons/apple-targets` and our own module:** `expo-widgets` needs SDK 55 or later (the app is on 54), and `expo-live-activity` is archived.
  - `@bacons/apple-targets` is used only as a config plugin. Its `ExtensionStorage` native module (for App Groups) is excluded from autolinking in package.json.
- **No App Group and no push.** The data goes through ActivityKit, so this signs with a free Apple ID. The extension uses one more App ID.
- **The extension's name differs from the module's:** `RestLiveActivity` against `RestActivity`. With the same name, the build produced two Swift modules called `RestActivity`, and the app linked the extension's iOS 16.2 one.
- **The install script uses `expo prebuild --clean`.** `@bacons/apple-targets` can't update its target in an existing project.
  - `ios/` is generated, so nothing is lost.
  - The build cache moved to `.expo/ios-build` so builds stay incremental.
- **No `widgetURL`.** Tapping opens the app where it was. A deep link to `/workout/<id>` could push a second copy of the screen that's already open.
- **The system font with fixed-width digits, not Space Mono.** This avoids bundling the font into the extension. A monospaced design spaces the colon out ("2 : 15"); fixed-width digits keep it tight and stop the number jumping, like the Clock timer.
