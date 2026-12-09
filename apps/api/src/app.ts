import Fastify from "fastify";
import type { components } from "@markisha/contracts";
import type { Deps } from "./deps.ts";
import type { Thresholds } from "./domain/types.ts";
import { toWire } from "./domain/time.ts";
import { EventBus } from "./events/bus.ts";
import type { IngestAuth } from "./lib/auth.ts";
import { sendProblem } from "./lib/problem.ts";
import {
  RecordingTelegram,
  TelegramBotAdapter,
  type TelegramAdapter,
} from "./notifications/telegram.ts";
import { registerAdminRoutes } from "./routes/admin.ts";
import { registerEventRoutes } from "./routes/events.ts";
import { registerIncidentRoutes } from "./routes/incidents.ts";
import { registerIngestRoutes } from "./routes/ingest.ts";
import { registerOfficerRoutes } from "./routes/officer.ts";
import { registerPublicRoutes } from "./routes/public.ts";
import { registerReportRoutes } from "./routes/reports.ts";
import { MemoryStore } from "./store/memory.ts";

type Health = components["schemas"]["Health"];

// Contract version this server implements (openapi.yaml `info.version`).
export const API_VERSION = "0.2.0";

export interface BuildOptions {
  store?: MemoryStore;
  now?: () => Date;
  ingestToken?: string;
  cameraTokens?: Record<string, string>;
  telegram?: TelegramAdapter;
  actionSecret?: string;
  authSecret?: string;
  baseUrl?: string;
  thresholds?: Thresholds;
}

function ingestAuthFromEnv(options: BuildOptions): IngestAuth {
  let cameraTokens = options.cameraTokens;
  if (!cameraTokens && process.env.MARKISHA_INGEST_TOKENS) {
    try {
      cameraTokens = JSON.parse(process.env.MARKISHA_INGEST_TOKENS) as Record<string, string>;
    } catch {
      cameraTokens = undefined;
    }
  }
  const token =
    options.ingestToken ??
    process.env.MARKISHA_INGEST_TOKEN ??
    (process.env.NODE_ENV === "production" ? "" : "dev-ingest-token");
  if (!token && !cameraTokens && process.env.NODE_ENV === "production") {
    throw new Error("MARKISHA_INGEST_TOKEN or MARKISHA_INGEST_TOKENS is required in production.");
  }
  return { token, cameraTokens };
}

function actionSecretFromEnv(options: BuildOptions): string {
  const secret = options.actionSecret ?? process.env.MARKISHA_ACTION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("MARKISHA_ACTION_SECRET is required in production.");
  }
  return "dev-action-secret";
}

function authSecretFromEnv(options: BuildOptions): string {
  const secret = options.authSecret ?? process.env.MARKISHA_AUTH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("MARKISHA_AUTH_SECRET is required in production.");
  }
  return "dev-auth-secret";
}

export function buildApp(options: BuildOptions = {}) {
  const now = options.now ?? (() => new Date());
  const store = options.store ?? new MemoryStore(now());
  if (options.thresholds) Object.assign(store.thresholds, options.thresholds);
  const telegram =
    options.telegram ??
    (process.env.TELEGRAM_BOT_TOKEN
      ? new TelegramBotAdapter(process.env.TELEGRAM_BOT_TOKEN)
      : new RecordingTelegram());
  const deps: Deps = {
    store,
    now,
    bus: new EventBus(),
    thresholds: store.thresholds,
    ingestAuth: ingestAuthFromEnv(options),
    telegram,
    actionSecret: actionSecretFromEnv(options),
    authSecret: authSecretFromEnv(options),
    baseUrl: options.baseUrl ?? process.env.MARKISHA_PUBLIC_BASE_URL ?? "http://localhost:3001",
    usedActionTokens: new Set<string>(),
  };

  const app = Fastify({ logger: false });

  app.addContentTypeParser(
    "multipart/form-data",
    { parseAs: "buffer", bodyLimit: 8 * 1024 * 1024 },
    (_request, body, done) => {
      done(null, body);
    },
  );

  app.get("/api/v1/health", async (): Promise<Health> => ({
    status: "ok",
    api_version: API_VERSION,
    time: toWire(now()),
  }));

  registerPublicRoutes(app, deps);
  registerEventRoutes(app, deps);
  registerIngestRoutes(app, deps);
  registerOfficerRoutes(app, deps);
  registerAdminRoutes(app, deps);
  registerIncidentRoutes(app, deps);
  registerReportRoutes(app, deps);

  app.setNotFoundHandler((request, reply) => {
    sendProblem(
      reply,
      request,
      404,
      "Not Found",
      `Route ${request.method} ${request.url} does not exist.`,
    );
  });

  app.setErrorHandler((error, request, reply) => {
    if (reply.sent) return;
    const failure = error as { statusCode?: number; message?: string };
    const status =
      typeof failure.statusCode === "number" && failure.statusCode >= 400
        ? failure.statusCode
        : 500;
    if (status >= 500) {
      request.log.error(error);
      return sendProblem(reply, request, 500, "Internal Server Error", "Unexpected server error.");
    }
    return sendProblem(
      reply,
      request,
      status,
      status === 400 ? "Bad Request" : "Error",
      failure.message ?? "Request failed.",
    );
  });

  return app;
}
