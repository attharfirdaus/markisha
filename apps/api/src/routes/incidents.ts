import type { FastifyInstance } from "fastify";
import type { Deps } from "../deps.ts";
import type { IncidentStatus, IncidentType } from "../domain/types.ts";
import { toIncident } from "../domain/convert.ts";
import { decodeCursor, encodeCursor, parseLimit } from "../lib/pagination.ts";
import { sendProblem } from "../lib/problem.ts";
import { optionalTime } from "../lib/query.ts";
import { requireRoles } from "../lib/roles.ts";

const BASE = "/api/v1";
const STATUSES: IncidentStatus[] = ["open", "acknowledged", "resolved", "expired"];
const TYPES: IncidentType[] = ["outside_marking", "lot_full", "event_early_warning"];

function readPage(query: { cursor?: string; limit?: string }):
  | { offset: number; limit: number }
  | "invalid" {
  const limit = parseLimit(query.limit);
  if (limit === null) return "invalid";
  const offset = query.cursor ? decodeCursor(query.cursor) : 0;
  if (offset === null) return "invalid";
  return { offset, limit };
}

export function registerIncidentRoutes(app: FastifyInstance, deps: Deps): void {
  app.get<{
    Querystring: {
      status?: string;
      type?: string;
      lot_id?: string;
      from?: string;
      to?: string;
      cursor?: string;
      limit?: string;
    };
  }>(`${BASE}/admin/incidents`, async (request, reply) => {
    const context = requireRoles(request, reply, deps, ["upt_k3l", "head_security"]);
    if (!context) return;

    const page = readPage(request.query);
    if (page === "invalid") {
      return sendProblem(reply, request, 400, "Bad Request", "Invalid `cursor` or `limit`.");
    }
    if (request.query.status && !STATUSES.includes(request.query.status as IncidentStatus)) {
      return sendProblem(
        reply,
        request,
        400,
        "Bad Request",
        "Query parameter 'status' must be one of open, acknowledged, resolved, expired.",
      );
    }
    if (request.query.type && !TYPES.includes(request.query.type as IncidentType)) {
      return sendProblem(
        reply,
        request,
        400,
        "Bad Request",
        "Query parameter 'type' must be one of outside_marking, lot_full, event_early_warning.",
      );
    }
    const from = optionalTime(request.query.from, "from");
    if (!from.ok) return sendProblem(reply, request, 400, "Bad Request", from.message);
    const to = optionalTime(request.query.to, "to");
    if (!to.ok) return sendProblem(reply, request, 400, "Bad Request", to.message);
    if (from.value !== undefined && to.value !== undefined && to.value <= from.value) {
      return sendProblem(reply, request, 400, "Bad Request", "Query parameter 'to' must be later than 'from'.");
    }

    const all = [...deps.store.incidents.values()]
      .filter((incident) => {
        const started = Date.parse(incident.startedAt);
        return (
          (request.query.status === undefined || incident.status === request.query.status) &&
          (request.query.type === undefined || incident.type === request.query.type) &&
          (request.query.lot_id === undefined || incident.lotId === request.query.lot_id) &&
          (from.value === undefined || started >= from.value) &&
          (to.value === undefined || started < to.value)
        );
      })
      .sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt));

    const slice = all.slice(page.offset, page.offset + page.limit);
    const nextOffset = page.offset + page.limit;
    return {
      data: slice.map(toIncident),
      page: {
        next_cursor: nextOffset < all.length ? encodeCursor(nextOffset) : null,
        limit: page.limit,
      },
    };
  });
}
