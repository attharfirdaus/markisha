import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStore } from "../src/store/memory.ts";
import type { TelegramOutbound } from "../src/domain/types.ts";
import type { TelegramAdapter } from "../src/notifications/telegram.ts";
import { auth, multipart, NOW, recordingApp, tokenFrom } from "./helpers.ts";

class FailingTelegram implements TelegramAdapter {
  async send(_message: TelegramOutbound): Promise<void> {
    throw new Error("telegram down");
  }
}

const URL = "/api/v1/ingest/cameras/cam-labtek-5-b1/violations";
const PHOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

function violation(track = "trk-0042", startedAt = "2026-12-06T02:10:12Z") {
  const metadata = {
    track_id: track,
    block_id: "labtek-5-b1",
    started_at: startedAt,
    confirmed_at: "2026-12-06T02:13:12Z",
    bbox: { x: 412, y: 280, width: 180, height: 96 },
    confidence: 0.81,
  };
  return multipart([
    { name: "metadata", contentType: "application/json", data: JSON.stringify(metadata) },
    { name: "photo", filename: "violation.jpg", contentType: "image/jpeg", data: PHOTO },
  ]);
}

async function postViolation(app: ReturnType<typeof recordingApp>["app"], track?: string) {
  const body = violation(track);
  return app.inject({
    method: "POST",
    url: URL,
    headers: { ...auth(), "content-type": body.contentType },
    payload: body.body,
  });
}

test("a violation creates an incident, a Telegram photo message and signed links", async () => {
  const store = new MemoryStore(NOW);
  const { app, telegram } = recordingApp({ store });

  const res = await postViolation(app);
  assert.equal(res.statusCode, 200);
  const ack = res.json() as { duplicate: boolean; incident_id: string };
  assert.equal(ack.duplicate, false);
  assert.match(ack.incident_id, /^[0-9a-f-]{36}$/);

  assert.equal(telegram.sent.length, 1);
  const stored = [...store.notifications.values()][0];
  assert.ok(stored?.deliveredAt);

  const message = telegram.sent[0]!;
  assert.equal(message.kind, "violation");
  assert.equal(message.chat_id, "-100200300400");
  assert.match(message.text, /Labtek V/);
  assert.ok(message.photo_url);
  assert.match(message.photo_url, /\/api\/v1\/officer\/photos\//);

  const ackToken = tokenFrom(message.action_links.acknowledge);
  const resolveToken = tokenFrom(message.action_links.resolve!);

  const detail = await app.inject({
    method: "GET",
    url: `/api/v1/officer/notifications/${message.notification_id}?token=${ackToken}`,
  });
  assert.equal(detail.statusCode, 200);
  const detailBody = detail.json() as {
    notification: { channel: string; acknowledged_at: string | null };
    incident: { status: string; photo_ref: string | null };
    photo_url: string | null;
    block_name: string | null;
  };
  assert.equal(detailBody.notification.channel, "telegram");
  assert.equal(detailBody.incident.status, "open");
  assert.equal(detailBody.block_name, "Blok 1 (utara)");
  assert.ok(detailBody.photo_url);
  assert.equal(detailBody.incident.photo_ref, `photos/${ack.incident_id}.jpg`);

  const photoToken = tokenFrom(detailBody.photo_url!);
  const photo = await app.inject({
    method: "GET",
    url: `/api/v1/officer/photos/${ack.incident_id}?token=${photoToken}`,
  });
  assert.equal(photo.statusCode, 200);
  assert.match(photo.headers["content-type"] ?? "", /image\/jpeg/);
  assert.deepEqual(photo.rawPayload, PHOTO);

  const acknowledged = await app.inject({
    method: "POST",
    url: `/api/v1/officer/notifications/${message.notification_id}/acknowledge?token=${ackToken}`,
  });
  assert.equal(acknowledged.statusCode, 200);
  const acknowledgedBody = acknowledged.json() as { acknowledged_at: string | null };
  assert.ok(acknowledgedBody.acknowledged_at);

  const resolved = await app.inject({
    method: "POST",
    url: `/api/v1/officer/notifications/${message.notification_id}/resolve?token=${resolveToken}`,
  });
  assert.equal(resolved.statusCode, 200);
  const resolvedBody = resolved.json() as { resolved_at: string | null };
  assert.ok(resolvedBody.resolved_at);

  const after = await app.inject({
    method: "GET",
    url: `/api/v1/officer/notifications/${message.notification_id}?token=${ackToken}`,
  });
  const afterBody = after.json() as {
    incident: { status: string; photo_ref: string | null };
    photo_url: string | null;
  };
  assert.equal(afterBody.incident.status, "resolved");
  assert.equal(afterBody.incident.photo_ref, null);
  assert.equal(afterBody.photo_url, null);

  const gone = await app.inject({
    method: "GET",
    url: `/api/v1/officer/photos/${ack.incident_id}?token=${photoToken}`,
  });
  assert.equal(gone.statusCode, 404);
  await app.close();
});

test("a Telegram failure does not fail ingest and leaves delivered_at null", async () => {
  const store = new MemoryStore(NOW);
  const { app } = recordingApp({ store, telegram: new FailingTelegram() });

  const res = await postViolation(app, "trk-failing");
  assert.equal(res.statusCode, 200);
  assert.ok((res.json() as { incident_id: string }).incident_id);

  const notifications = [...store.notifications.values()];
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0]?.deliveredAt, null);
  await app.close();
});

