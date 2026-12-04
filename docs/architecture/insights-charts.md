# Insights charts: architecture

## Library: react-native-gifted-charts
- **Why:** it's built on `react-native-svg` (15.12.1, already used by the app) and covers bars, reference lines and value labels.
  - Its only extra peer dependency is `expo-linear-gradient`, a small Expo module installed with `npx expo install` to match SDK 54.
  - There's one copy of each in the tree.
- **Rejected:** victory-native, which would add Skia, a second graphics engine.
- **One file uses the library:** `components/charts/InsightCharts.tsx`. It has `ChartCard` (uppercase label, headline number and caption, as in the Stitch mock), `DayBarChart`, `PairedDayBarChart`, `WeeklyBarChart`, `ProgressRow`, `ProgressLegend` and `progressSummary`.
  - Screens pass plain data, and the wrappers apply DESIGN tokens: coral bars (`buttonPrimary`, the fixed tint, so white values inside the bars pass contrast in both modes), since time, sets, rest and workouts per week are effort measures under the Signal Rule; mint and amber only in progression.
  - Tests mock `react-native-gifted-charts` in one line.
  - The stacked progression bars are plain flex Views, which is simpler than a chart for a single 8 pt bar.

## Data flow
```
useInsights (hooks/useInsights.ts)
  ├─ completed workout_sessions
  ├─ set_logs ⋈ workout_sessions ⋈ exercises   (joins, no id lists; indexed by exercise_id and session_id)
  └─ workout_templates.dayOfWeek               (plan line)
        │ refetched on focus
        ▼
insights.tsx  useMemo(range) ─► utils/insights.ts (pure)
  rangeStart / inRange
  workoutTime · volume · rest · consistency · progressionByBodyPart
  useProgressiveOverload ─► "Lifts to act on" (unchanged rules)
```
- Everything is loaded once per focus. Each range and filter is worked out in memory, so switching 4W / 12W / All is instant.
- Every metric is a pure function with its own tests, in `utils/__tests__/insights.test.ts`.
- **Maintenance:** the metrics come only from completed workouts, so they update as workouts are logged, edited (Edit Sets) or deleted. No stored aggregates can go stale.

## Revision after the phone review (3 Dec 2026)
Compared with the Stitch mock "Insights (Refined)":
- **Headers:** the stat tiles are gone; each card leads with its number, so tiles and cards can't disagree in wording.
- **Bar values** sit inside the bar top in Space Mono. A bar too short for the value shows it above. Reference lines have no label, so the line can't cross a value.
- **Volume** pairs sets with distinct exercises per workout (`volume().exercises`).
- **Progression** counts lifts by their latest comparison: Progressing / Holding / Stalled (internally `progressed`/`held`/`dropped`).
- **Consistency** draws weeks from the first workout, not from the range start.

## Review fixes (3 Dec 2026)
- **Progression** compares a lift only with its previous session on the same workout day. A first session on a new day has no verdict yet, rather than a "stalled" against the heavier day. Counts are lifts by their latest verdict. One forward pass per lift (linear), with the day key worked out once per session.
- **Workout days** go through `dayKeyOf`, shared by the charts and the filter, so unnamed workouts filter as "Other". At most `MAX_WORKOUT_DAYS` (12, the most recent) are charted, which bounds the bars, chips and VoiceOver text for a strange imported backup.
- **Dates:**
  - `inRange` drops sessions dated after now (a future-dated import);
  - a corrupt Invalid Date is skipped when finding the first workout;
  - workouts under a minute are left out of workout time.
- **Charts:**
  - a value sits inside its bar only when it fits, otherwise above it;
  - scrolling turns on whenever the bars don't fit the width;
  - weekly bars are all solid, with "This week so far" as the label;
  - only labelled weeks get a label component;
  - empty cards show and speak their message;
  - computed values use DM Sans Bold with tabular figures, and the logged weight × reps in the lift sheet uses Space Mono.
