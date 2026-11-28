# Restore template exercises on resume (v1.3.1)

Found while verifying the Workout tab: after an app restart, `ActiveWorkoutContext` rebuilt the in-progress session only from logged `set_logs`, so a template workout with nothing logged came back empty and partly-logged workouts lost their remaining exercises.

## Requirements
1. Restored template sessions list every template exercise in template order.
2. Each exercise has max(last session's set count, highest logged set, 1) sets; logged sets keep their ids/values and `dbSynced`.
3. Exercises logged but not in the template (added mid-workout) follow, with one empty set after their logged sets.
4. Empty (no-template) sessions behave as before.

## Known limitations
- An exercise added mid-workout with no logged sets is not persisted, so it does not come back after a restart.
- If a template lists the same exercise twice, logged sets come back on the first card (set_logs has no per-card id).
- Restore uses the template as it is now; editing the template mid-session changes what comes back.
- `removeSet` does not touch set_logs. Since v1.2.0 the UI only removes the last unlogged set, so no orphan rows can be created; revisit if logged sets become removable.

## Verification
`contexts/__tests__/restoreExercises.test.ts`; simulator: resume a seeded in-progress Upper A after reload shows 4 exercises × 3 sets.
