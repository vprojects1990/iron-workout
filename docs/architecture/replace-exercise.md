# Architecture: Replace Exercise and split filters (v1.21.0)

## Data
- `workout_sessions.exercise_swaps TEXT NULL`: JSON `{ templateExerciseId: replacementExerciseId }`.
  - Added to the `CREATE TABLE` and as an add-column migration guarded by `PRAGMA table_info` (`db/migrations.ts`).
  - Only meaningful while a session is in progress. Backup restore lists its session columns explicitly, so the column is not restored (only finished sessions are restored anyway).

## Flow
1. `app/workout/[id].tsx`: Replace Exercise in the options sheet stores the card id in `pendingReplaceRef` and closes the sheet. The sheet's `onDismiss` opens `ExercisePickerModal` (iOS can't present a second modal while one is dismissing).
2. The picker gets `title` and `similarTo` (exercise id; its muscle becomes the starting filter on open).
3. On select, `ActiveWorkoutContext.replaceExercise` runs:
   - `planExerciseReplace` (`contexts/exerciseReplace.ts`, pure) returns the new list or a reason (`has-logged-sets`, `already-present`, `same-exercise`, `not-found`).
   - `applySwap` updates the swaps map (keys stay the template's original exercise).
   - State updates first, then `applyExerciseSwaps` (`db/sessionEdits.ts`) writes the column synchronously. On failure state is rolled back, the error logged, and the promise rejects so the screen alerts "Nothing was changed".
4. "Last time" placeholders and PR bests refetch because the screen keys them on the exercise ids.

## Restore
`checkForActiveWorkout` parses the column with `parseSwaps` (malformed → `{}`, `__proto__` ignored). `rebuildExerciseState` fetches the replacement exercises and `applySwapsToTemplate` puts each into its template slot (keeping the slot's target sets) before `mergeRestoredExercises` rebuilds sets as before.

## History filters
`splitFilterOptions(templates)` in `utils/historyRecords.ts` builds `{ key: workoutKey(name), label }` from `useWorkoutSplits()` templates in split order, de-duplicated. The History screen refetches splits on focus. Matching sessions still uses `workoutKey(session.templateName)`.

## Trade-offs
- Swaps keyed by exercise id rather than template row id: simpler and matches how set logs are keyed; the cost is the duplicate-exercise edge case above.
- Swaps live in workout state and are written whole (one UPDATE) instead of read-modify-write in a transaction: state is the single source while the workout runs.

## Review fixes
- **Security (Low):** `applySwap` ignores `__proto__` ids (a crafted backup could otherwise make a swap silently unsaved).
- **Code review W1:** `applySwapsToTemplate` never swaps into an exercise that still has its own template slot, so a restart can't create two cards of one exercise (it keeps the original instead).
- **W2:** the rest's Lock Screen / Dynamic Island text is rebuilt after a replace (the context keeps the builder from `startRestTimer`). The new exercise's "last time" weight appears from its next rest, since previous sets are captured when the set is logged.
- **W3:** the picker keeps a snapshot `{ id, name, exerciseId }` so its title doesn't change while it slides away.
- **W4:** `applySwap` drops any other entry pointing at the swapped-in exercise, and `removeExercise` drops swaps into the removed exercise (`dropSwapsTo`).
- Suggestions applied: the state update swaps only the one card by id (queued updates to other cards survive); the pending replace is cleared when the sheet opens; `completeWorkout` clears `exercise_swaps`; History drops a chip filter once history is empty.
- Not done: storing the live set count in the swap (after a restart the slot uses the template's target sets); a lighter splits query for History.
