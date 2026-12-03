# "Next up" progress and the actions bar on the Workout tab (v1.17.0)

From the owner's "Workout Home (Refined)" design (Stitch, 3 Dec 2026). With the split collapsed, the bottom of the Workout tab was empty. The owner asked for simple insights on progression and stalled lifts, ideally tied to the upcoming session.

## Requirements
**Which session**
- Until today's workout is logged, the section is about today's suggestion. That's the workout scheduled for today, or else the least recently done one. It's labelled "Today" or "Suggested".
- Once today is logged, it's about the next workout in the split. It's labelled "Tomorrow", "Thursday" or "Next Thursday".
- **During a workout,** it's about the workout in progress, labelled "In progress".
- **When no next workout is scheduled,** it falls back to the suggestion, unless that workout was already done today. This covers a session finished after midnight (which counts for the previous day) and workouts without weekdays.
- There's no section when there's nothing to suggest, or when the workout has no exercises.

**The section, under the splits**
- **Header:** "Next up: Upper B", with the day under it and a **See Insights** link to the Insights tab.
- **Rows:** up to 4 of that workout's lifts.
  - Order: **Add weight** (every set reached the top of the rep range), then **Stalled** (3 or more sessions at the same weight without more reps), then **Progressing**, then **Holding** if there's room.
  - Each kind keeps the workout's own exercise order.
- **Each row** shows the lift's name, a status label, and one line made of the last working weight × the first set's reps plus why:
  - "70 × 8 · 3 sessions at 70 kg"
  - "58 × 6 · up from 52 kg"
  - "70 × 12 · 12 reps on every set"
  - "70 × 8 · same as last time"
- **Which lifts show:** a lift logged only once says nothing yet, so it's left out unless it already hit the top of its range.
- **Not enough history:** if no lift has enough, the section says "Log Upper B twice to see how each lift is moving."
- **Tapping a row** opens that lift's history (`/exercise/[id]`).
- **Rules and colours** are the same as Insights: `determineStatus`, with the status colours from Insights (success for progress, warning for stalled, secondary for holding). There are no warning icons or coloured borders.
- **For VoiceOver,** the title is a header, and each row is read without symbols, e.g. "70 kg for 8 reps, 3 sessions at 70 kg".
- **Holding wording:** it only says what's certain, "2 sessions at 70 kg" or "first session at this weight", because Holding also covers fewer reps and lighter sessions.
- **The weight unit** follows Settings. Values in lbs are rounded to 2 decimals at most.
- **Rep targets** come from that workout's own template. Every completed session of the lift counts, whichever workout it was logged in.

**Actions bar:** "Start Empty Workout" and "New Split" were two rows in a card. They're now one bordered bar with two halves, **Empty Workout | New Split**, each 52 pt tall, going to the same places.

## Code
- `hooks/useProgressiveOverload.ts`: the per-exercise logic was moved into the pure `computeExerciseProgress`, and Insights uses it unchanged.
- `db/migrations.ts` adds the indexes `idx_set_logs_exercise` and `idx_set_logs_session`, so per-lift history doesn't scan every set. Insights and exercise detail are faster too.
- `hooks/useNextSessionProgress.ts`:
  - only shows results for the current workout, so a slower earlier request is ignored;
  - loads the workout's exercises and their completed sets in one query;
  - `buildSessionProgress` is pure;
  - a failure is logged and hides the section, and never breaks the tab.
- `utils/nextUpProgress.ts`: `describeNextUp` and `pickNextUpRows`.
- `utils/nextWorkout.ts`: `findNextWorkout` now returns the template `id`, and there's a new `nextWorkoutAfterToday`.
- `hooks/useWorkoutDashboard.ts` adds `nextUp: { templateId, name, when }`.
- `components/dashboard/NextUpSection.tsx`.
