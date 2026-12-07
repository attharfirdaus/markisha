import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_THRESHOLDS } from "../src/domain/thresholds.ts";
import { MemoryStore } from "../src/store/memory.ts";
import { bearer, NOW, recordingApp } from "./helpers.ts";

type App = ReturnType<typeof recordingApp>["app"];

async function login(app: App, username = "k3l", password = "markisha-demo"): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username, password },
  });
  assert.equal(res.statusCode, 200);
  return (res.json() as { access_token: string }).access_token;
}

const newLot = {
  id: "labtek-9",
  name: "Labtek IX",
  kind: "faculty_lot",
  location: { lat: -6.89, lng: 107.61 },
  capacity_official: 10,
  is_active: true,
};

test("demo accounts can be disabled for non-demo environments", () => {
  const store = new MemoryStore(NOW, { demoUsers: false });
  assert.equal(store.dashboardUsers.size, 0);
  assert.equal(store.authenticate("k3l", "markisha-demo"), undefined);
});

test("login returns a JWT for a known account and rejects bad credentials", async () => {
  const { app } = recordingApp();
  const ok = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username: "k3l", password: "markisha-demo" },
  });
  assert.equal(ok.statusCode, 200);
  const body = ok.json() as {
    access_token: string;
    token_type: string;
    expires_at: string;
    roles: string[];
  };
  assert.equal(body.token_type, "Bearer");
  assert.deepEqual(body.roles, ["upt_k3l"]);
  assert.equal(body.access_token.split(".").length, 3);
  assert.match(body.expires_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

  const wrong = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username: "k3l", password: "wrong" },
  });
  assert.equal(wrong.statusCode, 401);

  const unknown = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username: "nobody", password: "markisha-demo" },
  });
  assert.equal(unknown.statusCode, 401);

  const invalid = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username: "k3l" },
  });
  assert.equal(invalid.statusCode, 400);
  await app.close();
});

test("admin routes require a bearer token and the upt_k3l role", async () => {
  const { app } = recordingApp();
  const missing = await app.inject({ method: "GET", url: "/api/v1/admin/lots" });
  assert.equal(missing.statusCode, 401);
  assert.match(missing.headers["content-type"] ?? "", /problem\+json/);

  const garbage = await app.inject({
    method: "GET",
    url: "/api/v1/admin/lots",
    headers: bearer("not-a-jwt"),
  });
  assert.equal(garbage.statusCode, 401);

  const satpam = await login(app, "satpam");
  const forbidden = await app.inject({
    method: "GET",
    url: "/api/v1/admin/lots",
    headers: bearer(satpam),
  });
  assert.equal(forbidden.statusCode, 403);

  const k3l = await login(app);
  const ok = await app.inject({
    method: "GET",
    url: "/api/v1/admin/lots",
    headers: bearer(k3l),
  });
  assert.equal(ok.statusCode, 200);
  assert.equal((ok.json() as { data: unknown[] }).data.length, 4);
  await app.close();
});

test("lot CRUD validates, stores in the shared store and returns problem codes", async () => {
  const { app } = recordingApp();
  const token = await login(app);
  const headers = bearer(token);

  const created = await app.inject({
    method: "POST",
    url: "/api/v1/admin/lots",
    headers,
    payload: newLot,
  });
  assert.equal(created.statusCode, 201);
  assert.equal((created.json() as { id: string }).id, "labtek-9");

  const duplicate = await app.inject({
    method: "POST",
    url: "/api/v1/admin/lots",
    headers,
    payload: newLot,
  });
  assert.equal(duplicate.statusCode, 409);

  const patched = await app.inject({
    method: "PATCH",
    url: "/api/v1/admin/lots/labtek-9",
    headers,
    payload: { capacity_official: 55 },
  });
  assert.equal(patched.statusCode, 200);
  assert.equal((patched.json() as { capacity_official: number }).capacity_official, 55);

  const publicLots = await app.inject({ method: "GET", url: "/api/v1/public/lots" });
  const publicBody = publicLots.json() as { data: Array<{ lot_id: string }> };
  assert.ok(publicBody.data.some((lot) => lot.lot_id === "labtek-9"));

  const conflict = await app.inject({
    method: "DELETE",
    url: "/api/v1/admin/lots/labtek-5",
    headers,
  });
  assert.equal(conflict.statusCode, 409);

  const removed = await app.inject({
    method: "DELETE",
    url: "/api/v1/admin/lots/labtek-9",
    headers,
  });
  assert.equal(removed.statusCode, 204);

  const gone = await app.inject({
    method: "GET",
    url: "/api/v1/admin/lots/labtek-9",
    headers,
  });
  assert.equal(gone.statusCode, 404);

  const invalid = await app.inject({
    method: "POST",
    url: "/api/v1/admin/lots",
    headers,
    payload: { id: "labtek-10", kind: "faculty_lot" },
  });
  assert.equal(invalid.statusCode, 400);
  await app.close();
});

