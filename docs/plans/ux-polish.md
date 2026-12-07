# UX polish (v1.30.0)

Release C of the whole-app UX audit (2026-12-07): the remaining Medium and Low findings outside Nutrition.

Done:
- **14:** template delete confirms on the Workout tab. Done is 16 pt from Remove Exercise (shipped in 1.28).
- **15/16:** light `inputPlaceholder` is #6C6C70; the PR "Tap anywhere" hint uses `textTertiary`.
- **17:** skeletons replace spinners in Settings, Edit Template, Edit Split and Edit Session.
- **18:** Try Again on the Settings and Exercise error states (`useExerciseHistory` now returns `reload`). Settings keeps its SheetHeader in every state. Food search shows plain messages (`searchErrorMessage`).
- **11:** History range pill and clear button are 44 pt, 8 pt apart; EffortChips gap is 6 pt.
- **12/13:** ExercisePicker rows have role and label, plus a search label. Create Split's fields have labels and a next-field chain; its day tabs have role, `selected` and "needs exercises". Add Exercise buttons have a role.
- **20 (partly):** Edit Template rows get a stable `key` made when each row is created.
- **21:** `scrim` and `scrimStrong` tokens replace the black overlays. The StepIndicator check uses `textOnLightFill` on mint.
- **23:** "Discard changes?" and "Couldn't export your data".
- **24:** the History date pill wash is lighter (tint + 14), giving 4.7:1 in dark mode.

Review follow-ups:
- `searchFoods` maps only a failed request (`TypeError`) to `OFFLINE_NO_CACHE`. An HTTP status or a missing key keeps its own error, which the hook turns into "Food search isn’t working right now". The cache write is best effort.
- EffortChips gap is 6 pt (not 8), and the prompt is capped at `maxNumericFontScale`, so "2 left" doesn't truncate at large text on a 375 pt screen.
- Settings shows its skeleton on the first load only.

Not done, and why:
- **20:** a FlashList for a lift's session list. Its rows are light and the list sits under a scrubbable chart in a ScrollView. Revisit if a lift passes a few hundred sessions.
- **22:** stray `fontSize` values. All are ≥ 11 pt and are tuned numeric displays.
- **23:** icon-size consistency. Cosmetic.
