import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Deps } from "../deps.ts";
import type { EventCreate, EventPatch, EventRecord } from "../domain/types.ts";
import { toEvent, toPublicEvent } from "../domain/convert.ts";
import { eventOverlaps } from "../domain/events.ts";
import { toWire } from "../domain/time.ts";
import { parseEventCreate, parseEventPatch } from "../lib/contract.ts";
import { decodeCursor, encodeCursor, parseLimit } from "../lib/pagination.ts";
import { sendProblem } from "../lib/problem.ts";
import { optionalTime } from "../lib/query.ts";
import { requireUptK3l } from "../lib/roles.ts";

const BASE = "/api/v1";
const DAY_MS = 86_400_000;

function readPage(query: { cursor?: string; limit?: string }):
  | { offset: number; limit: number }
  | "invalid" {
  const limit = parseLimit(query.limit);
  if (limit === null) return "invalid";
  const offset = query.cursor ? decodeCursor(query.cursor) : 0;
  if (offset === null) return "invalid";
  return { offset, limit };
}

function validateLots(
  deps: Deps,
  affectedLotIds: string[],
  alternatives: Array<{ lot_id?: string }>,
): string | null {
  for (const lotId of affectedLotIds) {
    const lot = deps.store.lot(lotId);
    if (!lot) return `Lot '${lotId}' does not exist.`;
    if (!lot.isActive) return `Lot '${lotId}' is not active.`;
  }
  for (const alternative of alternatives) {
    if (!alternative.lot_id) continue;
    const lot = deps.store.lot(alternative.lot_id);
    if (!lot) return `Alternative lot '${alternative.lot_id}' does not exist.`;
    if (!lot.isActive) return `Alternative lot '${alternative.lot_id}' is not active.`;
  }
  return null;
}

function announceDefault(startsAt: string, daysBefore: number): string {
  return toWire(new Date(Date.parse(startsAt) - daysBefore * DAY_MS));
}

function publishEventMode(deps: Deps, now: Date): void {
  deps.bus.publish({
    type: "event_mode.updated",
    emitted_at: toWire(now),
    data: deps.store.eventMode(now, deps.thresholds.stale_after_seconds),
  });
}

