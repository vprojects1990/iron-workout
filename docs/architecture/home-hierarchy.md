# Workout home hierarchy: architecture

- `utils/dates.ts` `getGreeting(date)` is a pure function on the local hour. `app/(tabs)/workout.tsx` calls it on render, so it refreshes whenever the tab re-renders (each focus refetches its data).
- `TodayCard` takes an optional `lifts: { rows, onSeeInsights }` prop and renders a "Lifts to push" block (hairline, header and link, `NextUpRows`) above the button. The block bleeds to the card's edges with negative margins, and the card clips with `overflow: hidden`. It is skipped for `setup` and when there are no rows.
- `workout.tsx` passes `heroLifts` only when `liftsMatchHero(derived, nextUp.templateId)` (deriveTodayState.ts) is true:
  - `resume`: the active workout's template matches. An empty workout never matches.
  - `start`: the started template matches.
  - `done`: only when a next workout is named on the card.
  - `setup`: never.

  `pickNextUpRows(..., 3)` caps the rows.
- `EmptyWorkoutRow` (components/dashboard) is a single outline row that pushes `/workout/empty`.
- The library heading ("Your Splits" with "+ New Split") is inline in `workout.tsx`, styled like each group's Edit Split.
- `HomeStrip` and its tests were deleted. `NextUpSection.tsx` became `NextUpRows.tsx` (rows only). Its header, card and empty-state hint were dropped.
- No data or schema changes.
