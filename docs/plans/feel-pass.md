# Feel pass (v1.26.0)

## Goal
Apply the UI/UX tips from a design-tips reel that fit a gym logger, without changing what the app does.

## Taken
1. **Fitts's law:** the Log tick gets a full 44 pt tap square (it was 44 × 32).
2. **Frequency of use:** logging a set no longer animates (no fade on the row, no zoom on the tick). The haptic confirms it.
3. **Stage the focus:** a card whose sets are all logged and saved dims its sets (not its header) to 60% opacity. A tap (not a scroll), a running rest on it, or a set being corrected brings it back.
4. **Pulse to confirm:** one ring pulses out from the Workout Logged check (a rare moment).
5. **Crossfade icons:** toggling icons (expand chevrons, History calendar) fade and scale in over 180 ms; the old icon goes at once.

## Checked, no change
- **Doherty threshold:** set logging already updates the UI before the database write (`contexts/ActiveWorkoutContext.tsx` `completeSet`).
- **Hick's law:** menus are already short.
- **Rubber-banding:** native ScrollViews already do it.

## Not taken
Shared-element expand (experimental with native-stack) and mask reveals (low value).

## Acceptance
- Logging 10 sets quickly shows no entrance animation.
- The Log tick responds anywhere in its 44 pt square.
- A finished exercise is dimmed but still editable; touching it restores full strength.
- With Reduce Motion on, the pulse and the icon crossfade don't move.
