# Design gap review (1 Dec 2026)

A comparison with similar strength apps (Strong, Hevy, Fitbod, Apple Fitness) and a visual audit of v1.12.2, against DESIGN.md, apple-design and noaidesign. Part 2 (V1-V8) is being fixed in v1.12.3. Parts 1 and 3 are a backlog for the owner to pick from.

---

## Part 1: feature and usability gaps compared with similar apps

**Already on a par or ahead:**
- Empty set fields fall back to last session's values.
- The rest timer sits inline under the set.
- PRs are based on estimated 1RM.
- Insights marks each exercise as progressing, holding or stalled.
- The Workout tab shows the next workout and rest days.
- Everything stays on the phone, with no account.

| # | Gap | What similar apps do | Benefit if built | Effort |
|---|---|---|---|---|
| 1 | Rest countdown only shows inside the app | Lock Screen and Dynamic Island countdown | See the rest left without unlocking the phone | M-L |
| 2 | Swiping a logged set away can't be undone | "Undo" message | A mistaken swipe never loses data | S |
| 3 | Can't reorder or swap exercises during a workout | Drag to reorder, or "Replace exercise" | A busy gym doesn't wreck the plan | M |
| 4 | No warm-up, drop or failure set types | W, D and F tags; warm-ups excluded from volume and PRs | Cleaner PRs and Insights | M |
| 5 | No supersets | Pair two exercises, with rest after the pair | Matches how splits are trained | M-L |
| 6 | No plate calculator | Plates per side | No maths at the bar | S |
| 7 | No notes per exercise | A note shown next time | Machine settings remembered | S-M |
| 8 | No effort rating (RPE/RIR) | Optional rating per set | Insights can tell an easy stall from a hard one | M |
| 9 | No Apple Health sync | Writes workouts, reads body weight | Workouts count toward the Fitness rings | M |
| 10 | No body weight trend | Body weight tracked next to lifts | Nutrition and strength make sense together | M |
| 11 | No suggested next weight | "Try 82.5 kg × 8" | No decision mid-set | M |
| 12 | Exercise how-to not shown (the DB already has `description`) | Instructions | Help with exercises you rarely do | S |
| 13 | No Home Screen widget | Week strip and next workout | Status at a glance | M |
| 14 | No summary to share or export | Share card, CSV | Send to a coach or open in a spreadsheet | S |

**Recommended first batch:** #2, #6, #7 and #3. Then #1 and #13 together; for both, first check that a free Apple ID can sign the extension.

---

## Part 2: visual audit, best practice and uniform spacing

**What's already good:**
- A 4 pt spacing scale with tokens, used almost everywhere.
- Radii come almost entirely from `Radius.medium` (8) and `Radius.large` (12).
- 16 pt screen edges on all four tabs, Settings, Change Log, Exercise detail and the workout screen.
- 44 pt touch targets.
- Hairline separators, and colour used for state only.
- Contrast-checked fills.
- The four tabs share one large-title style.

| # | Finding | Where | Why it matters | Fix |
|---|---|---|---|---|
| V1 | **Screen edges are 20 pt on two screens and 16 pt everywhere else** | `app/workout/edit-template.tsx:294` (`padding: Spacing.xl`), `app/+not-found.tsx:29` (raw `20`) | Content shifts 4 pt sideways when you open the template editor, and the edges don't line up | Use `Layout.screenPaddingHorizontal` (16) |
| V2 | **Card inner padding differs: 16 pt or 12 pt** | 16: TodayCard, History card, Settings. 12: `ExerciseCard` (`paddingHorizontal: Spacing.md`) and `MealCard` (`padding: Spacing.md`) | Text in a card starts at 32 pt from the screen edge on some screens and 28 pt on others, which reads as slightly off | Use `Layout.cardPadding` (16) everywhere. In ExerciseCard, check that set rows still fit at 375 pt wide |
| V3 | **Bottom scroll padding varies: 24, 32, 40, 80, 100** | changelog 24, workout/history/insights 32, exercise 40, edit-session `section*2` (80), nutrition raw `100` | The last item sits at a different height above the tab bar or bottom on each screen | Use one rule: `Spacing.xxxl` plus the safe-area bottom. Nutrition: FAB height plus its margin, computed from tokens |
| V4 | **Font sizes set outside the type scale** | `WeekCalendar` `fontSize: 11`, `edit-template` and `create-split` `fontSize: 14`, `SetInput` `fontSize: 20`, finish time `32/40`, History `lineHeight: 22` | Sizes drift from the scale, and they won't follow future type changes | Map to `Typography.caption2`, `footnote` and `title3`. Add `TextStyles.numericLarge` for the set and finish numbers |
| V5 | **Values that aren't on the 4 pt scale** | `cardMeta marginTop: 2`, DaySelector `marginTop: 4` raw, raw `44`/`28`/`36` widths repeated | Small inconsistencies; equal relationships should use equal tokens | Use `Spacing.xxs`/`xs`, `Layout.listItemMinHeight`, and a shared `Layout.setNumberColumn = 28`. Dots and the 36×5 sheet grabber (iOS standard) stay as they are |
| V6 | **No limit on text scaling** (0 uses of `maxFontSizeMultiplier`) | Fixed-width columns: set number 28 pt, weight and reps inputs, DaySelector 32 pt | At the largest accessibility text sizes, numbers in fixed columns clip or wrap | Cap number inputs and columns at about 1.3×; body text keeps scaling. Test at the largest Dynamic Type size |
| V7 | **A drop shadow on a flat design** | `ErrorBoundary.tsx:158` | Goes against DESIGN.md (flat surfaces separated by hairlines). The SegmentedControl's shadow copies iOS and stays | Swap for a hairline border |
| V8 | **Nested corners don't match** | Buttons with radius 12 inside cards with radius 12 and 16 pt padding | Apple's rule: the inner radius equals the outer radius minus the padding. Equal radii look slightly too round inside | Use `Radius.medium` (8) for buttons inside cards |

---

## Part 3: making the visuals stand out (within DESIGN.md)
These stay within the design rules (flat surfaces, colour only for state, Space Mono numbers). For the owner to pick from; none are built yet.

| Idea | What it looks like | Benefit |
|---|---|---|
| **Numbers as the hero** | On the active set, the weight and reps get a larger Space Mono size (24 pt). On the finish screen, total volume and duration become large figures | The log is the product. Numbers can be read at arm's length on a bench, and the app gets a recognisable look |
| **A clear "set done" state** | A completed set row gets a faint Done Mint tint plus the existing animated check, with one haptic | You can see at a glance what's left on a card, and finishing a set feels deliberate |
| **A week strip that shows your split** | Training days are solid dots, rest days hollow rings, today a ring in the brand colour, matching the next-workout note | The week's plan shows in one glance and ties into the new rest-day note |
| **Calmer PR moment** | Replace the confetti with a coral "PR" stamp that scales in once, plus a success haptic (reduced motion: a fade) | Confetti is the generic default (noaidesign); a stamp feels like part of the training log and fits the brand |
| **Insights sparklines** | A small 6-session e1RM line on each exercise row, coloured by state | Trends are visible without opening each exercise |

---

