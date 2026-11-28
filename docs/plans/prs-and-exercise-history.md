# PRs and per-exercise history (v1.9.0)

Part 2 of 3 of the H1–H7 plan from the competitor review.

> **Built as planned, with these differences:**
> - **History grouping:** the per-exercise history uses its own grouping (`utils/exerciseHistory.ts`). `groupSetsBySessionNewestFirst` keeps only reps per session, not each set's weight.
> - **"Already celebrated":** worked out from this workout's logged sets (if they already beat your previous best, the PR was shown), not stored as a flag. It survives an app restart without extra state.
> - **The History PR tag:** now never marks the first workout with an exercise. It used to compare against 0, so every first session counted as a PR.
> - **The celebration:** its tilt-and-bounce animation (which froze part-way on iOS) is replaced by a short settle with no overshoot. It can now be dismissed with a tap, and VoiceOver announces it.
> - **The chart line:** neutral ink, not the tint colour (colour means state). PR points are Effort Coral.
> - **Refactor:** the Insights row moved to `components/insights/ExerciseRow.tsx` so it can be tested; the PR tag is a shared `components/ui/PRTag.tsx`.

## Context
The competitor review found seven high-priority gaps that affect training every session. The owner chose to build these first.

| # | Gap |
|## Release 2: `feature/prs-and-exercise-history` (v1.9.0), covering H2, H3 and the rest of H7

### Shared record maths, `utils/records.ts` (new)
- **`e1rm(weight, reps)`:** Epley `w × (1 + r/30)`. One rep returns the weight itself. Above 12 reps it returns `null`, because Epley is unreliable there.
- **`bestsOf(sets)`:** returns `{ maxWeight, maxE1rm }`.
- **`detectPR(set, previousBests, alreadyCelebrated)`:** returns `'weight' | 'e1rm' | null`.
  - No PR when there's no earlier history (otherwise the first session would celebrate everything).
  - No PR when the weight is 0 or below.
  - A weight PR beats an e1RM PR.
- **History tag:** the PR tag in History (`hooks/useWorkoutHistory.ts:129-134`) uses `bestsOf` too, so both places agree.

### H2: PR detection and celebration
- **`db/queries.ts`:** add `fetchPreviousBests(exerciseIds, beforeStartedAt)`. It reads weight and reps from **completed** sessions only, and the e1RM is computed in JS.
- **Fix `fetchPreviousMaxWeights`:** add the `completedAt IS NOT NULL` filter it's missing (line 152). Today a workout still in progress counts.
- **`ActiveWorkoutContext`:**
  - Loads `previousBests` when a workout starts or is restored.
  - Tracks a `celebrated` set per exercise, so there's one celebration per exercise per workout.
  - Keeps running bests for the session, so a second, bigger set in the same session is compared correctly.
- **`[id].tsx` `handleCompleteSet`** (lines 251–261): after the set saves, `detectPR`. If it finds one, show **`PRCelebration`** (it already exists; nothing imports it yet):
  - It gets a `kind` prop, so the title reads "New heaviest" or "New estimated 1RM".
  - Weight is converted to the unit in use.
  - With Reduce Motion on, confetti is skipped.
- **Haptics:** PRCelebration already fires a success haptic, and the set-complete haptic is skipped when a PR shows, so you don't get two.

### H3: history and chart per exercise
- **Route `app/exercise/[id].tsx` (new):** registered in `app/_layout.tsx` as a push with the native header. The title is the exercise name and Back returns to Insights, following the design rule "push for drilling in".
- **`hooks/useExerciseHistory.ts` (new):**
  - Reads every set for the exercise from completed sessions, oldest first.
  - Groups them by session using `groupSetsBySessionNewestFirst` (`hooks/useProgressiveOverload.ts:57`).
  - Returns each session's date, template name, sets, heaviest weight, best e1RM and PR flags (running maximums).
- **`components/charts/LineChart.tsx` (new):**
  - Built on `react-native-svg`, which is already installed.
  - Width comes from `onLayout`. It shows three y-axis labels, the first and last date, a tint-coloured line, and Effort Coral dots on PR sessions.
  - Numbers are in tabular DM Sans.
  - Its VoiceOver label sums it up, e.g. "Estimated 1RM, 70 to 85 kg over 12 sessions, best 85".
- **Screen layout:**
  - A SegmentedControl: **Estimated 1RM | Heaviest**.
  - The chart.
  - A short grouped list (not three equal stat boxes): Best e1RM, Heaviest, and Sessions logged.
  - Then the sessions, newest first. Each shows the date, the workout, its sets as "80 × 8, 80 × 8, 77.5 × 10", and a PR badge.
  - With only one session it says "Log another session to see a trend".
  - Weights are shown in your kg/lbs setting.
- **Entry point:** in `app/(tabs)/insights.tsx`, `ExerciseRow` (lines 37–60) becomes a Pressable that opens `/exercise/[id]`. It uses the fillPrimary press highlight and a chevron.

### H7, part 2 (docs)
- **README** (lines 29, 33, 34) and **PRODUCT.md** (lines 15, 22, 24):
  - Describe PR celebrations and the per-exercise charts as they actually work.
  - Remove the "streaks" and "sparklines" claims. Showing the streak is M12, a separate item.

### Tests
- **`utils/__tests__/records.test.ts`:**
  - Epley values and the 1-rep and 12-rep limits.
  - `detectPR`: first session, bodyweight, weight versus e1RM, already celebrated, a better set in the same session.
- **`useExerciseHistory` grouping and PR flags:** a pure helper, tested.
- **A LineChart render test:** handles zero, one and many points.
- **An Insights row test:** tapping it pushes the route.
