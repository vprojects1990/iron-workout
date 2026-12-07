# Finish strong (v1.27.0)

## Goal
Apply the design laws and tips from two design reels that fit a gym logger: make the end of a workout memorable, show progress during it, teach the hidden gestures, and fix two consistency drifts.

## Taken
1. **Peak-end rule:** Workout Logged lists this session's PRs (coral) and working volume against the last time you did those lifts.
2. **Goal-gradient effect:** a progress bar and "N of M sets" under the active workout header (working sets only).
3. **Von Restorff effect / Signal Rule:** History marks PR sets in coral, not mint.
4. **Paradox of the active user:** one-time inline tips for the hidden gestures (warm-up long-press, tap to correct, swipe to delete), one at a time, on the card you're on.
5. **Consistency:** "Start an Empty Workout" and "Show Workouts" in Title Case like every other button.

## Rules
- Records and volume are derived from the logged sets when you finish, so a corrected or deleted set is reflected. An exercise with no history sets no record (the same as the live celebration). A lift on two cards counts once.
- Volume compares only the lifts with a weighted working set both now and last time. Nothing shows on a first workout.
- A tip is never shown again once dismissed or once its gesture is used. Tips wait for settings to load, so they never flash.

## Acceptance
- Finish a workout with a PR: the summary names it and shows the comparison.
- The bar counts up as you log, and ignores warm-ups.
- History PRs are coral.
- Each tip appears once and never again, including after a restart.
