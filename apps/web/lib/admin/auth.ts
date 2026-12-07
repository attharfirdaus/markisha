// Dashboard session. Dummy accounts stand in for POST /auth/login (OQ-3: local accounts + JWT).
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "./store";

export const COOKIE = "markisha_session";
const TTL_MS = 8 * 60 * 60 * 1000;

/** Dummy login never runs in production unless explicitly enabled for a demo. */
export const DUMMY_AUTH = process.env.NODE_ENV !== "production" || process.env.MARKISHA_DUMMY_AUTH === "1";

// Demo-only fixture accounts (not real credentials). head_security exists to demo 403 on config pages.
export const DEMO_ACCOUNTS = [
  { username: "k3l", password: "markisha-demo", name: "Petugas UPT K3L", roles: ["upt_k3l"] as Role[] },
  { username: "satpam", password: "markisha-demo", name: "Kepala Satpam", roles: ["head_security"] as Role[] },
];

export type User = { username: string; name: string; roles: Role[] };
type Session = { user: User; expiresAt: number };

const g = globalThis as { __markishaSessions?: Map<string, Session> };
const sessions = (g.__markishaSessions ??= new Map());

const digest = (s: string) => createHash("sha256").update(s).digest();

export function verify(username: string, password: string): User | null {
  if (!DUMMY_AUTH) return null;
  const acc = DEMO_ACCOUNTS.find((a) => a.username === username);
  // Compare digests so timing does not leak password length or prefix.
  const ok = timingSafeEqual(digest(acc?.password ?? randomUUID()), digest(password));
  return acc && ok ? { username: acc.username, name: acc.name, roles: acc.roles } : null;
}

export async function startSession(user: User) {
  const id = randomUUID();
  const expiresAt = Date.now() + TTL_MS;
  sessions.set(id, { user, expiresAt });
  (await cookies()).set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    expires: expiresAt,
  });
}

export async function endSession() {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (id) sessions.delete(id);
  jar.delete({ name: COOKIE, path: "/admin" });
}

export async function currentUser(): Promise<User | null> {
  const id = (await cookies()).get(COOKIE)?.value;
  const s = id ? sessions.get(id) : undefined;
  if (!s || s.expiresAt < Date.now()) return null;
  return s.user;
}

/** Pages: redirect to login when signed out. Returns the user and whether it holds `role`. */
export async function requireUser(role?: Role): Promise<{ user: User; allowed: boolean }> {
  const user = await currentUser();
  if (!user) redirect("/admin/login");
  return { user, allowed: !role || user.roles.includes(role) };
}

/** Server actions: same check, but never trust that the page already ran it. */
export async function canConfigure(): Promise<boolean> {
  return (await currentUser())?.roles.includes("upt_k3l") ?? false;
}
