# Create your own exercise: full plan

> **Status: implemented in 1.8.0 (2026-11-28).** Where the build differs from this plan:
> - **Back button:** it reads **‹ Back** (VoiceOver: "Back to exercises"). "‹ Exercises" doesn't fit the header's 96 pt side slot.
> - **Name limit:** the field stops at 60 characters (`maxLength`), so the name can never be invalid while typing. At the limit a grey hint reads "Names can be up to 60 characters" instead of a red error.
> - **Create row on an exact match:** the row is offered for any search, including an exact name match, because the same name with other equipment is allowed. Hiding it left no way in (found in code review).
> - **Use it:** it has no haptic of its own. The three screens that open the picker already give a light haptic for any selection.

## 1. Goal and scope
The built-in exercise bank has about 205 exercises and sometimes lacks the exact one the owner does. The owner wants to create their own from the exercise picker, with a **name**, a **muscle area** and the **equipment**, and use it straight away.

**In scope**
- Creating a custom exercise from the shared exercise picker.
- Selecting it immediately for the workout, template or split day the picker was opened from.
- A "Custom" tag in the picker.

**Out of scope (follow-ups)**
1. **Rename or edit** a custom exercise. This is the first follow-up, because create-only means a typo can't be fixed.
2. **Delete** a custom exercise. It must be blocked or warned when the exercise is used in logged sets or templates.
3. A "My Exercises" management screen.
4. Secondary muscles.

## 2. Owner decisions
- **Equipment:** offer all five types, Barbell, Dumbbell, Cable, Machine and Bodyweight (the keys in `EQUIPMENT_LABELS`).
- **Muscles:** offer all 11, Chest, Back, Shoulders, Biceps, Triceps, Forearms, Quads, Hamstrings, Glutes, Calves and Core (the keys in `MUSCLE_LABELS`).
- **Scope:** create only for now.

## 3. What already exists
- **Database:** the `exercises` table in `db/schema.ts` already has `isCustom`, `primaryMuscle`, `equipment` and `secondaryMuscles`, so **no migration is needed**.
- **Backups:** export writes custom exercises under `customExercises` (`utils/exportData.ts`). Restore validates them and upserts them while protecting built-ins (`utils/importData.ts`).
- **One shared picker:** `components/workout/ExercisePickerModal.tsx` is used by the workout screen, the template editor and the New Split wizard, so a single change covers all three.
- **Insights and History:** both group by `primaryMuscle`, so custom exercises appear like any other.
- **Libraries:** `react-native-reanimated` 4, `react-native-gesture-handler` and `expo-haptics` are already installed.

## 4. How it works

### 4.1 Ways in (browse view)
| Situation | What appears |
|---|---|
| The search is empty | A **Create Exercise** row at the top of the list |
| The search text has no exact name match (case-insensitive), whether or not there are other results | A last row reading **Create "<search text>"** |
| The search text exactly matches an existing exercise | No create row |

- **How the rows look:** a tint `add-circle-outline` icon and tint text in a standard 44 pt or taller row. No filled circle, because the design rules keep circles for status marks.
- **Why the row shows even with results:** searching "press" returns many exercises but not "Landmine press". The row must still be offered there.

### 4.2 Create view
The create view is a `mode: 'browse' | 'create'` state inside the same modal. It isn't a nested Modal, because those are unreliable on iOS.

- **Header (`SheetHeader`):**
  - Title: "New Exercise".
  - Left: a **‹ Exercises** back button, because the view behaves like an iOS push. "Cancel" would suggest it closes the whole picker. Going back keeps the search text.
  - Right: **Create**, disabled until the form is valid.
- **Layout:** three groups 24 pt apart (`Spacing.xl`), each with a label in `Typography.label` (12 pt, medium weight, all caps, slightly spaced): NAME, MUSCLE, EQUIPMENT.
- **NAME:**
  - A standard input (44 pt, 8 pt corners, hairline border, 1.5 pt border when focused).
  - **Prefill:** the search text with the first letter of each word capitalised ("landmine press" becomes "Landmine Press").
  - **Behaviour:** focused on open, `autoCapitalize="words"`, at most 60 characters.
  - **Return** closes the keyboard, so the chips below aren't hidden.
- **MUSCLE:** a wrapping grid of 11 chips, one selectable at a time. They match the split wizard's day chips: grey fill when off, tint fill with a white label when on.
- **EQUIPMENT:** five chips in the same style, not a segmented control. "Bodyweight" doesn't fit in a fifth of the width, and one control type keeps the form simple.
- **Chip feel:**
  - The pressed look (scale 0.97) shows the moment your finger touches.
  - Selection changes instantly, with no bounce, because a tap carries no momentum.
  - Tapping a chip also closes the keyboard.
  - No haptic per chip.
