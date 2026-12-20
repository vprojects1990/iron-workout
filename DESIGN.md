---
name: Iron Workout
description: A personal iPhone training and nutrition log, native iOS with a light brand touch.
colors:
  ink-navy: "#1A1A2E"
  tint: "#C0283F"
  tint-dark: "#FF7186"
  chart-bar: "#53647C"
  chart-bar-dark: "#99AAC3"
  effort-coral: "#E94560"
  done-mint: "#06D6A0"
  warning-amber: "#FF9500"
  error-red: "#D70015"
  error-red-dark: "#FF6B6B"
  destructive-fill: "#CC2B2B"
  success-text: "#037A5C"
  warning-text: "#9A5200"
  canvas: "#F8F9FA"
  surface: "#FFFFFF"
  fill: "#F2F2F7"
  separator: "#E5E5EA"
  text-secondary: "#3C3C43"
  text-tertiary: "#6C6C70"
  text-quaternary: "#8E8E93"
  canvas-dark: "#0F0F14"
  surface-dark: "#1A1A24"
  surface-elevated-dark: "#252530"
  border-dark: "#38383A"
  macro-fat: "#0A7C8C"
  macro-fat-dark: "#40C8E0"
typography:
  display:
    fontFamily: "DM Sans, -apple-system, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: "39px"
    letterSpacing: "0.37px"
  headline:
    fontFamily: "DM Sans, -apple-system, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "26px"
    letterSpacing: "0.1px"
  title:
    fontFamily: "DM Sans, -apple-system, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "22px"
    letterSpacing: "-0.41px"
  body:
    fontFamily: "DM Sans, -apple-system, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "22px"
    letterSpacing: "-0.41px"
  footnote:
    fontFamily: "DM Sans, -apple-system, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "19px"
    letterSpacing: "-0.08px"
  label:
    fontFamily: "DM Sans, -apple-system, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "17px"
    letterSpacing: "0.1px"
  numeric:
    fontFamily: "DM Sans, -apple-system, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 500
    lineHeight: "25px"
    fontFeature: "tnum"
  timer:
    fontFamily: "Space Mono, ui-monospace, monospace"
    fontSize: "64px"
    fontWeight: 700
    lineHeight: "72px"
    letterSpacing: "-1px"
    fontFeature: "tnum"
rounded:
  xs: "4px"
  small: "6px"
  medium: "8px"
  large: "12px"
  xl: "16px"
  xxl: "20px"
  full: "9999px"
spacing:
  xxs: "2px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  xxl: "24px"
  xxxl: "32px"
  section: "40px"
  screen: "48px"
components:
  button-primary:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.surface}"
    typography: "{typography.title}"
    rounded: "{rounded.large}"
    height: "50px"
    padding: "0 20px"
  button-secondary:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.tint}"
    typography: "{typography.title}"
    rounded: "{rounded.large}"
    height: "50px"
    padding: "0 20px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.tint}"
    typography: "{typography.title}"
    rounded: "{rounded.large}"
    height: "50px"
    padding: "0 20px"
  button-small:
    rounded: "{rounded.medium}"
    height: "44px"
    padding: "0 12px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.large}"
    padding: "16px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-navy}"
    typography: "{typography.body}"
    rounded: "{rounded.medium}"
    height: "44px"
    padding: "12px"
  set-input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-navy}"
    typography: "{typography.numeric}"
    rounded: "{rounded.medium}"
    height: "44px"
  badge:
    textColor: "{colors.surface}"
    rounded: "{rounded.xs}"
    padding: "2px 4px"
---

# Design System: Iron Workout

## Overview

**Creative North Star: "The Training Log"**

Iron Workout is a notebook you keep at the gym, not a hype machine. Its job is to take a number (reps, weight, a meal) in a couple of seconds and give it back later in a form you can read. Surfaces are calm and factual. Numbers carry the weight of the page, and colour only shows up to say something: a set is done, a PR was hit, rest is counting down.

The visual stance is **native iOS, lightly branded**. Structure, navigation and controls behave like an Apple app: a bottom tab bar for the four sections (Workout, History, Nutrition, Insights), stacks for drilling in, sheets for focused tasks, and system haptics. The brand only lives in a few precise places: the coral tint, DM Sans for text, Space Mono for clocks, and the navy ink that replaces pure black.

The component feel is **crisp and minimal**: hairline separators, flat surfaces, grouped lists before bespoke cards. The log should read clearly at arm's length, so hierarchy comes from size and weight, not from boxes and shadows. Generic fitness-app hype, web-ported UI and dense spreadsheet tables are all explicit anti-references.

