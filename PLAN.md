# Development plan — Self Managing App (client–server, REST)

Inputs: `requirements/Wellbeing_App_Requirements_v0.1.pdf`; the psychologist's content doc **"Self Managing App."**
(Google Doc `19Wx1il4AUhBoEXlbVPuePk17aGe3qMP7syrEXwNDZNg`, sent to self on WhatsApp 2 Dec and again 14 Dec 2026).
Doc = 40 activities in 8 sections; detailed text only for #1–17 (#17 Safety net is a heading only).

Decisions (Azad, 14 Dec 2026): **client–server**, **REST** between them, clients = **web app + mobile app**, mobile = **Android first**.

## 1. Architecture

```
 Web app (React, browser) ─┐                      ┌─ PostgreSQL (Docker)
                           ├─ HTTPS + JSON REST ─►│ API server (Node + TS)
 Android app (Expo RN) ────┘   /api/v1, JWT       └─ file storage (audio for relaxation)
            └─ local SQLite cache + outbox (offline logging, syncs when online)
```

- **Contract first:** one `openapi.yaml` is the source of truth. The server validates requests and responses against it;
  both clients use a TypeScript client generated from it → web and Android never drift from the server.
- **Monorepo (pnpm workspaces):**
  ```
  apps/server   Fastify + TypeScript, Drizzle ORM, PostgreSQL
  apps/web      React + Vite (patient + professional + admin screens)
  apps/android  Expo (React Native + TS), Android build only for now
  packages/api-client   generated from openapi.yaml
  packages/content      activities.json (EN + ML) + 5 activity-type schemas
  packages/ui-logic     shared validation, streaks, reminder schedule (pure TS)
  openapi.yaml, docker-compose.yml (postgres, server, mailpit for test emails)
  ```
- **Why this stack:** one language (TypeScript) everywhere; web and Android share ~40 % of code (API client, content,
  logic); fits the laptop (Node 24, pnpm, Docker, Java 17 already installed).

## 2. Domain model (first cut)
`User` (role: patient | professional | admin, language) · `Profile` · `Activity` (from catalogue: id, section, type,
config, EN/ML text) · `Plan` (activities a user chose + reminder times) · `LogEntry` (user, activity, timestamp,
value JSON, client_id for idempotent sync) · `CareLink` (patient ↔ professional, support level 1–3, consent scopes,
revoked_at) · `Reminder` · `AuditEvent` (who viewed which patient data).

Activity types (cover most of the 40): `counter` (water, squats, hygiene), `checklist` (bed, laundry, room, bag),
`timed_log` (sleep, exercise), `text_template` (no-harm, reflection, affirmations, letters, boundaries),
`scale_note` (feelings thermometer, mood diary), `media` (recorded relaxation, music); phase 2: `multi_step_form` (ABC, thought diary).

## 3. REST API v1 (outline)
| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` (JWT access 15 min + rotating refresh) |
| Me | `GET/PATCH /me`, `DELETE /me` (account + data delete), `GET /me/export` |
| Catalogue | `GET /activities?section=&lang=`, `GET /activities/{id}` |
| Plan | `GET /me/plan`, `PUT /me/plan/activities/{id}` (enable + reminder times), `DELETE /me/plan/activities/{id}` |
| Logs | `GET /me/logs?from=&to=&activity=`, `POST /me/logs`, `POST /me/logs:batch` (offline sync, idempotent by client_id), `PATCH/DELETE /me/logs/{id}` |
| Summary | `GET /me/summary?range=week` (streaks, sleep avg, mood trend) |
| Care links | `POST /care-links/invite`, `POST /care-links/{id}/accept`, `PATCH /care-links/{id}` (scopes/level), `DELETE /care-links/{id}` (revoke) |
| Professional | `GET /patients`, `GET /patients/{id}/logs` (only consented scopes; every read written to AuditEvent) |
| Safety | `GET /safety/helplines?region=` |
| Health | `GET /healthz` |

Conventions: JSON, ISO-8601 UTC times, cursor pagination, RFC 9457 problem+json errors, `Idempotency-Key` on POST.

## 4. Development on this laptop
Have: 12 cores, 15 GB RAM, KVM, Node 24, pnpm, Java 17, Docker, Chrome. **Missing:** Android SDK/adb/emulator.
**Disk: 48 GB free (90 % full)** — Android SDK + 1 emulator ≈ 15 GB → clear space first (list shown to Azad before deleting anything).

| Run | Command (planned) |
|---|---|
| DB + server | `docker compose up -d db` then `pnpm --filter server dev` (http://localhost:3000, Swagger UI at /docs) |
| Web | `pnpm --filter web dev` (http://localhost:5173) |
| Android | emulator: `pnpm --filter android android` (server reached at `http://10.0.2.2:3000`); phone: Expo dev build over USB/Wi-Fi adb |

