# Design-taste pass: architecture

- **`components/ui/Skeleton.tsx`:**
  - `Skeleton` is the accessible group, with one shared opacity pulse: Reanimated `withRepeat`, cancelled on unmount, skipped under `useReducedMotion()`.
  - `Bone` is one `fillPrimary` block.
  - `CardBones` is a hairline card with row bones.
  - Screens compose these inline, in the same spot as their old spinner, behind their existing first-load guard (`hasLoadedRef` or `loading`). Nutrition gains a `hasLoadedRef`, so day changes don't flash placeholders.
- **Colour tokens (`constants/Colors.ts`):**
  - `textOnFill` (from `Fills.onFill`) for white on tint, destructive or mint fills.
  - `macroFat` (light `#0A7C8C`, dark `#40C8E0`).
  - Removed: the system purple and indigo, and the unused muscle colours.
  - Static StyleSheets read `Colors.light.textOnFill`, which is the same in both modes.
- **Forms:**
  - `MealForm` builds each field with a small `field(label, input, key)` helper. Its error state is `{ field, message }`.
  - `DayPicker` keeps a `nameError` flag.
  - `CreateExerciseForm` gets a `nameError` prop, passed to `Input`'s existing `error` slot. The picker sets it from `CustomExerciseError`, clears it on typing, and resets it in `resetAll`.
- **Press feedback:** the static `style` became a function style, `({ pressed }) => [..., pressed && FEEDBACK]`. FEEDBACK is a `fillPrimary` background for rows and cards, opacity 0.5 for icons, and opacity 0.7 for filled buttons.
- **Reduce Motion:** `usePressScale` and `Chip` switch to an opacity animation when `useReducedMotion()` is on. `SetInput` uses `FadeIn` for the tick under Reduce Motion.
- No data, schema or dependency changes.
