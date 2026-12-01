# Swipe to delete a set, "next workout" after finishing, and an in-app Change Log

## Context
After a few days of using the app, the owner wants two changes.

1. **Delete any set by swiping it left during a workout.** Today the only option is the "Remove Set" button, and it only removes the last set, and only if that set isn't logged yet.
2. **Show when the next workout is once one is finished**, worked out from the split's weekday plan. For example, finishing Tuesday's workout on a 4-day split shows "Next: Lower, Thursday" and "Wednesday is a rest day. Take it easy."

Owner decisions:
- Swipe works on **any set, logged or not**. Deleting a logged set also deletes its saved record, so History, PRs and Insights drop it.
- The finish screen shows **the next workout and the rest days before it**.

Release: **v1.12.0**, built on branch `feature/swipe-set-next-workout`, with this plan saved as `docs/plans/swipe-set-next-workout.md`.

**Build order** (one branch, one release):
1. Feature 1 (swipe-delete with the DB path and rest anchor), with its tests.
2. Feature 2 (next workout), with its tests.
3. Feature 3 (Change Log), with its tests.
4. CHANGELOG 1.12.0, then `npm run changelog`, the version bump, and the README.
5. `tsc` and `jest`, then a simulator check.
6. code-reviewer, then security-reviewer.
7. Merge and push.
8. Phone install.

---

## Feature 1: Swipe left to delete a set

**What exists today**
- A logged set is written to `set_logs` as soon as it's completed (`completeSet` in [contexts/ActiveWorkoutContext.tsx](contexts/ActiveWorkoutContext.tsx)).
- `removeSet` (around lines 346-363) only filters and renumbers sets in memory. It never touches the database.
- So deleting a logged set with today's code would leave its row behind. That row would still count in History and PRs, and the set would come back after a restart: restore matches rows by `setNumber` in `contexts/restoreExercises.ts`.

**Changes**
1. **`db/sessionEdits.ts`: add `deleteLoggedSet(sessionId, exerciseId, setId, setNumber)`.**
   - Use one synchronous `db.transaction`, with `.run()` only.
   - Delete the row with that id.
   - Then subtract 1 from `setNumber` for the rows in the same session and exercise whose `setNumber > setNumber`.
   - The table and the transaction style are the same as `applySessionDiff`.
2. **`ActiveWorkoutContext.removeSet`:**
   - Keep the rule that every exercise must keep at least one set.
   - If the set was logged, update the screen first, then call `deleteLoggedSet`. If that fails, undo the screen change, call `logError('removeSet', e)` and show an alert. This copies how `completeSet` handles a failed save.
   - Unlogged sets stay in memory only, as now.
3. **`components/ui/SwipeableRow.tsx`:**
   - Add an optional `enabled` prop (default `true`) that is passed to `Gesture.Pan().enabled()`. When it's false, the Delete button isn't rendered.
4. **`components/workout/ExerciseCard.tsx`:**
   - Wrap each `SetInput` in `<SwipeableRow variant="flat">`.
     - Style override: `marginBottom: 0`, `borderRadius: Radius.medium`, card background. This matches the edit-session usage.
     - `deleteLabel`: `Delete ${exercise.name} set N`.
     - `enabled={exercise.sets.length > 1}`.
   - The `RestTimer` stays outside the swipe row, directly under its set.
   - The "Remove Set" button stays, unchanged.
5. **`app/workout/[id].tsx`, in the remove handler:**
   - Drop the extra selection haptic on this path, because SwipeableRow already plays a Warning haptic.
   - Fix up the rest anchor, which is keyed by set number:
     - If the deleted set holds the rest timer, call `dismissRestTimer()` and clear the anchor. `handleRemoveExercise` already does this.
     - If the deleted set comes before the anchor in the same exercise, move the anchor up by one set.
   - Put this logic in a pure helper, `adjustAnchorAfterSetDelete(anchor, exerciseInstanceId, deletedSetNumber)`, in [utils/restAnchor.ts](utils/restAnchor.ts), so it can be tested.

**Known limitation** (not new): if the same exercise appears on two cards in one workout, `set_logs` can't tell the cards apart. Renumbering is per exercise in that session, the same as restore already does.

