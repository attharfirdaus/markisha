import { createHmac, timingSafeEqual } from "node:crypto";
import type { AuthContext, DashboardRole } from "../domain/types.ts";

export interface JwtClaims {
  sub: string;
  roles: DashboardRole[];
  iat: number;
  exp: number;
}

const HEADER = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");

function signature(secret: string, signingInput: string): string {
  return createHmac("sha256", secret).update(signingInput).digest("base64url");
}

/** Minimal HS256 JWT for the temporary local-account login (OQ-3). */
export function signJwt(claims: JwtClaims, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signingInput = `${HEADER}.${payload}`;
  return `${signingInput}.${signature(secret, signingInput)}`;
}

const ROLES: readonly DashboardRole[] = [
  "head_security",
  "upt_k3l",
  "leadership",
  "system_admin",
];

function isRole(value: unknown): value is DashboardRole {
  return typeof value === "string" && ROLES.includes(value as DashboardRole);
}

export function verifyJwt(token: string, secret: string, now: Date): AuthContext | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, given] = parts;
  if (!header || !payload || !given) return null;

  const expected = signature(secret, `${header}.${payload}`);
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;

  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (claims === null || typeof claims !== "object") return null;
  const record = claims as Record<string, unknown>;
  if (typeof record.sub !== "string" || typeof record.exp !== "number") return null;
  if (record.exp * 1000 <= now.getTime()) return null;
  if (!Array.isArray(record.roles) || !record.roles.every(isRole)) return null;
  return { userId: record.sub, roles: record.roles };
}

export function bearerFrom(request: { headers: Record<string, string | string[] | undefined> }): string | null {
  const header = request.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}

export function authenticateAdmin(
  request: { headers: Record<string, string | string[] | undefined> },
  secret: string,
  now: Date,
): AuthContext | null {
  const token = bearerFrom(request);
  return token ? verifyJwt(token, secret, now) : null;
}
