# Markisha API

Fastify + TypeScript, running directly on Node 26 (type stripping). It implements the contract in
`packages/contracts`; the wire shapes are the generated types, not hand-written copies.

## Implemented (BE-01, BE-02, BE-03)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/health` | contract version |
| GET | `/api/v1/public/lots` | cursor pagination (`cursor`, `limit`) |
| GET | `/api/v1/public/lots/{lot_id}` | partial/stale per block |
| GET | `/api/v1/public/displays/{display_id}` | screen payload |
| GET | `/api/v1/public/stream` | SSE: `lot.snapshot.updated` |
| GET | `/api/v1/ingest/cameras/{camera_id}/config` | polygons + thresholds; `serviceAuth` |
| POST | `/api/v1/ingest/cameras/{camera_id}/observations` | idempotent on `observation_id`; `serviceAuth` |
| POST | `/api/v1/ingest/cameras/{camera_id}/violations` | multipart metadata + JPEG; `serviceAuth` |
| GET | `/api/v1/officer/notifications/{id}` | signed action token |
| POST | `/api/v1/officer/notifications/{id}/acknowledge` | single-use token |
| POST | `/api/v1/officer/notifications/{id}/resolve` | deletes the photo (RB-09) |
| GET | `/api/v1/officer/photos/{incident_id}` | short-lived signed URL used by Telegram `sendPhoto` |

Business rules are enforced in `src/domain/snapshot.ts` and `src/store/memory.ts`:

- RB-05 colour boundaries (25/50/75/100) and reserved slots excluded from public capacity (OQ-2).
- RB-07 stale after 120 s; a partly stale lot is `is_partial` with fresh-block counts, an entirely
  stale lot is `unavailable` with null counts.
- N-09 idempotent ingest; the same `observation_id` with a different body is `409`.
- RB-11 one `lot_full` incident on the transition to `red`.
- RB-09 photo deleted and `photo_ref` nulled when the notification is resolved.
- BE-03 notifications go through a Telegram bot adapter (ADR 0002), with signed acknowledge/resolve
  links as Telegram inline buttons.

## Storage

The prototype repository is in-memory (`src/store/memory.ts`) and seeded with four pilot lots, so
`pnpm start` works without Postgres. `db/schema.sql` is the PostgreSQL 18 target schema (tables,
constraints, indexes, thresholds singleton, occupancy history) for the persistence step.

## Configuration

| Variable | Purpose |
|---|---|
| `PORT` | API port (default 3001) |
| `MARKISHA_INGEST_TOKEN` | shared detector bearer token (dev default `dev-ingest-token`) |
| `MARKISHA_INGEST_TOKENS` | optional JSON map `{"camera-id":"token"}` for per-camera tokens |
| `MARKISHA_ACTION_SECRET` | HMAC secret for signed officer links |
| `MARKISHA_PUBLIC_BASE_URL` | public base URL used in Telegram action/photo links |
| `TELEGRAM_BOT_TOKEN` | enables real Telegram delivery; without it messages are recorded only |

## Commands

```bash
pnpm --filter @markisha/api start
pnpm --filter @markisha/api test
pnpm --filter @markisha/api typecheck
```

The tests use `node:test` and Fastify `inject`, a local in-memory store, and a recording Telegram
adapter; they never call Telegram or a remote database.
