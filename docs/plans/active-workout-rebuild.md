# Active workout rebuild (v1.2.0)

Source: Impeccable critique of `app/workout/[id].tsx` and `app/workout/empty.tsx`, 2026-11-28.

## Goal
Fewest taps from rest to "set saved" (PRODUCT.md Principle 1), readable at arm's length.

## Requirements
1. Each set shows last session's matching set (weight × reps) as placeholders; logging an untouched set uses them.
2. Exercises start with as many sets as last session (min 1).
3. Set row per DESIGN.md: 44 pt inputs in Space Mono, 44 pt log button, mint completed state; missing values highlighted and announced.
4. Remove-set is a deliberate footer action (last unlogged set only).
5. Rest timer is a compact docked bar with −15 / +15 / Skip; it never covers the workout.
6. Finish is a full-width button at the end with the confirm from v1.1.1.
7. One implementation: `/workout/empty` resolves to `[id]` with id `empty` and no template.

## Design
- `db/queries.ts`: `fetchLastSessionSets(exerciseIds, excludeSessionId)` + pure `pickLatestSessionSets` (tested).
- `ActiveWorkoutContext`: `adjustRestTimer(deltaSeconds)` moves `restEndTime`, floor now + 1 s.
- `components/workout`: `SetInput` (with `resolveSetValues`, tested), `ExerciseCard`, new `RestBar`.

## Verification
tsc clean; jest green (SetInput, pickLatestSessionSets); simulator screenshots of a seeded Upper A in light/dark.
