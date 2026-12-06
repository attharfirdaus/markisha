import Fastify from "fastify";
import type { components } from "@markisha/contracts";

type Health = components["schemas"]["Health"];

// Contract version this server implements (openapi.yaml `info.version`).
export const API_VERSION = "0.1.0";

export function buildApp() {
  const app = Fastify({ logger: false });

  app.get("/api/v1/health", async (): Promise<Health> => ({
    status: "ok",
    api_version: API_VERSION,
    time: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
  }));

  return app;
}
