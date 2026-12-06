import { test } from "node:test";
import assert from "node:assert/strict";
import { recordingApp } from "./helpers.ts";

test("GET /public/lots returns every active lot with a cursor page", async () => {
  const { app } = recordingApp();
  const res = await app.inject({ method: "GET", url: "/api/v1/public/lots" });
  assert.equal(res.statusCode, 200);
  const body = res.json() as {
    data: Array<{ lot_id: string; status: string; free: number | null }>;
    page: { next_cursor: string | null; limit: number };
  };
  assert.equal(body.data.length, 4);
  assert.deepEqual(
    body.data.map((lot) => lot.lot_id),
    ["aula-barat", "aula-timur", "labtek-5", "labtek-8"],
  );
  assert.equal(body.page.limit, 50);
  assert.equal(body.page.next_cursor, null);

  const full = body.data.find((lot) => lot.lot_id === "aula-barat");
  assert.equal(full?.status, "red");
  assert.equal(full?.free, 0);
  await app.close();
});

test("GET /public/lots paginates with an opaque cursor", async () => {
  const { app } = recordingApp();
  const first = await app.inject({ method: "GET", url: "/api/v1/public/lots?limit=2" });
  const firstBody = first.json() as {
    data: Array<{ lot_id: string }>;
    page: { next_cursor: string | null };
  };
  assert.equal(firstBody.data.length, 2);
  assert.ok(firstBody.page.next_cursor);

  const second = await app.inject({
    method: "GET",
    url: `/api/v1/public/lots?limit=2&cursor=${encodeURIComponent(firstBody.page.next_cursor!)}`,
  });
  const secondBody = second.json() as {
    data: Array<{ lot_id: string }>;
    page: { next_cursor: string | null };
  };
  assert.equal(secondBody.data.length, 2);
  assert.equal(secondBody.page.next_cursor, null);
  assert.notDeepEqual(
    secondBody.data.map((lot) => lot.lot_id),
    firstBody.data.map((lot) => lot.lot_id),
  );
  await app.close();
});

test("invalid pagination is a problem+json 400", async () => {
  const { app } = recordingApp();
  for (const url of ["/api/v1/public/lots?limit=0", "/api/v1/public/lots?cursor=nope"]) {
    const res = await app.inject({ method: "GET", url });
    assert.equal(res.statusCode, 400);
    assert.match(res.headers["content-type"] ?? "", /application\/problem\+json/);
  }
  await app.close();
});

test("GET /public/lots/{id} returns the snapshot and 404 is a problem", async () => {
  const { app } = recordingApp();
  const ok = await app.inject({ method: "GET", url: "/api/v1/public/lots/labtek-5" });
  assert.equal(ok.statusCode, 200);
  const body = ok.json() as { lot_id: string; is_partial: boolean; blocks: unknown[] };
  assert.equal(body.lot_id, "labtek-5");
  assert.equal(body.is_partial, true);
  assert.equal(body.blocks.length, 2);

  const missing = await app.inject({ method: "GET", url: "/api/v1/public/lots/labtek-99" });
  assert.equal(missing.statusCode, 404);
  const problem = missing.json() as { status: number; title: string; detail: string };
  assert.equal(problem.status, 404);
  assert.equal(problem.title, "Not Found");
  assert.match(problem.detail, /labtek-99/);
  await app.close();
});

test("GET /public/displays/{id} renders the configured lots", async () => {
  const { app } = recordingApp();
  const res = await app.inject({ method: "GET", url: "/api/v1/public/displays/gerbang-utara" });
  assert.equal(res.statusCode, 200);
  const body = res.json() as {
    display_id: string;
    lots: Array<{ direction: string; snapshot: { lot_id: string } }>;
  };
  assert.equal(body.display_id, "gerbang-utara");
  assert.deepEqual(
    body.lots.map((lot) => [lot.snapshot.lot_id, lot.direction]),
    [
      ["labtek-5", "lurus"],
      ["labtek-8", "kiri"],
    ],
  );

  const missing = await app.inject({ method: "GET", url: "/api/v1/public/displays/nope" });
  assert.equal(missing.statusCode, 404);
  await app.close();
});
