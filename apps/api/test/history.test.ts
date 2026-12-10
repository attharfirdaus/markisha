import { test } from "node:test";
import assert from "node:assert/strict";
import { syntheticOccupancyPct } from "../src/domain/history.ts";

test("synthetic history follows the Jakarta weekday curve", () => {
  const morning = Date.UTC(2026, 11, 9, 2, 0, 0); // 09.00 WIB, Wednesday
  const night = Date.UTC(2026, 11, 9, 20, 0, 0); // 03.00 WIB, Thursday
  assert.ok(syntheticOccupancyPct("labtek-8", "faculty_lot", morning) > 60);
  assert.ok(syntheticOccupancyPct("labtek-8", "faculty_lot", night) < 20);
  assert.ok(syntheticOccupancyPct("aula-timur", "event_pocket", morning) < 40);
});
