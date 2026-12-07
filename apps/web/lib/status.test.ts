import { test } from "node:test";
import assert from "node:assert/strict";
import { STALE_AFTER_MS, connectionState, freshView } from "./status.ts";
import type { LotSnapshot } from "./public-data.ts";

const now = Date.parse("2026-12-06T02:15:00Z");
const lot = (updatedAgoMs: number): LotSnapshot => ({
  lot_id: "labtek-5",
  name: "Labtek V",
  kind: "faculty_lot",
  total_slots: 20,
  occupied: 14,
  free: 6,
  occupancy_pct: 70,
  status: "yellow",
  updated_at: new Date(now - updatedAgoMs).toISOString(),
  is_stale: false,
  is_partial: false,
  blocks: [],
});

test("RB-07: an open screen stops showing numbers once data is older than stale_after_seconds", () => {
  assert.equal(freshView(lot(STALE_AFTER_MS - 1000), now).free, 6);
  const stale = freshView(lot(STALE_AFTER_MS + 1000), now);
  assert.equal(stale.status, "unavailable");
  assert.equal(stale.free, null);
  assert.equal(stale.occupancy_pct, null);
  // Before hydration (now unknown) the server's verdict stands.
  assert.equal(freshView(lot(STALE_AFTER_MS * 10), null).status, "yellow");
});

test("G3: connection banner state", () => {
  const generated = new Date(now - 30_000).toISOString();
  assert.equal(connectionState(generated, now, true), "live");
  assert.equal(connectionState(generated, now, false), "offline");
  assert.equal(connectionState(new Date(now - STALE_AFTER_MS - 1000).toISOString(), now, true), "lost");
  assert.equal(connectionState(new Date(0).toISOString(), null, true), "live");
});
