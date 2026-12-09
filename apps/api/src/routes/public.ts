import type { FastifyInstance } from "fastify";
import type { Deps } from "../deps.ts";
import type { LotSnapshot, Prediction } from "../domain/types.ts";
import { baselinePrediction } from "../domain/reports.ts";
import { toWire } from "../domain/time.ts";
import { decodeCursor, encodeCursor, parseLimit } from "../lib/pagination.ts";
import { sendProblem } from "../lib/problem.ts";

const BASE = "/api/v1";
const DAY_MS = 86_400_000;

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

  app.get<{ Params: { lot_id: string }; Querystring: { eta_minutes?: string } }>(
    `${BASE}/public/lots/:lot_id/prediction`,
    async (request, reply) => {
      const lot = deps.store.lot(request.params.lot_id);
      if (!lot || !lot.isActive) {
        return sendProblem(
          reply,
          request,
          404,
          "Not Found",
          `Lot '${request.params.lot_id}' does not exist.`,
        );
      }
      const etaMinutes = Number(request.query.eta_minutes);
      if (!Number.isInteger(etaMinutes) || etaMinutes < 5 || etaMinutes > 15) {
        return sendProblem(
          reply,
          request,
          400,
          "Bad Request",
          "Query parameter 'eta_minutes' must be an integer between 5 and 15.",
        );
      }

      const now = deps.now();
      const snapshot = deps.store.snapshotForLot(
        lot.id,
        now,
        deps.thresholds.stale_after_seconds,
      );
      if (!snapshot) {
        return sendProblem(reply, request, 404, "Not Found", `Lot '${lot.id}' does not exist.`);
      }

      const targetMs = now.getTime() + etaMinutes * 60_000;
      const samples = deps.store.samplesForLot(
        lot.id,
        targetMs - deps.thresholds.review_period_days * DAY_MS,
        targetMs + 1,
      );
      const prediction = baselinePrediction({
        samples,
        targetMs,
        reviewPeriodDays: deps.thresholds.review_period_days,
        totalSlots: deps.store.configuredSlotCount(lot.id) || snapshot.total_slots,
        currentFree: snapshot.free ?? 0,
      });

      const body: Prediction = {
        lot_id: lot.id,
        eta_minutes: etaMinutes,
        predicted_free: prediction.predictedFree,
        method: prediction.method,
        generated_at: toWire(now),
      };
      return body;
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
