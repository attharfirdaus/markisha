# Markisha

Smart parking for ITB Ganesha faculty lots: camera-based slot detection, a public availability web
and screens, Telegram notifications for officers, and a dashboard for UPT K3L.
Requirements live in [docs/PRD.md](docs/PRD.md); architecture decisions in [docs/adr](docs/adr).
Completed work is recorded in [docs/delivery-log.md](docs/delivery-log.md), because Jira boards
filter `Done` items out of their default view.

This repository is a contract-first monorepo. `packages/contracts` is the single source of truth for
every payload exchanged between the API, the web app and the detector.

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 26 (see `.nvmrc`) | Runs the API's TypeScript directly (type stripping) |
| pnpm | as pinned in `package.json` `packageManager` | e.g. `brew install pnpm` |
| uv | current | Manages Python and the detector environment |
| Python | 3.14 (see `services/detector/.python-version`) | uv installs it if missing |
| Docker | optional | Only for the local Postgres in `infra/` |

## Setup

```bash
pnpm install
```

```bash
cd services/detector && uv sync
```

Optional local database (the API currently uses the in-memory repository):

```bash
cp .env.example .env
```

```bash
docker compose --env-file .env -f infra/docker-compose.yml up -d
```

## Scripts

Run from the repository root.

| Command | What it does |
|---|---|
| `pnpm contracts:lint` | Redocly lint of `openapi/openapi.yaml` (must have zero errors) |
| `pnpm contracts:bundle` | Writes single-file spec to `packages/contracts/dist/openapi.bundled.yaml` (gitignored) |
| `pnpm contracts:validate` | Ajv 2020-12: every schema and example; `examples/invalid/` must fail; plate-number guard; PRD §10 coverage and operation rules |
| `pnpm contracts:gen` | Regenerates TypeScript types and Pydantic models from the bundled spec |
| `pnpm contracts:check` | Regenerates into a temp dir; fails if committed generated code differs |
| `pnpm --filter @markisha/api test` | API test (`node --test`) |
| `pnpm --filter @markisha/api start` | API on `PORT` (default 3001): health, public lots/display/SSE, ingest, officer actions, admin auth/config |
| `pnpm --filter web build` | Next.js production build |
| `pnpm --filter web dev` | Next.js dev server |
| `uv run pytest` (in `services/detector`) | Detector test |
| `uv run markisha-detector fetch-model` (in `services/detector`) | Exports YOLO26m (NMS-free head) to ONNX in `models/` via a throwaway `uv tool` env (the exported model is committed) |
| `uv run markisha-detector prepare-samples --src-dir <dir>` | Cuts the demo clips named in `demo/cameras.json` into `samples/` (the cut clips are committed) |
| `uv run markisha-detector calibrate` | Derives demo slot polygons from parked cars into `demo/slots/` |
| `uv run markisha-detector run` | Pushes demo slots, detects, sends observations and violations; CCTV stream on 127.0.0.1:8010 |
| `uv run markisha-detector validate-sample` (in `services/detector`) | Loads the sample `SlotObservationBatch` through the generated model |

## Folder map

```
apps/api/                 Fastify API: health, public lots/display/SSE, ingest, officer actions, admin auth/config
apps/web/                 Next.js App Router: / (public), /display/[displayId] (screen), /admin
  lib/api.ts              Typed GET helper built on the generated contract types
services/detector/        Python detector (uv): YOLO26m ONNX, slot matching, debounce, violation tracking, CCTV stream
  src/markisha_detector/demo/   Demo wiring (cameras.json) and calibrated slot polygons (slots/)
  src/markisha_detector/contracts_generated/   Generated Pydantic v2 models (committed)
packages/contracts/
  openapi/openapi.yaml    Paths, parameters, responses; registers every schema in components
  schemas/                JSON Schema 2020-12: common/ domain/ ingest/ events/ messages/
  examples/               One valid example per schema; examples/invalid/<group>/<name>--<case>.json must fail
  generated/ts/           openapi-typescript output (committed)
  scripts/                bundle, validate, gen, check
  CHANGELOG.md            Contract version history
infra/docker-compose.yml  Local Postgres for development
docs/PRD.md, docs/adr/    Requirements and decisions
.github/workflows/        Contract CI on pull requests
```

## How to change the contract

1. Edit or add a schema in `packages/contracts/schemas/<group>/<name>.schema.json`.
   Keep `$id` (`https://markisha.local/contracts/schemas/<group>/<name>.schema.json`), `title`,
   `description` and `examples`. A new file must also be registered in `openapi.yaml`
   `components.schemas` under its `title`.
2. Add or update `examples/<group>/<name>.json`. Add a failing case under `examples/invalid/` when the
   change adds a rule.
3. Edit `openapi/openapi.yaml` if paths change: `operationId`, `tags`, explicit `security`,
   `x-phase`, `x-roles` for admin, and problem+json errors.
4. Validate:

   ```bash
   pnpm contracts:lint
   ```

   ```bash
   pnpm contracts:validate
   ```

5. Regenerate code and commit it with the change:

   ```bash
   pnpm contracts:gen
   ```

6. Bump `info.version` in `openapi.yaml` and `API_VERSION` in `apps/api/src/app.ts`, and add an entry
   to `packages/contracts/CHANGELOG.md`.
7. Run `pnpm contracts:check`; CI runs the same checks on every pull request.

Never add a field that carries a licence-plate number (PRD N-04); `contracts:validate` rejects any
property or parameter name matching `/plate|nopol|license/i`.