---

## Feature 2: "Next workout" on the Workout Logged screen

**What exists today**
- `workout_templates.dayOfWeek` uses Monday = 0. Each template has at most one weekday, and a split has at most one template per day.
- There's no "active split".
- The finish screen is rendered inline in `app/workout/[id].tsx` (lines 373-387): "Workout Logged", the time, "N exercises · M sets", and Done.

**Changes**
1. **New pure module `utils/nextWorkout.ts`:**
   - `mondayIndex(date)` converts JavaScript's `getDay()` to Monday = 0.
   - `findNextWorkout(templates, finishedTemplateId, now)` returns `{ name, dayOfWeek, daysAway, restDays: number[] } | null`.
     - **Which templates to look at:** the finished template's split, using only templates that have a weekday. If the template has no split, or that split has no weekdays set, use every template that has a weekday.
     - **Search:** check 1 to 7 days ahead and take the first day that has a template. 7 days ahead means the same weekday next week. If several templates share that day, take the lowest `orderIndex`.
     - `restDays` lists the days between today and the next workout.
     - Returns `null` when no template has a weekday.
   - `formatNextWorkout(result)` builds the text. No em dashes.
     - Next workout:
       - "Next: Lower, tomorrow" when it's 1 day away;
       - "Next: Lower, Thursday";
       - "Next: Upper, next Tuesday" when it's 7 days away.
     - Rest days:
       - one day: "Wednesday is a rest day. Take it easy.";
       - two or more: "Rest days: Wednesday and Thursday. Take it easy.";
       - none: no line.
   - The template name has its "Thursday - " prefix removed, because the wizard creates names like "Thursday - Lower".
2. **Day names:** move `FULL_DAYS` out of `components/wizard/DayPicker.tsx` into `constants/Labels.ts`. DayPicker and the new module both import it.
3. **Data:** add `fetchScheduledTemplates()` to [db/queries.ts](db/queries.ts). It returns `id, splitId, name, dayOfWeek, orderIndex` for templates where `dayOfWeek` is not null.
4. **`app/workout/[id].tsx`:**
   - In `finishWorkout`, save `activeWorkout.templateId` before `contextCompleteWorkout()` clears it.
   - After completing, load the templates and store `next = findNextWorkout(...)` in `summary`.
   - If that lookup fails, log it and show no note. It must never block finishing a workout.
5. **Finish screen:** under the stats line, show:
   - the next-workout line in `Typography.body` with `colors.text`;
   - the rest-day line in `colors.textSecondary`;
   - no accent colour, so colour still only signals state.

   VoiceOver reads both lines in order, and nothing is shown when no weekdays are set.

---

## Feature 3: Change Log in Settings

**Owner decision:** the in-app log is generated from `CHANGELOG.md` when the app is built, so it never drifts. Lines appear as written, including the technical ones.

**Changes**
1. **`scripts/changelog-parse.js`** (CommonJS, pure; the script and the tests both use it):
   - `parseChangelog(markdown)` returns `[{ version, date, groups: [{ title, items: string[] }] }]`, newest first.
   - Version headings are `## [x.y.z] - YYYY-MM-DD`. `[Unreleased]` is skipped.
   - Only these groups are kept, in this order: Added, Changed, Fixed, Removed. Security, Notes and Performance are dropped, and so is a version left with no groups.
   - A bullet that wraps onto several lines is joined into one item.
   - Markdown is removed: `**bold**` and backticks become plain text, and `[text](url)` becomes `text`.
2. **`scripts/build-changelog.js`** writes `constants/changelog.generated.json`, which is committed. Metro imports JSON natively, so no transformer is needed.
   - New script: `npm run changelog`.
   - `scripts/install-iphone.sh` runs it before prebuild, so a phone build always has the latest log.
3. **Drift guard:** `scripts/__tests__/changelog.test.ts`
   - Tests the parser on a fixture: wrapped bullets, the groups that are dropped, markdown removal, and skipping Unreleased.
   - Fails if `changelog.generated.json` no longer matches `parseChangelog(CHANGELOG.md)`. The message says to run `npm run changelog`.
