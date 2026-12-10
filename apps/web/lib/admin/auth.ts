// Dashboard session: the API's JWT (POST /auth/login) kept in an httpOnly cookie.
// The API verifies the token on every /admin call; the web only reads its claims to gate the UI.
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { components } from "@markisha/contracts";
import { API_BASE } from "../api";

export type Role = components["schemas"]["LoginResponse"]["roles"][number];
export type User = { username: string; roles: Role[] };

const TOKEN = "markisha_token";
const USER = "markisha_user";
// HTTPS is the default in production. A private HTTP tunnel can opt out with MARKISHA_COOKIE_SECURE=0.
const SECURE_COOKIE =
  process.env.MARKISHA_COOKIE_SECURE === "1" ||
  (process.env.MARKISHA_COOKIE_SECURE !== "0" && process.env.NODE_ENV === "production");
const COOKIE = { httpOnly: true, sameSite: "lax", secure: SECURE_COOKIE, path: "/admin" } as const;

/** Returns null on success, else an Indonesian message for the form. */
export async function login(username: string, password: string): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    return "Server dashboard tidak bisa dihubungi. Coba lagi sebentar.";
  }
  if (res.status === 401) return "Nama pengguna atau kata sandi salah.";
  if (!res.ok) return `Login gagal (${res.status}). Coba lagi.`;
  const body = (await res.json()) as components["schemas"]["LoginResponse"];
  const expires = new Date(body.expires_at);
  const jar = await cookies();
  jar.set(TOKEN, body.access_token, { ...COOKIE, expires });
  jar.set(USER, username, { ...COOKIE, expires });
  return null;
}

export async function logout() {
  const jar = await cookies();
  jar.delete({ name: TOKEN, path: "/admin" });
  jar.delete({ name: USER, path: "/admin" });
}

export async function bearer(): Promise<string | undefined> {
  return (await cookies()).get(TOKEN)?.value;
}

/** Claims from the token payload; signature is the API's job. */
export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(TOKEN)?.value;
  if (!token) return null;
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")) as { roles?: Role[]; exp?: number };
    if (!claims.exp || claims.exp * 1000 < Date.now() || !Array.isArray(claims.roles)) return null;
    return { username: jar.get(USER)?.value ?? "", roles: claims.roles };
  } catch {
    return null;
  }
}

/**
 * Roles from a token whose HS256 signature checks out. Pages can trust the API to re-check, but the
 * camera stream never goes through the API, so it needs this (same secret and default as the API).
 */
export async function verifiedRoles(): Promise<Role[] | null> {
  const secret = process.env.MARKISHA_AUTH_SECRET ?? (process.env.NODE_ENV === "production" ? "" : "dev-auth-secret");
  const token = await bearer();
  const [header, payload, sig] = token?.split(".") ?? [];
  if (!secret || !header || !payload || !sig) return null;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url"));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { roles?: Role[]; exp?: number };
    return claims.exp && claims.exp * 1000 > Date.now() && Array.isArray(claims.roles) ? claims.roles : null;
  } catch {
    return null;
  }
}

/** Pages: redirect to login when signed out. Returns the user and whether it holds `role`. */
export async function requireUser(role?: Role): Promise<{ user: User; allowed: boolean }> {
  const user = await currentUser();
  if (!user) redirect("/admin/login");
  return { user, allowed: !role || user.roles.includes(role) };
}

/** Server actions: cheap UI-side check before calling the API (which enforces it again). */
export async function canConfigure(): Promise<boolean> {
  return (await currentUser())?.roles.includes("upt_k3l") ?? false;
}
