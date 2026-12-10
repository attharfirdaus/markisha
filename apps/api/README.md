# Markisha API

Fastify + TypeScript, running directly on Node 26 (type stripping). It implements the contract in
`packages/contracts`; the wire shapes are the generated types, not hand-written copies.

## Implemented (BE-01, BE-02, BE-03, BE-04, BE-05, BE-06)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/health` | contract version |
| POST | `/api/v1/auth/login` | local accounts, HS256 JWT, 8 h |
| GET | `/api/v1/public/lots` | cursor pagination (`cursor`, `limit`) |
| GET | `/api/v1/public/lots/{lot_id}` | partial/stale per block |
| GET | `/api/v1/public/lots/{lot_id}/prediction` | baseline L3 prediction, `eta_minutes` 5–15 |
| GET | `/api/v1/public/lots/{lot_id}/forecast` | hourly seasonal forecast for a Jakarta date, today to +7 |
| GET | `/api/v1/public/events` | public event calendar |
| GET | `/api/v1/public/event-mode` | announced/active events; alternatives sorted by free slots |
| GET | `/api/v1/public/displays/{display_id}` | screen payload |
| GET | `/api/v1/public/stream` | SSE: `lot.snapshot.updated`, `event_mode.updated` |
| GET | `/api/v1/ingest/cameras/{camera_id}/config` | polygons + thresholds; `serviceAuth` |
| POST | `/api/v1/ingest/cameras/{camera_id}/observations` | idempotent on `observation_id`; `serviceAuth` |
| POST | `/api/v1/ingest/cameras/{camera_id}/violations` | multipart metadata + JPEG; `serviceAuth` |
| GET | `/api/v1/officer/notifications/{id}` | signed action token |
| POST | `/api/v1/officer/notifications/{id}/acknowledge` | single-use token |
| POST | `/api/v1/officer/notifications/{id}/resolve` | deletes the photo (RB-09) |
| GET | `/api/v1/officer/photos/{incident_id}` | short-lived signed URL used by Telegram `sendPhoto` |
| GET/POST | `/api/v1/admin/lots` | admin list/create; `upt_k3l` + `bearerAuth` |
| GET/PATCH/DELETE | `/api/v1/admin/lots/{lot_id}` | admin lot detail/update/delete |
| GET/POST | `/api/v1/admin/lots/{lot_id}/blocks` | list/create blocks |
| PATCH/DELETE | `/api/v1/admin/blocks/{block_id}` | update/delete a block |
| GET/PUT | `/api/v1/admin/blocks/{block_id}/slots` | calibration bulk get/replace |
| GET/PUT | `/api/v1/admin/config/thresholds` | business-rule configuration |
| GET/POST | `/api/v1/admin/events` | event list/register (RB-12: at least H-3) |
| GET/PATCH/DELETE | `/api/v1/admin/events/{event_id}` | event detail/update/delete |
| GET | `/api/v1/admin/incidents` | incident list with filters and cursor pagination |
| GET | `/api/v1/admin/analytics/occupancy` | hourly/daily occupancy per lot |
| GET | `/api/v1/admin/analytics/imbalance` | K2 occupancy spread across faculty lots |
| GET | `/api/v1/admin/analytics/response-times` | K1/K5/K10 medians overall and per lot |
| GET | `/api/v1/admin/reports/events/{event_id}` | post-event report (F-11) |
| GET | `/api/v1/admin/reports/periodic` | periodic leadership report (F-11) |

Business rules are enforced in `src/domain/snapshot.ts` and `src/store/memory.ts`:

- RB-05 colour boundaries (25/50/75/100) and reserved slots excluded from public capacity (OQ-2).
- RB-07 stale after 120 s; a partly stale lot is `is_partial` with fresh-block counts, an entirely
  stale lot is `unavailable` with null counts.
- N-09 idempotent ingest; the same `observation_id` with a different body is `409`.
- RB-11 one `lot_full` incident on the transition to `red`.
- RB-09 photo deleted and `photo_ref` nulled when the notification is resolved.
- BE-03 notifications go through a Telegram bot adapter (ADR 0002), with signed acknowledge/resolve
  links as Telegram inline buttons.
- RB-12 events must be registered at least `event_announce_days_before` days before `starts_at`;
  `announce_from` defaults from the same threshold.
