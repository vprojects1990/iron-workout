# Workout tab hierarchy (v1.3.0)

Source: Impeccable critique of `app/(tabs)/workout.tsx`, 2026-11-28 (P1: rare actions above today's workout).

## Requirements
1. Exactly one primary action at the top: Resume > Set up (no templates) > Logged today > Start today's suggested workout.
2. Weekly progress as one line against the plan (templates with a weekday), not a hero metric or a daily streak.
3. Templates as flat rows (no cards inside cards), 44 pt edit/delete targets, swipe-to-reveal delete.
4. Rare actions (Start Empty Workout, New Split) grouped at the end.
5. Header uses safe-area insets; error state has a retry.
6. "Last done" counts calendar days.

## Components
- `components/dashboard/TodayCard.tsx` (discriminated `TodayState`), `WeekStrip.tsx` (reuses `WeekCalendar`).
- `SwipeableRow` gains a `style` override for flat grouped rows.
- `utils/dates.ts` `calendarDaysBetween`.

## Verification
tsc clean; jest green (TodayCard, dates); simulator screenshots with a seeded 4-day split, light/dark.
