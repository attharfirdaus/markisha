import { test } from "node:test";
import assert from "node:assert/strict";
import { createEvent, deleteEvent, patchEvent, phaseOf } from "./events.ts";

const now = Date.parse("2026-12-09T03:00:00Z");
const DAY = 86_400_000;
const at = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const input = (startIn: number) => ({
  name: "Uji",
  starts_at: at(now + startIn),
  ends_at: at(now + startIn + 3_600_000),
  affected_lot_ids: ["aula-timur"],
  alternatives: [{ lot_id: "labtek-8" }],
});

test("RB-12: register at least H-3, announce defaults to start minus 3 days", () => {
  const late = createEvent(input(2 * DAY), { createdBy: "k3l", announceDays: 3, now });
  assert.equal(late.ok, false);
  assert.equal(!late.ok && "field" in late && late.field, "starts_at");

  const ok = createEvent(input(4 * DAY), { createdBy: "k3l", announceDays: 3, now });
  assert.ok(ok.ok);
  assert.equal(Date.parse(ok.data.announce_from), now + DAY);

  // Moving the end later is fine even inside H-3; moving the start into H-3 is not.
  assert.ok(patchEvent(ok.data.id, { ends_at: at(now + 4 * DAY + 7_200_000) }, { announceDays: 3, now: now + 2 * DAY }).ok);
  assert.equal(patchEvent(ok.data.id, { starts_at: at(now + 2 * DAY) }, { announceDays: 3, now }).ok, false);
  assert.ok(deleteEvent(ok.data.id).ok);
});

test("alternatives cannot also be event areas; end after start", () => {
  const clash = createEvent({ ...input(4 * DAY), alternatives: [{ lot_id: "aula-timur" }] }, { createdBy: "k3l", announceDays: 3, now });
  assert.equal(!clash.ok && "field" in clash && clash.field, "alternatives");
  const backwards = createEvent({ ...input(4 * DAY), ends_at: at(now + 4 * DAY - 1) }, { createdBy: "k3l", announceDays: 3, now });
  assert.equal(!backwards.ok && "field" in backwards && backwards.field, "ends_at");
});

test("phase: announced from announce_from, active from lead before start until end", () => {
  const e = { starts_at: at(now + 3 * 3_600_000), ends_at: at(now + 6 * 3_600_000), announce_from: at(now - DAY) };
  assert.equal(phaseOf(e, now, 120), "announced");
  assert.equal(phaseOf(e, now + 3_600_000, 120), "active");
  assert.equal(phaseOf(e, now + 6 * 3_600_000, 120), "past");
  assert.equal(phaseOf({ ...e, announce_from: at(now + 60_000) }, now, 120), "scheduled");
});
