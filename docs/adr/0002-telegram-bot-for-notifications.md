# ADR 0002 — Telegram bot for officer notifications

- Status: Accepted (BE-03)
- Date: 2026-12-06
- Context source: PRD §5 (F-05, F-06, F-10), §8.1, §10.5, §17.1; user decision on 2026-12-06

## Context

The PRD selected WhatsApp because officers already use it. For the prototype, however, sending
WhatsApp messages requires either an unofficial library (ban risk for the phone number) or the
WhatsApp Business Platform (business verification and per-conversation cost). Both slow down the
MVP. The team already uses Telegram, and a bot gives us a stable HTTP API, inline URL buttons for
the signed acknowledge/resolve links, and no phone-number risk.

## Decision

1. **The MVP notification channel is a Telegram bot** using the Telegram Bot API. The channel stays
   behind the `NotificationChannel` adapter interface, so a later WhatsApp adapter can be added
   without touching the incident logic.
2. **Contract change (0.2.0, breaking):** `Notification.channel` becomes `telegram`, and
   `WhatsAppOutbound` is replaced by `TelegramOutbound`:
   - `chat_id` (the officer's Telegram chat, stored server-side; negative for groups)
   - `photo_url` (short-lived signed URL for `sendPhoto`; required for `violation`)
   - `action_links` (signed acknowledge/resolve URLs used as inline keyboard buttons)
3. **Officer routing:** each officer record carries a Telegram chat ID. The bot sends a text/photo
   with two inline buttons, "Terima" and "Selesai", pointing at the existing signed action endpoints.
4. **Configuration:** `TELEGRAM_BOT_TOKEN` is read from the environment; without it the server uses
   the recording adapter (tests/demo) instead of calling Telegram.
5. **Photo delivery:** the API exposes a short-lived signed photo URL; Telegram fetches it with
   `sendPhoto`. The photo is still deleted when the notification is resolved (RB-09).

## Consequences

- The prototype can notify officers without a WhatsApp number, unofficial library, or business
  verification. Local tests never call Telegram.
- The contract version moves to 0.2.0; clients that hard-coded `channel: "whatsapp"` must update.
- Telegram must be able to reach `MARKISHA_PUBLIC_BASE_URL` to fetch the photo. In local
  development the message is recorded instead of sent.
- Telegram Bot API rate limits apply. The adapter should retry with backoff; delivery failures must
  not lose the incident (the incident is stored before the message is sent).
- A later WhatsApp adapter is still possible; only the adapter and a new outbound schema are needed.

## Alternatives considered

- **Unofficial WhatsApp library / OpenWA:** fastest to code but risks a ban on the pilot number and
  has no delivery guarantees. Rejected.
- **WhatsApp Business Platform:** production-grade, but needs business verification, a Meta app and
  per-conversation pricing. Deferred until the pilot is funded.
- **SMS or email:** no inline action buttons and weaker officer adoption. Rejected.
