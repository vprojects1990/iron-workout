# Restore a workout exactly after a restart (v1.32.0)

Roadmap Tier 0 #1. Earlier notes on the same bug:
- docs/plans/split-filters-replace-exercise.md:29
- restore-template-exercises.md:12
- inline-rest-timer.md:22
- docs/architecture/replace-exercise.md:34

## Problem
A workout in progress was rebuilt after a restart from the template plus `set_logs` (`mergeRestoredExercises`). Anything that was only on screen was lost:
- A removed template exercise came back.
- An exercise added mid-workout with nothing logged disappeared.
- A replaced slot fell back to the template's set count.
- Open warm-up rows and in-workout rest or unit choices reset.
- A running rest was dropped.

Separately, Remove Exercise never deleted the card's logged sets, though its confirm says they "will be removed from this workout". They still counted in History and Insights, and their exercise came back after a restart.

## Fix
- **New column `workout_sessions.session_state`:** JSON holding the shape of the workout in progress, defined in `contexts/sessionState.ts`. It contains the cards in order, with id, exercise, name, equipment and in-workout settings. For each row it records the number, the warm-up flag, effort, and the `set_logs` id if logged. It also holds a running rest (end time, start time, Lock Screen text).
  - Logged values are not copied: `set_logs` stays the record of those.
  - Migration: `ALTER TABLE … ADD COLUMN` when missing, and the column is in `CREATE TABLE`.
  - Cleared on finish, along with `exercise_swaps`. Backups never restore unfinished sessions.
- **Save:** an effect in `ActiveWorkoutProvider` writes the column whenever the cards, the rest end time or the rest info change. It skips the write when nothing changed. A failed write is logged (`save-session-state`) and doesn't interrupt the workout.
- **Restore:** `restoreFromState` matches rows to `set_logs` by id.
  - A logged row whose saved set is gone becomes an open row.
  - A saved set the shape didn't know about (logged just before the app closed) fills the open row with its number on the first card of that exercise. Failing that, it is added to that card, or gets its own card after the others.
  - A rest that ended while the app was closed is dropped. A running one resumes, including its notification and Live Activity.
  - With no valid saved shape (a workout started before v1.32, or a bad value), the old template rebuild runs as before.
- **Remove Exercise:** deletes that card's logged sets by row id, scoped to the session (`applyExerciseRemoval`), before the card goes. If the delete fails, nothing changes and the screen says "Couldn’t remove exercise".

## Review follow-ups
- **Saves only touch unfinished sessions** (`completed_at IS NULL`). A save that lands after Finish can't leave a shape on a finished workout.
- **Restore checks set numbers.** Every card must come back numbered 1..n, because add, log and delete all go by number. Otherwise `restoreFromState` returns null and the template rebuild runs.
  - Logged rows take set_logs' number.
  - A leftover set fills an open row with its number on any card of that exercise. Failing that, it goes on the last such card.
  - A card that repeats a number is dropped when the column is read.
  - A shape whose cards are all unreadable counts as no shape.
  - A rest more than an hour away is dropped.
  - Effort on an open row is kept.
- **Remove Exercise is refused while one of its sets is still saving** ("Still saving a set"). Otherwise that insert would land after the delete and bring the card back.

## Not covered
- After a restart, replacing an exercise during the resumed rest doesn't update the Lock Screen's "Next: …" text. The text builder is a screen function and can't be saved. The next rest builds it fresh.
- Numbers typed into a row but not logged are still lost on a restart. They live in the set row's own state, not the workout.
- The rest timer comes back under the most recently logged set (`resolveRestAnchor`'s fallback). That is the set it was under in practice, unless a set elsewhere was logged out of order.

## Verification
- `contexts/__tests__/sessionState.test.ts` covers each restart case, plus parsing of bad values. `db/__tests__/sessionEdits.test.ts` covers the new writes.
- On the phone:
  1. Start a workout, remove one exercise, add one, replace one and add a warm-up row.
  2. Log a set and start a rest.
  3. Force-quit, then reopen.
  4. Check everything matches and the rest is still counting.
