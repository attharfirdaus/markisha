import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Deps } from "../deps.ts";
import type { AuthContext, LoginResponse } from "../domain/types.ts";
import { toBlock, toLot, toSlot } from "../domain/convert.ts";
import { toWire } from "../domain/time.ts";
import {
  parseBlockCreate,
  parseBlockPatch,
  parseLoginRequest,
  parseLot,
  parseLotPatch,
  parseSlotReplaceRequest,
  parseThresholds,
} from "../lib/contract.ts";
import { authenticateAdmin, signJwt } from "../lib/jwt.ts";
import { decodeCursor, encodeCursor, parseLimit } from "../lib/pagination.ts";
import { sendProblem } from "../lib/problem.ts";

const BASE = "/api/v1";
const TOKEN_TTL_SECONDS = 8 * 60 * 60;

function rejectAuth(reply: FastifyReply, request: FastifyRequest): void {
  sendProblem(reply, request, 401, "Unauthorized", "A valid dashboard bearer token is required.");
}

function rejectRole(reply: FastifyReply, request: FastifyRequest): void {
  sendProblem(reply, request, 403, "Forbidden", "This operation requires the `upt_k3l` role.");
}

function requireUptK3l(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: Deps,
): AuthContext | null {
  const context = authenticateAdmin(request, deps.authSecret, deps.now());
  if (!context) {
    rejectAuth(reply, request);
    return null;
  }
  if (!context.roles.includes("upt_k3l")) {
    rejectRole(reply, request);
    return null;
  }
  return context;
}

function readPage(
  query: { cursor?: string; limit?: string },
): { offset: number; limit: number } | "invalid" {
  const limit = parseLimit(query.limit);
  if (limit === null) return "invalid";
  const offset = query.cursor ? decodeCursor(query.cursor) : 0;
  if (offset === null) return "invalid";
  return { offset, limit };
}

