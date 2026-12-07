# Undo toast (v1.31.0)

From the owner-sent reel "20 UI Component Names You Should Know" (charles.unemployed, instagram.com/p/DgnR9Y6Rk8B), mapped against v1.30.0 on 2026-12-07. Of the 20 components, 13 were already in the app and 6 don't fit a 5-tab iOS app (drawer, mega menu, hamburger, carousel, range slider, breadcrumbs). The one real gap was a toast with an action. This release also delivers roadmap item #6 ("Set deleted · Undo").

## Done
- **`components/ui/Toast.tsx`:** `Toast` plus `useToast()` (one toast per screen, a new one replaces the old).
  - It fades in over 180 ms; with Reduce Motion it just appears.
  - It hides after 5 s, or 10 s with VoiceOver on.
  - It is announced with `announceForAccessibility`, and its action runs once.
  - Tokens: `toastBackground`, `toastText`, `toastAction` and `toastBorder`.
  - It is mounted in the workout screen, not the root, because the workout is a native modal and would cover a root toast.
- **Undo a removed set:**
  - `applySetRemoval` returns the deleted row (`delete … returning`).
  - `applySetRestore` re-inserts that row unchanged and puts the moved rows' old numbers back, in one synchronous transaction scoped to the session.
  - The context's `removeSet` returns a `RemovedSet`, and `restoreSet(removed)` applies it only when that card's sets are still exactly the ones the removal left (otherwise it changes nothing and the screen says "Can’t undo after changing that exercise").
  - The screen puts the rest timer back under the same set unless something has moved it since.
  - A rest that the delete ended stays ended.
  - A logged set whose row was still being saved isn't offered Undo.
- **Estimated 1RM explained:** a one-line note under the chart while that metric is shown. It is always visible instead of behind a tooltip tap, and uses `E1RM_MAX_REPS`.

## Review follow-ups
- While a toast is up, the workout scroll leaves `TOAST_SPACE` free at the bottom, so the bar never covers Finish Workout (or catches a tap meant for it).
- `restoreSet` resolves 'restored', 'changed' or 'ended'. "Changed" is an alert ("Couldn’t undo"), since toasts are never for errors. "Ended" is silent.
- The rules are now pure functions with tests: `checkRestore` (contexts/setRemoval.ts) and `anchorAfterUndo` (utils/restAnchor.ts).
- The toast's wrapper stays mounted, so its fade-out plays. The Undo button reads "Undo, Set 3 deleted".
- A logged set with no saved row is logged (`remove-set-missing-row`) and isn't offered Undo.
- Known and accepted: the context's ref and state can hold different arrays for one render after some set updates. A delete or undo in that window would leave the screen out of step until reload. That is not reachable at human tap speed, and the same pattern was already in `removeSet`.

## Not done, and why
- **"Exported" and "Targets saved" toasts (planned).** Export opens the iOS share sheet, which resolves the same way whether you saved or cancelled, so "Exported" could be wrong. Saving targets already closes the sheet and updates the rings.
- **Undo instead of a confirm for meal and workout deletes.** They remove a lot at once, and the confirms are new (v1.29, v1.30).
