# Iron Workout

A private training and nutrition log for one person's iPhone. Plan a weekly split, log every set at the gym in a few taps, see which lifts are moving, and log what you eat. Everything stays on the phone.

[![MIT License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## Why it exists

Iron Workout is built for my own training, not for the App Store. Most workout apps want an account, a subscription and your data in their cloud, and they bury the one thing that matters at the gym: logging a set quickly between lifts.

So the rules are simple:

1. **Logging comes first.** The fewest taps from "set done" to "set saved".
2. **Readable at arm's length.** The phone is usually on a bench, mid-set.
3. **The log is the product.** Charts and PRs are a bonus and never get in the way.
4. **Private and local.** No accounts, no cloud sync, no ads, no tracking.

---

## How it works

The app follows the week of training: plan it, train it, then look back at it.

### 1. Plan: splits, templates and targets
- A **split** is your weekly plan (for example Upper / Lower / Upper / Lower). It holds **templates**, one per workout day, and each template is assigned to a weekday.
- Each exercise in a template has a **target**, such as 3 × 8–12 (sets and a rep range). New exercises start at 3 × 8–12; tap the target to change it.
- Pick from **205 built-in exercises** grouped by muscle and equipment, and narrow the list with the muscle chips under the search box. If one is missing, type its name in the picker and choose **Create**: give it a muscle and equipment and it's added straight away.

### 2. Train: log as you lift
- The Workout tab suggests **today's template**. Start it, pick another, or start an empty workout.
- Each exercise opens with its target number of sets, and **last session's weight and reps** show beside each set so you know what to beat.
- Enter weight and reps and tap to complete the set. The **rest timer appears directly under that set**, so it reads as the rest before the next one. Use −15, +15 or Skip to adjust it. When rest ends you get a sound and a haptic, or a **"Rest over" notification** if the phone is locked.
- While you rest, the **countdown also shows on the Lock Screen and in the Dynamic Island**, with the next set and last time's values, so you don't need to unlock the phone. It shows exercise names and weights to anyone who sees the Lock Screen; turn it off in iOS Settings → Iron Workout → Live Activities (the "Rest over" notification still works).
- Rest time and kg/lbs can be set per exercise from its menu. The app remembers them for next time.
- Beat your heaviest weight or your best **estimated 1-rep max** (Epley formula) and a **New PR** card appears, once per exercise per workout.
- Swipe any set left to delete it, including a logged one.
- A workout in progress survives the app being closed. Reopen it and carry on.
- When you finish, the app shows your **next workout** from the split's weekdays, and any rest days before it. The Workout tab shows the same note for the rest of the day.

### 3. Review: history and insights
- **History** lists every finished workout, week by week (newest week first, Monday to Sunday inside each week), with its duration, exercises, sets and PR tags. Typed a weight wrong? **Edit Sets** fixes the weight or reps, deletes a set, or adds one you forgot to log.
- **Insights** groups your exercises by muscle and marks each one as progressing, holding or stalled, so you can see where to push.
- Tap an exercise to open its own screen: a chart of estimated 1RM or heaviest set per session (PR sessions marked), your bests, and every session's sets.

### 4. Nutrition
- Log meals with calories, protein, carbs, fat and a photo, for today or any earlier day.
- **Food search** uses the USDA FoodData Central database: pick a food, enter the weight, and the macros are filled in.
- Set daily calorie and macro targets, and a **Mon-Sun overview** shows each day against them.

### Settings
- kg or lbs, and the default rest time.
- Light and dark mode follow the phone.
- **Export and restore** a JSON backup of everything except meal photos.
- **Error log**: anything that goes wrong is saved on the phone (Settings → Error Log), where you can read, share or clear it.
- **Change Log**: what changed in each version, built from [CHANGELOG.md](CHANGELOG.md).
- The installed version and build date are shown at the bottom.

---

## Your data

All data lives in a SQLite database inside the app on the phone. Nothing is sent anywhere, apart from USDA food searches, which send only the search text.

Because the app isn't from the App Store, **deleting it deletes your data**. Export a backup to Files or iCloud Drive from time to time.

---

## Tech stack

| Area | What it uses |
|---|---|
| App | React Native 0.81 with Expo SDK 54, TypeScript, expo-router |
| Storage | SQLite (expo-sqlite) through Drizzle ORM |
| UI | Reanimated, react-native-gesture-handler, FlashList, react-native-svg for charts |
| Alerts | expo-notifications (local notifications only), expo-av for the rest sound, expo-haptics |
| Lock Screen | A SwiftUI Live Activity extension (`targets/rest-activity`, added by @bacons/apple-targets) driven by a local Expo module (`modules/rest-activity`) |
| Tests | Jest and React Native Testing Library |

The design rules (colour, type, spacing, motion) are in [DESIGN.md](DESIGN.md). The product brief is in [PRODUCT.md](PRODUCT.md), and every release is listed in [CHANGELOG.md](CHANGELOG.md).

---

## Getting the app

It isn't on the App Store. It's installed on my iPhone straight from a Mac with a free Apple ID. See [Install on your iPhone](#install-on-your-iphone-free-apple-id) below.

---

## For developers

<details>
<summary>Click to expand technical setup</summary>

### Prerequisites
- [Node.js](https://nodejs.org/) v18+
- [Expo Go](https://expo.dev/client) on your phone, or Xcode with an iOS Simulator

### Setup
```bash
git clone https://github.com/vprojects1990/iron-workout.git
cd iron-workout
npm install
npm start
```

Scan the QR code with the Camera app (iOS) or Expo Go (Android). Run the tests with `npm test`.

### Optional: USDA food search
Get a free API key at [fdc.nal.usda.gov](https://fdc.nal.usda.gov/api-key-signup.html) and set:
```bash
export USDA_API_KEY=your_key_here
```

### Install on your iPhone (free Apple ID)
A Release build includes the app's code, so the app runs on its own without the dev server.

**One-time setup**
1. Install CocoaPods: `brew install cocoapods`.
2. In Xcode → Settings → Accounts, add your Apple ID. That creates a free "Personal Team". Then choose Manage Certificates → **+** → Apple Development.
3. Connect the iPhone to the Mac by USB, unlock it and tap **Trust**. Open Xcode → Window → Devices and Simulators once so the phone is detected. Then, on the iPhone, go to Settings → Privacy & Security → **Developer Mode** and turn it on (the phone restarts). The switch only appears after the phone has been connected to Xcode.
4. Put `USDA_API_KEY=...` in `.env`, which is gitignored. Expo reads it at build time and includes the key in the app. Without it, food search won't work in the installed app.

**Install (and reinstall each week)**
```bash
npm run ios:phone   # scripts/install-iphone.sh
```
Plug the iPhone in (or have it on the same network) and unlock it first. The script:
1. finds your signing team (from your valid Apple Development certificate) and the iPhone; set `TEAM_ID=` or `DEVICE_ID=` to override either;
2. generates the iOS project and always runs `pod install`;
3. checks every package with native code made it into the build (`scripts/check-ios-pods.js`), so a missing module can't crash the app at launch;
4. builds a Release copy with Xcode, installs it, and prints the date it stops opening.

The first time only, on the phone go to Settings → General → VPN & Device Management → your Apple ID → **Trust**.

- Apple stops free builds after **7 days**, sometimes sooner if Xcode reused a signing profile made earlier. The script prints the exact date, and Settings shows the version and build date at the bottom. When the app won't open, connect the phone and run `npm run ios:phone` again. Your data is kept.
- **Never delete the app from the phone.** Deleting it erases all its data.
- Free accounts can't sign push notifications. `plugins/withoutPushEntitlement.js` removes the push entitlement so the build still signs; the rest alert is a local notification and doesn't need it.
- The bundle ID is `com.vprojects1990.ironworkout`. Free accounts need a bundle ID that no one else has registered. Reinstall with the same Apple ID and bundle ID so the app keeps its data.
- If the certificate shows as invalid (`security find-identity -v -p codesigning` lists 0 valid identities), the Mac is missing Apple's WWDR G3 intermediate certificate. Install `AppleWWDRCAG3.cer` from apple.com/certificateauthority.
- Free accounts allow at most 3 sideloaded apps on a device and 10 new app IDs per week. The app uses two: the app itself and its Lock Screen extension (`com.vprojects1990.ironworkout.RestLiveActivity`).

### Architecture
For a deeper dive into the codebase, see [docs/CODEMAPS/](docs/CODEMAPS/INDEX.md), and [CLAUDE.md](CLAUDE.md) for the development workflow.

</details>

---

## License

MIT. See [LICENSE](LICENSE).

## Acknowledgments

- Timer sound from [Mixkit](https://mixkit.co/)
- Typography: [DM Sans](https://fonts.google.com/specimen/DM+Sans) and [Space Mono](https://fonts.google.com/specimen/Space+Mono)
- Icons: [@expo/vector-icons](https://icons.expo.fyi/)
- Food data: [USDA FoodData Central](https://fdc.nal.usda.gov/)
