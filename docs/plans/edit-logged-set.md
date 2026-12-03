# Correct a logged set during a workout (v1.15.0)

Raised by the owner on 3 Dec 2026. Once a set was logged, its weight and reps turned into plain text. A typo (8 reps logged as 6) could only be fixed by deleting the set and logging it again.

**Owner's decision:** tap the logged row to edit it.

## Requirements
- **Opening it:** tapping a logged set opens it for correcting. It shows the same weight and reps boxes as an open set:
  - filled with the logged values, in the exercise's display unit;
  - on the green logged tint;
  - with a green save tick in place of the log button.
- **Saving:**
  - The tick saves the change.
  - If nothing changed, it just closes and nothing is written.
  - Comparing in the display unit means a pound value isn't nudged by a kg round trip.
- **Validation** is the same as logging (`resolveSetValues`), with one difference: an emptied box is an error, not last session's value. An invalid value gets the red border.
- **Limits:**
  - One set is open at a time across the workout.
  - Logging any set closes the editor.
  - A set that's still being saved can't be opened, because there's no row to update yet.
- **What a correction doesn't do:**
  - restart the rest timer;
  - play a success haptic or a PR celebration;
  - change the Live Activity text (it reads the latest state anyway).

  PRs are worked out when needed, so History and Insights pick up the corrected values.
- **Saving to the database:** `applySetUpdate` updates the one `set_logs` row, by id and scoped to the session, in a synchronous transaction. The screen updates first and is put back if saving fails, with the alert "Couldn't save the change".
- **Accessibility:** a logged row is a button labelled "Set 2: 80 kg, 8 reps, logged" with the hint "Double tap to edit". The save button is labelled "Save set 2".

## Not in scope
Changing a set's rest time. Editing a finished workout stays in History → Edit Sets.