- **Valid when:** the trimmed name is 1–60 characters, a muscle is picked, equipment is picked, and the exercise isn't a duplicate.

### 4.3 Duplicate handling
The check runs on every keystroke and chip change, with no delay; it's an in-memory scan of about 205 rows. It compares names case-insensitively and ignores spaces at either end.

| State | Under the name field (Footnote, secondary text) | Create |
|---|---|---|
| The name matches an exercise and no equipment is picked yet | "Landmine Press already exists (Barbell). **Use it**" | Disabled (no equipment yet) |
| The name and the picked equipment both match | "You already have Landmine Press (Barbell). **Use it**" | Disabled |
| The name matches, but the equipment picked is different | Nothing, because the same name with different equipment is allowed | Enabled |

- **Use it** selects the existing exercise (`onSelect`) and closes the picker.
- **When the name matches several exercises:** the message lists up to three, each with its own **Use it**.
- **Colours:** the duplicate message is grey secondary text, because it's a pointer, not an error. Error red is kept for invalid input, which in practice is only the 60-character limit, shown as "Keep it under 60 characters".

### 4.4 Motion
| Moment | Behaviour |
|---|---|
| Browse → Create | Slides in from the right. A critically damped spring (no overshoot, about 0.35 s) drives one Reanimated shared value with `withSpring`. |
| Create → Browse (Back) | Slides out to the right, on the same path it came in. |
| Back tapped mid-slide | Reverses from the current position with no jump, because a spring always starts from where the view is now. Input is never locked during the slide. |
| Reduce Motion on (`useReducedMotion`) | A cross-fade of about 200 ms instead of the slide. |
| Edge swipe back (stretch goal) | A pan from the left edge drags the view 1:1. On release, the swipe direction decides go back or stay, and the release speed passes into the spring. Ship it if the cost is reasonable, because the push look promises this gesture. |
| After Create | The sheet closes as it does when you select an exercise today. |

### 4.5 Feedback
| Event | Feedback |
|---|---|
| Create succeeds | A success haptic on the same frame the sheet starts closing. The exercise is added to whatever the picker was opened for. |
| Use it | The existing exercise is selected and the sheet closes. A light haptic, as for any selection. |
| Create fails (database error) | `logError('create-exercise', e)`, then the alert "Couldn't save the exercise. Please try again." The form stays filled. |
| Invalid name | An inline red Footnote under the field, with a red border. |

### 4.6 After it exists
- **In the picker:** it shows under its muscle with the neutral `Badge` "Custom" next to the equipment label. The badge is neutral because colour only signals state.
- **Elsewhere:** History, Insights, PRs and progressive overload treat it like a built-in.
- **Backups:** Export and Restore include it through the existing `customExercises` path.

## 5. Data layer
- **`utils/customExercise.ts`** holds pure helpers, which keeps them easy to unit-test:
  - `normaliseName(raw)`: trims, collapses repeated spaces, and capitalises the first letter of each word for the prefill only. A name the user typed keeps their casing.
  - `validateCustomExercise(input, existing)` returns `{ ok: true, value } | { ok: false, field, message }`.
    - **Checks:** the name is 1–60 characters after trimming, `primaryMuscle` is a key of `MUSCLE_LABELS`, and `equipment` is a key of `EQUIPMENT_LABELS`.
    - **Duplicates:** it rejects one that matches on name and equipment.
  - `findNameMatches(name, existing)` returns the exercises whose names match, for the duplicate message.
- **`createCustomExercise(input)` in `hooks/useWorkoutTemplates.ts`:**
  - Re-validates the input against a fresh read of the database, so the hook never trusts the UI.
  - Inserts `{ id: 'custom-' + Crypto.randomUUID(), name, primaryMuscle, equipment, secondaryMuscles: null, isCustom: true }`. Drizzle passes the values as SQL parameters, and the write uses `.run()`.
  - Returns the new row.
- **`useAllExercises`:** now selects `isCustom` and exposes `refetch()`. After a create, the picker appends the new row to its local list straight away, then calls `refetch()`.
- **`constants/Labels.ts`:** gains `MUSCLE_LABELS`, moved there from the picker. The picker re-exports it, so existing imports keep working.

## 6. Build steps
1. **Branch:** `git checkout -b feature/custom-exercises` from an up-to-date `main`.
2. **Labels:** move `MUSCLE_LABELS` into `constants/Labels.ts` and re-export it from the picker. Run `npx tsc --noEmit`.
3. **Helpers:** write `utils/customExercise.ts` and its tests first (TDD).
4. **Hook:** extend `useAllExercises` with `isCustom` and `refetch`, and add `createCustomExercise`.
5. **Browse view:**
   - Add the list item types `{ type: 'create', name? }` and the custom badge.
   - Add the exact-match logic for the create row.
   - Update `getItemType` so FlashList recycles the new item type correctly.
