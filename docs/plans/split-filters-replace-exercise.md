# Split filters in History, and Replace Exercise (v1.21.0)

## Why
After the Strong import (v1.20.0), History's filter chips listed every session name ever logged, including imported names like "Afternoon Workout". Separately, the owner couldn't swap an exercise mid-workout (for example when a machine is taken): the "…" menu only had Rest Timer, Weight Unit and Remove Exercise.

## Requirements
### History filters
- The chips are All plus the workouts in the configured splits, in split order (Upper A, Upper B, Lower A, Lower B). Standalone workouts are not chips.
- Sessions match a chip by name, ignoring the weekday prefix and case, so imported Strong "Lower A" sessions fall under Lower A.
- Sessions with other names appear only under All.
- A chip with no sessions yet shows "No [name] workouts yet".
- Renaming or deleting a split day drops its chip; a selected chip that disappears falls back to All.

### Replace Exercise
- The "…" menu has Replace Exercise, above Remove Exercise, while the exercise has no logged sets. After that it shows "Replace is available before the first set is logged."
- The picker is titled "Replace [name]" and opens on the replaced exercise's muscle.
- The new exercise takes the same slot and the same number of (empty) sets, with its own remembered rest and unit.
- An exercise already in the workout is refused with "Already in this workout".
- The split template never changes.
- The swap survives a force-quit and restart.

## Edge cases
- A→B then B→C is stored as A→C; swapping back to A removes the entry.
- A replacement exercise deleted from the library before restore: the template exercise comes back.
- If the same exercise appears twice in a template, a swap applies to both slots on restore (set logs can't tell the cards apart either).
- A replaced exercise that was itself added mid-workout (not in the template) is not restored after a restart unless a set was logged, as with any added exercise.

## Not in scope
- Remove Exercise restart bug (removed template exercise returns after restart).
- Changing the split from the workout screen.
