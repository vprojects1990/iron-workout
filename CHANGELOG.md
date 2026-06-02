# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-06-02

### Added
- **App Store Submission Configuration** (Phase 1 release blockers):
  - iOS `bundleIdentifier` set to `com.gymtrack.app` in `app.config.ts` (required for App Store Connect)
  - `expo-image-picker` plugin configured with explicit iOS permission strings:
    - `photosPermission`: user-facing description for photo library access (meal photos & feedback screenshots)
    - `cameraPermission: false` — app does not use the camera
    - `microphonePermission: false` — app does not record audio/video
  - `eas.json` `submit.production` block populated:
    - iOS: `ascAppId` placeholder (`REPLACE_WITH_APP_STORE_CONNECT_APP_ID`) to be filled before first submission
    - Android: `serviceAccountKeyPath` pointing to `./google-service-account.json`, `track: "production"`

### Security
- Broadened `.gitignore` rule from `google-service-account.json` to `*-service-account*.json` to prevent any Google service account key file from being accidentally committed.

### Notes
- The `ascAppId` value in `eas.json` is a placeholder and must be replaced with the real App Store Connect app ID before running `eas submit --platform ios --profile production`.
- The Google service account key file referenced by `serviceAccountKeyPath` is intentionally gitignored — generate it from the Google Play Console and place it at the repo root locally / in EAS secrets for CI.

## [0.7.0] - 2026-01-26

### Added
- **Workout Splits**: Organize workout templates into splits (e.g., "4-Day Upper/Lower", "Push/Pull/Legs")
- **Day-of-Week Scheduling**: Assign workout templates to specific days for smart suggestions
- **Swipe-to-Delete**: Delete splits and templates with swipe gestures using `SwipeableRow` component
- **Dashboard Improvements**:
  - `WeekCalendar`: Horizontal week view showing workout days
  - `StreakDisplay`: Current workout streak with fire icon
  - `StreakMilestone`: Celebration animations for streak achievements
  - `SuggestedWorkoutCard`: Smart workout recommendations based on schedule and recency
  - `QuickStatsCard`: Weekly workout count summary
- **Progress Sparklines**: Visual mini line charts for progress trends in Insights tab
- **Architecture Documentation**: Comprehensive codemaps in `docs/CODEMAPS/`

### Changed
- Database schema updated with `workout_splits` table
- Templates now belong to splits (with backward compatibility for standalone templates)
- Improved workout suggestion algorithm prioritizes scheduled workouts, then least-recently-performed

## [0.6.0] - 2026-01-25

### Added
- **Feedback Submission**: Report bugs and suggest features directly from the app
  - Access via Settings → Send Feedback
  - Choose feedback type: Bug, Feature Request, or Other
  - Add subject, description, and optional contact email
  - Attach screenshots from your device
  - Submissions create GitHub Issues automatically for tracking
- **Vercel API Integration**: Serverless backend for processing feedback submissions

## [0.5.0] - 2026-01-24

### Added
- **Workout Templates**: Create and manage custom workout templates with exercises
- **Exercise Library**: Built-in exercise database organized by muscle group and equipment
- **Active Workout Tracking**: Real-time workout session with duration timer
- **Set Logging**: Track reps and weight for each set with completion marking
- **Rest Timer**: Automatic rest timer after completing sets
  - Full-screen overlay with countdown display
  - Mini floating badge when overlay is dismissed (timer continues in background)
  - Completion sound and haptic feedback when timer ends
- **Workout History**: View past workout sessions with duration and stats
- **Settings**: Configurable weight units (kg/lbs) and default rest time
- **Empty Workout Mode**: Start a workout without a template
- **Dark Mode Support**: Automatic theme based on system preference

### Fixed
- Duration timer now stops when workout is completed
