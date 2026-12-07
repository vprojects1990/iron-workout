# Nutrition fixes (v1.29.0)

Release B of the whole-app UX audit (2026-12-07): High findings 7–9 plus Nutrition's medium items.

- **Saves report failure (High 8):**
  - `useMealTracking` `addMeal`, `updateMeal`, `deleteMeal` and `updateTargets` return `Promise<boolean>` and log with `logError` instead of setting the screen's load error.
  - `nutrition.tsx` keeps the sheet open and shows an alert on failure.
  - A `saving` flag stops double submits and drives the busy Save in `MealForm` (`loading`) and `MacroTargetsForm` (`saving`).
- **Targets form (High 9):**
  - A ScrollView with `automaticallyAdjustKeyboardInsets` and `keyboardDismissMode="interactive"`.
  - Each field has a spoken label, and the title is a header.
- **Macro text colours (High 7):**
  - New `macroProteinText` and `macroCarbsText` tokens (light #0062CC 5.8:1 and #A85000 5.5:1; dark uses the system colours).
  - Used for ring labels and meal pills. Rings and dots keep the system fills.
- **Medium:**
  - Meal delete confirms.
  - `DaySelector` days expose `selected`, "today" and adherence in words; the arrows reach 44 pt towards the screen edge.
  - `MealCard` is one labelled button.
  - Meal name returns to Calories.
  - Remove-photo and the search close button have a 44 pt hitSlop.
  - "Add Photo" uses `textSecondary`.
  - A food-search error offers Try Again and is announced.
- **Leaving a sheet:**
  - No `onRequestClose`: RN 0.81 presents pageSheets with `modalInPresentation`, so a swipe bounces back. Leaving is Cancel or Save, which clean up a new photo.
  - Cancel is disabled while saving, so it can't delete a photo that the meal being saved points to.
- **Photo order:** `updateMeal` and `deleteMeal` write the row first, then remove the old photo (best effort, logged). A failed write leaves the meal and its photo intact.
- **Haptics:** success fires only after a confirmed save. Delete relies on SwipeableRow's warning haptic.
