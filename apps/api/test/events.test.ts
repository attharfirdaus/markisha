import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { MemoryStore } from "../src/store/memory.ts";
import { toWire } from "../src/domain/time.ts";
import { auth, bearer, NOW, recordingApp } from "./helpers.ts";

type App = ReturnType<typeof recordingApp>["app"];

async function login(app: App, username = "k3l"): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username, password: "markisha-demo" },
  });
  assert.equal(res.statusCode, 200);
  return (res.json() as { access_token: string }).access_token;
}

function eventPayload(overrides: Record<string, unknown> = {}) {
  return {
    name: "Wisuda Desember",
    starts_at: "2026-12-12T01:00:00Z",
    ends_at: "2026-12-12T07:00:00Z",
    affected_lot_ids: ["aula-timur"],
    alternatives: [
      { lot_id: "labtek-8" },
      { lot_id: "labtek-5" },
      { label: "Sabuga", note: "Di luar area kajian; jalan kaki 10 menit." },
    ],
    ...overrides,
  };
}

function observation(
  store: MemoryStore,
  blockId: string,
  occupied: number,
  now: Date,
  observationId = randomUUID(),
) {
  const slots = store.slotsForBlock(blockId);
  return {
    observation_id: observationId,
    camera_id: `cam-${blockId}`,
    observed_at: toWire(now),
    slots: slots.map((slot, index) => ({
      slot_id: slot.id,
      occupied: index < occupied,
      confidence: 0.95,
    })),
    unmatched_tracks: [],
  };
}

function makeFresh(store: MemoryStore, now: Date): void {
  for (const camera of store.cameras.values()) camera.lastSeenAt = toWire(now);
  for (const shift of store.shifts) {
    shift.startsAt = toWire(new Date(now.getTime() - 60 * 60 * 1000));
    shift.endsAt = toWire(new Date(now.getTime() + 8 * 60 * 60 * 1000));
  }
}

test("event registration enforces auth, H-3, lot references and the public shape", async () => {
  const { app } = recordingApp();
  const missing = await app.inject({
    method: "POST",
    url: "/api/v1/admin/events",
    payload: eventPayload(),
  });
  assert.equal(missing.statusCode, 401);

  const satpam = await login(app, "satpam");
  const forbidden = await app.inject({
    method: "POST",
    url: "/api/v1/admin/events",
    headers: bearer(satpam),
    payload: eventPayload(),
  });
  assert.equal(forbidden.statusCode, 403);

  const token = await login(app);
  const tooSoon = await app.inject({
    method: "POST",
    url: "/api/v1/admin/events",
    headers: bearer(token),
    payload: eventPayload({ starts_at: "2026-12-07T01:00:00Z", ends_at: "2026-12-07T07:00:00Z" }),
  });
  assert.equal(tooSoon.statusCode, 422);

  const unknownLot = await app.inject({
    method: "POST",
    url: "/api/v1/admin/events",
    headers: bearer(token),
    payload: eventPayload({ affected_lot_ids: ["labtek-404"] }),
  });
  assert.equal(unknownLot.statusCode, 422);

  const created = await app.inject({
    method: "POST",
    url: "/api/v1/admin/events",
    headers: bearer(token),
    payload: eventPayload({ announce_from: "2026-12-06T00:00:00Z" }),
  });
  assert.equal(created.statusCode, 201);
  const event = created.json() as {
    id: string;
    name: string;
    announce_from: string;
    created_by: string;
  };
  assert.equal(event.name, "Wisuda Desember");
  assert.equal(event.announce_from, "2026-12-06T00:00:00Z");
  assert.ok(event.created_by);

  const publicList = await app.inject({
    method: "GET",
    url: "/api/v1/public/events?from=2026-12-01T00:00:00Z&to=2027-01-01T00:00:00Z",
  });
  assert.equal(publicList.statusCode, 200);
  const publicBody = publicList.json() as {
    data: Array<Record<string, unknown>>;
    page: { limit: number };
  };
  assert.equal(publicBody.data.length, 1);
  assert.equal("created_by" in publicBody.data[0]!, false);

  const patched = await app.inject({
    method: "PATCH",
    url: `/api/v1/admin/events/${event.id}`,
    headers: bearer(token),
    payload: { name: "Wisuda Desember (revisi)" },
  });
  assert.equal(patched.statusCode, 200);
  assert.equal((patched.json() as { name: string }).name, "Wisuda Desember (revisi)");

  const removed = await app.inject({
    method: "DELETE",
    url: `/api/v1/admin/events/${event.id}`,
    headers: bearer(token),
  });
  assert.equal(removed.statusCode, 204);
  const gone = await app.inject({
    method: "GET",
    url: `/api/v1/admin/events/${event.id}`,
    headers: bearer(token),
  });
  assert.equal(gone.statusCode, 404);
  await app.close();
});

