# Rest countdown on the Lock Screen (Live Activity)

Gap #1 in [design-gap-review.md](design-gap-review.md). Shipped in v1.13.0.

## Goal
See how long is left of a rest without unlocking the phone. Until now the rest timer was shown only inside the app, plus a "Rest over" notification at the end.

## Decisions (owner)
- **Rest only.** It appears while a rest timer runs and goes when it ends. Nothing shows between rests.
- **No buttons in v1.** −15, +15 and Skip stay in the app. Tapping the banner opens the app where you left it, which mid-workout is the workout screen.

## User stories and acceptance criteria
1. **Countdown while locked.** As a lifter with the phone locked on the bench, I see the rest countdown on the Lock Screen and in the Dynamic Island.
   - Shows "REST", the countdown and a progress bar that fills as rest passes.
   - Below them, the next set ("Next: Squat, set 3 of 4") and last time's values ("Last time 80 kg × 8") when there are any.
2. **Rest over while locked.** When rest ends, even with the app asleep, the banner says "REST OVER · Time for set 3" (or "Time for Leg Press" when the next set is on another exercise). The notification still plays its sound.
3. **Matches the app.** −15 and +15 in the app move the Lock Screen countdown. Skip, logging the next set, and finishing or discarding the workout remove the banner.
4. **Survives the app closing.** If the app is killed during a rest, the countdown carries on. Reopening the app clears the banner, because a restored workout doesn't resume a rest.
5. **Nothing breaks when it's unavailable.** Live Activities turned off in Settings, iOS earlier than 16.2, or Expo Go: no errors, and the notification works as before.

## Edge cases
- Every set is logged: the next line says "All sets logged" and, at the end, "Finish when you’re ready".
- The banner uses the exercise's own unit (kg or lbs).
- A new rest replaces the old banner, so there's never more than one.
- Very fast −15, +15 and Skip taps are handled one after another, so they can't race.

## Non-goals
- Buttons on the Lock Screen (needs App Intents updating the app's state from the background).
- A banner for the whole workout, or a Home Screen widget (gap #13).
- Push updates (a free Apple ID can't sign push).
