# Native iOS install on the owner's iPhone (v1.6.3)

## Goal
Run Iron Workout as a standalone app on the owner's iPhone, without Expo Go, using a free Apple ID. There's no existing data to migrate.

## Decisions
- **Local Release build with Xcode** (`expo run:ios --device --configuration Release`). EAS device builds need the paid developer programme, so they're out.
- **New iOS bundle ID `com.vprojects1990.ironworkout`.** Free Personal Teams need a bundle ID no one else has registered, and `com.gymtrack.app` is too generic to rely on. It's safe to change because nothing had been installed natively.
- **Accept the 7-day re-sign.** Reinstalling with `npm run ios:phone` keeps the app's data.

## Acceptance
- The app installs from `npm run ios:phone` and opens with the Mac's dev server stopped and the phone in Airplane mode.
- Workouts and meals still show after a force-quit. USDA food search works, which confirms the API key was built in.
- `npx tsc --noEmit` and `npx jest` pass.
