# Architecture: effort, warm-ups, suggestions, one progression rule (v1.23.0)

## Data
- `set_logs.rir INTEGER NULL` (3 = 3+, 0 = failure) and `set_logs.is_warmup INTEGER NOT NULL DEFAULT 0` (Drizzle boolean). In the `CREATE TABLE` and as `PRAGMA table_info`-guarded `ALTER TABLE` migrations.
- `SetData` gains optional `rir` and `isWarmup` (undefined reads as not rated / working).
- `db/sessionEdits.applySetMeta(sessionId, setId, { rir?, isWarmup? })`: synchronous transaction, scoped to session + id, throws when no row changes.
- `utils/importData` validates `rir` (0–3) and `isWarmup` (bool or 0/1, default false). Export includes both automatically.

## Progression (`utils/progression.ts`, pure)
- `summarizeWork`: working sets → heaviest weight, reps at it (set order), total reps, mean RIR only when all are rated.
- `sessionsNewestFirst`, `linkPrevious` (one pass: same-day previous, else the next older), `progressed`, `judge(sessions, repMax, index)` → status, readyToIncrease, sessionsAtWeight (along the comparison chain).
- `suggestNextWeight(kg, equipment, unit)`: one step on the display-unit grid (current rounded as displayed, so 61.235 kg = 135 lb → 140 lb), returned in kg with the display value and increase.
- Used by `computeExerciseProgress` (status hook, Next up; optional `dayKey` judges the lift's latest session on that workout), `progressionByBodyPart` (verdict = judged status; `targetFor` gives the workout's repMax), `describeProgress`, `nextUpProgress`, and the workout screen.
- `useProgressiveOverload` picks targets from the template of the lift's latest working session (`templateId|exerciseId` map).

## Workout screen
- `fetchLastSessionSets` returns `isWarmup`; `utils/previousSets.matchPreviousSets` pairs warm-ups/working sets by order within each group (cards and Lock Screen text); `setLabels` gives W / 1..n.
- New workouts start with last time's warm-ups (max 5) pre-marked, then the template's working sets.
- `ActiveWorkoutContext.setEffort` / `setWarmup` → `setSetMeta`: open sets change in state only (the insert carries `isWarmup`); logged, synced sets save via `applySetMeta` with rollback; a set still saving can't change. Marking a warm-up clears its rating.
- `RestTimer` shows `EffortChips` for the set just logged (not warm-ups). `SetInput`: long-press number toggles warm-up; logged row shows the effort tag; edit row shows `EffortChips`; `suggested` replaces last time's values for placeholders and empty boxes.
- The suggestion comes from `useNextSessionProgress(activeWorkout.templateId)`.
- Live PRs skip warm-ups (neither a candidate nor in `soFar`); the finish summary counts working sets.

## Everywhere else
- Excluded via SQL `is_warmup = 0`: `fetchSessionSetStats`, `fetchPreviousBests`, History PR counts, `useInsights` (volume, rest, progression), `useExerciseHistory`.
- History session details list warm-ups (W, grey, no PR) with effort tags; `useWorkoutDetails` computes max/bests/PR flags from working sets.
- Edit screen labels W; `applySessionDiff` never touches `rir`/`is_warmup` (updates weight, reps, number; inserts default).
- Strong import keeps W rows as warm-ups (`summary.warmups`).

## Review fixes
- **Critical (restore):** `utils/templateTargets.startingRows(targetSets, previous)` is the one rule for the rows a card opens with (last time's warm-ups, max 5, then the working sets from the target or last time's working count). Both the start path and `mergeRestoredExercises` use it; restored open rows in the warm-up positions are pre-marked, so a restart never drops working sets or turns warm-ups into working sets.
- Replace Exercise keeps warm-up rows as warm-ups.
- VoiceOver: the "Mark as warm-up" action is on the whole logged row (read as one element); the open row's number has the action and no button role without a press.
- The number cell gets `hitSlop` to reach 44 pt.
- The rest announcement speaks the set's label ("set 1", "warm-up set").
- A set still saving can't be rated or toggled (the chips and long-press appear once it's saved); `completeSet` updates the ref in its optimistic step.
- A failed set (0 reps) at the working weight blocks "ready".
- The pre-filled reps never exceed the top of the range.
- Targets come from the workout of the session the rule actually judges.
- Effort labels have a font-scale cap.
- Security hardening: loops instead of `Math.max(...)` over set lists; the latest-session lookup is linear.
- Not done: context-level tests for `setSetMeta` (no provider test harness exists; its pieces, `applySetMeta` and the rollback pattern, are tested); a suggestion for a template lift removed and re-added mid-workout still shows (it is the same lift on the same workout).