**Key Characteristics:**
- Numbers are the hero: tabular and large where they're logged.
- Colour is a state signal, never decoration.
- Native iOS structure; brand in tint, type and ink only.
- Flat, hairline-separated surfaces over floating cards.
- Light and Dark Mode are both first-class.

## Colors

A cool, near-neutral canvas carrying one warm signal colour (coral) and one completion colour (mint).

### Primary
- **Ink Navy** (`ink-navy`): the ink of the light theme. Primary text and structural emphasis use it in place of pure black, which gives the light UI its slightly blue, printed feel.
- **Tint** (`tint`, light) / **Tint Dark** (`tint-dark`, dark): the one interactive colour. Primary button fills (always `tint`, with white labels at 5.8:1 in both modes), links, header actions, tab-bar selection and selected days. Light mode uses the deeper `tint` so coral text passes 4.5:1; dark mode uses the brighter #FF7186. Routine single-series bars use slate with white values in light mode and blue-grey with dark values in dark mode.
- **Effort Coral** (`effort-coral`): the brand coral for effort and achievement: PR tags (as a tinted fill with `tint`-coloured text in light mode) and the rest countdown (large digits). As text it is only allowed at large sizes (≥ 24 pt or ≥ 19 pt bold), where 3:1 suffices; smaller coral text uses `tint`.

### Secondary
- **Done Mint** (`done-mint`): completion. Completed sets (a faint mint wash on the row, a mint number and a mint check badge) and positive progress. It is the second most used colour in the code after primary.

### Tertiary
- **Warning Amber** (`warning-amber`): attention without alarm: stalled lifts, over a calorie target.
- **Error Red** (`error-red`) / **Error Red, dark** (`error-red-dark`): errors and destructive text only. Never the PR coral.
- **Destructive Fill** (`destructive-fill`): fills behind white text for destructive actions (swipe Delete, destructive buttons), 5.3:1 in both modes.

### Text-safe status colours
Mint and amber are fills and icons. As text on light surfaces they fail contrast, so status text uses **Success Text** (`success-text`) and **Warning Text** (`warning-text`), 5.3–5.9:1 on white. Dark mode uses the base colours, which already pass.

### Neutral
- **Canvas** (`canvas`) / **Canvas, dark** (`canvas-dark`): the screen background. The dark canvas is a near-black with a faint blue tint.
- **Surface** (`surface`) / **Surface, dark** (`surface-dark`): cards, inputs and grouped rows.
- **Elevated Surface, dark** (`surface-elevated-dark`): raised rows and secondary buttons in dark mode.
- **Fill** (`fill`): secondary-button background and tinted wells (iOS systemGray6).
- **Separator** (`separator`) / **Border, dark** (`border-dark`): hairlines and input outlines.
- **Text Secondary / Tertiary / Quaternary** (`text-secondary`, `text-tertiary`, `text-quaternary`): supporting text, from labels down to placeholders. Dark mode uses #EBEBF5, #B6B6C3 and a 30% wash respectively.

### Chart points
A lift's progress chart draws the line only, with a dot just on **personal record** sessions (larger, Effort Coral). Ordinary sessions get no dot: on a light line they read as noise. Dragging along the chart shows a guide line and a dot on the session being read (coral if it's a PR, ink otherwise). The legend names "Personal record" and the window ("Past 12 months").

