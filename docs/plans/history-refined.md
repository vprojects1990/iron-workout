# History (Refined) (v1.18.0)

From the owner's "History (Refined)" design (Stitch, 3 Dec 2026).

**Owner's decisions:**
- Filter by **each workout day**.
- **Keep Edit Sets** at the bottom of an opened workout.

## Requirements
- **Filter**
  - A row of chips under the title that scrolls sideways: **All**, then each workout in your history once (its name without the weekday: "Upper", "Upper B"…).
  - Sorted A to Z, so Upper comes before Upper B.
  - Choosing a workout shows only its sessions, and the week headers count only those.
  - Tapping the chosen chip again, or All, clears the filter.
  - The row is hidden when the history has fewer than two different workouts.
  - Names that differ only in capital letters count as one workout.
  - If every session of the chosen workout is deleted, the filter clears and doesn't come back.
  - The newest session shown starts open.
  - **Accessibility:** the chips are radios in a group labelled "Filter by workout".
- **PR badge on the session card:** "1 PR" / "2 PRs" next to the title, opened or closed. It counts the exercises that set a PR in that workout, with the same rule as the PR tags: the workout's best weight or e1RM beats the best from every earlier workout, and an exercise's first workout never counts.
- **Exercises:** the name, with the equipment on the right of the same line.
- **Sets:** one per line, numbered ("1  52 × 7").
  - Weights are in the display unit, with at most 2 decimals.
  - **The set that set the PR** is green and labelled "PR". It's the first set, by set number, that beat the earlier bests. That's normally the set the in-workout celebration fired on. There's at most one per exercise.
  - VoiceOver reads each set, with "personal record" on the PR set.
- **Unchanged:** Edit Sets, swipe to delete, expand and collapse, and the week grouping.

## Code
- **`utils/historyRecords.ts`** (pure):
  - `countPRsBySession`: one pass over every completed set, oldest workout first. Bests only count from workouts started strictly earlier, the same as `fetchPreviousBests({ before })`.
  - `prSetFlags`, built on `detectPR`.
  - `workoutKey` and `workoutFilterOptions`.
- **`hooks/useWorkoutHistory.ts`:**
  - adds `prCount` to each item, loading sets with a join on completed sessions rather than a list of session ids, so there's no SQLite parameter limit;
  - if the count query fails, only the badges are hidden;
  - details carry `isPR` on each set.
- **`components/ui/PRTag.tsx`** takes an optional `count`.