6. **Create view:** the form (name, muscle chips, equipment chips), validation display, the duplicate message with **Use it**, and keyboard handling.
7. **Chip component:** reuse the split wizard's day chip if it can be pulled out cleanly. If not, write a small local `Chip` with the same style, touch-down press scale and no bounce.
8. **Motion:** a Reanimated shared value for the mode slide, the Back reversal, the Reduce Motion cross-fade, and resetting the mode and form when the picker closes.
9. **Create flow:** `createCustomExercise`, then the success haptic, `onSelect`, closing the sheet and refreshing the list. Failures go to `logError` and an alert.
10. **Edge swipe back (stretch):** a gesture-handler pan on the create view's left edge. Ship it only if it behaves well with the sheet's own swipe to dismiss.
11. **Tests:** run the full `npx jest` and `npx tsc --noEmit`, then check on the simulator in light and dark mode.
12. **Docs and version:** see section 9.
13. **Reviews:** run the code-reviewer and fix what it finds. Then run the security-reviewer, covering:
    - the length and enum checks;
    - that the input reaches SQL only through Drizzle parameters;
    - that a malicious backup can't overwrite built-in exercises.
14. **Merge:** `--no-ff` into main, delete the branch, push. Then run `npm run ios:phone`.

## 7. Tests
**Unit tests (`utils/__tests__/customExercise.test.ts`)**
- Name: trimming, collapsing spaces, empty names rejected, 60 characters accepted and 61 rejected.
- An unknown muscle or equipment key is rejected.
- Duplicates: a match on name and equipment is rejected, ignoring case and outer spaces. The same name with different equipment is allowed.
- `findNameMatches` returns every exercise with that name, built-in or custom.
- The prefill capitalises the first letter of each word.

**Picker tests (React Native Testing Library, if practical)**
- The Create row appears for an empty search, for a search with no results, and for a search whose results have no exact match. It doesn't appear for an exact match.
- The create row prefills the name.
- Create stays disabled until both a muscle and equipment are picked.
- A duplicate shows **Use it**, which calls `onSelect` with the existing exercise.
- A successful create calls `onSelect` with the new exercise, and the Custom badge then appears in the list.

**Backups**
- A `custom-…` exercise survives an export, then `parseBackup`, then a restore.
- A backup row that reuses a built-in id doesn't overwrite it. This is covered today, but should be confirmed.

## 8. Checks (simulator, light and dark mode)
1. **Create from search:** open a template, tap Add Exercise, then search "landmine press". The last row reads **Create "landmine press"**. Tap it: the view slides in from the right and the name shows "Landmine Press".
2. **Form behaviour:** Return closes the keyboard. Pick Shoulders, then Barbell: the chips respond the moment you touch them, with no bounce.
3. **Create:** tap Create. You feel the success haptic, the sheet closes, and the exercise is in the template.
4. **Custom badge:** open the picker again. Landmine Press is under Shoulders, with a grey "Custom" badge.
5. **Duplicate:** tap Create Exercise and type "landmine press".
   - Before picking equipment, the message reads "already exists (Barbell). Use it".
   - After picking Barbell, Create stays disabled.
   - Tapping **Use it** selects the existing exercise.
6. **Same name, different equipment:** the same name with Cable can be created.
7. **Search with other results:** searching "press" still offers the create row as its last row.
8. **Motion:**
   - Tap Back mid-slide: the view reverses smoothly, and the search text is kept.
   - With Reduce Motion on (Settings, Accessibility, Motion), the views cross-fade instead of sliding.
9. **Logging:** log a set with the custom exercise. It appears in History and Insights under Shoulders.
10. **Backup:** Export, then Restore. The custom exercise survives.
11. **Name limit:** a name over 60 characters is stopped at the limit, and the limit message appears.
12. **Phone:** run `npm run ios:phone`, then repeat steps 1–5 on the device.

## 9. Release
- **Version:** 1.8.0 if this ships first, or 1.9.0 if the split plan ships first. Update `package.json`, `app.config.ts`, and the lockfile with `npm install --package-lock-only`.
- **CHANGELOG:** an entry covering creating exercises from the picker, the Custom badge and "Use it" for duplicates.
- **README:** a bullet under "Plan your training".
- **`docs/plans/custom-exercises.md`:** a copy of this plan, committed on the branch.
- **Commits:** conventional commits ending with the Co-Authored-By trailer.