export function registerAdminRoutes(app: FastifyInstance, deps: Deps): void {
  app.post(`${BASE}/auth/login`, async (request, reply) => {
    const parsed = parseLoginRequest(request.body);
    if (!parsed.ok) return sendProblem(reply, request, 400, "Bad Request", parsed.errors);

    const user = deps.store.authenticate(parsed.value.username, parsed.value.password);
    if (!user) {
      return sendProblem(reply, request, 401, "Unauthorized", "Invalid username or password.");
    }

    const now = deps.now();
    const issuedAt = Math.floor(now.getTime() / 1000);
    const expires = issuedAt + TOKEN_TTL_SECONDS;
    const body: LoginResponse = {
      access_token: signJwt(
        { sub: user.id, roles: user.roles, iat: issuedAt, exp: expires },
        deps.authSecret,
      ),
      token_type: "Bearer",
      expires_at: toWire(new Date(expires * 1000)),
      roles: user.roles,
    };
    return body;
  });

  // ---------------------------------------------------------------- lots

  app.get<{ Querystring: { cursor?: string; limit?: string } }>(
    `${BASE}/admin/lots`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const page = readPage(request.query);
      if (page === "invalid") {
        return sendProblem(reply, request, 400, "Bad Request", "Invalid `cursor` or `limit`.");
      }

      const all = deps.store.listAllLots().sort((left, right) => left.id.localeCompare(right.id));
      const slice = all.slice(page.offset, page.offset + page.limit);
      const nextOffset = page.offset + page.limit;
      return {
        data: slice.map(toLot),
        page: {
          next_cursor: nextOffset < all.length ? encodeCursor(nextOffset) : null,
          limit: page.limit,
        },
      };
    },
  );

  app.post(`${BASE}/admin/lots`, async (request, reply) => {
    const context = requireUptK3l(request, reply, deps);
    if (!context) return;
    const parsed = parseLot(request.body);
    if (!parsed.ok) return sendProblem(reply, request, 400, "Bad Request", parsed.errors);

    const created = deps.store.createLot(parsed.value);
    if (created === "conflict") {
      return sendProblem(reply, request, 409, "Conflict", `Lot '${parsed.value.id}' already exists.`);
    }
    return reply.code(201).send(toLot(created));
  });

  app.get<{ Params: { lot_id: string } }>(
    `${BASE}/admin/lots/:lot_id`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const lot = deps.store.lot(request.params.lot_id);
      if (!lot) {
        return sendProblem(reply, request, 404, "Not Found", `Lot '${request.params.lot_id}' does not exist.`);
      }
      return toLot(lot);
    },
  );

  app.patch<{ Params: { lot_id: string } }>(
    `${BASE}/admin/lots/:lot_id`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const parsed = parseLotPatch(request.body);
      if (!parsed.ok) return sendProblem(reply, request, 400, "Bad Request", parsed.errors);

      const lot = deps.store.patchLot(request.params.lot_id, parsed.value);
      if (!lot) {
        return sendProblem(reply, request, 404, "Not Found", `Lot '${request.params.lot_id}' does not exist.`);
      }
      return toLot(lot);
    },
  );

  app.delete<{ Params: { lot_id: string } }>(
    `${BASE}/admin/lots/:lot_id`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const result = deps.store.deleteLot(request.params.lot_id);
      if (result === "not_found") {
        return sendProblem(reply, request, 404, "Not Found", `Lot '${request.params.lot_id}' does not exist.`);
      }
      if (result === "conflict") {
        return sendProblem(
          reply,
          request,
          409,
          "Conflict",
          "The lot still has blocks or displays; deactivate it instead.",
        );
      }
      return reply.code(204).send();
    },
  );

  // ---------------------------------------------------------------- blocks

  app.get<{ Params: { lot_id: string }; Querystring: { cursor?: string; limit?: string } }>(
    `${BASE}/admin/lots/:lot_id/blocks`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      if (!deps.store.lot(request.params.lot_id)) {
        return sendProblem(reply, request, 404, "Not Found", `Lot '${request.params.lot_id}' does not exist.`);
      }
      const page = readPage(request.query);
      if (page === "invalid") {
        return sendProblem(reply, request, 400, "Bad Request", "Invalid `cursor` or `limit`.");
      }

      const all = deps.store.blocksForLot(request.params.lot_id);
      const slice = all.slice(page.offset, page.offset + page.limit);
      const nextOffset = page.offset + page.limit;
      return {
        data: slice.map(toBlock),
        page: {
          next_cursor: nextOffset < all.length ? encodeCursor(nextOffset) : null,
          limit: page.limit,
        },
      };
    },
  );

  app.post<{ Params: { lot_id: string } }>(
    `${BASE}/admin/lots/:lot_id/blocks`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const parsed = parseBlockCreate(request.body);
      if (!parsed.ok) return sendProblem(reply, request, 400, "Bad Request", parsed.errors);

      const created = deps.store.createBlock(request.params.lot_id, parsed.value);
      if (created === "lot_not_found") {
        return sendProblem(reply, request, 404, "Not Found", `Lot '${request.params.lot_id}' does not exist.`);
      }
      if (created === "conflict") {
        return sendProblem(reply, request, 409, "Conflict", `Block '${parsed.value.id}' already exists.`);
      }
      if (created === "invalid_camera") {
        return sendProblem(reply, request, 422, "Unprocessable Entity", "The camera does not exist.");
      }
      return reply.code(201).send(toBlock(created));
    },
  );

  app.patch<{ Params: { block_id: string } }>(
    `${BASE}/admin/blocks/:block_id`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const parsed = parseBlockPatch(request.body);
      if (!parsed.ok) return sendProblem(reply, request, 400, "Bad Request", parsed.errors);

      const block = deps.store.patchBlock(request.params.block_id, parsed.value);
      if (block === "not_found") {
        return sendProblem(reply, request, 404, "Not Found", `Block '${request.params.block_id}' does not exist.`);
      }
      if (block === "invalid_camera") {
        return sendProblem(reply, request, 422, "Unprocessable Entity", "The camera does not exist.");
      }
      return toBlock(block);
    },
  );

  app.delete<{ Params: { block_id: string } }>(
    `${BASE}/admin/blocks/:block_id`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const result = deps.store.deleteBlock(request.params.block_id);
      if (result === "not_found") {
        return sendProblem(reply, request, 404, "Not Found", `Block '${request.params.block_id}' does not exist.`);
      }
      if (result === "conflict") {
        return sendProblem(
          reply,
          request,
          409,
          "Conflict",
          "The block still has an assigned camera; unassign it first.",
        );
      }
      return reply.code(204).send();
    },
  );

  // ---------------------------------------------------------------- slots

  app.get<{ Params: { block_id: string } }>(
    `${BASE}/admin/blocks/:block_id/slots`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      if (!deps.store.block(request.params.block_id)) {
        return sendProblem(reply, request, 404, "Not Found", `Block '${request.params.block_id}' does not exist.`);
      }
      return { data: deps.store.slotsForBlock(request.params.block_id).map(toSlot) };
    },
  );

  app.put<{ Params: { block_id: string } }>(
    `${BASE}/admin/blocks/:block_id/slots`,
    async (request, reply) => {
      const context = requireUptK3l(request, reply, deps);
      if (!context) return;
      const parsed = parseSlotReplaceRequest(request.body);
      if (!parsed.ok) return sendProblem(reply, request, 400, "Bad Request", parsed.errors);

      const next = deps.store.replaceSlots(request.params.block_id, parsed.value.slots);
      if (next === "not_found") {
        return sendProblem(reply, request, 404, "Not Found", `Block '${request.params.block_id}' does not exist.`);
      }
      if (next === "duplicate") {
        return sendProblem(
          reply,
          request,
          422,
          "Unprocessable Entity",
          "Slot ids and codes must be unique within the block.",
        );
      }
      return { data: next.map(toSlot) };
    },
  );

  // ---------------------------------------------------------------- thresholds

  app.get(`${BASE}/admin/config/thresholds`, async (request, reply) => {
    const context = requireUptK3l(request, reply, deps);
    if (!context) return;
    return deps.store.getThresholds();
  });

  app.put(`${BASE}/admin/config/thresholds`, async (request, reply) => {
    const context = requireUptK3l(request, reply, deps);
    if (!context) return;
    const parsed = parseThresholds(request.body);
    if (!parsed.ok) return sendProblem(reply, request, 400, "Bad Request", parsed.errors);

    if (parsed.value.camera_heartbeat_seconds * 2 > parsed.value.stale_after_seconds) {
      return sendProblem(
        reply,
        request,
        422,
        "Unprocessable Entity",
        "`camera_heartbeat_seconds` must be at most half of `stale_after_seconds`.",
      );
    }
    return deps.store.putThresholds(parsed.value);
  });
}
