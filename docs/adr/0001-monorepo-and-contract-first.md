# ADR 0001 — Monorepo and contract-first API

- Status: Accepted (CORE-01)
- Date: 2026-12-06
- Context source: PRD §8.2, §10, §14

## Context

Markisha has three runtimes that must agree on the same data: the Fastify API (TypeScript), the
Next.js web app (TypeScript) and the detector (Python, because the YOLO tooling is in Python).
They also exchange payloads that are not HTTP request/response bodies: SSE events and the WhatsApp
adapter message. The team wants to work in parallel right after CORE-01, with WEB-01 mocking the API
from examples.

## Decision

1. **One repository** with pnpm workspaces (`apps/*`, `packages/*`) and a uv project in
   `services/detector`. No Turborepo yet.
2. **`packages/contracts` is the single source of truth.**
   - Data shapes are JSON Schema 2020-12 files (`schemas/**.schema.json`), each with `$id`, `title`,
     `description`, `examples`, and a matching file in `examples/`.
   - HTTP is OpenAPI 3.1.0 (`openapi/openapi.yaml`), whose schema dialect is 2020-12, so paths
     `$ref` the same files. Non-HTTP payloads (SSE, WhatsApp) are registered as components too.
   - Generated code is committed: TypeScript types via `openapi-typescript`, Pydantic v2 models via
     `datamodel-code-generator` (pinned in the detector's `uv.lock`).
3. **Tooling**
   - Lint: **Redocly CLI**. It is one tool for OpenAPI 3.1 structure and style rules, resolves
     multi-file refs, and supports a reviewable per-location ignore file. Spectral would need a
     ruleset and a separate bundler for the same result.
   - Bundle: a ~60-line script (`scripts/bundle.mjs`) instead of `redocly bundle`, because Redocly
     names inlined file schemas after the file (`lot.schema`). Our bundler names each component by
     its `title` (`Lot`), which gives readable generated types. Redocly still lints the source.
   - Examples: **Ajv** in 2020-12 strict mode validates every schema's inline and file examples,
     and requires every `examples/invalid/*` file to fail. Redocly's own schema-example rule is off,
     because it cannot resolve `$id`-relative pointer refs.
   - Contract tests in `contracts:validate`: plate-number name guard (N-04), PRD §10 operation
     coverage, and per-operation rules (operationId, tags, explicit security, `x-phase`, `x-roles`,
     problem+json errors, an example for every response).
   - Drift: `contracts:check` regenerates into a temp dir and compares bytes with the committed
     files. It does not use git.
4. **Wire conventions** (PRD §10): `/api/v1`, `snake_case`, RFC 3339 UTC `Z` timestamps, RFC 9457
   problem+json errors, cursor pagination (`cursor`, `limit` → `page.next_cursor`), slugs for lots
   and other configured infrastructure, UUIDs for incidents, notifications, observations, events,
   officers and shifts.

## Consequences

- A contract change is one PR: schema + example + `pnpm contracts:gen` output + version bump.
  CI fails if any of those is missing or inconsistent.
- Committed generated files make diffs visible in review and let apps build without running codegen.
- The API runs TypeScript directly on Node 26 (type stripping), so `import type` from the contracts
  package costs nothing at runtime. Fastify's built-in Ajv is draft-07 by default; using these
  2020-12 schemas for request validation needs a 2020-12 Ajv instance (API-01).
- Pydantic drops the `Z`-suffix `pattern` on timestamps (it keeps "timezone-aware"); the detector
  must still emit UTC `Z`. `datamodel-codegen` prints a warning about this on every run.
- `openapi-typescript` 7 requires TypeScript 5, so the repo pins `typescript@5` even though 7 exists.
- Patch/create schemas reuse resource property schemas through pointer refs
  (`./event.schema.json#/properties/name`), which avoids duplicated constraints.

## Alternatives considered

- **Turborepo / Nx**: unnecessary while there are two JS apps and builds take seconds.
- **Code-first (Fastify schemas or Zod → OpenAPI)**: puts the source of truth in one runtime; the
  Python detector and non-HTTP payloads would become second-class.
- **Single YAML file with inline schemas**: simpler, but non-HTTP payloads and standalone validation
  in Python get harder; JSON Schema files are directly usable by Ajv and Pydantic tooling.
- **Spectral** for lint: comparable rules, but needs its own ruleset and does not bundle.
- **`redocly bundle`**: kept out only because of component naming (see Decision 3).
- **Separate polyrepos**: contract changes would need coordinated releases across repos.
