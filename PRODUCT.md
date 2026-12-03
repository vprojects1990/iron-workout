# Product

<!-- impeccable:product-schema 1 -->

## Platform

ios

## Users
One user: the owner, using it on their own iPhone. It is a personal tool with no public release planned. The two main moments are:
- At the gym, between sets: logging reps and weight in the seconds of rest, with the phone often set down on a bench.
- At or after meals: logging what was eaten, usually via USDA food search or a photo.

## Product Purpose
A fast, uncluttered log of training and nutrition. Success means logging a set or meal takes seconds and never interrupts the workout or the meal. Analysis (insights, PRs, overload status) is a bonus on top of the log, not the core.

## Positioning
A private, local-only tracker built for one person's routine: no accounts, no cloud, no ads, no subscriptions. It is not trying to compete with Strong, Hevy, or JEFIT for a market.

## Operating Context
- The owner currently trains a 4-day Upper / Lower / Upper / Lower split. Workouts are organised as splits, which contain templates assigned to weekdays. A session is started from a suggested or chosen template, or as an empty workout.
- During a session: a live session timer, set logging, a rest-timer countdown with sound, PR celebrations, and workouts that persist across app restarts.
- Nutrition: meal CRUD with calories, protein, carbs, fat, and a photo, plus USDA food search with weight-based macro estimation and a weekly overview.
- Review: history, and insights with progressive-overload status (progressing, maintaining, or stalled). Each exercise opens a chart of its estimated 1RM or heaviest set, with PR sessions marked, and every past session.

## Capabilities and Constraints
- Expo / React Native, with SQLite through Drizzle and all data on the device.
- Light and dark mode follow the system setting. Units can be kg or lbs.
- Data can be exported to a JSON backup and restored from one (Settings). Meal photos aren't included in the backup.
- Meals can be logged for any day up to today.
- Out of scope: App Store or Play distribution, accounts, cloud sync, onboarding for other users, and in-app feedback.

## Brand Commitments
The app is named "Iron Workout" (renamed from Gym Track / Workout Tracker in v1.6.1). The logo (v1.14.1) is a flat Effort Coral barbell, seen side-on, on Ink Navy. `scripts/generate-icons.mjs` draws it and writes `assets/images/logo.svg` and every icon size (`npm run icons`). No voice or identity rules have been committed.

## Evidence on Hand
Real data is the owner's own logged sessions and meals on the device. There are no testimonials, users, or metrics, and none should be invented.

## Product Principles
1. Logging speed comes first: the fewest taps from rest to "set saved".
2. Make everything readable at a glance, mid-set, from arm's length.
3. The log is the product; analysis stays secondary and never gets in the way of logging.
4. Keep it private and local. Build no features that only matter to a public audience.
