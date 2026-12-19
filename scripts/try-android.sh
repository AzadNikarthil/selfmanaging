#!/usr/bin/env bash
# Try the standalone Android app on this laptop: database + API server + emulator window + release APK.
# Usage: bash scripts/try-android.sh        (Ctrl+C stops the API server; close the emulator window yourself)
# Build the APK first: source scripts/env.sh && cd apps/android/android && ./gradlew assembleRelease && ./gradlew --stop
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/env.sh
APK=apps/android/android/app/build/outputs/apk/release/app-release.apk
[ -f "$APK" ] || { echo "No release APK yet. Build it first (see the top of this script)."; exit 1; }

docker compose up -d --wait db
if ! curl -sf localhost:3000/api/v1/healthz >/dev/null; then
  setsid pnpm --dir apps/server start >/tmp/swa-try-server.log 2>&1 & SERVER=$!
  trap 'kill -- -$SERVER 2>/dev/null; true' EXIT
  until curl -sf localhost:3000/api/v1/healthz >/dev/null; do sleep 1; done
fi
echo "API server running (log: /tmp/swa-try-server.log)"

if ! adb get-state >/dev/null 2>&1; then
  emulator -avd swa_pixel -memory 2048 >/tmp/swa-try-emulator.log 2>&1 &   # with a window
  adb wait-for-device
  until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do sleep 3; done
fi
adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
adb install -r "$APK" >/dev/null
adb shell monkey -p app.selfmanaging -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
echo "The app is open in the emulator window. It talks to the API on this laptop (10.0.2.2:3000)."
if [ -n "${SERVER:-}" ]; then
  echo "Press Ctrl+C here when you are done (stops the API server)."
  wait "$SERVER"
fi
