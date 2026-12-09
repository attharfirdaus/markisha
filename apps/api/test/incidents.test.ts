import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStore } from "../src/store/memory.ts";
import { bearer, NOW, recordingApp } from "./helpers.ts";

type App = ReturnType<typeof recordingApp>["app"];

async function login(app: App, username: string): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username, password: "markisha-demo" },
  });
  assert.equal(res.statusCode, 200);
  return (res.json() as { access_token: string }).access_token;
}

function seed(store: MemoryStore): void {
  store.createIncident({
    type: "outside_marking",
    lotId: "labtek-5",
    blockId: "labtek-5-b1",
    startedAt: "2026-12-06T01:00:00Z",
    confirmedAt: "2026-12-06T01:03:00Z",
  });
  store.createIncident({
    type: "lot_full",
    lotId: "aula-timur",
    blockId: null,
    startedAt: "2026-12-06T02:00:00Z",
    confirmedAt: "2026-12-06T02:00:00Z",
  });
  store.createIncident({
    type: "event_early_warning",
    lotId: "aula-timur",
    blockId: null,
    startedAt: "2026-12-06T03:00:00Z",
    confirmedAt: "2026-12-06T03:00:00Z",
    eventId: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  });
}

test("incident list filters, sorts newest first and paginates", async () => {
  const store = new MemoryStore(NOW);
  seed(store);
  const { app } = recordingApp({ store });

  const missing = await app.inject({ method: "GET", url: "/api/v1/admin/incidents" });
  assert.equal(missing.statusCode, 401);

  const pimpinan = await login(app, "pimpinan");
  const forbidden = await app.inject({
    method: "GET",
    url: "/api/v1/admin/incidents",
    headers: bearer(pimpinan),
  });
  assert.equal(forbidden.statusCode, 403);

  const token = await login(app, "k3l");
  const headers = bearer(token);

  const all = await app.inject({ method: "GET", url: "/api/v1/admin/incidents", headers });
  assert.equal(all.statusCode, 200);
  const allBody = all.json() as {
    data: Array<{ id: string; type: string; started_at: string }>;
    page: { next_cursor: string | null; limit: number };
  };
  assert.deepEqual(
    allBody.data.map((incident) => incident.type),
    ["event_early_warning", "lot_full", "outside_marking"],
  );

  const byType = await app.inject({
    method: "GET",
    url: "/api/v1/admin/incidents?type=outside_marking",
    headers,
  });
  assert.equal(byType.statusCode, 200);
  assert.equal((byType.json() as { data: unknown[] }).data.length, 1);

  const byRange = await app.inject({
    method: "GET",
    url: "/api/v1/admin/incidents?from=2026-12-06T02:00:00Z&to=2026-12-06T03:00:00Z",
    headers,
  });
  assert.equal((byRange.json() as { data: Array<{ type: string }> }).data[0]?.type, "lot_full");
  assert.equal((byRange.json() as { data: unknown[] }).data.length, 1);

  const first = await app.inject({
    method: "GET",
    url: "/api/v1/admin/incidents?limit=1",
    headers,
  });
  const firstBody = first.json() as {
    data: Array<{ type: string }>;
    page: { next_cursor: string | null };
  };
  assert.equal(firstBody.data[0]?.type, "event_early_warning");
  assert.ok(firstBody.page.next_cursor);

  const second = await app.inject({
    method: "GET",
    url: `/api/v1/admin/incidents?limit=1&cursor=${encodeURIComponent(firstBody.page.next_cursor!)}`,
    headers,
  });
  assert.equal((second.json() as { data: Array<{ type: string }> }).data[0]?.type, "lot_full");

  const invalid = await app.inject({
    method: "GET",
    url: "/api/v1/admin/incidents?status=unknown",
    headers,
  });
  assert.equal(invalid.statusCode, 400);
  await app.close();
});
