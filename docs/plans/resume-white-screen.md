# White screen when returning to the app (v1.14.2)

Raised by the owner on 3 Dec 2026. Sometimes, when they switch back from another app, a blank white screen shows for a moment and then the app looks like it reloads.

## Investigation
No code unmounts the app on return: the only AppState listener recomputes timers, the theme never renders null, nothing changes a `key`, and expo-updates isn't installed. So the "reload" is a full remount. There are two candidate causes.

**A. iOS closed the app in the background, and it cold-starts (likely, and a definite bug either way).**
- The splash was hidden as soon as the fonts loaded (`app/_layout.tsx`).
- `DatabaseReadyGate` then showed a near-white "Loading..." screen while every migration ran and `seedExercises` awaited about 200 single inserts. This happened on every launch.

**B. iOS reconnects the scene inside a live process (unproven).**
- `plugins/withSceneLifecycle.js` calls `factory.startReactNative` in every `scene(_:willConnectTo:)`.
- A reconnect would therefore mount a second React tree.

## Requirements
1. **The splash stays up until the database is ready.** The gate renders nothing while waiting, so a launch goes from the navy splash straight to the app.
2. **Seeding reads the exercise ids once** and inserts only the missing built-in exercises, in one synchronous transaction. Usually nothing is written.
3. **Diagnostics go to the Error Log as grey info notes (`logEvent`).** They record:
   - each launch;
   - each root mount, numbered, with the seconds since launch;
   - how long the database took to get ready;
   - going to the background, and coming back with the time away.

   SceneDelegate also logs connect and disconnect to the system log.
4. **Reading the log:**
   - "Went to the background", then "Launched" means cause A.
   - "Screen mounted again (#2)" without a new "Launched" means cause B. It can also follow "Try again" on the error screen; that case has a `route` error just before it.
   - "Launched (state background)", then "Back from the background" with no time away, means iOS started the app in the background (for example for a notification). That is not a return from another app.
5. **Safety:**
   - The splash is also hidden when fonts fail and in the route error screen, so a crash at launch is never hidden behind it.
   - If the database isn't ready after 8 s, the splash goes and "Still starting…" shows. This is logged.
6. **The Error Log shows the newest 500 entries (was 200),** so the notes don't push errors out of view. The diagnostics are removed once the investigation is closed.

## Follow-up
After a day or two of use, read the Error Log.
- If cause B shows up, make SceneDelegate reuse the existing root view controller on reconnect.
- Otherwise, close the investigation.
