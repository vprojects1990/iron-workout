# Data safety and bug fixes (v1.1.1)

Source: Impeccable critique, 2026-11-28 (`.impeccable/critique/`).

## Requirements
1. Nutrition macro totals readable in dark mode.
2. Meals loggable every day; Nutrition opens on today with a Mon–Sun week.
3. No destructive swipe: swipe reveals Delete; deletion only on tap. VoiceOver delete action.
4. Active workout: removing an exercise goes through the ••• menu with a confirm that states logged sets lost.
5. Active workout: Finish confirms and reports unlogged sets.
6. Create Split: confirm before discarding entered data; block swipe-to-dismiss while dirty.
7. Insights: "Recent Session" pill shows the chosen session.

## Out of scope
Empty workout screen (removed in the next branch, which routes it through the active workout screen).

## Acceptance
- `npx tsc --noEmit` clean, `npx jest` green (new SwipeableRow tests; mealDates/DaySelector tests updated to 7 days).
- Simulator: Nutrition shows 7 days and readable totals in dark mode.
