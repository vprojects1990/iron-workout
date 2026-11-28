# Template targets and remembered rest (v1.8.2)

Part 1 of 3 of the H1–H7 plan from the competitor review.

## Context
The competitor review found seven high-priority gaps that affect training every session. The owner chose to build these first.

| # | Gap |
|## Release 1: `fix/template-targets-and-rest` (v1.8.2), covering H1, H5 and part of H7

### H1: template targets are kept and can be edited
- **Shared helper, `utils/templateTargets.ts` (new):**
  - `DEFAULT_TARGETS = { targetSets: 3, targetRepMin: 8, targetRepMax: 12 }`.
  - `validateTargets`: sets 1–10; reps 1–30, whole numbers only, with min ≤ max.
  - `formatTargets`: "3 × 8–12", or "Set targets" when they're null.
- **`replaceTemplateExercises`** (`hooks/useWorkoutTemplates.ts:441-466`): accepts `{ exerciseId, targetSets, targetRepMin, targetRepMax }` and writes them, instead of the hard-coded `null` at lines 460–462. It stays a synchronous transaction.
- **`app/workout/edit-template.tsx`:**
  - `EditableExercise` (lines 17–22) gains the three target fields.
  - The init effect (lines 55–67) keeps the loaded targets. `fetchTemplateExercisesWithDetails` already returns them.
  - Newly added exercises start with `DEFAULT_TARGETS`.
  - Each row shows `formatTargets` under the equipment line. Tapping the row's info opens **`components/workout/TargetsSheet.tsx`** (new), which has steppers for sets and rep min/max, uses SheetHeader with Cancel and Done, and marks the template as changed.
  - Save passes the targets through.
- **`app/workout/create-split.tsx`:**
  - The per-day `Exercise` type (lines 25–30) gains targets, defaulting to `DEFAULT_TARGETS`.
  - Tapping a row opens the same TargetsSheet.
  - Save (lines 144–157) passes the targets to `createFullSplit`, which already accepts them.
- **Templates that already lost their targets:** they show "Set targets" until edited. There's no data migration, because the original values are gone.

### H5: remember rest per exercise and respect target sets
- **New table `exercise_preferences`:** `exercise_id` as primary key, `rest_seconds`, and `weight_unit` (nullable).
  - Added to `db/schema.ts`.
  - Created with `CREATE TABLE IF NOT EXISTS` in both the initial DDL and the migration block in `db/migrations.ts`, following the existing pattern.
- **`hooks/useExercisePreferences.ts` (new):** reads the preferences for a list of exercise IDs, and saves one with a synchronous upsert.
- **Rest and unit changes in the workout's options modal** (`app/workout/[id].tsx`, around lines 424–431): they save to `exercise_preferences` as well as the session state.
- **Starting and restoring a workout:**
  - **Where:** starting is in `[id].tsx` (lines 122–153); restoring is `rebuildExerciseState` in `contexts/ActiveWorkoutContext.tsx` (lines 522–542) plus `contexts/restoreExercises.ts`.
  - **Settings:** each exercise's settings come from its preferences instead of `null`.
  - **Set count:** it becomes `targetSets ?? max(1, last session's count)`. Restore keeps max(that number, highest logged set).
- **`set_logs.rest_seconds`:** `completeSet` (`ActiveWorkoutContext.tsx`, around line 270) writes the rest that starts after the set, either the exercise's rest or the default. That makes the column honest.
- **Backups:** `utils/exportData.ts` and `utils/importData.ts` include `exercisePreferences`. The field is optional, so older backups still restore.
  - **Validation:** each row needs an exercise ID that exists, a rest time from the allowed options (60–180 s), and a unit of kg or lbs.
  - **Restore:** it clears the table and re-inserts the rows inside the existing restore transaction.

### H7, part 1 (docs)
- `PRODUCT.md:29` currently says there's no restore. Fix it.
- `PRODUCT.md:30` currently says meals are Mon–Fri only. Fix it.

### Tests
- **`utils/__tests__/templateTargets.test.ts`:** defaults, validation edge cases, formatting.
- **A test that edit and save keep targets:** a pure mapper extracted from edit-template.
- **The set-count rule:** a pure function, tested.
- **Backups:** importData accepts and rejects `exercisePreferences` correctly, and an older backup without the field still restores.
