# Scrub the exercise progress chart (v1.22.0)

## Why
The exercise history chart (Insights → an exercise) was a static drawing. PR dots and hundreds of imported sessions couldn't be read: no way to see a point's weight, date or sets.

## Requirements
- A readout above the chart always shows one session: value and unit, PR tag if a record, date and workout, and its sets. It starts on the latest session.
- Touching or dragging horizontally on the chart picks the nearest session; the chart shows a guide line and a larger dot (coral for a PR). A light haptic marks each change of session.
- The pick stays after lifting the finger; changing metric (Estimated 1RM / Heaviest) or new data resets to the latest.
- Vertical swipes starting on the chart still scroll the page.
- VoiceOver: the chart is adjustable; swipe up/down steps sessions and the value reads the readout.
- Other charts without `onSelect` are unchanged.

## Not in scope
- Zoom or date-range selection for long histories.

# History date range (same release)

## Why
After importing 2.5 years from Strong, finding an old workout in History meant scrolling through hundreds of sessions.

## Requirements
- A calendar button beside the History title opens "Show workouts" with presets: All time (default), Last 4 weeks, Last 3 months, This year, Last year, and Custom range.
- A preset applies at once. Custom range shows native compact From / To date pickers (limited to the first workout and today) and applies with Done; From after To swaps rather than errors.
- The active range shows as a pill under the title (tap to change, ✕ to clear) and combines with the workout chips.
- Empty result: "No workouts in [range]" with a hint to widen it.
- The range lasts while the app is open; it isn't saved.
