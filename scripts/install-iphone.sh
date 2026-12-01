#!/usr/bin/env bash
# Build a Release copy of Iron Workout and install it on the connected iPhone.
# Free Apple ID builds expire after 7 days; run this again to re-sign. App data is kept.
# Usage: npm run ios:phone
set -euo pipefail
cd "$(dirname "$0")/.."

# Signing team: the OU of the Apple Development certificate (override with TEAM_ID=...)
# Taken from the first *valid* Apple Development identity, so expired or renewed certificates are skipped
if [ -z "${TEAM_ID:-}" ]; then
  CERT_SHA=$(security find-identity -v -p codesigning 2>/dev/null \
    | grep -m1 'Apple Development' | awk '{print $2}' || true)
  if [ -n "$CERT_SHA" ]; then
    TEAM_ID=$(security find-certificate -a -Z -p 2>/dev/null \
      | awk -v sha="$CERT_SHA" '/^SHA-1 hash:/{keep=($3==sha)} keep' \
      | openssl x509 -noout -subject 2>/dev/null \
      | sed -nE 's/.*OU ?= ?([A-Z0-9]{10}).*/\1/p' || true)
  fi
fi
if [ -z "${TEAM_ID:-}" ]; then
  echo "No valid Apple Development certificate found. Xcode → Settings → Accounts → Manage Certificates → + → Apple Development." >&2
  exit 1
fi

# First connected physical iPhone (override with DEVICE_ID=...). Only the "Devices" section,
# not "Devices Offline" or "Simulators".
if [ -z "${DEVICE_ID:-}" ]; then
  DEVICE_ID=$(xcrun xctrace list devices 2>/dev/null \
    | sed -n '/^== Devices ==$/,/^== /p' | grep -v '^==' \
    | grep -vi 'mac' \
    | grep -oE '\(([0-9A-Fa-f]{8}-[0-9A-Fa-f]{16}|[0-9a-fA-F]{40})\)$' | tr -d '()' | head -1 || true)
fi
# xctrace can list a phone connected over the network as offline while devicectl can reach it
if [ -z "${DEVICE_ID:-}" ]; then
  DEVICE_ID=$(xcrun devicectl list devices 2>/dev/null \
    | grep -E 'iPhone[0-9,]+\) +physical' | grep -wE 'available|connected' \
    | grep -oE '[0-9A-Fa-f]{8}-[0-9A-Fa-f]{16}' | head -1 || true)
fi
if [ -z "${DEVICE_ID:-}" ]; then
  echo "No iPhone found. Plug it in, unlock it and tap Trust." >&2
  exit 1
fi

# Settings → Change Log is built from CHANGELOG.md
echo "→ Updating the in-app Change Log"
node scripts/build-changelog.js

echo "→ Generating the iOS project"
# --clean: @bacons/apple-targets (the rest Live Activity extension) can only add its target to a
# freshly generated project. ios/ is fully generated, so nothing is lost; the build cache lives
# outside it (DERIVED below) so builds stay incremental.
CI=1 npx expo prebuild --platform ios --clean

# A free Apple ID can't sign push notifications. plugins/withoutPushEntitlement.js removes the
# entitlement expo-notifications adds; stop here if a future SDK brings it back.
if grep -q "aps-environment" ios/IronWorkout/IronWorkout.entitlements 2>/dev/null; then
  echo "✗ The iOS project asks for push notifications (aps-environment), which a free Apple ID can't sign." >&2
  echo "  Check plugins/withoutPushEntitlement.js still runs after expo-notifications in app.config.ts." >&2
  exit 1
fi

# Always install pods: prebuild skips `pod install` when it thinks nothing changed, which once
# left expo-notifications out of the build (the app crashed at launch).
echo "→ Installing native modules (pod install)"
# CocoaPods needs a UTF-8 locale (expo prebuild sets this itself when it runs pod install)
(cd ios && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 pod install)

echo "→ Checking every native module is in the build"
node scripts/check-ios-pods.js

DERIVED=.expo/ios-build
echo "→ Building Release for $DEVICE_ID (team $TEAM_ID)"
xcodebuild -workspace ios/IronWorkout.xcworkspace -scheme IronWorkout -configuration Release \
  -destination "id=$DEVICE_ID" -derivedDataPath "$DERIVED" -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$TEAM_ID" CODE_SIGN_STYLE=Automatic -quiet build

echo "→ Installing on the iPhone"
xcrun devicectl device install app --device "$DEVICE_ID" "$DERIVED"/Build/Products/Release-iphoneos/IronWorkout.app
echo "✔ Installed. Open Iron Workout on your phone."

# Free Apple ID profiles expire after 7 days, sometimes sooner if Xcode reused one made earlier
PROFILE="$DERIVED"/Build/Products/Release-iphoneos/IronWorkout.app/embedded.mobileprovision
EXPIRES=$(security cms -D -i "$PROFILE" 2>/dev/null | plutil -extract ExpirationDate raw -o - - 2>/dev/null || true)
if [ -n "$EXPIRES" ]; then
  # The profile date is UTC; show it in local time
  EPOCH=$(TZ=UTC date -j -f '%Y-%m-%dT%H:%M:%SZ' "$EXPIRES" '+%s' 2>/dev/null || true)
  WHEN=$([ -n "$EPOCH" ] && date -r "$EPOCH" '+%a %d %b %Y, %H:%M' || echo "$EXPIRES")
  echo "  The app stops opening after $WHEN. Run npm run ios:phone again before then."
fi
