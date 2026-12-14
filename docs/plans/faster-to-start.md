# Faster to start (v1.33.0)

From three owner-sent reels mapped on 2026-12-14:
- thedzianis "10 more design hacks" (instagram.com/p/Dgz-Q3CNBXA)
- theecommguy "10 design tips for better UX and UI" (instagram.com/p/Dg5dwfkizu0)
- li.on.ai "10 design tips for better UI/UX" (instagram.com/p/Dgsuu7HOfMY)

Of the 29 tips, most were already in the app or are web-only. This release takes the ones that cut a step from every session.

## Done
- **Forgiving search** (`utils/exerciseSearch.ts`, used by `ExercisePickerModal`).
  - Every typed word must appear in the exercise's name, equipment label or muscle label, squashed without spaces.
  - Words can be in any order, and case, hyphens and spaces are ignored.
  - Plurals match because a trailing "s" or "es" is trimmed.
  - Gym short forms are expanded (own keys only).
  - Within each muscle group, names that start with the query come first.
- **Recent group:** `fetchRecentExerciseIds(8)` returns exercises from finished workouts, ordered by their latest session. It is read when the sheet opens, and shown only with an empty search and no muscle filter. If the read fails, it is logged and the picker works without it.
- **Workout size upfront:** `describeWorkoutSize` gives the exercises, the working sets from the last finished session (`fetchLastWorkingSetCount`), and the median of the last 3 durations rounded to 5 min (`estimateMinutes`). Missing parts are left out. The estimate is cached per dashboard load on the Workout tab.
- **Header Finish:** the empty right side of the workout header now holds a Finish button. It uses the same confirm as the bottom button and is hidden when the workout has no exercises.
- **Date pickers:** `accentColor` is the tint.

## Review follow-ups
- **Search is tighter:**
  - A word of one or two letters must start a word, so "t-bar" finds only T-Bar Row and "ab" no longer matches "Cable".
  - Longer words can appear inside a word or across the name ("pullup").
  - The whole query squashed is also tried against the squashed name.
- **Plurals:** a word is tried as typed first. Its singular counts only as a whole word ("rows" → Row), so "pres" doesn't widen to "Preacher".
- **Short forms:** they work in the plural too ("rdls"). Added: abs/ab → core, pec(s) → chest, flye/flyes/flies → fly, single → one.
- **Other alphabets:** accents are folded and letters in any script are kept. Text with no letters or digits matches nothing, instead of everything.
- **Ranking:** the exact name ranks first, and hyphens and spaces are ignored. Groups follow their best match.
- **Recent order:** within one workout, the exercise logged last comes first (tiebreak on `set_logs` rowid).
- **Header buttons:** Close and Finish stay on one line at large text sizes.
- **Not done:** SQLite-backed tests for the three new queries. The test setup has no SQLite engine; the queries are covered by phone testing.

## Not taken
- Layered shadows, because surfaces are flat by rule.
- Gradients, blend modes and web viewport tricks.
- Rubber-banding the chart.
- Blur on icon swaps.
- One stroke weight for all icons, which is cosmetic and left for later.
