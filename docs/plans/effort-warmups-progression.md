# Effort, warm-ups, suggested increases, one progression rule (v1.23.0)

## Why
A research pass compared the app with evidence-based coaching (Paul Carter, Eric Helms, Greg Nuckols, RP). The owner chose:
1. Keep rep ranges as they are (3 × 8–12 default, editable).
2. Log effort after each set, simply.
3. Suggest an increase when a lift reaches the top of its range on every set.
4. Mark sets as warm-ups.
5. No deload logic.
6. One progression rule everywhere.

## Requirements
- **Effort:** optional, one tap, in the rest row under the set just logged: Easy (3+ left), 2 left, 1 left, Max. Tap again to clear. Shown on the logged set; editable by tapping the set. Never asked after a warm-up.
- **Warm-ups:** long-press a set's number to toggle. Shows "W"; working sets number from 1. Warm-ups are excluded from PRs, progression, set counts, volume, rest averages and History totals, but shown in History's session details and the edit screen. The next workout starts with last time's warm-ups pre-marked; "last time" placeholders match warm-ups to warm-ups.
- **Suggestion:** when the lift's latest session on this workout hit the top of the range on every working set at the working weight: "↑ Add weight: X (+step)" under the name, and open working sets pre-filled with X × bottom of range (8 if none). Steps: barbell/machine/cable 2.5 kg, dumbbell 2 kg, 5 lb in pounds, on the step grid. Bodyweight: "Add reps", no pre-fill. Lifts added or swapped in mid-workout get none.
- **One rule:** working sets only (no warm-ups, reps > 0); working weight = heaviest; compare with the previous session on the same workout day, else the previous session; progressing = heavier, more reps at the same weight, or the same reps rated easier; stalled = 3+ sessions at one weight without progress; holding otherwise.
- **Targets:** a lift is judged against the workout it was last done in (fixes the first-template bug).
- Strong W rows import as warm-ups. Backups carry effort and warm-up; older backups restore with none.

## Not in scope
- Deloads, RPE targets per exercise, weekly sets per muscle.