### Macro colours (Nutrition)
Protein is `systemBlue` and carbs `systemOrange`. Fat is **Macro Fat** (`macro-fat` / `macro-fat-dark`), a teal that passes 4.5:1 as text in both modes, on the ring and the meal labels alike. Rings and dots keep `systemBlue` and `systemOrange`; as text (ring labels, meal macro pills) protein uses **Macro Protein Text** (#0062CC light, 5.8:1) and carbs **Macro Carbs Text** (#A85000 light, 5.5:1), since the system colours are 4.0:1 and 2.2:1 on white. Dark mode uses the system colours, which pass. No purple anywhere in the product: it read as a generic accent, not as data.

The iOS system palette (`systemBlue`, `systemGreen` and the rest) is still defined in `constants/Colors.ts` for compatibility. Treat it as legacy, not as brand.

### Named Rules
**The Signal Rule.** Colour means state. Coral is effort or achievement, mint is done, amber is warning. If a colour on screen isn't saying one of those things, it should be neutral.

**The Ink Rule.** Text is never pure black. Light-mode text is Ink Navy, and dark-mode text is white with a tiered opacity.

## Typography

**Display / Body Font:** DM Sans (Regular, Medium, SemiBold, Bold), bundled in `assets/fonts/`.
**Numeric Font** uses DM Sans with tabular digits for logged values and Space Mono for running clocks.

### Hierarchy
- Screen headings use DM Sans Bold at 32/39.
- Featured card titles use Semibold at 20/26. Section titles use 18/24.
- Exercise names and primary actions use Semibold at 17/22.
- Body text uses Regular at 17/22, supporting copy at 15/20 and footnotes at 14/19.
- Captions and tab labels start at 13/17. Use sentence case for chart headings.
- Weight and repetition inputs use Medium at 20/25. Small numeric comparisons use 16/20.
- Elapsed and rest timers use Space Mono at 16 and 20 pt respectively.
- The workout header places set count and time remaining above a full-width progress bar. The labels can wrap independently.

## Layout

Everything sits on a 4 pt grid (2, 4, 8, 12, 16, 20, 24, 32, plus 40 between sections and 48 at screen scale). Screens have 16 pt of horizontal padding and 20 pt vertically. Cards have 16 pt of internal padding and 12 pt gaps between them, and sections are 24 pt apart. The minimum tap target and row height is 44 pt, and buttons have a minimum height of 50 pt (44 small, 52 large). Content is capped at 428 pt wide, and the app is portrait only. Test larger text sizes on each screen. The macro list wraps into two columns when four no longer fit.

## Elevation & Depth

The intended model is **flat with hairlines**: depth comes from tonal steps (canvas, then surface, then elevated surface) and 1 pt separators, not from shadows. The one place translucency is earned is behind the rest timer, where a system blur (dark tint) dims the workout underneath while you rest.

Buttons and cards are flat: cards carry a hairline border in `separator`. Nutrition's floating add button is flat too: its solid tint fill already separates it from the content scrolling under it. The only shadow left is the iOS-style lift under the selected segment of a segmented control (navy ink, 10%, 1 pt offset, visible in light mode; dark mode relies on the tonal step), never pure black. Text on fills: white on the tint and destructive fills only; navy ink (`textOnLightFill`) on mint, amber and teal.

**Scrims:** sheets and overlays dim the screen with `scrim` (navy ink at 45% in light mode) or `scrimStrong` (75%, the PR celebration), never pure black.

### Named Rules
**The Flat-By-Default Rule.** Surfaces are flat at rest. Use a tonal step or a hairline before you reach for a shadow. A shadow is earned only by something that floats over scrolling content.

## Shapes

Corners are gently rounded and consistent: 8 pt for inputs, small buttons and set rows; 12 pt for buttons and cards; 16 pt for sheets and large containers. Badges use 4 pt. Circles are used only for status marks: the 36 pt complete button and the 28 pt check badge on a done set. Borders are 1 pt hairlines, and an input's border thickens to 1.5 pt when focused or in error.

## Components

### Buttons
Quiet and solid, with feedback carried by motion and haptics, not colour shifts.
- **Shape:** gently rounded (12 pt). Small buttons use 8 pt.
- **Primary:** Tint fill (`#C0283F` in both modes) with a white SemiBold 17 label, 50 pt tall with 20 pt side padding. No shadow.
- **Press:** scales to 0.95, overshoots to 1.02 and settles (a spring), with a medium haptic. Destructive buttons fire a warning haptic. With Reduce Motion on, the button dims to 70% instead of scaling.
- **Every tappable shows its press.** Rows and cards fill with `fill` (`fillPrimary`); icon buttons and links dim to 50%; filled controls dim to 70% or scale. Nothing tappable is silent.
- **Secondary:** Fill background with a tint label. **Ghost:** transparent with a tint label. **Outline:** a 1 pt tint border. **Destructive:** destructive fill with a white label.
- **Disabled:** separator-grey fill with a tertiary-grey label.

### Cards / Containers
- **Corner Style:** 12 pt.
- **Background:** Surface. The filled variant uses Fill.
- **Border:** the outline variant uses a 1 pt Separator hairline, which is the preferred variant under the flat rule.
- **Internal Padding:** 16 pt (8 small, 20 large).
- **Press:** tappable cards spring to 0.97 with a light haptic.
- **Lists inside a card:** rows (such as History's exercises) are separated by inset 1 pt Separator hairlines that start at the text's leading edge, with 12 pt above and below. Never nest cards inside a card.
- **Hero card (Workout home):** the Today card is the screen's one filled-button surface. When the session has lifts with enough history, a hairline and a "Lifts to push" row (Footnote semibold label, tint See Insights link) sit above the button, followed by up to 3 edge-to-edge lift rows. Below the hero: one card-surface "Start an Empty Workout" row (hairline border, tint icon, no tint fill), then the library under a Title 3 "Your Splits" heading ("Your Workouts" when there are only standalone workouts) with a tint "+ New Split" text button. The screen title is a time-of-day greeting.

### Inputs / Fields
- **Style:** Surface background, 1 pt Separator border, 8 pt corners, 44 pt tall, 12 pt padding, Body type.
- **Focus:** the border animates to 1.5 pt over 150 ms.
- **Label:** every input has a Footnote SemiBold label above it in secondary text. A placeholder is only an example ("e.g. Chicken and rice") or a unit, never the label.
- **Error:** the border turns to the error colour, with a Footnote error message below the field it's about. Validation never uses an alert when there's a field to point at. Alerts are for save failures, destructive confirmations and the split wizard's whole-split checks (empty days, which the amber day tabs also mark), each with a specific title ("Couldn't save the split"), never "Error".
- In dark mode the input background is a translucent grey fill rather than a solid surface.
- **Placeholder:** `inputPlaceholder` is #6C6C70 in light mode (5.2:1 on white); system grey (3.3:1) is too faint for an example value.

### Loading and empty states
- **Loading:** a screen's first load shows a skeleton shaped like its content (`components/ui/Skeleton.tsx`: `fill` blocks, card outlines with row bones), not a spinner. One gentle opacity pulse for the whole group, still under Reduce Motion, and VoiceOver hears a single "Loading". Small spinners stay for in-place waits (a button's busy state, a row expanding).
- **Empty:** an Ionicon, a headline and one line of guidance, plus one secondary button when there's a clear next step ("Start a Workout", "Log a Meal"). A filtered or narrowed view gets guidance only.

### Navigation
The standard expo-router bottom tab bar with four tabs: Workout, History, Nutrition, Insights. Selected icons use the theme tint. Inactive icons use tertiary text. Ionicons sit above 13 pt DM Sans labels. Settings opens as a sheet from Workout.

### Set Row (signature)
The heart of the app, and the place logging speed is won or lost. The target spec (implemented in `components/workout/SetInput.tsx`):
- A row holds the set number, a weight input, a reps input and a complete button.
- **Inputs:** a 32 pt box (8 pt corners, input background, DM Sans with tabular figures, centred) drawn inside a field that is a full 44 pt tall to tap. The field reaches into the row's padding, because the swipe row clips hitSlop.
- **Previous values:** each set's placeholders show the matching set from the last session (`80`, `8`), so an unchanged set needs no typing.
- **Complete button:** circular, 44 pt hit area, Done Mint. Its check is navy ink (`textOnLightFill`), never white: white on mint is under 2:1.
- **Completed state:** the row takes a faint mint wash, the number turns Success Text (Done Mint itself is 1.8:1 on the wash), a mint check badge with a navy check appears at once, and a success haptic fires. No entrance animation: logging a set is the most frequent action in the app (see the Motion Budget Rule).
- **Finished exercise:** once every set on a card is logged and saved, its sets step back to 60% opacity so the exercise you're on stands out; the header (name and menu) stays at full strength. This is a deliberate done state, not a disabled one: logged values stay about 4.5:1, lighter labels drop below that. The sets stay fully usable; a tap (not a scroll), a running rest or a correction brings them back to full strength.
- **Next set** uses a coral marker and outlined fields. The exercise header shows the matching prior performance in the selected unit.
- **Removing a set** works by swiping, with Undo. Exercise options also offer Remove Last Set when the final set is open and another set remains.
- **Rest controls** have 44 pt minimum height. Rate effort reveals the optional chips. Editing a working set exposes them directly.
- **Progress:** under the workout header, a 4 pt Done Mint bar on a fill track and "12 of 18 sets" in tabular figures. Working sets only, the same count as the summary (`components/workout/WorkoutProgress.tsx`).
- **Teaching gestures:** the hidden gestures (long-press for a warm-up, tap to correct, swipe to delete) are taught by one quiet inline tip at a time, inside the card you're on (`components/workout/InlineHint.tsx`): footnote text on a quaternary fill with a close button. A tip never comes back once it's dismissed or its gesture is used (`user_settings.hints_seen`).

### Workout Logged (the end of a session)
The last screen is the one you remember (peak-end), so it carries the session's best moments under the time and counts. The records you set this session come first, as a coral "New personal record" heading with a trophy row per lift (heaviest weight, or "est. 1RM"). Then one line comparing working volume with the last time you did those lifts ("Volume 5,240 kg · Up 480 kg on last time", with only "Up …" in Effort Coral text, since more volume is an achievement). Both are worked out from the logged sets when you finish, and both are left out on a first workout (`components/workout/SummaryHighlights.tsx`, `utils/sessionSummary.ts`). Everywhere a PR is marked, including History's set lists, it's Effort Coral, never mint.

### Motion
On a cold start, the navy splash stays visible while the Workout tab prepares its first layout. Over 400 ms the barbell shrinks by 8% and fades, the navy surface dissolves and the dashboard rises 8 pt. Direct links, resumes and Reduce Motion skip this animation.

**The Motion Budget Rule.** The more often something happens, the less it moves. Frequent actions (logging a set, ticking, toggling) change instantly and are confirmed by a haptic. Motion is kept for rare moments: a PR celebration, finishing a workout (one ring pulses out from the Workout Logged check, `components/animations/PulseConfirm.tsx`), confetti. Icons that toggle (chevrons, filled/outline swaps) fade and scale in from 60% over 180 ms (`components/ui/IconSwap.tsx`) instead of a hard swap. With Reduce Motion on, nothing moves: the new state just appears.

### Rest Timer (signature)
A compact countdown directly under the set just completed, so it reads as the rest before the next set. It's a flat fill-coloured row inside the exercise card: Space Mono digits in `restTimerText` (deep coral #C0283F in light mode, a lighter coral #FF7A8F in dark; brand coral is only 3.4:1 on the row's fill), with −15 s, +15 s and Skip controls (44 pt with hitSlop, 8 pt apart). It never floats over the workout. It plays a sound and a success haptic when rest ends, and a notification if the phone is locked.

