# Import history from Strong (v1.20.0)

## Goal
The owner logged 2.5 years of training in Strong (476 workouts, Jul 2024 to Dec 2026). Importing the Strong CSV export lets History, Insights, records and progression use that history.

## User stories
- As the owner, I pick `strong_workouts.csv` from Files in Settings, see what will be imported, and confirm.
- As the owner, I can run the import twice without getting duplicate workouts.
- As the owner, a day I logged in both apps isn't counted twice.

## Acceptance criteria
- Settings > Data has an "Import from Strong" row that opens a CSV picker.
- A preview shows: the workout count, the set count, the date range, the new exercises to be added, the skipped rows (warm-ups, typo reps) and the workouts already in Iron Workout. Then Import or Cancel.
- The import only adds rows. It never edits or deletes existing data, and it is all-or-nothing (one transaction).
- Strong exercises map to the built-in library where there is a clear match. Otherwise they reuse an existing exercise with the same name, or a custom exercise is created.
- Rest Timer rows become `restSeconds` on the set before them.
- It can't start while a workout is in progress.

## Rules for the data
- **Warm-up sets** (`Set Order` = W) are skipped, because Iron Workout has no warm-up type.
- **Typo reps:** a set with reps over 50 is skipped.
- **Weights:** Strong exports kg. They are stored as kg, rounded to 2 decimals.
- **Durations** over 3 hours (a timer left running) are stored as unknown (null), with `completedAt = startedAt`.
- **Dedupe:** a Strong workout is skipped when Iron Workout already has a session on the same calendar day.
- **Workout names** are trimmed. Imported sessions have no template.

## Non-goals
- No templates or splits are created from Strong routines.
- Cardio (distance and time) and RPE aren't imported; the export has none.
- No other apps (Hevy and others) in this release.
