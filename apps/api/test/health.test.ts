import { test } from "node:test";
import assert from "node:assert/strict";
import type { components } from "@markisha/contracts";
import { API_VERSION, buildApp } from "../src/app.ts";

test("GET /api/v1/health matches the Health contract", async () => {
  const app = buildApp();
  const res = await app.inject({ method: "GET", url: "/api/v1/health" });

  assert.equal(res.statusCode, 200);
  const body: components["schemas"]["Health"] = res.json();
  assert.deepEqual(Object.keys(body).sort(), ["api_version", "status", "time"]);
  assert.equal(body.status, "ok");
  assert.equal(body.api_version, API_VERSION);
  assert.match(body.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  await app.close();
});