4. **New screen `app/changelog.tsx`**, registered in `app/_layout.tsx` as a modal like `error-log`:
   - `SheetHeader` titled "Change Log", with a Done button.
   - A `SectionList` with one section per version:
     - the heading is the version number in Space Mono plus the date, for example "29 Nov 2026";
     - the version that's installed (`Constants.expoConfig.version`) gets a small neutral "Installed" tag;
     - inside each version, the group titles (Added, Changed and so on) are shown as small grey labels, with one bullet per line in `Typography.body`.
   - Flat with hairlines, no accent colour, and no em dashes in the UI text it adds.
   - VoiceOver reads each version heading as a header.
5. **`app/settings.tsx`:** a new **CHANGE LOG** section placed just before Troubleshooting.
   - It has one row: a `list-outline` icon, the text "Change Log", and a chevron.
   - Opening it calls `router.push('/changelog')`.
   - Pressing the row shows the same `fillPrimary` highlight as the other rows.

**Tests:**
- The parser and drift tests above.
- `app/__tests__/changelog.test.tsx`: the screen renders the newest version first, shows its items, and marks the installed version.

---

## Docs and release
- **CHANGELOG** entry for 1.12.0, and move the Unreleased README note into it.
- **README:**
  - **Train** section: "swipe a set left to delete it".
  - **Review** section: finishing a workout shows the next one.
  - **Settings** section: the Change Log, with each version's changes.
- **Ordering:** write the 1.12.0 CHANGELOG entry before running `npm run changelog`, so the app's own list includes it.
- **Version:** bump to 1.12.0 in `package.json`, `app.config.ts`, and the lockfile (`npm install --package-lock-only`).

## Tests
- **`db/__tests__/sessionEdits.test.ts`:** `deleteLoggedSet` deletes the row, renumbers the later sets, and leaves other exercises and sessions alone.
- **`utils/__tests__/restAnchor.test.ts`:** `adjustAnchorAfterSetDelete` handles:
  - deleting the anchor's own set (returns null);
  - deleting an earlier set (anchor moves up by one);
  - deleting a later set, or a set in another exercise (unchanged).
- **`utils/__tests__/nextWorkout.test.ts`:**
  - **4-day split** (Mon, Tue, Thu, Fri):
    - finishing Tue → Thu, with Wed as a rest day;
    - finishing Fri → Mon, with Sat and Sun as rest days;
    - finishing Mon → tomorrow, with no rest line.
  - **Week edges:** a single-day split gives "next <same day>"; the search wraps around Sunday.
  - **Off-plan day:** finishing on a day with no template still finds the next scheduled one.
  - **Fallbacks:** a standalone template uses all scheduled templates; nothing scheduled returns null.
  - **Names:** the day prefix is stripped.
- **`components/workout/__tests__/ExerciseCard.test.tsx`:**
  - Every set has a "Delete … set N" button, and pressing it calls `onRemoveSet(N)`.
  - There's no swipe button when only one set is left.
  - The rest timer is still under the right set.
- **Context `removeSet` tests:**
  - a logged set calls `deleteLoggedSet`, and the screen change is undone if it fails;
  - an unlogged set never touches the database.
- `npx tsc --noEmit` and `npx jest` stay green.

## Verification
- **Simulator** (Expo Go, temporary `TEMP-VERIFY` route, removed before commit):
  - Swipe set 2 of 3 on an unlogged set, then on a logged set.
  - Check the sets renumber, the Delete button meets 44 pt, and light and dark mode both look right.
  - Restart the app mid-workout and check the deleted logged set doesn't come back.
  - Finish a workout from Tuesday's template on a 4-day split and check the two lines.
- **Reviews:** run code-reviewer, then security-reviewer (the database delete path). Then merge `--no-ff` and push.
- **Phone:** run `npm run ios:phone`. Then:
  1. Swipe-delete a logged set during a real workout; check History shows the right sets afterwards.
  2. Delete the set the rest timer sits under; the timer closes.
  3. Finish the workout and read the next-workout note.
  4. Open Settings → Change Log. 1.12.0 is at the top and marked Installed.
