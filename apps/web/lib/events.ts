// Event registry (F-09) shared by the admin dashboard and the public pages, so an event saved in the
// dashboard shows up on the web and campus screens. Rules mirror the contract (/admin/events).
// ponytail: in-memory dummy because apps/api has no /admin/events or /public/events yet; swap the bodies
// for API calls when it does. Lives on globalThis so dev reloads and every route share one copy.
import type { components } from "@markisha/contracts";

type S = components["schemas"];
export type Event = S["Event"];
export type EventCreate = S["EventCreate"];
export type EventPatch = S["EventPatch"];
export type EventAlternative = S["EventAlternative"];
export type Result<T> = { ok: true; data: T } | { ok: false; status: number; detail: string };

const DAY = 86_400_000;
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

function seed(now: number): Map<string, Event> {
  const today = new Date(now);
  // utcHour 1 = 08.00 WIB.
  const at = (days: number, utcHour: number) => Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days, utcHour);
  const hour = Math.floor(now / HOUR) * HOUR;
  const sabuga = { label: "Sabuga", note: "Di luar area kajian; jalan kaki ±10 menit ke Aula." };
  const list: Event[] = [
    {
      id: "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b",
      name: "Pameran Karya Mahasiswa",
      starts_at: iso(at(-6, 1)),
      ends_at: iso(at(-6, 8)),
      affected_lot_ids: ["aula-barat"],
      alternatives: [{ lot_id: "labtek-8" }, { lot_id: "labtek-5" }],
      announce_from: iso(at(-9, 1)),
      created_by: "k3l",
    },
    {
      id: "4f1c2b3a-9d8e-4c7b-a6f5-0e1d2c3b4a59",
      name: "Sidang Terbuka Dies Natalis",
      starts_at: iso(hour - HOUR),
      ends_at: iso(hour + 4 * HOUR),
      affected_lot_ids: ["aula-timur"],
      alternatives: [{ lot_id: "labtek-8" }, { lot_id: "labtek-5" }, sabuga],
      announce_from: iso(hour - HOUR - 3 * DAY),
      created_by: "k3l",
    },
    {
      id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
      name: "Wisuda Desember",
      starts_at: iso(at(3, 1)),
      ends_at: iso(at(3, 7)),
      affected_lot_ids: ["aula-timur", "aula-barat"],
      alternatives: [{ lot_id: "labtek-8" }, sabuga],
      announce_from: iso(at(0, 1)),
      created_by: "k3l",
    },
    {
      id: "2b3c4d5e-6f70-4a81-92a3-b4c5d6e7f809",
      name: "Seminar Nasional Teknik Sipil",
      starts_at: iso(at(9, 2)),
      ends_at: iso(at(9, 9)),
      affected_lot_ids: ["aula-barat"],
      alternatives: [{ lot_id: "labtek-5" }],
      announce_from: iso(at(6, 2)),
      created_by: "k3l",
    },
  ];
  return new Map(list.map((e) => [e.id, e]));
}

const g = globalThis as { __markishaEvents?: Map<string, Event> };
const store = () => (g.__markishaEvents ??= seed(Date.now()));

const byStart = (a: Event, b: Event) => Date.parse(a.starts_at) - Date.parse(b.starts_at);

/** Events overlapping [from, to), earliest first. */
export function listEvents(from?: number, to?: number): Event[] {
  return [...store().values()]
    .filter((e) => (from === undefined || Date.parse(e.ends_at) > from) && (to === undefined || Date.parse(e.starts_at) < to))
    .sort(byStart);
}

export const getEvent = (id: string): Event | undefined => store().get(id);

/** Business rules the schema cannot express; null when fine. `field` points the form at the culprit. */
function rule(e: Omit<Event, "id" | "created_by">, minStart: number | null): { field: string; detail: string } | null {
  const start = Date.parse(e.starts_at);
  if (Date.parse(e.ends_at) <= start) return { field: "ends_at", detail: "Selesai harus setelah waktu mulai." };
  if (minStart !== null && start < minStart) return { field: "starts_at", detail: "Acara harus didaftarkan paling lambat H-3 (RB-12)." };
  if (Date.parse(e.announce_from) > start) return { field: "announce_from", detail: "Pengumuman harus tayang sebelum acara mulai." };
  const affected = new Set(e.affected_lot_ids);
  if (e.alternatives.some((a) => "lot_id" in a && affected.has(a.lot_id)))
    return { field: "alternatives", detail: "Lot alternatif tidak boleh sekaligus area acara." };
  return null;
}

export type RuleError = { ok: false; status: 422; detail: string; field: string };

export function createEvent(input: EventCreate, opts: { createdBy: string; announceDays: number; now?: number }): Result<Event> | RuleError {
  const now = opts.now ?? Date.now();
  const event: Event = {
    ...input,
    id: crypto.randomUUID(),
    announce_from: input.announce_from ?? iso(Date.parse(input.starts_at) - opts.announceDays * DAY),
    created_by: opts.createdBy,
  };
  const bad = rule(event, now + opts.announceDays * DAY);
  if (bad) return { ok: false, status: 422, ...bad };
  store().set(event.id, event);
  return { ok: true, data: event };
}

export function patchEvent(id: string, patch: EventPatch, opts: { announceDays: number; now?: number }): Result<Event> | RuleError {
  const old = store().get(id);
  if (!old) return { ok: false, status: 404, detail: "Acara tidak ditemukan." };
  const now = opts.now ?? Date.now();
  const next: Event = { ...old, ...patch };
  // H-3 applies only when the start moves; fixing the end of an announced event stays allowed.
  const moved = patch.starts_at !== undefined && patch.starts_at !== old.starts_at;
  const bad = rule(next, moved ? now + opts.announceDays * DAY : null);
  if (bad) return { ok: false, status: 422, ...bad };
  store().set(id, next);
  return { ok: true, data: next };
}

export function deleteEvent(id: string): Result<void> {
  return store().delete(id) ? { ok: true, data: undefined } : { ok: false, status: 404, detail: "Acara tidak ditemukan." };
}

export type Phase = "past" | "active" | "announced" | "scheduled";

/** Contract EventMode phases plus the two outside it, for the dashboard list. */
export function phaseOf(e: Pick<Event, "starts_at" | "ends_at" | "announce_from">, now: number, leadMinutes: number): Phase {
  if (Date.parse(e.ends_at) <= now) return "past";
  if (Date.parse(e.starts_at) - leadMinutes * 60_000 <= now) return "active";
  if (Date.parse(e.announce_from) <= now) return "announced";
  return "scheduled";
}
