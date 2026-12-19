#!/usr/bin/env bash
# Full-stack E2E: database → API server → web (Playwright) → Android (Maestro, if an emulator/phone is connected).
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/env.sh
docker compose up -d --wait db mail
pnpm test                                   # unit + API + contract tests
(cd e2e && npx playwright test)             # web; starts server + web dev server itself
if adb get-state >/dev/null 2>&1; then
  setsid pnpm --dir apps/server start >/tmp/swa-server.log 2>&1 & SERVER=$!
  trap 'kill -- -$SERVER ${METRO:+-$METRO} 2>/dev/null; true' EXIT   # whole process groups (pnpm → node children)
  until curl -sf localhost:3000/api/v1/healthz >/dev/null; do sleep 1; done
  (cd apps/android && exec setsid npx expo start --port 8081 >/tmp/swa-metro.log 2>&1) & METRO=$!
  sleep 8
  maestro test e2e/android
else
  echo "No Android device/emulator: skipped Maestro (start one with: emulator -avd swa_pixel)"
fi
