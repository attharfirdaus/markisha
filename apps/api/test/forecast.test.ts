import { test } from "node:test";
import assert from "node:assert/strict";
import { seasonalForecast } from "../src/domain/forecast.ts";
import { MemoryStore } from "../src/store/memory.ts";
import { NOW, recordingApp } from "./helpers.ts";

const DAY_MS = 86_400_000;

test("seasonal forecast returns 24 bounded hourly points from history", () => {
  const monday = new Date("2026-12-07T02:15:00Z"); // 09.15 WIB, Monday
  const store = new MemoryStore(monday);
  const total = store.configuredSlotCount("labtek-8");
  const forecast = seasonalForecast({
    samples: store.samplesForLot("labtek-8", monday.getTime() - 28 * DAY_MS, monday.getTime() + 1),
    date: "2026-12-07",
    nowMs: monday.getTime(),
    reviewPeriodDays: 28,
    totalSlots: total,
    currentFree: 10,
  });

  assert.equal(forecast.method, "seasonal_baseline");
  assert.equal(forecast.points.length, 24);
  assert.equal(forecast.points[0]?.at, "2026-12-06T17:00:00Z");
  assert.equal(forecast.points[23]?.at, "2026-12-07T16:00:00Z");

  for (const point of forecast.points) {
    assert.ok(point.sampleCount > 0);
    assert.ok(point.predictedFree >= 0 && point.predictedFree <= total);
    assert.ok(point.freeLow <= point.predictedFree);
    assert.ok(point.predictedFree <= point.freeHigh);
    assert.ok(point.predictedOccupancyPct >= 0 && point.predictedOccupancyPct <= 100);
  }

  // The weekday curve fills in the morning and empties at night.
  assert.ok(forecast.points[9]!.predictedFree < forecast.points[3]!.predictedFree);
});

test("GET /public/lots/{id}/forecast returns the seasonal series", async () => {
  const { app } = recordingApp({ store: new MemoryStore(NOW) });
  const res = await app.inject({
    method: "GET",
    url: "/api/v1/public/lots/labtek-8/forecast?date=2026-12-06",
  });
  assert.equal(res.statusCode, 200);
  const body = res.json() as {
    lot_id: string;
    date: string;
    method: string;
    points: Array<{
      at: string;
      predicted_free: number;
      predicted_occupied: number;
      predicted_occupancy_pct: number;
      free_low: number;
      free_high: number;
      sample_count: number;
    }>;
  };
  assert.equal(body.lot_id, "labtek-8");
  assert.equal(body.date, "2026-12-06");
  assert.equal(body.method, "seasonal_baseline");
  assert.equal(body.points.length, 24);
  for (const point of body.points) {
    assert.match(point.at, /Z$/);
    assert.ok(point.sample_count > 0);
    assert.ok(point.free_low <= point.predicted_free);
    assert.ok(point.predicted_free <= point.free_high);
  }
  await app.close();
});

test("forecast falls back to the current count without history", async () => {
  const store = new MemoryStore(NOW, { seedHistory: false });
  store.occupancySamples.clear();
  const { app } = recordingApp({ store });
  const res = await app.inject({
    method: "GET",
    url: "/api/v1/public/lots/labtek-8/forecast?date=2026-12-06",
  });
  assert.equal(res.statusCode, 200);
  const body = res.json() as {
    method: string;
    points: Array<{ predicted_free: number; sample_count: number; free_low: number; free_high: number }>;
  };
  assert.equal(body.method, "current");
  assert.equal(body.points.length, 24);
  assert.ok(body.points.every((point) => point.sample_count === 0));
  assert.ok(body.points.every((point) => point.free_low === point.predicted_free && point.free_high === point.predicted_free));
  await app.close();
});

test("forecast validates the date and the lot", async () => {
  const { app } = recordingApp({ store: new MemoryStore(NOW) });
  for (const url of [
    "/api/v1/public/lots/labtek-8/forecast?date=2026-02-30",
    "/api/v1/public/lots/labtek-8/forecast?date=2026-12-20",
    "/api/v1/public/lots/labtek-8/forecast?date=not-a-date",
  ]) {
    const res = await app.inject({ method: "GET", url });
    assert.equal(res.statusCode, 400, url);
    assert.match(res.headers["content-type"] ?? "", /application\/problem\+json/);
  }

  const missing = await app.inject({
    method: "GET",
    url: "/api/v1/public/lots/labtek-99/forecast?date=2026-12-06",
  });
  assert.equal(missing.statusCode, 404);
  await app.close();
});
