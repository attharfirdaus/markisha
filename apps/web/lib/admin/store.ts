// Admin data access: thin client over the contract's /admin/* endpoints, authenticated with the session JWT.
import type { components } from "@markisha/contracts";
import { redirect } from "next/navigation";
import { API_BASE } from "../api";
import { bearer } from "./auth";
import { THRESHOLDS_SCHEMA } from "./contract";

type S = components["schemas"];
export type Lot = S["Lot"];
export type Block = S["Block"];
export type Slot = S["Slot"];
export type SlotInput = S["SlotInput"];
export type Thresholds = S["Thresholds"];
export type { Role } from "./auth";

export const DEFAULT_THRESHOLDS = Object.fromEntries(
  Object.entries(THRESHOLDS_SCHEMA.properties).map(([k, v]) => [k, v.default]),
) as Thresholds;

export type Result<T> = { ok: true; data: T } | { ok: false; status: number; detail: string };

async function call<T>(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown): Promise<Result<T>> {
  const token = await bearer();
  const res = await fetch(API_BASE + path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
    headers: {
      accept: "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // Token rejected (expired, revoked, or API secret changed): sign in again.
  if (res.status === 401) redirect("/admin/login?sesi=habis");
  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as { detail?: string } | null;
    return { ok: false, status: res.status, detail: problem?.detail ?? res.statusText };
  }
  return { ok: true, data: (res.status === 204 ? undefined : await res.json()) as T };
}

/** Reads: a failure is a bug or an outage, so let the error boundary show it. */
async function read<T>(path: string): Promise<T> {
  const r = await call<T>("GET", path);
  if (!r.ok) throw new Error(`GET ${path}: ${r.status} ${r.detail}`);
  return r.data;
}

async function readAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null = null;
  do {
    const page: { data: T[]; page: { next_cursor: string | null } } = await read(
      `${path}?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
    );
    out.push(...page.data);
    cursor = page.page.next_cursor;
  } while (cursor);
  return out;
}

const enc = encodeURIComponent;

export const listLots = () => readAll<Lot>("/admin/lots");
export async function getLot(id: string): Promise<Lot | undefined> {
  const r = await call<Lot>("GET", `/admin/lots/${enc(id)}`);
  if (r.ok) return r.data;
  if (r.status === 404) return undefined;
  throw new Error(r.detail);
}
export const createLot = (lot: Lot) => call<Lot>("POST", "/admin/lots", lot);
export const patchLot = (id: string, patch: Partial<Omit<Lot, "id">>) => call<Lot>("PATCH", `/admin/lots/${enc(id)}`, patch);
export const deleteLot = (id: string) => call<void>("DELETE", `/admin/lots/${enc(id)}`);

export const listBlocks = (lotId: string) => readAll<Block>(`/admin/lots/${enc(lotId)}/blocks`);
/** No GET /admin/blocks/{id} in the contract: find it through the lots. */
export async function getBlock(id: string): Promise<Block | undefined> {
  for (const lot of await listLots()) {
    const hit = (await listBlocks(lot.id)).find((b) => b.id === id);
    if (hit) return hit;
  }
}
export const listSlots = async (blockId: string) => (await read<{ data: Slot[] }>(`/admin/blocks/${enc(blockId)}/slots`)).data;
export const replaceSlots = (blockId: string, slots: SlotInput[]) =>
  call<{ data: Slot[] }>("PUT", `/admin/blocks/${enc(blockId)}/slots`, { slots });

export const getThresholds = () => read<Thresholds>("/admin/config/thresholds");
export const putThresholds = (t: Thresholds) => call<Thresholds>("PUT", "/admin/config/thresholds", t);

export { call as adminCall, read as adminRead };
