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

## Follow-up (v1.6.4)
- Xcode on this Mac is now 27.2, which supports iOS 27 on the iPhone. Xcode 27 rejects pod targets below iOS 15, so `plugins/withPodsDeploymentTarget.js` adds a `post_install` block to the generated Podfile. It lives in a plugin because prebuild regenerates the Podfile.
- `expo run:ios --device <udid>` failed with "Can't determine id of Simulator app". `scripts/install-iphone.sh` replaces it: prebuild → `xcodebuild -allowProvisioningUpdates` → `xcrun devicectl device install app`.
- First launch on iOS 27 crashed with SIGTRAP in `_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`: apps linked against the iOS 27 SDK must adopt UIScene. The SDK 57 Expo template's AppDelegate still creates the window itself, so an Expo upgrade alone isn't a reliable fix. `plugins/withSceneLifecycle.js` adds the scene manifest and `SceneDelegate.swift`, and moves window creation out of the AppDelegate (v1.6.5). Verified: the app launches and stays running, with no new crash reports.
- The Mac only had the expired WWDR G1 intermediate certificate, so the new Apple Development certificate showed as invalid. Installing `AppleWWDRCAG3.cer` fixed it.
