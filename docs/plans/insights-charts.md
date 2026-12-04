# Insights: charts (v1.19.0)

Raised by the owner on 3 Dec 2026. Insights was flat: a filter, a count of lifts, a "Needs attention" list and collapsible muscle cards. The owner wants key metrics they can take in at a glance, shown visually.

## Owner's decisions
- **Metrics:**
  - average workout time per workout day;
  - volume per workout, meaning sets per workout day;
  - progression by body part, filterable by workout day;
  - consistency;
  - rest, using the **planned** rest, which the owner sticks to.
- **Progression is double progression.** The owner trains in a fixed rep range (6–8). At the same weight, more reps is progress. Once 8 is reached the weight goes up and reps start again at 6, and that counts as progress too. Fewer reps at the same weight, or a lighter weight, is a drop.
- **Time range:** 4W / 12W / All, defaulting to 12W. Every chart follows it.
- **Keep only "Needs attention",** as "Lifts to act on". The All/Workout/Session filter and the muscle cards are gone.
- Stitch didn't follow the brief twice, so the owner chose to build straight from the plan.

## Screen, top to bottom
1. **Title and range control.**
2. **Card headers** (revised 3 Dec after the phone review, replacing stat tiles): each card leads with an uppercase label, its number and a short caption, as in the Stitch mock.
3. **Consistency:**
   - workouts per calendar week (Monday start); the current week is paler because it's in progress;
   - a dashed plan line at the number of scheduled weekdays;
   - "Streak: N weeks on plan".
   - With no scheduled weekdays there's no line, and a hint explains how to add one.
4. **Workout time:**
   - average minutes per workout day, with a dashed overall average;
   - workouts over 3 h (left running) are left out and counted in a footnote.
5. **Volume per workout:** average sets per workout day. Under each day is the average weight × reps per workout (t, or k lb).
6. **Progression by body part:**
   - **Body parts:** Chest, Back, Legs, Shoulders, Arms and Core (11 muscles grouped into 6).
   - **Filter:** workout-day chips above the chart.
   - **Each row** is a 100% stacked bar (progressing mint, holding grey, stalled amber) of each lift's latest comparison, with a summary such as "1 up · 1 hold".
   - **Tapping a row** opens its lifts, each with its latest weight × reps and verdict, linking to the lift's history.
   - **Footnote:** "N lifts ready to add weight".
7. **Rest (planned):** the average planned rest per workout day.
8. **Lifts to act on:** Add weight first, then Stalled. It shows 5, with "Show all N".

**States:**
- No workouts at all: "Not enough data yet".
- No workouts in the chosen range: a note.
- Each chart with no data: a one-line note.

## Rules
- **Workout day:** History's key, the template name without its weekday. Days are ordered by the weekday they're usually done on (the day the workout started, with the 4am rollover). The progression chips use the same order.
- **Consistency:**
  - **The streak** covers all history, not just the range.
  - **Per week** only counts weeks since the first workout.
  - **The plan:** with several scheduled splits, it's the split of the latest workout, or no plan when that can't be told.
  - **The bars** are capped at 10 years, in case a corrupt imported date appears.
- **"Ready to add weight"** covers all workouts, so it sits under "Lifts to act on" rather than under the filtered chart.
- **Dependency:** `react-native-gifted-charts` is pinned to exactly 1.4.83, because it has a single maintainer.
- **Progression:**
  - **The comparison:** each of a lift's sessions in the range against that lift's previous session **on the same workout day**, which may be before the range. A lift done heavy on Lower and light on Lower B would otherwise look like it went up and down. The first time on a day, it's compared with the lift's previous session on any day.
  - **Failed sets:** sets with no reps (a failed attempt) don't set the working weight. Bodyweight lifts compare total reps.
  - **The working weight** is the heaviest weight in the session; **the working reps** are the total reps at that weight.
  - Weights within 0.1 kg count as the same, because lbs are stored to 3 decimals of kg.
- **Accessibility:**
  - Each chart card is one VoiceOver element that reads a summary.
  - Card summaries read in full, e.g. "Workout time: average 55 minutes. Upper 53 minutes, …".
  - Progression rows read as percentages.