### Toast
A one-line message at the bottom of the screen, used to undo something just done ("Set 3 deleted · Undo"), never for errors (those are alerts) or for news nobody acts on (`components/ui/Toast.tsx`). It is a flat bar with 12 pt corners: Ink Navy in light mode, elevated grey #2C2C2E with a hairline in dark, white subhead text (13.9:1 or better) and a 44 pt action in light coral `toastAction` #FF7A8F (5.6:1 or better). It fades in over 180 ms (no slide, by the Motion Budget Rule), or just appears with Reduce Motion. It hides after 5 s, or 10 s with VoiceOver on, and VoiceOver reads it out. One toast at a time: a new one replaces it. It is mounted by the screen that shows it, because a toast at the app root would sit behind modal screens.

### Badge
A small 4 pt-cornered pill with 2/4 pt padding and SemiBold 13 pt text. It comes in primary, success, warning, error, teal and neutral (Fill) variants.

### App Icon
A side-on loaded barbell (two large plates, one small plate and an end cap each side), flat Effort Coral on Ink Navy, with no text, gradient or shadow. It replaced the blue check in v1.14.1. It must read as a barbell at 29 pt. iOS 18 variants:
- **dark:** the coral barbell on transparent;
- **tinted:** a white barbell on black, which iOS recolours by brightness.

