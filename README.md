# Iron Workout

A workout and nutrition tracker for iPhone and Android. Plan your split, log each set as you lift, and log what you eat, all in one app that keeps your data on your phone.

[![MIT License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## What is Iron Workout?

Iron Workout is a personal fitness companion that lives on your phone. It helps you stick to a training plan, see your progress over time, and stay on top of your nutrition, without the clutter and subscriptions you find in most fitness apps.

Everything you record stays on your device. No accounts, no cloud sync, no ads.

---

## What can it do?

### Plan your training
- **Workout splits**: group your routine into a plan that suits you (Push/Pull/Legs, Upper/Lower, Full Body, anything you like).
- **Custom templates**: build your own workouts and assign them to specific days of the week so you always know what's on for today.
- **205 exercises built in**: organised by muscle group and equipment, so you can pick something quickly without searching the web.
- **Your own exercises**: missing one? Create it from the exercise picker with a name, muscle and equipment, and it's ready to use straight away.

### Track your workouts as you train
- **Live session timer**: starts automatically when you begin a workout.
- **Set logging**: tap to record reps and weight as you go.
- **Rest timer**: counts down between sets with a sound when it's time to lift again, and a notification if the phone is locked.
- **Personal records**: a celebration when a set beats your heaviest weight or your best estimated 1-rep max for that exercise (once per exercise per workout). History marks PR sessions too.

### See your progress
- **Workout history**: every session you've completed, with duration and stats. Mistyped a weight? Fix the sets of any past workout.
- **Insights**: see which exercises are progressing, holding or stalled. Tap one for a chart of its estimated 1RM or heaviest set over time, and every session you've done.

### Track your nutrition
- **Meal logging**: record meals with calories, protein, carbs, fat, and a photo.
- **Food search**: look up foods in the official USDA database and let the app fill in the macros for you.
- **Weekly overview**: a Mon-Sun view that shows how well you're hitting your daily targets.

### Make it yours
- **Light & dark mode**: follows your phone's settings automatically.
- **Kg or lbs**: pick whichever you prefer.
- **Configurable rest periods** and other small tweaks in Settings.
- **Error log**: if anything goes wrong it's saved on your phone, under Settings → Error Log, where you can share or clear it.

---

## Tech stack (in brief)

Iron Workout is a mobile app built with **React Native** and **Expo**, the same toolkit used by many popular apps to run on both iPhone and Android from a single codebase. Your data is stored locally on your phone using **SQLite**, a small, reliable database that's been around for decades and is used inside countless apps you already use every day.

That's the gist. The rest is implementation detail.

---

## Getting the app

Iron Workout is a personal app and isn't distributed through the App Store. It's installed on the owner's iPhone straight from a Mac with a free Apple ID; see [Install on your iPhone](#install-on-your-iphone-free-apple-id) below.

---

## For developers

<details>
<summary>Click to expand technical setup</summary>

### Prerequisites
- [Node.js](https://nodejs.org/) v18+
- [Expo CLI](https://docs.expo.dev/get-started/installation/)
- [Expo Go](https://expo.dev/client) on your phone

### Setup
```bash
git clone https://github.com/vprojects1990/iron-workout.git
cd iron-workout
npm install
npm start
```

Scan the QR code with Expo Go (Android) or the Camera app (iOS).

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
Plug the iPhone in and unlock it first. The script finds your signing team (from your valid Apple Development certificate) and the connected iPhone by itself; set `TEAM_ID=` or `DEVICE_ID=` to override either. It then builds a Release copy with Xcode and installs it. The first time only, on the phone go to Settings → General → VPN & Device Management → your Apple ID → **Trust**.

- Apple stops free builds after **7 days**, sometimes sooner if Xcode reused a signing profile made earlier. The script prints the exact date at the end, and Settings shows the version and build date at the bottom. When the app won't open, connect the phone and run `npm run ios:phone` again. Your data is kept.
- **Never delete the app from the phone.** Deleting it erases all its data. From time to time, export a backup (Settings → Export) to Files or iCloud Drive.
- The bundle ID is `com.vprojects1990.ironworkout`. Free accounts need a bundle ID that no one else has registered. Reinstall with the same Apple ID and bundle ID so the app keeps its data.
- If the certificate shows as invalid (`security find-identity -v -p codesigning` lists 0 valid identities), the Mac is missing Apple's WWDR G3 intermediate certificate. Install `AppleWWDRCAG3.cer` from apple.com/certificateauthority.
- Free accounts allow at most 3 sideloaded apps on a device and 10 new app IDs per week.

### Production builds
```bash
npm install -g eas-cli
eas build --platform ios
eas build --platform android
```

### Architecture
For a deeper dive into the codebase, see [docs/CODEMAPS/](docs/CODEMAPS/INDEX.md) and [CLAUDE.md](CLAUDE.md) for the development workflow.

</details>

---

## License

MIT. See [LICENSE](LICENSE).

## Acknowledgments

- Timer sound from [Mixkit](https://mixkit.co/)
- Typography: [DM Sans](https://fonts.google.com/specimen/DM+Sans)
- Icons: [@expo/vector-icons](https://icons.expo.fyi/)
- Food data: [USDA FoodData Central](https://fdc.nal.usda.gov/)
