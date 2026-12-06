import { timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";

export interface IngestAuth {
  token: string;
  cameraTokens?: Record<string, string>;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * `serviceAuth` from the contract: a bearer token per camera/device.
 * Returns the HTTP status to reject with, or null when the request may proceed.
 */
export function authenticateIngest(
  request: FastifyRequest,
  cameraId: string,
  auth: IngestAuth,
): 401 | 403 | null {
  const header = request.headers.authorization;
  const given = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
  if (!given) return 401;

  const perCamera = auth.cameraTokens?.[cameraId];
  const expected = perCamera ?? auth.token;
  if (!expected) return 401;
  if (safeEqual(given, expected)) return null;
  return perCamera ? 403 : 401;
}
