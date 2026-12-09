import { test } from "node:test";
import assert from "node:assert/strict";
import { phaseOf, validateEventCreate, validateEventPatch, type Event } from "./event-rules.ts";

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

test("RB-12: register at least H-3 and keep announcements before the start", () => {
  const late = validateEventCreate(input(2 * DAY), { announceDays: 3, now });
  assert.equal(late?.field, "starts_at");

  const ok = validateEventCreate(input(4 * DAY), { announceDays: 3, now });
  assert.equal(ok, null);
});

test("alternatives cannot also be event areas; end after start", () => {
  const clash = validateEventCreate(
    { ...input(4 * DAY), alternatives: [{ lot_id: "aula-timur" }] },
    { announceDays: 3, now },
  );
  assert.equal(clash?.field, "alternatives");

  const backwards = validateEventCreate(
    { ...input(4 * DAY), ends_at: at(now + 4 * DAY - 1) },
    { announceDays: 3, now },
  );
  assert.equal(backwards?.field, "ends_at");
});

test("patch: moving the end is allowed inside H-3, moving the start is not", () => {
  const current: Event = {
    id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
    ...input(4 * DAY),
    announce_from: at(now + DAY),
    created_by: "k3l",
  };
  assert.equal(
    validateEventPatch(current, { ends_at: at(now + 4 * DAY + 7_200_000) }, { announceDays: 3, now: now + 2 * DAY }),
    null,
  );
  assert.equal(
    validateEventPatch(current, { starts_at: at(now + 2 * DAY) }, { announceDays: 3, now })?.field,
    "starts_at",
  );
});

test("phase: announced from announce_from, active from lead before start until end", () => {
  const e = {
    starts_at: at(now + 3 * 3_600_000),
    ends_at: at(now + 6 * 3_600_000),
    announce_from: at(now - DAY),
  };
  assert.equal(phaseOf(e, now, 120), "announced");
  assert.equal(phaseOf(e, now + 3_600_000, 120), "active");
  assert.equal(phaseOf(e, now + 6 * 3_600_000, 120), "past");
  assert.equal(phaseOf({ ...e, announce_from: at(now + 60_000) }, now, 120), "scheduled");
});