The splash screen and the Android adaptive icon background are Ink Navy, to match. All files come from `scripts/generate-icons.mjs` (`npm run icons`).

## Do's and Don'ts

### Do:
- **Do** use iOS-native structure: the tab bar for top-level sections, push for drill-down, sheets for self-contained tasks, and system haptics on every commit action.
- **Do** keep every tappable control at 44 pt or larger (`Layout.listItemMinHeight`).
- **Do** set logged numbers in DM Sans with tabular figures, and make them the largest thing in their row.
- **Do** use Done Mint only for completion, the tint only for things you can tap, Effort Coral only for effort and PRs, and amber only for things that need attention.
- **Do** separate content with a tonal step or a 1 pt hairline before you reach for a shadow.
- **Do** design and check both Light and Dark Mode for every screen.

### Don't:
- **Don't** use generic fitness-app hype: neon gradients, aggressive imagery or motivational slogans.
- **Don't** port web UI: Bootstrap-style cards, web-shaped buttons, hover affordances, or custom navigation in place of iOS patterns.
- **Don't** build dense spreadsheet tables of tiny numbers. Each logged value gets room and hierarchy.
- **Don't** use pure black text, or use colour as decoration.
- **Don't** use purple or indigo anywhere. The old muscle-group palette was removed in 1.25.0.

### Known drift
- **Icons are Ionicons, not SF Symbols.** The whole app now uses one family (Ionicons via the Expo vector-icons package, outline when idle and filled when selected), but iOS convention is SF Symbols.
- **Type sizes are fixed.** Text styles are hard-coded point sizes in DM Sans, so they don't follow Dynamic Type.

Resolved on 2026-11-28 (v1.2.0–v1.6.0): the primary colour no longer flips between modes, errors have their own red, buttons and cards are flat, the shipped set row and rest bar follow the spec, and sheets use native headers.
