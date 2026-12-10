// Postgres persistence round trip. Runs only with TEST_DATABASE_URL; it works in a throwaway schema
// (search_path) and drops it afterwards, so it never touches existing tables.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import pg from "pg";
import { openPgStore } from "../src/store/pg.ts";
import { NOW, auth, bearer, recordingApp } from "./helpers.ts";

const BASE = process.env.TEST_DATABASE_URL;

test("Postgres store survives a restart", { skip: !BASE && "set TEST_DATABASE_URL to run" }, async () => {
  const schema = `markisha_test_${randomUUID().slice(0, 8)}`;
  const admin = new pg.Pool({ connectionString: BASE });
  await admin.query(`create schema ${schema}`);
  const url = `${BASE}${BASE!.includes("?") ? "&" : "?"}options=${encodeURIComponent(`-c search_path=${schema}`)}`;
  const count = async (table: string) => Number((await admin.query(`select count(*) from ${schema}.${table}`)).rows[0].count);

  try {
    // First start: schema created and seed written.
    let db = await openPgStore(url, NOW);
    assert.equal(await count("lots"), 4);
    assert.equal(await count("slots"), 110);
    assert.equal(await count("dashboard_users"), 4);

    let { app } = recordingApp({ store: db.store });
    const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { username: "k3l", password: "markisha-demo" } });
    const k3l = bearer(login.json().access_token);

    const lot = { id: "lot-uji", name: "Lot Uji", kind: "faculty_lot", location: { lat: -6.89, lng: 107.61 }, capacity_official: 10, is_active: true };
    assert.equal((await app.inject({ method: "POST", url: "/api/v1/admin/lots", headers: k3l, payload: lot })).statusCode, 201);

    const thresholds = (await app.inject({ method: "GET", url: "/api/v1/admin/config/thresholds", headers: k3l })).json();
    const put = await app.inject({ method: "PUT", url: "/api/v1/admin/config/thresholds", headers: k3l, payload: { ...thresholds, slot_overlap_threshold: 0.6 } });
    assert.equal(put.statusCode, 200);

    const start = new Date(NOW.getTime() + 5 * 86_400_000);
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/admin/events",
      headers: k3l,
      payload: {
        name: "Wisuda Uji",
        starts_at: start.toISOString().replace(/\.\d{3}Z$/, "Z"),
        ends_at: new Date(start.getTime() + 3_600_000).toISOString().replace(/\.\d{3}Z$/, "Z"),
        affected_lot_ids: ["aula-timur"],
        alternatives: [{ label: "Sabuga", note: "Di luar area kajian." }, { lot_id: "labtek-8" }],
      },
    });
    assert.equal(created.statusCode, 201, created.body);
    const eventId = created.json().id;

    const slots = db.store.slotsForBlock("labtek-8-b2").map((s) => ({ slot_id: s.id, occupied: false, confidence: 0.9 }));
    const observation = { observation_id: randomUUID(), camera_id: "cam-labtek-8-b2", observed_at: "2026-12-06T02:14:50Z", slots, unmatched_tracks: [] };
    const ingest = await app.inject({ method: "POST", url: "/api/v1/ingest/cameras/cam-labtek-8-b2/observations", headers: auth(), payload: observation });
    assert.equal(ingest.statusCode, 200, ingest.body);
    const freeBefore = (await app.inject({ method: "GET", url: "/api/v1/public/lots/labtek-8" })).json().free;

    await app.close();
    await db.close();

    // Second start: everything comes back from the database, no reseed.
    db = await openPgStore(url, NOW);
    ({ app } = recordingApp({ store: db.store }));
    const k3l2 = bearer((await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { username: "k3l", password: "markisha-demo" } })).json().access_token);

    assert.equal((await app.inject({ method: "GET", url: "/api/v1/admin/lots/lot-uji", headers: k3l2 })).json().name, "Lot Uji");
    assert.equal((await app.inject({ method: "GET", url: "/api/v1/admin/config/thresholds", headers: k3l2 })).json().slot_overlap_threshold, 0.6);
    const event = (await app.inject({ method: "GET", url: `/api/v1/admin/events/${eventId}`, headers: k3l2 })).json();
    assert.deepEqual(event.affected_lot_ids, ["aula-timur"]);
    assert.deepEqual(event.alternatives, [{ label: "Sabuga", note: "Di luar area kajian." }, { lot_id: "labtek-8" }]);
    assert.equal((await app.inject({ method: "GET", url: "/api/v1/public/lots/labtek-8" })).json().free, freeBefore);
    // N-09 idempotency still holds after the restart.
    const replay = await app.inject({ method: "POST", url: "/api/v1/ingest/cameras/cam-labtek-8-b2/observations", headers: auth(), payload: observation });
    assert.equal(replay.json().duplicate, true);
    assert.equal(await count("lots"), 5);

    // Deletes reach the database too.
    assert.equal((await app.inject({ method: "DELETE", url: `/api/v1/admin/events/${eventId}`, headers: k3l2 })).statusCode, 204);
    assert.equal((await app.inject({ method: "DELETE", url: "/api/v1/admin/lots/lot-uji", headers: k3l2 })).statusCode, 204);
    await app.close();
    await db.close();
    assert.equal(await count("lots"), 4);
    assert.equal(await count("events"), 0);
    assert.equal(await count("event_alternatives"), 0);
  } finally {
    await admin.query(`drop schema ${schema} cascade`);
    await admin.end();
  }
});
