import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { MemoryStore } from "../src/store/memory.ts";
import { toWire } from "../src/domain/time.ts";
import { auth, bearer, NOW, recordingApp, tokenFrom } from "./helpers.ts";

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

function eventPayload() {
  return {
    name: "Wisuda Desember",
    starts_at: "2026-12-12T01:00:00Z",
    ends_at: "2026-12-12T07:00:00Z",
    affected_lot_ids: ["aula-timur"],
    alternatives: [{ lot_id: "labtek-8" }],
  };
}

function observation(store: MemoryStore, blockId: string, occupied: number, now: Date) {
  const slots = store.slotsForBlock(blockId);
  return {
    observation_id: randomUUID(),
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

test("prediction uses the historical baseline and validates eta", async () => {
  const store = new MemoryStore(NOW, { seedHistory: false });
  const { app } = recordingApp({ store });
  const snapshot = store.snapshotForLot("aula-timur", NOW, 120);
  assert.ok(snapshot);

  store.recordOccupancy(
    { ...snapshot, occupied: 20, total_slots: 20, occupancy_pct: 100, status: "red" },
    "2026-11-29T02:20:00Z",
  );

  const res = await app.inject({
    method: "GET",
    url: "/api/v1/public/lots/aula-timur/prediction?eta_minutes=10",
  });
  assert.equal(res.statusCode, 200);
  const body = res.json() as {
    lot_id: string;
    eta_minutes: number;
    predicted_free: number;
    method: string;
    generated_at: string;
  };
  assert.equal(body.lot_id, "aula-timur");
  assert.equal(body.eta_minutes, 10);
  assert.equal(body.predicted_free, 5);
  assert.equal(body.method, "baseline");
  assert.match(body.generated_at, /Z$/);

  const low = await app.inject({
    method: "GET",
    url: "/api/v1/public/lots/aula-timur/prediction?eta_minutes=4",
  });
  assert.equal(low.statusCode, 400);

  const high = await app.inject({
    method: "GET",
    url: "/api/v1/public/lots/aula-timur/prediction?eta_minutes=16",
  });
  assert.equal(high.statusCode, 400);

  const unknown = await app.inject({
    method: "GET",
    url: "/api/v1/public/lots/labtek-404/prediction?eta_minutes=10",
  });
  assert.equal(unknown.statusCode, 404);
  await app.close();
});

test("seeded synthetic history gives the baseline predictor a real series", async () => {
  const store = new MemoryStore(NOW);
  assert.ok(store.occupancySamples.size >= 4 * 28 * 24);
  const { app } = recordingApp({ store });

  const res = await app.inject({
    method: "GET",
    url: "/api/v1/public/lots/labtek-8/prediction?eta_minutes=10",
  });
  assert.equal(res.statusCode, 200);
  const body = res.json() as { lot_id: string; predicted_free: number; method: string };
  assert.equal(body.lot_id, "labtek-8");
  assert.equal(body.method, "baseline");
  assert.ok(Number.isInteger(body.predicted_free));
  assert.ok(body.predicted_free >= 0 && body.predicted_free <= 31);
  await app.close();
});

test("event and periodic reports use occupancy history, warnings and response times", async () => {
  const store = new MemoryStore(NOW);
  let now = new Date(NOW);
  const { app, telegram } = recordingApp({ store, now: () => now });
  let token = await login(app);

  const created = await app.inject({
    method: "POST",
    url: "/api/v1/admin/events",
    headers: bearer(token),
    payload: eventPayload(),
  });
  assert.equal(created.statusCode, 201);
  const eventId = (created.json() as { id: string }).id;

  now = new Date("2026-12-12T00:20:00Z");
  makeFresh(store, now);
  token = await login(app);
  const threshold = await app.inject({
    method: "POST",
    url: "/api/v1/ingest/cameras/cam-aula-timur-b1/observations",
    headers: auth(),
    payload: observation(store, "aula-timur-b1", 19, now),
  });
  assert.equal(threshold.statusCode, 200);
  assert.equal(telegram.sent.length, 2);

  const gateMessage = telegram.sent.find((message) => message.chat_id === "-100200300401");
  assert.ok(gateMessage);
  now = new Date("2026-12-12T00:21:00Z");
  const ack = await app.inject({
    method: "POST",
    url: `/api/v1/officer/notifications/${gateMessage.notification_id}/acknowledge?token=${tokenFrom(
      gateMessage.action_links.acknowledge,
    )}`,
  });
  assert.equal(ack.statusCode, 200);

  now = new Date("2026-12-12T00:25:00Z");
  makeFresh(store, now);
  const alternative = await app.inject({
    method: "POST",
    url: "/api/v1/ingest/cameras/cam-labtek-8-b2/observations",
    headers: auth(),
    payload: observation(store, "labtek-8-b2", 8, now),
  });
  assert.equal(alternative.statusCode, 200);

  now = new Date("2026-12-12T00:30:00Z");
  const full = await app.inject({
    method: "POST",
    url: "/api/v1/ingest/cameras/cam-aula-timur-b1/observations",
    headers: auth(),
    payload: observation(store, "aula-timur-b1", 20, now),
  });
  assert.equal(full.statusCode, 200);

  store.createIncident({
    type: "outside_marking",
    lotId: "aula-timur",
    blockId: "aula-timur-b1",
    startedAt: "2026-12-12T00:40:00Z",
    confirmedAt: "2026-12-12T00:43:00Z",
  });

  now = new Date("2026-12-12T08:00:00Z");
  const reportRes = await app.inject({
    method: "GET",
    url: `/api/v1/admin/reports/events/${eventId}`,
    headers: bearer(token),
  });
  assert.equal(reportRes.statusCode, 200);
  const report = reportRes.json() as {
    event_id: string;
    pockets: Array<{ lot_id: string; threshold_reached_at: string | null; full_at: string | null }>;
    alternatives: Array<{
      lot_id: string;
      avg_occupancy_pct: number | null;
      max_occupancy_pct: number | null;
    }>;
    early_warnings: { count: number; median_ack_seconds: number | null };
    vehicles_entered_after_full: number | null;
  };
  assert.equal(report.event_id, eventId);
  assert.equal(report.pockets[0]?.lot_id, "aula-timur");
  assert.equal(report.pockets[0]?.threshold_reached_at, "2026-12-12T00:20:00Z");
  assert.equal(report.pockets[0]?.full_at, "2026-12-12T00:30:00Z");
  assert.equal(report.alternatives[0]?.lot_id, "labtek-8");
  assert.equal(report.alternatives[0]?.avg_occupancy_pct, 71);
  assert.equal(report.alternatives[0]?.max_occupancy_pct, 71);
  assert.equal(report.early_warnings.count, 1);
  assert.equal(report.early_warnings.median_ack_seconds, 60);
  assert.equal(report.vehicles_entered_after_full, null);

  const periodicRes = await app.inject({
    method: "GET",
    url: "/api/v1/admin/reports/periodic?from=2026-12-11T23:00:00Z&to=2026-12-12T08:00:00Z",
    headers: bearer(token),
  });
  assert.equal(periodicRes.statusCode, 200);
  const periodic = periodicRes.json() as {
    lots: Array<{
      lot_id: string;
      avg_occupancy_pct: number | null;
      peak_hour: number | null;
      violation_count: number;
    }>;
    mean_stddev_occupancy_pct: number | null;
    response_times: {
      incident_count: number;
      k1_median_ack_seconds: number | null;
      k5_median_resolve_seconds: number | null;
      k10_median_gate_ack_seconds: number | null;
    };
  };
  const aula = periodic.lots.find((lot) => lot.lot_id === "aula-timur");
  assert.ok(aula);
  assert.equal(aula.avg_occupancy_pct, 97.5);
  assert.equal(aula.peak_hour, 7);
  assert.equal(aula.violation_count, 1);
  assert.ok(periodic.mean_stddev_occupancy_pct !== null);
  assert.equal(periodic.response_times.incident_count, 3);
  assert.equal(periodic.response_times.k10_median_gate_ack_seconds, 60);

  const seriesRes = await app.inject({
    method: "GET",
    url: "/api/v1/admin/analytics/occupancy?lot_id=aula-timur&from=2026-12-11T23:00:00Z&to=2026-12-12T08:00:00Z&granularity=hour",
    headers: bearer(token),
  });
  assert.equal(seriesRes.statusCode, 200);
  const series = seriesRes.json() as {
    series: Array<{
      lot_id: string;
      points: Array<{
        bucket_start: string;
        avg_occupancy_pct: number | null;
        max_occupancy_pct: number | null;
        violation_count: number;
      }>;
    }>;
  };
  const point = series.series[0]?.points.find(
    (candidate) => candidate.bucket_start === "2026-12-12T00:00:00Z",
  );
  assert.ok(point);
  assert.equal(point.avg_occupancy_pct, 97.5);
  assert.equal(point.max_occupancy_pct, 100);
  assert.equal(point.violation_count, 1);

  const dayRes = await app.inject({
    method: "GET",
    url: "/api/v1/admin/analytics/occupancy?lot_id=aula-timur&from=2026-12-11T23:00:00Z&to=2026-12-12T08:00:00Z&granularity=day",
    headers: bearer(token),
  });
  assert.equal(dayRes.statusCode, 200);
  const day = dayRes.json() as {
    series: Array<{ points: Array<{ bucket_start: string }> }>;
  };
  // Daily buckets follow WIB midnight, not UTC midnight.
  assert.equal(day.series[0]?.points[0]?.bucket_start, "2026-12-11T17:00:00Z");

  const responseRes = await app.inject({
    method: "GET",
    url: "/api/v1/admin/analytics/response-times?from=2026-12-11T23:00:00Z&to=2026-12-12T08:00:00Z",
    headers: bearer(token),
  });
  assert.equal(responseRes.statusCode, 200);
  const responseReport = responseRes.json() as {
    overall: {
      incident_count: number;
      k1_median_ack_seconds: number | null;
      k5_median_resolve_seconds: number | null;
      k10_median_gate_ack_seconds: number | null;
    };
    by_lot: Array<{ lot_id: string; stats: { incident_count: number } }>;
  };
  assert.equal(responseReport.overall.incident_count, 3);
  assert.equal(responseReport.overall.k10_median_gate_ack_seconds, 60);
  assert.equal(responseReport.by_lot.find((entry) => entry.lot_id === "aula-timur")?.stats.incident_count, 3);

  const imbalanceRes = await app.inject({
    method: "GET",
    url: "/api/v1/admin/analytics/imbalance?from=2026-12-11T23:00:00Z&to=2026-12-12T08:00:00Z",
    headers: bearer(token),
  });
  assert.equal(imbalanceRes.statusCode, 200);
  const imbalance = imbalanceRes.json() as {
    interval_minutes: number;
    points: Array<{ bucket_start: string; stddev_occupancy_pct: number | null; lot_count: number }>;
    mean_stddev_occupancy_pct: number | null;
  };
  assert.equal(imbalance.interval_minutes, 60);
  assert.ok(imbalance.points.length > 0);
  assert.ok(imbalance.mean_stddev_occupancy_pct !== null);
  await app.close();
});
