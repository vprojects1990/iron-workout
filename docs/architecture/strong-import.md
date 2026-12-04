# Strong import: architecture

## Modules
- `utils/strongImport.ts`: pure, with no database or Expo imports in its core.
  - `parseCsv(text)`: an RFC-4180 parser. It handles quotes, escaped quotes, CRLF and a BOM.
  - `parseStrongCsv(text)`:
    - checks the header and the 10 MB / 100k-row limits;
    - groups rows into workouts by `Date` and `Workout Name`;
    - skips warm-ups and typo reps;
    - attaches Rest Timer seconds to the previous set of that exercise.
    - The output is `StrongExport`.
  - `parseDuration("1h 10m")`: returns seconds, or null.
  - `resolveExercise(name, library)`: a cascade.
    1. The `STRONG_EXERCISE_MAP` entry in `constants/strongExerciseMap.ts`, either a built-in id or a custom spec.
    2. An existing exercise with the same name, built-in or custom, matched with `nameKey`.
    3. Otherwise a custom exercise inferred from "Name (Equipment)", with the muscle found by keyword.
  - `planStrongImport(export, existingSessions, library)`: dedupes, resolves the exercises, and builds the insert rows and the summary.
  - `applyStrongImport(plan, database)`: one synchronous transaction that inserts the exercises, then the sessions, then the sets, in chunks of 100.
  - `pickStrongCsv()`: the document picker plus a file read, with a size check before reading.
- `app/settings.tsx`: the "Import from Strong" row; the preview alert; then apply; then the result alert.

## Data mapping
| Strong | Iron Workout |
|---|---|
| Date (local time, start) | `workout_sessions.started_at` |
| Duration | `duration_seconds` (null if over 3 h); `completed_at` = start + duration |
| Workout Name (trimmed) | `template_name`, with `template_id` null |
| Exercise Name | `exercise_id` via `resolveExercise` |
| Set Order 1..n | `set_number`, renumbered 1..n per exercise per session, with warm-ups dropped |
| Weight / Reps | `weight` (kg) / `reps` |
| Rest Timer Seconds | `rest_seconds` on the previous set |

IDs are `strong-<uuid>` for sessions and sets, and `custom-<uuid>` for exercises.

## Trade-offs
- An explicit map for the owner's 75 exercises is more accurate than fuzzy matching. The fallback cascade keeps other Strong exports working.
- Days logged in both apps keep the Iron Workout session, which is richer: it has a template and progression targets.
- The import is additive, so restore-style "replace" semantics aren't needed.

## Security review fixes (4 Dec 2026)
- **Matching cost:** exercise matching uses one name and id index built per import (`indexLibrary`), so it stays linear. A file can add at most 500 new exercises (`MAX_NEW_EXERCISES`).
- **Map lookups:** `STRONG_EXERCISE_MAP` is read through `hasOwnProperty`, so names like `__proto__` and `constructor` can't hit prototype members.
- **Restore limits:** imported data stays within what a backup restore accepts: at most 100 sets per exercise per workout, and at most 50,000 sets per import.
- **Rest Timer rows** find their set through a last-set map (O(1)), with no copy of the set list.
- **Dates** before 2000 or more than a day in the future are rejected.
- **Names:** invisible, control and bidi characters are stripped, and names are cut by code point.
- **CSV limits:** at most 64 fields per row and 1,000 characters per field.
- **Duplicate check:** the ±2-minute rule was dropped; the same-day rule already covers it.

## Code review fixes (4 Dec 2026)
- **Weights:**
  - `normaliseWeight` puts unambiguous pound entries on Iron Workout's own kg value: 68.04 becomes 68.039 (150 lb).
  - `useProgressiveOverload` compares weights with a 0.1 kg tolerance, so the same plate load reads as the same weight across the switch-over. This also covers ambiguous values like 63.5.
- **History** leaves out the duration when it is unknown (a runaway Strong timer) instead of showing "0m".
- **Exercise names:** a fallback match also tries the app's equipment-first naming: "Romanian Deadlift (Dumbbell)" finds "Dumbbell Romanian Deadlift".
- **Same-day check:** it uses the 4am rollover, and only finished sessions count.
- **Preview** lists up to 8 of the new exercises.
- **Empty files** get their own message.