- F-09 event mode is `announced` from `announce_from` and `active` from
  `starts_at - event_mode_lead_minutes`; internal alternatives are ordered by live free slots.
- F-10/RB-14/RB-15 an active event pocket at `event_warning_pct` notifies the area and gate
  officers, at most once per pocket per `event_warning_cooldown_minutes`.
- F-12 prediction uses the historical baseline for the same Jakarta hour and weekday over
  `review_period_days`, falling back to current free slots until history exists.
- F-12 hourly forecast (`src/domain/forecast.ts`) averages the same Jakarta hour and weekday over
  the review window, falls back to the same hour when a weekday has fewer than two samples, and
  reports the one-standard-deviation band as `free_low`/`free_high`. Without history it returns the
  current free count with `method: current`.
- F-11 reports are computed from `occupancy_history`, incidents and notification acknowledgements;
  `vehicles_entered_after_full` stays null until a gate-log source exists (OQ-7).

## Storage

Business rules run against an in-process working set (`src/store/memory.ts`).

- **No `DATABASE_URL`:** that working set is the whole store, seeded with four pilot lots and reset on
  every restart (demo, tests).
- **With `DATABASE_URL`** (any Postgres 15+: Supabase, or `infra/docker-compose.yml`): `src/store/pg.ts`
  creates the tables from `db/schema.sql` on first start and writes the seed; later starts load every
  table back. Each change is written to Postgres right after it happens, one table group per statement,
  with retries; `SIGINT`/`SIGTERM` flush pending writes before exit.

The demo seed also writes `review_period_days` of hourly synthetic occupancy per lot
(`src/domain/history.ts`). This gives the baseline predictor, the hourly forecast and analytics a
realistic Jakarta weekday curve before real camera history exists. It is deterministic demo data,
not a model.

Limits of this design: run **one** API instance per database (the process holds the working set);
after a restart only the last 92 days of `occupancy_history` are loaded into memory; violation photos
stay in memory only (RB-09), so open notifications lose their photo on restart.

Supabase: use the **Session pooler** connection string and verify the server against the public
Supabase CA committed at `certs/supabase-ca.crt` (Supabase Root 2021 CA, valid until 2031-04-26):
`?sslmode=verify-full&sslrootcert=certs/supabase-ca.crt` (relative to `apps/api`), see `.env.example`. Use it as plain Postgres
through this API; the web and screens never talk to Supabase directly.

## Configuration

| Variable | Purpose |
|---|---|
| `PORT` | API port (default 3001) |
| `DATABASE_URL` | Postgres connection string; empty = in-memory (required in production) |
| `MARKISHA_INGEST_TOKEN` | shared detector bearer token (dev default `dev-ingest-token`) |
| `MARKISHA_INGEST_TOKENS` | optional JSON map `{"camera-id":"token"}` for per-camera tokens |
| `MARKISHA_ACTION_SECRET` | HMAC secret for signed officer links |
| `MARKISHA_AUTH_SECRET` | HS256 JWT signing secret for dashboard auth (required in production) |
| `MARKISHA_PUBLIC_BASE_URL` | public base URL used in Telegram action/photo links |
| `TELEGRAM_BOT_TOKEN` | enables real Telegram delivery; without it messages are recorded only |

Dashboard auth is a temporary local-account login (OQ-3). Demo accounts are
`k3l` (UPT K3L), `satpam` (kepala satpam), `pimpinan` (leadership) and `admin`
(system admin), all with password `markisha-demo`. They are seeded only outside
production (or with `MARKISHA_DEMO_AUTH=1`); replace them with real accounts
before production. The API refuses to start in production without
`MARKISHA_AUTH_SECRET`.

## Commands

```bash
pnpm --filter @markisha/api start
pnpm --filter @markisha/api test
pnpm --filter @markisha/api typecheck
```

The tests use `node:test` and Fastify `inject`, a local in-memory store, and a recording Telegram
adapter; they never call Telegram. `test/pg.test.ts` runs only with `TEST_DATABASE_URL` set; it works in
a throwaway schema and drops it afterwards:

```bash
TEST_DATABASE_URL=postgres://markisha:change-me@localhost:5432/markisha pnpm --filter @markisha/api test
```

`pnpm start` reads the repository root `.env` (Node `--env-file-if-exists`).
