# Rest timer directly under the completed set

## Context
After a set is completed, the rest countdown appears as a floating bar pinned to the bottom of the workout screen (`components/workout/RestBar.tsx`, rendered in `app/workout/[id].tsx`). From there it isn't obvious which gap the rest belongs to.

The owner wants the timer **directly underneath the set just completed**, so it reads as the rest between that set and the next one.

**Owner decision:** inline only. The bottom bar is removed completely.
- If you scroll the set off screen, the countdown scrolls with it.
- The end-of-rest sound and haptic still play, and so does the lock-screen notification (from 1.10.0).

> **Built as planned, plus one addition:** `utils/restAnchor.ts` falls back to the most recently completed set when there's no remembered anchor. The anchor lives in the screen while the timer lives in the workout context, so closing and reopening the workout during rest would otherwise leave a running timer with nowhere to show.

## How it works
- **When you complete a set:**
  - A rest row opens directly below that set, inside its exercise card, and pushes the next set down.
  - It shows `REST` and the countdown (Space Mono, Effort Coral, as now), followed by **−15**, **+15** and **Skip**. Those three controls stay at least 44 pt tall.
- **Completing another set**, in this exercise or another one, moves the timer under that set. Only one timer ever shows.
- **When rest ends or you tap Skip**, the row collapses and the next set moves back up.
- **If rest was after the last set**, the row sits below it, above Add Set. That's the rest before the next exercise.
- **Removing the exercise** whose set owns the timer also dismisses the rest. Otherwise the timer would be running with nowhere visible to show.
- **After an app restart** the rest timer resets (unchanged). There's nothing to anchor, and the lock-screen alert has been cancelled.
- **Look:** a flat row in the fill colour (`colors.fillTertiary`) with 8 pt corners and the same side padding as the set rows. No shadow, per DESIGN.md.
- **Motion:** it fades in (150 ms) and out (120 ms). With Reduce Motion, it appears and disappears without a fade.
- **VoiceOver:** the row has `accessibilityLiveRegion="polite"` and the label "Rest after set N, X seconds left", and each control is labelled.

## Changes
1. **`components/workout/RestTimer.tsx` (new; replaces `RestBar.tsx`):**
   - Props: `{ seconds, afterSetNumber, onAdjust, onSkip }`.
   - Moves `formatRest` here, and keeps the controls and colours of the current bar.
   - Uses inline layout: no `position: absolute`, no `bottomInset`.
   - Delete `RestBar.tsx` and update `components/workout/index.ts`.
2. **`components/workout/ExerciseCard.tsx`:**
   - New optional prop `rest?: { afterSetNumber: number; seconds: number; onAdjust: (d: number) => void; onSkip: () => void }`.
   - In the `exercise.sets.map`, render `<RestTimer …>` right after the `SetInput` whose `setNumber === rest.afterSetNumber`.
3. **`app/workout/[id].tsx`:**
   - **State:** add `restAnchor: { exerciseInstanceId: string; setNumber: number } | null`.
   - **`handleCompleteSet`:** set the anchor when it calls `startRestTimer(rest)`.
   - **Each `ExerciseCard`:** pass `rest` only to the card whose `exercise.id === restAnchor.exerciseInstanceId`, and only while `restSeconds > 0`. `onAdjust` is `adjustRestTimer`; `onSkip` is `dismissRestTimer` plus clearing the anchor.
   - **`handleRemoveExercise`:** if the removed exercise holds the anchor, call `dismissRestTimer()` and clear the anchor.
   - **Remove** the floating `<RestBar>` block, `showRestBar`, and the `restBarSpace` bottom padding (around lines 387–455).
   - **No change** to the rest countdown, end-of-rest sound and haptic, or notifications in `contexts/ActiveWorkoutContext.tsx`.
4. **Docs and release:**
   - DESIGN.md "Rest Timer (signature)" becomes: *a compact countdown directly under the set just completed, so it reads as the rest before the next set.*
   - Add a CHANGELOG entry and bump the version to **1.11.0** (package.json, app.config.ts, lockfile). Plan doc goes in `docs/plans/inline-rest-timer.md`. Branch: `feature/inline-rest-timer`.

## Tests
- **`components/workout/__tests__/ExerciseCard.test.tsx` (new):**
  - With `rest.afterSetNumber = 2`, the timer renders after set 2 and before set 3.
  - It renders after the last set when that's the anchor.
  - Nothing renders without `rest`.
- **`components/workout/__tests__/RestTimer.test.tsx` (new):**
  - Shows `1:30` for 90 s.
  - −15, +15 and Skip call their handlers with −15, +15 and nothing.
  - The VoiceOver label includes the set number.
- The `formatRest` tests move with the function, if any exist (none were found).
- `npx tsc --noEmit` and `npx jest` stay green.

## Verification
- **Simulator:** add a temporary route (`TEMP-VERIFY`, deleted before commit) that renders an `ExerciseCard` with sets 1–2 completed and rest anchored after set 2. Take light and dark screenshots to check:
  - the spacing;
  - the controls are at least 44 pt;
  - nothing overlaps;
  - the next set sits directly below.
- **Reviews:** run code-reviewer and security-reviewer, then merge `--no-ff` and push.
- **On the phone:** run `npm run ios:phone`, which now always runs `pod install` and checks native modules. Then:
  1. Complete set 1. The timer appears under set 1, with set 2 below it.
  2. Tap +15 and −15. The countdown changes.
  3. Tap Skip. The row collapses.
  4. Complete a set in another exercise. The timer moves there.
  5. Let rest run out. The sound plays and the row disappears.
  6. Lock the phone during rest. The notification still arrives.
  7. Remove the exercise during its rest. The timer is gone and no notification arrives.
