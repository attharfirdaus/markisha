import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStore } from "../src/store/memory.ts";
import { occupancyPct, statusForPct } from "../src/domain/status.ts";
import { NOW } from "./helpers.ts";

test("RB-05 status boundaries", () => {
  assert.equal(statusForPct(0), "dark_green");
  assert.equal(statusForPct(24.9), "dark_green");
  assert.equal(statusForPct(25), "light_green");
  assert.equal(statusForPct(49.9), "light_green");
  assert.equal(statusForPct(50), "yellow");
  assert.equal(statusForPct(74.9), "yellow");
  assert.equal(statusForPct(75), "orange");
  assert.equal(statusForPct(99.9), "orange");
  assert.equal(statusForPct(100), "red");
});

test("occupancy is rounded to one decimal", () => {
  assert.equal(occupancyPct(10, 18), 55.6);
  assert.equal(occupancyPct(30, 31), 96.8);
  assert.equal(occupancyPct(0, 0), 0);
});

test("a partly stale lot counts only fresh blocks and marks is_partial", () => {
  const store = new MemoryStore(NOW);
  const snapshot = store.snapshotForLot("labtek-5", NOW, 120);
  assert.ok(snapshot);
  assert.equal(snapshot.total_slots, 18); // b1 only; two reserved slots are excluded (OQ-2)
  assert.equal(snapshot.occupied, 10);
  assert.equal(snapshot.free, 8);
  assert.equal(snapshot.occupancy_pct, 55.6);
  assert.equal(snapshot.status, "yellow");
  assert.equal(snapshot.is_partial, true);
  assert.equal(snapshot.is_stale, false);
  assert.equal(snapshot.blocks.length, 2);
  assert.equal(snapshot.blocks[1]?.is_stale, true);
  assert.equal(snapshot.blocks[1]?.occupied, null);
});

test("a fully stale lot is unavailable with null counts", () => {
  const store = new MemoryStore(NOW);
  const later = new Date(NOW.getTime() + 121_000);
  const snapshot = store.snapshotForLot("labtek-5", later, 120);
  assert.ok(snapshot);
  assert.equal(snapshot.status, "unavailable");
  assert.equal(snapshot.is_stale, true);
  assert.equal(snapshot.is_partial, false);
  assert.equal(snapshot.total_slots, 36); // configured non-reserved, but unreadable
  assert.equal(snapshot.occupied, null);
  assert.equal(snapshot.free, null);
  assert.equal(snapshot.occupancy_pct, null);
});

test("freshness uses strictly greater than stale_after_seconds", () => {
  const store = new MemoryStore(NOW);
  const atBoundary = new Date(NOW.getTime() + 60_000); // last seen was NOW - 60s
  const pastBoundary = new Date(NOW.getTime() + 60_001);
  assert.equal(store.snapshotForLot("labtek-5", atBoundary, 120)?.is_partial, true);
  assert.notEqual(store.snapshotForLot("labtek-5", atBoundary, 120)?.status, "unavailable");
  assert.equal(store.snapshotForLot("labtek-5", pastBoundary, 120)?.status, "unavailable");
});
