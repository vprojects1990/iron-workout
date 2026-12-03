# Edit Split and a cleaner split header (v1.16.0)

From the owner's "Workout Home (Refined)" design (Stitch, 3 Dec 2026).

## Problem
- The trash icon in the split header sat right next to the expand/collapse chevron, so it was easy to hit by mistake.
- Every day row had its own "Edit" button.
- There was no way to change the split itself: rename it, move a day to another weekday, or add or remove days.

## Requirements
**Split header:**
- The split name sits over a footnote: its description, or "4 days" when it has none.
- On the right: an **Edit Split** text button, then the chevron.
- The trash icon is gone.

**Day rows:** tapping a row starts that workout. The rows have no Edit button and no completed tick, because the week dots already show which days are done. Swipe to delete a day still works.

**Other Workouts:** this group (workouts not in a split) gets an **Edit** button that opens the same screen in standalone mode, without the split details and without Delete Split.

**Edit Split** (`app/workout/edit-split.tsx`, a modal with Cancel and Save):
- **Details:** the split name (required) and description.
- **Days**, listed by weekday:
  - The name is edited inline, without the weekday prefix. It's saved as "Monday - Upper", the same way the New Split wizard names days.
  - The weekday chip opens an action sheet with Monday to Sunday and "Any day". Weekdays already used by other days are greyed out.
  - The arrow opens the day editor for that day's exercises (`edit-template`, unchanged). A new day shows "Save to add exercises" instead.
  - Swipe left removes a day. Logged workouts stay in History.
  - **Add Day** adds a day on the first free weekday.
- **Delete Split** at the bottom uses the same confirm as before.
- **Removing a day with exercises** is confirmed when you tap Save ("Remove 1 day? … Your logged workouts stay in History").
- **A workout in progress is protected:**
  - The day of a workout in progress can't be removed.
  - Its split can't be deleted until that workout is finished or discarded. Otherwise, restoring the workout after a restart would lose its unlogged exercises.
- **Names, weekdays and days are written on Save.** Exercise changes are saved by the day editor itself, and the Discard prompt says so.
- **Only what changed is written.** Each day's name is compared with what the screen showed, so an older name ("Upper" on a Monday, or a prefix that doesn't match its weekday) is left alone unless it's edited. Days are put into weekday order only when a day was added, removed or moved.
- **A link with an empty or repeated `splitId`** shows "This split no longer exists" and never saves.
- **Saving:** Save checks for a split name, a name for every day, at least one day, and one day per weekday. It then writes everything in one synchronous transaction (`db/splitEdits.ts` `applySplitEdit`).
  - Each day write is limited to that split, so it can never change another split's days.
  - When nothing changed, Save just closes.
- **Cancel with changes** asks "Discard changes?". Swipe-to-dismiss is blocked while there are unsaved changes.
- **Exercise counts** refresh when you come back from the day editor, and unsaved edits are kept.

## Code
- `utils/splitEdit.ts` is pure:
  - `toEditableDays`, `dayDisplayName`, `sortDays`, `firstFreeWeekday`, `validateSplitEdit`;
  - `planSplitEdit`, which returns the split update, day updates, inserts and deletes.
- `db/splitEdits.ts` holds `applySplitEdit`, `loadSplitForEdit` and `loadExerciseCounts`.

## Not in scope
Reordering days that have no weekday, and moving a day to another split.