test("block CRUD, camera validation and block delete rules", async () => {
  const { app } = recordingApp();
  const token = await login(app);
  const headers = bearer(token);

  await app.inject({ method: "POST", url: "/api/v1/admin/lots", headers, payload: newLot });
  const list = await app.inject({
    method: "GET",
    url: "/api/v1/admin/lots/labtek-5/blocks",
    headers,
  });
  assert.equal(list.statusCode, 200);
  assert.equal((list.json() as { data: unknown[] }).data.length, 2);

  const created = await app.inject({
    method: "POST",
    url: "/api/v1/admin/lots/labtek-9/blocks",
    headers,
    payload: { id: "labtek-9-b1", name: "Blok 1" },
  });
  assert.equal(created.statusCode, 201);

  const duplicate = await app.inject({
    method: "POST",
    url: "/api/v1/admin/lots/labtek-9/blocks",
    headers,
    payload: { id: "labtek-9-b1", name: "Blok 1 lagi" },
  });
  assert.equal(duplicate.statusCode, 409);

  const unknownLot = await app.inject({
    method: "POST",
    url: "/api/v1/admin/lots/nope/blocks",
    headers,
    payload: { id: "nope-b1", name: "Blok" },
  });
  assert.equal(unknownLot.statusCode, 404);

  const badCamera = await app.inject({
    method: "POST",
    url: "/api/v1/admin/lots/labtek-9/blocks",
    headers,
    payload: { id: "labtek-9-b2", name: "Blok 2", camera_id: "cam-nope" },
  });
  assert.equal(badCamera.statusCode, 422);

  const takenCamera = await app.inject({
    method: "POST",
    url: "/api/v1/admin/lots/labtek-9/blocks",
    headers,
    payload: { id: "labtek-9-b3", name: "Blok 3", camera_id: "cam-labtek-5-b1" },
  });
  assert.equal(takenCamera.statusCode, 422);

  const patched = await app.inject({
    method: "PATCH",
    url: "/api/v1/admin/blocks/labtek-9-b1",
    headers,
    payload: { name: "Blok utama" },
  });
  assert.equal(patched.statusCode, 200);
  assert.equal((patched.json() as { name: string }).name, "Blok utama");

  const badPatchCamera = await app.inject({
    method: "PATCH",
    url: "/api/v1/admin/blocks/labtek-5-b1",
    headers,
    payload: { camera_id: "cam-nope" },
  });
  assert.equal(badPatchCamera.statusCode, 422);

  const otherBlockCamera = await app.inject({
    method: "PATCH",
    url: "/api/v1/admin/blocks/labtek-5-b2",
    headers,
    payload: { camera_id: "cam-labtek-5-b1" },
  });
  assert.equal(otherBlockCamera.statusCode, 422);

  const removed = await app.inject({
    method: "DELETE",
    url: "/api/v1/admin/blocks/labtek-9-b1",
    headers,
  });
  assert.equal(removed.statusCode, 204);

  const hasCamera = await app.inject({
    method: "DELETE",
    url: "/api/v1/admin/blocks/labtek-5-b1",
    headers,
  });
  assert.equal(hasCamera.statusCode, 409);
  await app.close();
});

