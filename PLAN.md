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

## 7. Open items
- Detailed text for #18–40 and the Safety net (#17) content; which helplines (e.g. Tele-MANAS 14416).
- Malayalam translations — who writes and approves them?
- Where to host the server later (cloud provider / budget); data must stay in India? (DPDP Act)
- Professional sign-up: who verifies a professional?