export function registerEventRoutes(app: FastifyInstance, deps: Deps): void {
  // ---------------------------------------------------------------- admin events

  app.get<{ Querystring: { from?: string; to?: string; cursor?: string; limit?: string } }>(
    `${BASE}/admin/events`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const page = readPage(request.query);
      if (page === "invalid") {
        return sendProblem(reply, request, 400, "Bad Request", "Invalid `cursor` or `limit`.");
      }
      const from = optionalTime(request.query.from, "from");
      if (!from.ok) return sendProblem(reply, request, 400, "Bad Request", from.message);
      const to = optionalTime(request.query.to, "to");
      if (!to.ok) return sendProblem(reply, request, 400, "Bad Request", to.message);
      if (from.value !== undefined && to.value !== undefined && to.value <= from.value) {
        return sendProblem(reply, request, 400, "Bad Request", "Query parameter 'to' must be later than 'from'.");
      }

      const all = deps.store.listEvents().filter((event) =>
        eventOverlaps(event, from.value ?? Number.NEGATIVE_INFINITY, to.value ?? Number.POSITIVE_INFINITY),
      );
      const slice = all.slice(page.offset, page.offset + page.limit);
      const nextOffset = page.offset + page.limit;
      return {
        data: slice.map(toEvent),
        page: {
          next_cursor: nextOffset < all.length ? encodeCursor(nextOffset) : null,
          limit: page.limit,
        },
      };
    },
  );

  app.post(`${BASE}/admin/events`, async (request, reply) => {
    const context = requireUptK3l(request, reply, deps);
    if (!context) return;
    const parsed = parseEventCreate(request.body);
    if (!parsed.ok) return sendProblem(reply, request, 400, "Bad Request", parsed.errors);

    const now = deps.now();
    const input: EventCreate = parsed.value;
    const startsAt = Date.parse(input.starts_at);
    const endsAt = Date.parse(input.ends_at);
    if (endsAt <= startsAt) {
      return sendProblem(reply, request, 400, "Bad Request", "`ends_at` must be later than `starts_at`.");
    }
    if (startsAt - now.getTime() < deps.thresholds.event_announce_days_before * DAY_MS) {
      return sendProblem(
        reply,
        request,
        422,
        "Unprocessable Entity",
        `An event must be registered at least ${deps.thresholds.event_announce_days_before} days before it starts.`,
      );
    }

    const invalidLot = validateLots(
      deps,
      input.affected_lot_ids,
      input.alternatives.filter((alternative) => "lot_id" in alternative),
    );
    if (invalidLot) return sendProblem(reply, request, 422, "Unprocessable Entity", invalidLot);

    const announceFrom =
      input.announce_from ?? announceDefault(input.starts_at, deps.thresholds.event_announce_days_before);
    if (Date.parse(announceFrom) > startsAt) {
      return sendProblem(
        reply,
        request,
        422,
        "Unprocessable Entity",
        "`announce_from` must not be after `starts_at`.",
      );
    }

    const event: EventRecord = {
      id: randomUUID(),
      name: input.name,
      startsAt: input.starts_at,
      endsAt: input.ends_at,
      affectedLotIds: input.affected_lot_ids,
      alternatives: input.alternatives.map((alternative) =>
        "lot_id" in alternative
          ? { lotId: alternative.lot_id }
          : { label: alternative.label, note: alternative.note ?? null },
      ),
      announceFrom,
      createdBy: context.userId,
      createdAt: toWire(now),
    };
    deps.store.addEvent(event);
    publishEventMode(deps, now);
    return reply.code(201).send(toEvent(event));
  });

  app.get<{ Params: { event_id: string } }>(
    `${BASE}/admin/events/:event_id`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const event = deps.store.event(request.params.event_id);
      if (!event) {
        return sendProblem(reply, request, 404, "Not Found", `Event '${request.params.event_id}' does not exist.`);
      }
      return toEvent(event);
    },
  );

  app.patch<{ Params: { event_id: string } }>(
    `${BASE}/admin/events/:event_id`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const existing = deps.store.event(request.params.event_id);
      if (!existing) {
        return sendProblem(reply, request, 404, "Not Found", `Event '${request.params.event_id}' does not exist.`);
      }
      const parsed = parseEventPatch(request.body);
      if (!parsed.ok) return sendProblem(reply, request, 400, "Bad Request", parsed.errors);
      const patch: EventPatch = parsed.value;

      const now = deps.now();
      const nextStartsAt = patch.starts_at ?? existing.startsAt;
      const nextEndsAt = patch.ends_at ?? existing.endsAt;
      if (Date.parse(nextEndsAt) <= Date.parse(nextStartsAt)) {
        return sendProblem(reply, request, 400, "Bad Request", "`ends_at` must be later than `starts_at`.");
      }
      if (
        patch.starts_at !== undefined &&
        Date.parse(patch.starts_at) - now.getTime() <
          deps.thresholds.event_announce_days_before * DAY_MS
      ) {
        return sendProblem(
          reply,
          request,
          422,
          "Unprocessable Entity",
          `An event must start at least ${deps.thresholds.event_announce_days_before} days from now.`,
        );
      }

      if (patch.affected_lot_ids !== undefined || patch.alternatives !== undefined) {
        const affected = patch.affected_lot_ids ?? existing.affectedLotIds;
        const alternatives =
          patch.alternatives?.filter((alternative) => "lot_id" in alternative) ??
          existing.alternatives.map((alternative) => ({ lot_id: alternative.lotId }));
        const invalidLot = validateLots(deps, affected, alternatives);
        if (invalidLot) return sendProblem(reply, request, 422, "Unprocessable Entity", invalidLot);
      }
      const nextAnnounceFrom = patch.announce_from ?? existing.announceFrom;
      if (Date.parse(nextAnnounceFrom) > Date.parse(nextStartsAt)) {
        return sendProblem(
          reply,
          request,
          422,
          "Unprocessable Entity",
          "`announce_from` must not be after `starts_at`.",
        );
      }

      deps.store.patchEvent(request.params.event_id, patch);
      publishEventMode(deps, now);
      return toEvent(existing);
    },
  );

  app.delete<{ Params: { event_id: string } }>(
    `${BASE}/admin/events/:event_id`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      if (!deps.store.removeEvent(request.params.event_id)) {
        return sendProblem(reply, request, 404, "Not Found", `Event '${request.params.event_id}' does not exist.`);
      }
      publishEventMode(deps, deps.now());
      return reply.code(204).send();
    },
  );

  // ---------------------------------------------------------------- public events

  app.get<{ Querystring: { from?: string; to?: string; cursor?: string; limit?: string } }>(
    `${BASE}/public/events`,
    async (request, reply) => {
      const page = readPage(request.query);
      if (page === "invalid") {
        return sendProblem(reply, request, 400, "Bad Request", "Invalid `cursor` or `limit`.");
      }
      const from = optionalTime(request.query.from, "from");
      if (!from.ok) return sendProblem(reply, request, 400, "Bad Request", from.message);
      const to = optionalTime(request.query.to, "to");
      if (!to.ok) return sendProblem(reply, request, 400, "Bad Request", to.message);
      if (from.value !== undefined && to.value !== undefined && to.value <= from.value) {
        return sendProblem(reply, request, 400, "Bad Request", "Query parameter 'to' must be later than 'from'.");
      }

      const nowMs = deps.now().getTime();
      const all = deps.store.listEvents().filter(
        (event) =>
          Date.parse(event.announceFrom) <= nowMs &&
          eventOverlaps(
            event,
            from.value ?? Number.NEGATIVE_INFINITY,
            to.value ?? Number.POSITIVE_INFINITY,
          ),
      );
      const slice = all.slice(page.offset, page.offset + page.limit);
      const nextOffset = page.offset + page.limit;
      return {
        data: slice.map(toPublicEvent),
        page: {
          next_cursor: nextOffset < all.length ? encodeCursor(nextOffset) : null,
          limit: page.limit,
        },
      };
    },
  );

  app.get(`${BASE}/public/event-mode`, async () => {
    const now = deps.now();
    return deps.store.eventMode(now, deps.thresholds.stale_after_seconds);
  });
}