test("the same violation key is idempotent and does not send twice", async () => {
  const { app, telegram } = recordingApp();
  const first = await postViolation(app);
  const firstBody = first.json() as { incident_id: string };

  const second = await postViolation(app);
  assert.equal(second.statusCode, 200);
  const secondBody = second.json() as { duplicate: boolean; incident_id: string };
  assert.equal(secondBody.duplicate, true);
  assert.equal(secondBody.incident_id, firstBody.incident_id);
  assert.equal(telegram.sent.length, 1);
  await app.close();
});

test("resolve before acknowledge is 409 and bad tokens are 401", async () => {
  const { app, telegram } = recordingApp();
  await postViolation(app, "trk-9999");
  const message = telegram.sent[0]!;
  const resolveToken = tokenFrom(message.action_links.resolve!);

  const early = await app.inject({
    method: "POST",
    url: `/api/v1/officer/notifications/${message.notification_id}/resolve?token=${resolveToken}`,
  });
  assert.equal(early.statusCode, 409);

  const bad = await app.inject({
    method: "GET",
    url: `/api/v1/officer/notifications/${message.notification_id}?token=bad`,
  });
  assert.equal(bad.statusCode, 401);
  await app.close();
});

test("a transition to full creates one lot_full incident and Telegram message", async () => {
  const store = new MemoryStore(NOW);
  const { app, telegram } = recordingApp({ store });
  const slots = store.slotsForBlock("aula-timur-b1");

  const fullBatch = {
    observation_id: "0d0e5b1a-3c2f-4a9b-8e7d-6c5b4a3f2e1d",
    camera_id: "cam-aula-timur-b1",
    observed_at: "2026-12-06T02:15:00Z",
    slots: slots.map((slot) => ({ slot_id: slot.id, occupied: true, confidence: 0.95 })),
    unmatched_tracks: [],
  };
  const first = await app.inject({
    method: "POST",
    url: "/api/v1/ingest/cameras/cam-aula-timur-b1/observations",
    headers: auth(),
    payload: fullBatch,
  });
  assert.equal(first.statusCode, 200);
  const firstAck = first.json() as { incident_id: string | null };
  assert.ok(firstAck.incident_id);

  assert.equal(telegram.sent.length, 1);
  assert.equal(telegram.sent[0]?.kind, "lot_full");
  assert.match(telegram.sent[0]?.text ?? "", /penuh/);

  const lot = await app.inject({ method: "GET", url: "/api/v1/public/lots/aula-timur" });
  const snapshot = lot.json() as { status: string; occupancy_pct: number };
  assert.equal(snapshot.status, "red");
  assert.equal(snapshot.occupancy_pct, 100);

  const second = await app.inject({
    method: "POST",
    url: "/api/v1/ingest/cameras/cam-aula-timur-b1/observations",
    headers: auth(),
    payload: {
      ...fullBatch,
      observation_id: "1e1f6c2b-4d3a-4b0c-9f8e-7a6b5c4d3e2f",
      observed_at: "2026-12-06T02:16:00Z",
    },
  });
  assert.equal(second.statusCode, 200);
  assert.equal((second.json() as { incident_id: string | null }).incident_id, null);
  assert.equal(telegram.sent.length, 1);
  await app.close();
});