## 5. Testing (all runnable on the laptop)
| Level | Tool | What |
|---|---|---|
| Unit | Vitest | shared logic: streaks, reminder schedule, sync merge, validation |
| API integration | Vitest + real Postgres (Docker, fresh schema per run) | every endpoint: auth, ownership, consent scopes, idempotent batch sync |
| Contract | OpenAPI validation in tests + schemathesis-style fuzzing | server never returns anything outside the spec |
| Web E2E | Playwright (headless Chrome, own profile) | browser flows against the real server + seeded DB |
| Android E2E | Maestro on the emulator (KVM) | same flows on Android + offline mode, notifications, back button |
| Full-stack E2E | `pnpm e2e` = compose up → migrate + seed → Playwright → Maestro → compose down | one command, before every merge |

Core E2E scenarios: register + consent → choose activities → log water/sleep/mood → **log offline on Android, reconnect, appears on web** →
reminder fires → daily reflection → weekly summary → professional invite → patient accepts with limited scopes →
professional sees only those logs (audit row written) → patient revokes → access gone → export + delete account.

## 6. Phases
0. **Setup (1 day):** free disk; install Android cmdline-tools, platform-tools, 1 emulator image; `git init`; monorepo skeleton,
   `openapi.yaml` v0, docker-compose, `/healthz` end to end on web + Android, CI-style `pnpm test` and `pnpm e2e` green.