test("event mode announces, activates and sorts internal alternatives by free slots", async () => {
  const store = new MemoryStore(NOW);
  let now = new Date(NOW);
  const { app } = recordingApp({ store, now: () => now });
  const token = await login(app);

  const created = await app.inject({
    method: "POST",
    url: "/api/v1/admin/events",
    headers: bearer(token),
    payload: eventPayload(),
  });
  assert.equal(created.statusCode, 201);

  const adminList = await app.inject({
    method: "GET",
    url: "/api/v1/admin/events",
    headers: bearer(token),
  });
  assert.equal(
    (adminList.json() as { data: Array<{ announce_from: string }> }).data[0]?.announce_from,
    "2026-12-09T01:00:00Z",
  );

  now = new Date("2026-12-10T00:00:00Z");
  makeFresh(store, now);
  const announced = await app.inject({ method: "GET", url: "/api/v1/public/event-mode" });
  assert.equal(announced.statusCode, 200);
  const announcedBody = announced.json() as {
    events: Array<{
      phase: string;
      alternatives: Array<{ lot_id?: string; label?: string; free?: number | null }>;
    }>;
  };
  assert.equal(announcedBody.events[0]?.phase, "announced");
  const alternatives = announcedBody.events[0]!.alternatives;
  assert.equal(alternatives[0]?.lot_id, "labtek-5");
  assert.equal(alternatives[1]?.lot_id, "labtek-8");
  assert.ok((alternatives[0]?.free ?? 0) >= (alternatives[1]?.free ?? 0));
  assert.equal(alternatives[2]?.label, "Sabuga");

  now = new Date("2026-12-12T00:00:00Z");
  makeFresh(store, now);
  const active = await app.inject({ method: "GET", url: "/api/v1/public/event-mode" });
  assert.equal((active.json() as { events: Array<{ phase: string }> }).events[0]?.phase, "active");

  now = new Date("2026-12-12T08:00:00Z");
  const finished = await app.inject({ method: "GET", url: "/api/v1/public/event-mode" });
  assert.deepEqual((finished.json() as { events: unknown[] }).events, []);
  await app.close();
});

test("an active event pocket at 90% warns area and gate once per cooldown", async () => {
  const store = new MemoryStore(NOW);
  let now = new Date(NOW);
  const { app, telegram } = recordingApp({ store, now: () => now });
  const token = await login(app);

  const created = await app.inject({
    method: "POST",
    url: "/api/v1/admin/events",
    headers: bearer(token),
    payload: eventPayload(),
  });
  assert.equal(created.statusCode, 201);
  const eventId = (created.json() as { id: string }).id;

  now = new Date("2026-12-12T00:10:00Z");
  makeFresh(store, now);
  const first = await app.inject({
    method: "POST",
    url: "/api/v1/ingest/cameras/cam-aula-timur-b1/observations",
    headers: auth(),
    payload: observation(store, "aula-timur-b1", 19, now),
  });
  assert.equal(first.statusCode, 200);
  assert.equal(telegram.sent.length, 2);
  assert.deepEqual(
    telegram.sent.map((message) => message.kind),
    ["event_early_warning", "event_early_warning"],
  );
  assert.deepEqual(
    new Set(telegram.sent.map((message) => message.chat_id)),
    new Set(["-100200300400", "-100200300401"]),
  );
  assert.match(telegram.sent[0]?.text ?? "", /Wisuda Desember/);
  assert.match(telegram.sent[0]?.text ?? "", /95%/);

  const incident = [...store.incidents.values()].find(
    (candidate) => candidate.type === "event_early_warning",
  );
  assert.ok(incident);
  assert.equal(incident.eventId, eventId);

  now = new Date("2026-12-12T00:11:00Z");
  const second = await app.inject({
    method: "POST",
    url: "/api/v1/ingest/cameras/cam-aula-timur-b1/observations",
    headers: auth(),
    payload: observation(store, "aula-timur-b1", 19, now),
  });
  assert.equal(second.statusCode, 200);
  assert.equal(telegram.sent.length, 2);

  now = new Date("2026-12-12T00:27:00Z");
  const third = await app.inject({
    method: "POST",
    url: "/api/v1/ingest/cameras/cam-aula-timur-b1/observations",
    headers: auth(),
    payload: observation(store, "aula-timur-b1", 19, now),
  });
  assert.equal(third.statusCode, 200);
  assert.equal(telegram.sent.length, 4);
  await app.close();
});

test("a lot referenced by an event cannot be deleted", async () => {
  const { app } = recordingApp();
  const token = await login(app);

  const createdLot = await app.inject({
    method: "POST",
    url: "/api/v1/admin/lots",
    headers: bearer(token),
    payload: {
      id: "labtek-9",
      name: "Labtek IX",
      kind: "faculty_lot",
      location: { lat: -6.89, lng: 107.61 },
      capacity_official: 10,
      is_active: true,
    },
  });
  assert.equal(createdLot.statusCode, 201);

  const createdEvent = await app.inject({
    method: "POST",
    url: "/api/v1/admin/events",
    headers: bearer(token),
    payload: eventPayload({ affected_lot_ids: ["labtek-9"], alternatives: [] }),
  });
  assert.equal(createdEvent.statusCode, 201);

  const removed = await app.inject({
    method: "DELETE",
    url: "/api/v1/admin/lots/labtek-9",
    headers: bearer(token),
  });
  assert.equal(removed.statusCode, 409);
  await app.close();
});
