# Readable log: History and Insights (v1.4.0)

Source: Impeccable critiques of `app/(tabs)/history.tsx` (P1: the log doesn't show the log; P1: one-swipe delete) and `app/(tabs)/insights.tsx` (P1: status logic hidden and coloured as errors; P1: answer buried).

## History
- Week sections (`components/history/groupSessionsByWeek.ts`, tested), headers with counts.
- Each exercise: name, PR tag (accentText), every set as `weight × reps` in Space Mono (user's unit).
- Newest session open by default; multiple open; delete confirms (swipe still only reveals Delete).

## Insights
- `determineStatus` counts a weight increase as progressing; `ExerciseProgress` gains `previousWeight` and `weightTrend`.
- `components/insights/describeProgress.ts` (tested) turns a status into label, tone (progress / neutral / attention) and a plain reason.
- Layout: segmented filter + picker row, one-line summary, "Needs attention", muscle groups collapsed.
- Colour: progress = successText, attention = warningText, neutral = secondary text. No side stripes, no progress bars.

## Colour tokens
`successText #037A5C`, `warningText #9A5200`, `accentText #C0283F` in light mode (5.3–5.9:1 on white); base colours in dark mode.

## Verification
tsc clean; jest green; simulator light/dark with seeded 3-week Upper/Lower data.
