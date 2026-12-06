import type { FastifyReply, FastifyRequest } from "fastify";
import type { Problem } from "../domain/types.ts";

/** RFC 9457 problem+json response. */
export function sendProblem(
  reply: FastifyReply,
  request: FastifyRequest,
  status: number,
  title: string,
  detail: string,
): void {
  const body: Problem = {
    type: "about:blank",
    title,
    status,
    detail,
    instance: request.url,
  };
  reply.code(status).type("application/problem+json").send(body);
}
