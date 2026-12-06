import type { FastifyInstance } from "fastify";
import type { Deps } from "../deps.ts";
import type { LotSnapshot } from "../domain/types.ts";
import { sendProblem } from "../lib/problem.ts";

const BASE = "/api/v1";

function encodeCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ offset })).toString("base64url");
}

function decodeCursor(cursor: string): number | null {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as {
      offset?: unknown;
    };
    return typeof parsed.offset === "number" &&
      Number.isInteger(parsed.offset) &&
      parsed.offset >= 0
      ? parsed.offset
      : null;
  } catch {
    return null;
  }
}

function parseLimit(raw: string | undefined): number | null {
  if (raw === undefined) return 50;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 && value <= 200 ? value : null;
}

export function registerPublicRoutes(app: FastifyInstance, deps: Deps): void {
  app.get<{ Querystring: { cursor?: string; limit?: string } }>(
    `${BASE}/public/lots`,
    async (request, reply) => {
      const limit = parseLimit(request.query.limit);
      if (limit === null) {
        return sendProblem(reply, request, 400, "Bad Request", "`limit` must be an integer between 1 and 200.");
      }
      const offset = request.query.cursor ? decodeCursor(request.query.cursor) : 0;
      if (offset === null) {
        return sendProblem(reply, request, 400, "Bad Request", "`cursor` is not a valid page cursor.");
      }

      const now = deps.now();
      const active = [...deps.store.lots.values()]
        .filter((lot) => lot.isActive)
        .sort((left, right) => left.id.localeCompare(right.id));
      const page = active.slice(offset, offset + limit);
      const data = page.flatMap<LotSnapshot>((lot) => {
        const snapshot = deps.store.snapshotForLot(
          lot.id,
          now,
          deps.thresholds.stale_after_seconds,
        );
        return snapshot ? [snapshot] : [];
      });
      const nextOffset = offset + limit;
      return {
        data,
        page: {
          next_cursor: nextOffset < active.length ? encodeCursor(nextOffset) : null,
          limit,
        },
      };
    },
  );

  app.get<{ Params: { lot_id: string } }>(
    `${BASE}/public/lots/:lot_id`,
    async (request, reply) => {
      const snapshot = deps.store.snapshotForLot(
        request.params.lot_id,
        deps.now(),
        deps.thresholds.stale_after_seconds,
      );
      if (!snapshot) {
        return sendProblem(
          reply,
          request,
          404,
          "Not Found",
          `Lot '${request.params.lot_id}' does not exist.`,
        );
      }
      return snapshot;
    },
  );

  app.get<{ Params: { display_id: string } }>(
    `${BASE}/public/displays/:display_id`,
    async (request, reply) => {
      const payload = deps.store.display(
        request.params.display_id,
        deps.now(),
        deps.thresholds.stale_after_seconds,
      );
      if (!payload) {
        return sendProblem(
          reply,
          request,
          404,
          "Not Found",
          `Display '${request.params.display_id}' does not exist.`,
        );
      }
      return payload;
    },
  );

  app.get(`${BASE}/public/stream`, (request, reply) => {
    reply.hijack();
    const response = reply.raw;
    response.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });
    response.write(": connected\n\n");

    const unsubscribe = deps.bus.subscribe((event) => {
      response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    });
    const heartbeat = setInterval(() => response.write(": ping\n\n"), 15_000);
    heartbeat.unref();

    request.raw.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

}