test("slot replace changes the public snapshot and rejects duplicates", async () => {
  const { app } = recordingApp();
  const token = await login(app);
  const headers = bearer(token);

  const current = await app.inject({
    method: "GET",
    url: "/api/v1/admin/blocks/labtek-5-b1/slots",
    headers,
  });
  assert.equal(current.statusCode, 200);
  assert.equal((current.json() as { data: unknown[] }).data.length, 20);

  const replacement = {
    slots: [
      { id: "labtek-5-b1-z01", code: "Z01", polygon: [[10, 10], [50, 10], [50, 50], [10, 50]], is_reserved: false },
      {
        id: "labtek-5-b1-z02",
        code: "Z02",
        polygon: [[60, 10], [100, 10], [100, 50], [60, 50]],
        is_reserved: true,
        reserved_label: "Dekan",
      },
    ],
  };
  const put = await app.inject({
    method: "PUT",
    url: "/api/v1/admin/blocks/labtek-5-b1/slots",
    headers,
    payload: replacement,
  });
  assert.equal(put.statusCode, 200);
  const slots = (put.json() as { data: Array<{ is_reserved: boolean; reserved_label: string | null }> }).data;
  assert.equal(slots.length, 2);
  assert.equal(slots[0]?.reserved_label, null);
  assert.equal(slots[1]?.reserved_label, "Dekan");

  const lot = await app.inject({ method: "GET", url: "/api/v1/public/lots/labtek-5" });
  const snapshot = lot.json() as { total_slots: number; blocks: Array<{ total_slots: number }> };
  assert.equal(snapshot.total_slots, 1);
  assert.equal(snapshot.blocks[0]?.total_slots, 1);

  const duplicate = await app.inject({
    method: "PUT",
    url: "/api/v1/admin/blocks/labtek-5-b1/slots",
    headers,
    payload: { slots: [replacement.slots[0], replacement.slots[0]] },
  });
  assert.equal(duplicate.statusCode, 422);

  const missingBlock = await app.inject({
    method: "PUT",
    url: "/api/v1/admin/blocks/nope/slots",
    headers,
    payload: replacement,
  });
  assert.equal(missingBlock.statusCode, 404);

  const invalid = await app.inject({
    method: "PUT",
    url: "/api/v1/admin/blocks/labtek-5-b1/slots",
    headers,
    payload: { slots: [{ id: "x" }] },
  });
  assert.equal(invalid.statusCode, 400);
  await app.close();
});

test("threshold updates apply immediately and heartbeat must stay below stale", async () => {
  let clock = NOW;
  const { app } = recordingApp({ now: () => clock });
  const token = await login(app);
  const headers = bearer(token);

  const initial = await app.inject({
    method: "GET",
    url: "/api/v1/admin/config/thresholds",
    headers,
  });
  assert.equal(initial.statusCode, 200);
  assert.equal((initial.json() as { stale_after_seconds: number }).stale_after_seconds, 120);

  const updated = await app.inject({
    method: "PUT",
    url: "/api/v1/admin/config/thresholds",
    headers,
    payload: { ...DEFAULT_THRESHOLDS, stale_after_seconds: 60 },
  });
  assert.equal(updated.statusCode, 200);
  assert.equal((updated.json() as { stale_after_seconds: number }).stale_after_seconds, 60);

  clock = new Date(NOW.getTime() + 10_000);
  const staleLot = await app.inject({ method: "GET", url: "/api/v1/public/lots/labtek-5" });
  assert.equal((staleLot.json() as { status: string }).status, "unavailable");

  const invalid = await app.inject({
    method: "PUT",
    url: "/api/v1/admin/config/thresholds",
    headers,
    payload: { ...DEFAULT_THRESHOLDS, stale_after_seconds: 120, camera_heartbeat_seconds: 100 },
  });
  assert.equal(invalid.statusCode, 422);

  const satpam = await login(app, "satpam");
  const forbidden = await app.inject({
    method: "PUT",
    url: "/api/v1/admin/config/thresholds",
    headers: bearer(satpam),
    payload: { ...DEFAULT_THRESHOLDS },
  });
  assert.equal(forbidden.statusCode, 403);

  const badBody = await app.inject({
    method: "PUT",
    url: "/api/v1/admin/config/thresholds",
    headers,
    payload: { stale_after_seconds: 60 },
  });
  assert.equal(badBody.statusCode, 400);
  await app.close();
});
