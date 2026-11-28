# Colour signal rules (v1.6.0)

Source: DESIGN.md known drift + Impeccable critiques (primary hue flip, error == PR coral, shadows, colour-only status, mixed icon sets).

## Tokens (`constants/Colors.ts`)
- `primary` / `tint` / `link` / `tabIconSelected`: light `#C0283F`, dark `#E94560` (≥4.5:1 as text on each mode's background).
- `buttonPrimary`: `#C0283F` both modes (white 5.8:1). `buttonDestructive`: `#CC2B2B` both modes (white 5.3:1).
- `error`: light `#D70015`, dark `#FF6B6B`.
- `accent` stays brand Effort Coral for PR tags and the rest countdown.

## Components
Button (fills, no shadow), Card (hairline, no shadow), SwipeableRow (destructive fill), DaySelector, WeekCalendar, MacroRings, MealCard, MealForm, WeightInputPanel, FoodResultRow, FoodSearchModal, ErrorBoundary, Nutrition weekly overview (text labels) and FAB, tab bar icons (Ionicons).

## Verification
tsc clean; jest green; simulator light/dark of Workout, Nutrition, Active workout.
