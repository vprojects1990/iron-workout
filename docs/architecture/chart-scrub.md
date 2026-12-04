# Architecture: chart scrubbing (v1.22.0)

- `components/charts/LineChart.tsx` gains optional `selectedIndex`, `onSelect`, `selectedDescription`. Without `onSelect` it renders as before (role `image`, no gesture detector).
- Gestures: `Gesture.Race(Pan, Tap)` from react-native-gesture-handler with `.runOnJS(true)` (plain React state, no worklets). Pan uses `activeOffsetX ±6` and `failOffsetY ±12`, and selects on `onStart`/`onUpdate` (not `onBegin`), so a vertical scroll that starts on the chart never selects or ticks. Tap selects on `onEnd`.
- `nearestIndex(touchX, width, count)` is the inverse of the drawing's `x(i)` (same `DOT` inset), rounded and clamped. A ref holds the last reported index so a drag only calls `onSelect` when the point changes.
- The selection draws a guide `Line` and an enlarged `Circle` inside the existing SVG.
- `app/exercise/[id].tsx` keeps each point's session, holds `selected` (reset when `points` changes), fires `haptics.selection()` in `handleSelect`, and renders the readout with `formatSets`, `longDate` and `PRTag`. The readout is hidden from VoiceOver; the chart's `accessibilityValue` carries the same text.

## Review fixes (chart)
- Selection keyed by session id (not index), reset in the metric change handler (no effect, no stale frame); reloads with the same data keep the pick.
- The chart's line, grid and PR dots are memoised on the data; the stats and session list are memoised on `sessions`/`unit`, so a drag re-renders only the readout, guide line and selected dot.
- Haptic at most once per 50 ms. Tap has `maxDistance(10)` and `maxDuration(1500)` (press-and-hold selects; a flick doesn't). Gestures are always attached and `enabled(scrubbable)`.
- VoiceOver steps from the last reported index (two quick swipes move two sessions) and the screen announces the new value, since `accessibilityValue` may lag a render. Refs are synced in `useLayoutEffect`.

## History date range
- `utils/historyRange.ts` (pure, tested): `DateRange` is a preset or a custom from/to; `rangeBounds(range, now)` gives local start-of-day / end-of-day bounds; `rangeLabel` gives the pill text.
- `components/history/DateRangeSheet.tsx`: pageSheet modal with preset rows and `@react-native-community/datetimepicker` (compact, iOS) for From/To. New native dependency (8.4.4, installed with `npx expo install`); its config plugin is only needed for Android theming, so it is not added.
- `app/(tabs)/history.tsx`: `range` state filters `shown` together with the workout chip; the oldest session bounds the pickers.

## Review fixes (round 2)
- **Critical:** "Last 3 months" capped the look-back day at the target month's length (31 May → 1 Mar, 31 Dec → 1 Oct); a test walks three years of days and checks the start never moves backwards.
- The sheet resets only when it opens (a refetch while open keeps the dates being picked); picker limits are whole days, memoised per day.
- History recomputes preset bounds when the day changes (on focus and when the app returns), and clears the range when all history is deleted.
- Empty state reads "No workouts in the last 4 weeks".
- Exercise screen refs are synced in `useLayoutEffect`.
- Left as is: VoiceOver may repeat the value after a swipe (announcement plus `accessibilityValue`); check on device.
- Build note: the date picker is a native module. `npm run ios:phone` runs `expo prebuild --clean`, which installs its pod; an Xcode build from an existing `ios/` folder needs `npx pod-install` first.
