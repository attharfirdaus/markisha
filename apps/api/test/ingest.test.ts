import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStore } from "../src/store/memory.ts";
import { auth, INGEST_TOKEN, NOW, recordingApp } from "./helpers.ts";

const URL = "/api/v1/ingest/cameras/cam-labtek-5-b1/observations";
const OBSERVATION_ID = "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9";

function batch(overrides: Record<string, unknown> = {}) {
  return {
    observation_id: OBSERVATION_ID,
    camera_id: "cam-labtek-5-b1",
    observed_at: "2026-12-06T02:15:00Z",
    slots: [{ slot_id: "labtek-5-b1-a03", occupied: false, confidence: 0.9 }],
    unmatched_tracks: [],
    ...overrides,
  };
}

test("ingest requires a service token", async () => {
  const { app } = recordingApp();
  const missing = await app.inject({ method: "POST", url: URL, payload: batch() });
  assert.equal(missing.statusCode, 401);
  assert.match(missing.headers["content-type"] ?? "", /problem\+json/);

  const wrong = await app.inject({
    method: "POST",
    url: URL,
    headers: auth("wrong"),
    payload: batch(),
  });
  assert.equal(wrong.statusCode, 401);
  await app.close();
});

test("a per-camera token rejects the shared token with 403", async () => {
  const { app } = recordingApp({ cameraTokens: { "cam-labtek-5-b1": "camera-only" } });
  const shared = await app.inject({
    method: "POST",
    url: URL,
    headers: auth(INGEST_TOKEN),
    payload: batch(),
  });
  assert.equal(shared.statusCode, 403);

  const camera = await app.inject({
    method: "POST",
    url: URL,
    headers: auth("camera-only"),
    payload: batch(),
  });
  assert.equal(camera.statusCode, 200);
  await app.close();
});

test("unknown camera, malformed body, camera mismatch and unknown slot", async () => {
  const { app } = recordingApp();

  const unknownCamera = await app.inject({
    method: "POST",
    url: "/api/v1/ingest/cameras/cam-nope/observations",
    headers: auth(),
    payload: batch({ camera_id: "cam-nope" }),
  });
  assert.equal(unknownCamera.statusCode, 404);

  const malformed = await app.inject({
    method: "POST",
    url: URL,
    headers: auth(),
    payload: { nope: true },
  });
  assert.equal(malformed.statusCode, 400);

  const mismatch = await app.inject({
    method: "POST",
    url: URL,
    headers: auth(),
    payload: batch({ camera_id: "cam-labtek-5-b2" }),
  });
  assert.equal(mismatch.statusCode, 422);

  const unknownSlot = await app.inject({
    method: "POST",
    url: URL,
    headers: auth(),
    payload: batch({
      slots: [{ slot_id: "labtek-5-b2-a01", occupied: true, confidence: 0.9 }],
    }),
  });
  assert.equal(unknownSlot.statusCode, 422);
  await app.close();
});

test("a valid batch updates the snapshot; resends are idempotent and conflicts are 409", async () => {
  const store = new MemoryStore(NOW);
  const { app } = recordingApp({ store });

  const first = await app.inject({ method: "POST", url: URL, headers: auth(), payload: batch() });
  assert.equal(first.statusCode, 200);
  const ack = first.json() as { duplicate: boolean; incident_id: string | null };
  assert.equal(ack.duplicate, false);
  assert.equal(ack.incident_id, null);

  const lot = await app.inject({ method: "GET", url: "/api/v1/public/lots/labtek-5" });
  const snapshot = lot.json() as { occupied: number; free: number; occupancy_pct: number };
  assert.equal(snapshot.occupied, 9);
  assert.equal(snapshot.free, 9);
  assert.equal(snapshot.occupancy_pct, 50);

  const again = await app.inject({ method: "POST", url: URL, headers: auth(), payload: batch() });
  assert.equal(again.statusCode, 200);
  assert.equal((again.json() as { duplicate: boolean }).duplicate, true);

  const conflict = await app.inject({
    method: "POST",
    url: URL,
    headers: auth(),
    payload: batch({
      slots: [{ slot_id: "labtek-5-b1-a03", occupied: true, confidence: 0.9 }],
    }),
  });
  assert.equal(conflict.statusCode, 409);
  await app.close();
});

test("GET /ingest/cameras/{id}/config returns polygons and thresholds", async () => {
  const { app } = recordingApp();
  const res = await app.inject({
    method: "GET",
    url: "/api/v1/ingest/cameras/cam-labtek-5-b1/config",
    headers: auth(),
  });
  assert.equal(res.statusCode, 200);
  const body = res.json() as {
    camera_id: string;
    block_id: string;
    lot_id: string;
    slots: Array<{ slot_id: string; polygon: number[][] }>;
    thresholds: { stale_after_seconds?: number; slot_overlap_threshold: number };
  };
  assert.equal(body.camera_id, "cam-labtek-5-b1");
  assert.equal(body.block_id, "labtek-5-b1");
  assert.equal(body.lot_id, "labtek-5");
  assert.equal(body.slots.length, 20);
  assert.equal(body.slots[0]?.polygon.length, 4);
  assert.equal(body.thresholds.slot_overlap_threshold, 0.5);
  await app.close();
});

test("SSE stream publishes lot.snapshot.updated after ingest", async () => {
  const { app } = recordingApp();
  const base = await app.listen({ port: 0, host: "127.0.0.1" });
  const controller = new AbortController();
  const response = await fetch(`${base}/api/v1/public/stream`, { signal: controller.signal });
  assert.equal(response.status, 200);
  const reader = response.body!.getReader();
  let text = "";

  async function readUntil(needle: string): Promise<void> {
    const deadline = AbortSignal.timeout(3000);
    while (!text.includes(needle)) {
      const chunk = await Promise.race([
        reader.read(),
        new Promise<never>((_, reject) => {
          deadline.addEventListener("abort", () => reject(new Error("SSE timeout")));
        }),
      ]);
      if (chunk.done) break;
      text += Buffer.from(chunk.value).toString("utf8");
    }
    assert.match(text, new RegExp(needle));
  }

  try {
    await readUntil("connected");
    await app.inject({ method: "POST", url: URL, headers: auth(), payload: batch() });
    await readUntil("lot.snapshot.updated");
    assert.match(text, /"lot_id":"labtek-5"/);
  } finally {
    controller.abort();
    await app.close();
  }
});
