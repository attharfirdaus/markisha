import type { FastifyReply, FastifyRequest } from "fastify";
import type { Deps } from "../deps.ts";
import type { AuthContext, DashboardRole } from "../domain/types.ts";
import { authenticateAdmin } from "./jwt.ts";
import { sendProblem } from "./problem.ts";

export function requireRoles(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: Deps,
  roles: DashboardRole[],
): AuthContext | null {
  const context = authenticateAdmin(request, deps.authSecret, deps.now());
  if (!context) {
    sendProblem(reply, request, 401, "Unauthorized", "A valid dashboard bearer token is required.");
    return null;
  }
  if (!roles.some((role) => context.roles.includes(role))) {
    sendProblem(
      reply,
      request,
      403,
      "Forbidden",
      `This operation requires one of these roles: ${roles.join(", ")}.`,
    );
    return null;
  }
  return context;
}

export function requireUptK3l(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: Deps,
): AuthContext | null {
  return requireRoles(request, reply, deps, ["upt_k3l"]);
}
