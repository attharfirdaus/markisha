# Changelog — Markisha contract

Versions follow `info.version` in `openapi/openapi.yaml`. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Until 1.0.0, a minor bump may break clients; say so under **Breaking**.

## [0.2.0] — 2026-12-06

### Changed (BE-03)

- **Breaking:** the notification channel is `telegram`; `WhatsAppOutbound` is replaced by
  `TelegramOutbound` (`chat_id`, `photo_url`, action links).
- PRD §5/§8/§10/§15 and ADR 0002 record the pivot from WhatsApp to a Telegram bot for the MVP.

## [0.1.0] — 2026-12-06

### Added (CORE-01)

- OpenAPI 3.1.0 spec for every path in PRD §10.1–10.4: public, ingest, officer, auth, admin.
  Operations carry `x-phase` (`mvp` | `later`); admin operations carry `x-roles`.
- JSON Schema 2020-12 files under `schemas/` (common, domain, ingest, events, messages), each with
  `$id`, `title`, `description` and `examples`, plus one example file per schema and invalid examples.
- SSE payloads `LotSnapshotUpdated`, `EventModeUpdated`; WhatsApp adapter payload `WhatsAppOutbound`.
- `Thresholds` with every PRD §6 key and its default.
- Generated TypeScript types (`generated/ts/openapi.ts`) and Pydantic v2 models
  (`services/detector/src/markisha_detector/contracts_generated/models.py`).
- Contract checks: Redocly lint, Ajv example validation, plate-number guard (N-04), PRD §10 coverage,
  generated-code drift check.