1. **MVP (3–4 wks):** auth, catalogue (#1–19 from the doc), plan + reminders, logs + offline sync, summary, EN/ML UI,
   no-harm + safety screen with helplines; web + Android.
2. **Phase 2:** professional role, care links + consent scopes, audit; activities #20–40 (need full text); export/delete.
3. **Phase 3:** rewards/avatars, events & workshops, payments; hosting (cloud server + Play Store internal testing).

## 7. Progress (updated 18 Dec 2026)
- [x] Phase 0: skeleton, `/healthz` end to end, `pnpm test` + `pnpm e2e` green (6132f88).
- [x] MVP auth: register/login/refresh/logout/`/me` on server, web and Android (9a98100, 453ea3b, 0146e33).
- [x] Privacy notice v1.0 approved by Azad, 17 Dec 2026 (3301523).
- [x] MVP catalogue + plan, 18 Dec 2026: `GET /activities(/{id})` served from `packages/content` (no DB table;
  `status` hidden = #18–19 left out, placeholder = #17 shown as "Coming soon", cannot be added); `GET /me/plan`,
  `PUT/DELETE /me/plan/activities/{id}` with reminder times (local `HH:MM`, sorted, max 12). Web + Android "Your day,
  your choice" screen, saved per tap; Today shows the user's plan, empty plan → calm invitation (never forced).
  Android uses preset time chips (no native picker, so no rebuild); web uses `<input type="time">`.
- [x] MVP reminders, 19 Dec 2026 (Android only): `apps/android/reminders.ts` — expo-notifications DAILY triggers,
  re-synced from the plan on every load/change (cancel all → schedule all), channel "Gentle reminders", permission
  asked only when a time is picked, cleared on sign-out. Best-effort timing (no exact-alarm permission, may be a few
  minutes late). Denied → times still saved, calm note. Web shows "Reminders ring on the Android app" (web push later).
  Not yet seen: a reminder actually ringing on a device (tests check the scheduled count only).
- [x] MVP logs + offline sync, 19 Dec 2026: `GET/POST /me/logs`, `POST /me/logs/batch`, `DELETE /me/logs/{id}`
  (path `/batch`, not `:batch` as first planned: Fastify reads `:` as a parameter). Entry id is made by the client →
  retries are idempotent; deletes are tombstones so a late retry cannot bring an entry back; per-user primary key.
  Batch accepts/rejects each item (a bad item never blocks the queue). Shared `createLogSync` (api-client): local copy
  of the last 7 days + queue, saved in localStorage (web) / `swa-logs.json` via expo-file-system (Android, native
  module already in the APK, no rebuild); syncs on change, on reconnect/app resume, every 20 s while entries wait.
  Plan is cached per account too, so Today works offline. Counters now log (+ and −); other activity types
  ("Open" buttons) still need their screens. No PATCH yet (not needed by counters).
- [x] Testing raised to the standard in CLAUDE.md, 19 Dec 2026: from 47 API + 8 web + 5 Android to
  133 API/contract + 74 unit + 36 web ×2 screen sizes (72) + 9 Android flows; coverage gates (server 99 % lines,
  api-client 96 %). Bugs it found and fixed: sync left entries waiting up to 20 s (added mid-sync or after a
  reconnect during a failing attempt); helpline missing on Choose (web + Android) and too small to tap; dots had a
  label but no role; "Added" button's spoken name lacked its visible text; Android Back on Choose closed the app;
  404 body was not in the `{error, message}` shape.
- [x] MVP finished, 19 Dec 2026 (web + Android):
  - Activity screens for every choosable activity: checklists, own list (joy), writing (promise, reflection,
    words for tomorrow, thanks, boundaries), sleep log, exercise. One set of rules in `packages/content/src/forms.ts`
    (`formFor`, `validateValue`, `summarize`) used by the server and both apps. Today's entry is replaced when
    saved again (one sleep log a night). Works offline through the log queue.
  - "Your week" (`weekSummary`): days with activity, sleep average, water average, what came back most; calm
    message, no streaks. Computed on the device from the 7-day local copy, so **no `/me/summary` endpoint** (planned
    one dropped: offline-first and one implementation for both apps).
  - Safety net (#17) from a "More help" button in the helpline box on every screen (also signed out): helplines
    + "call 112", bundled in the app (works offline), so **no `/safety/helplines` endpoint**. Personal contacts /
    safety plan wait for the psychologist's text.
  - English/Malayalam switch: `strings.ts` + `tr()`, preference kept per device; Malayalam null → English with a
    note. Welcome-screen text not yet in the table.
  - #9 Move to music and #10 Body relaxation are "Coming soon" until recordings exist.
- [x] Standalone release APK, 19 Dec 2026 (22 MB, signed with the debug key, x86_64 only for the emulator):
  `scripts/try-android.sh` runs it on the laptop. Plain http to the laptop API is allowed through
  expo-build-properties `usesCleartextTraffic` (app.json's own key was ignored, so release builds blocked http).
  **Before any public release: HTTPS only, remove cleartext, own signing key, all ABIs.**
- [ ] Next: test on Azad's phone (needs the laptop's Wi-Fi IP in EXPO_PUBLIC_API_URL and an arm64 build),
  hosting for a PoC, account delete/export (Phase 2)
- [x] Gap analysis, 19 Dec 2026 (requirements v0.1 vs what is built; details in §7a). Group 1 "safety and trust" done:
  - Forgot password: `POST /auth/password/forgot` (always 202, same answer for unknown emails; email not awaited so
    timing is equal) → 6-digit code by email (sha256 with the row id in the DB, 30 min, 5 wrong tries, a new code
    replaces the old) → `POST /auth/password/reset` (signs every device out). Mail: nodemailer → mailpit in dev
    (`docker compose up -d mail`, http://localhost:8025); production needs `SMTP_URL` + `MAIL_FROM`.
  - Delete account `DELETE /me` (password required, 403 wrong_password; cascades plan, logs, sessions, codes; email
    free again) and export `GET /me/export` (user + plan + every entry, no 93-day limit, no secrets). Web downloads a
    JSON file; Android uses the share sheet (RN `Share`, no native module).
  - 5-4-3-2-1 grounding (SF-1) inside the Safety net: bundled, works signed out and offline, nothing saved.
    Wording drafted from the requirements: **needs the psychologist's approval**.
  - Under-18 line under "I am 18 or older": the app is for adults, Tele-MANAS is for any age.
  - Android "Keep reminders private" (on by default): lock-screen reminder says only "A gentle reminder".
- [x] Group 2 effortless input, 19 Dec 2026:
  - Mood check-in (EM-1): catalogue activity `mood` (no. 0, `config.daily`), on Today for everyone, never chosen
    (`pickable` excludes it; `PUT /me/plan/activities/mood` → 409 always_on_today). Five faces 1–5, one tap, a second
    tap replaces today's answer; offline via the log queue. "Your week" shows a face per day + days checked in; it is
    left out of "What you came back to". **Wording and faces are placeholders until the psychologist approves**
    (#18 thermometer / #19 mood diary stay hidden).
  - Sleep log as taps (SL-1): new form field kind `choice`; "Woke up in the night" 0/1/2/3+ and "Any dreams?"
    yes/no/not sure; the free-text dreams box is gone, the note stays optional.
  - Kind restart: `isReturning` (account ≥ 3 days old, nothing logged in the last 3 days nor today) → Today says
    "Welcome back. Let's start again, gently." Android not E2E-tested for this (needs a clock change); unit + web cover it.
- [x] Group 3 feel and habit, 19 Dec 2026 (shared rules in `packages/content/src/habit.ts`):
  - Start from a goal (AP-2): 4 ready plans (Sleep better, Look after myself, Move more, Feel calmer) at the top of
    "Your day, your choice". "Add these" only adds what is missing, never overwrites your own choices or times.
    **Plan names, contents and default times are placeholders until the psychologist approves them.**
  - How often (AP-3, SO-1): plan items have `everyDays` 1–7 (counted from addedAt) and an optional `interval`
    {everyHours 1–6, until} after the first reminder (API v0.5.0, migration 005). A PUT replaces the whole item.
    On a day off, Today keeps the activity with "A rest day for this one. Next: <weekday>." (it can still be done).
  - Pause reminders (phone only, like private reminders): Off / 1 day / 3 days / 1 week, file `swa-pause.txt`.
    While paused, and for every-N-days items, the phone schedules dated alarms 14 days ahead (cap 300), so
    reminders come back on their own even if the app is not opened.
  - Fill in yesterday: Today / Yesterday choice on every activity screen; that day's entry is replaced.
  - Small celebrations (EN-2): a sun-tinted line after a save: first ever (big), everything planned today done (big),
    otherwise one of three quiet lines; "Noted for yesterday" for yesterday. Never streaks or misses.
  - Found on the way: the "done" text on done tiles was 3.6:1 contrast (below AA); new token `leafText` (5.8:1).
  - Not E2E-tested on Android: the rest day (needs a clock change; unit + web cover it), alarms actually ringing.
- [x] Group 4 patterns (19 Dec 2026): "Your month" (AP-5, RP-1), opened from Your week
  - The device keeps 93 days (today + 92, the server's range limit): this month and the two before. The first sync
    after sign-in and the first each day fetch all 93 days; later syncs fetch one week (small requests).
  - Calendar (Sunday first): active days get a light leaf tint and a dot (or the day's mood face); empty days stay
    plain, nothing is "missed". Days to come and days no longer kept cannot be picked. "Earlier month" stops at the
    oldest kept month with "This device keeps the last three months."
  - Tap a day: one line per activity (counters summed with their unit, "Written" for text: the words themselves are
    never shown there). Below: the month's check-ins, sleep average and what you came back to (shared with the week).
  - Older than 3 months: not shown yet (would need fetching from the server on demand).
  - Found on the way: the web app had an unhandled error when it started with the server unreachable (now quiet).
- [ ] Phase 2 · [ ] Phase 3

### 7a. Gap analysis (19 Dec 2026)
MUST in requirements §9 but not built yet: one-tap mood check-in (EM-1), templates + goal → plan (AP-2),
frequency/interval reminders (AP-3, SO-1), monthly/calendar views (AP-5, RP-1), rewards (EN-2), kind restart
copy, sleep log as taps (SL-1: wake-up count, dreams yes/no). Real-life gaps found: app lock (PIN/fingerprint),
pause reminders, logging for yesterday, night-shift day boundary (SL-2), email verification, in-app feedback for
pilot testers. For the psychologist: what to do when free text shows crisis words (keyword helpline card, no AI?),
whether the self-care check-in (SC-4) is MVP, grounding wording.

## 8. Blockers and open items (need people, not code)
| Needed | Blocks | Who |
|---|---|---|
| Text for #17 Safety net and #18–19 | MVP catalogue (placeholder / hidden until then) | psychologist |
| Malayalam translations and an approver | ML UI (EN fallback meanwhile) | Azad / translator |
| Text for #20–40 | Phase 2 activities | psychologist |
| How a professional is verified | Phase 2 professional sign-up | Azad + psychologist |
| Hosting provider/budget; must data stay in India? (DPDP Act) | going live (Phase 3) | Azad |
| Lawyer check of privacy notice / DPDP compliance | public launch | lawyer |
| Extra helplines beyond Tele-MANAS 14416 | safety screen content | Azad / psychologist |
| Recordings for #9 Move to music and #10 Body relaxation | those two activities ("Coming soon") | psychologist |
| Approve grounding (5-4-3-2-1) wording; decide on crisis words in free text; SC-4 in MVP? | safety | psychologist |
| Email provider for production (SMTP_URL) | forgot password on the live server | Azad |
| Approve safety-net wording (incl. "If you are in danger right now, call 112") | safety screen | Azad / psychologist |

## 9. Lessons learned
**Web E2E offline**: `context.setOffline(true)` then `page.reload()` fails (no service worker); to test "server
unreachable" after a reload, use `page.route("**/api/v1/**", r => r.abort())`. Seed "another device" with `page.request`.

**Machine (15 GB RAM, 2 GB swap)**
- 15 Dec 2026: an Android build + emulator + Chrome + agent sessions ran out of memory; the kernel killed Chrome and the
  GNOME session crashed. Cause: React Native C++ compiled for 4 ABIs in parallel on 12 cores (~1.5 GB per compiler).
- Fix: `scripts/env.sh` builds x86_64 only with 4 workers; build first, then start the emulator (`-memory 2048`);
  run `./gradlew --stop` afterwards (the idle Gradle daemon holds ~4 GB). Measured peaks after the fix: build 8.9 GB,
  full E2E 9.9 GB. Swap still fills up, so a bigger swap file is recommended (needs sudo).
- Scripts that start servers must stop them: `scripts/e2e.sh` starts the API server and Metro with `setsid` and kills
  the whole process group on exit (killing only `pnpm` left node children running).
- Never `pkill -f <pattern>` from a shell whose own command line contains the pattern: it kills itself (exit 144).
  Stop processes by PID or by port.

**Server**
- Fastify's ajv silently *drops* unknown fields by default; set `removeAdditional: false` to reject them as the spec says.
- ajv strict mode rejects a shared schema with a `components` key; share spec schemas as `$defs` instead.
- `ajv-formats` is CommonJS: under NodeNext the plugin is on `.default`. Without it `format: email` is not checked.
- Contract tests must follow `$ref`s to `components/responses`, not only to schemas.
- Tests use a fresh `swa_test` database per run (global setup), never the dev database.

**Clients**
- openapi-fetch middleware: return `undefined` from `onResponse` when not changing the response. Returning the same
  object works on web but fails the `instanceof Response` check on React Native (the app wrongly showed "Offline").
- Bugs can be platform-only: always run the Android flows after changing shared packages, not just web.
- Give inputs their own `<label for>`: a label that wraps the input *and* a button changes the input's accessible
  name ("Password Show"), which breaks screen readers and Playwright's `getByLabel`.
- Expo APIs change every SDK: read the versioned docs (`docs.expo.dev/versions/v58.0.0/...`) before using one.
  `expo lint` installs and configures ESLint on first run.
- Maestro `extendedWaitUntil visible` only sees what is on screen; use `scrollUntilVisible` for anything that may be
  below the fold as the screen grows.

- `@swa/content` re-exports with an explicit `.ts` extension, so every consumer needs `allowImportingTsExtensions`
  (server, web, Android tsconfigs). The server's NodeNext typecheck refuses extensionless relative imports.
- Spec schemas that `$ref` each other must be rewritten to `#/$defs/...` inside the shared schema, or ajv cannot
  resolve them ("can't resolve reference ... from id spec").
- Fastify warns (FSTWRN001) when a route schema has `params: undefined`; leave the key out instead.
- `setsid cmd &` typed in an interactive/agent shell forks, so `$!` is not the group leader and `kill -- -$!` misses.
  Inside a script (`scripts/e2e.sh`) it works; elsewhere stop by port → PID → `ps -o pgid=`.
- Maestro `takeScreenshot` only writes inside its own output folder; use `adb exec-out screencap -p > x.png`.

- 19 Dec 2026: native build with Chrome closed: 11 GB free beforehand, build passed with 4 workers. With Chrome open
  only ~6 GB was free; close Chrome first: ask Azad, and only after a yes send SIGTERM to the main process so tabs restore.
- Maestro `launchApp` grants all permissions by default; use `permissions: { notifications: deny }` to test denial.

- React StrictMode runs effects twice in dev: an async `init()` must not replace state that a first call already
  loaded (the second load wiped the copy the first sync was filling; counts showed 0 after reload).
- openapi-typescript turns `{ type: object }` into `Record<string, never>`; add `additionalProperties: true`.
- A debug Android build cannot start in airplane mode (its JS comes from Metro on the laptop). Offline tests: go
  offline, act, `stopApp`, reconnect, relaunch. Always restore the network in `onFlowComplete`, or every later flow
  fails at launch.

- Maestro `runScript` can call the API (`http.post`) to play "another device"; it reaches the laptop at localhost.
- `scrollUntilVisible` down a screen leaves its heading off screen; scroll back `direction: UP` before a step
  that waits for the heading.

- A require cycle between shared files makes React Native show a yellow dev-warning toast at the bottom of the
  screen, which swallowed a Maestro tap on the privacy checkbox. Keep `packages/*` free of import cycles.
- Android number/time inputs: format "2300" → "23:00" on save, not while typing (typing "230" became "02:30").

- In debug builds, any dev warning toast (require cycle, dev server lost in airplane mode) can cover a button and
  swallow a Maestro tap: open screens first, then switch airplane mode on.
- `assembleRelease` deletes nothing, but a debug APK is not kept around: after a release build, rebuild debug
  (`scripts` build) before running Maestro, or the flows run against old bundled JS.
- Debug-build "Cannot connect to Expo CLI" toast (after airplane mode or a relaunch) sits at the bottom and takes
  taps meant for buttons there; Back still works elsewhere, so it looks like an app bug. Scroll buttons to the centre
  (`centerElement: true`) before tapping in such flows.
- Chrome's `<input type=time>` keeps focus on Tab (it moves between hour and minute): blur the field in tests.
- Long screens (Choose with ready plans): Maestro's scrollUntilVisible gives up after 20 s; give it 60 s.
  Maestro `checked` reads accessibilityState.checked only: chips marked `selected` need `selected: true`.
- Native builds with the emulator stopped leave ~7 GB free even with Chrome open; no need to close Chrome then.

**Working**
- One phase per session; commit and push after each tested step; keep CLAUDE.md and this file current so a new
  session can resume.
- Never use `git checkout <file>` to undo a small debug edit: it discards all uncommitted work in that file.
