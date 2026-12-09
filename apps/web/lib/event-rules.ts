// Pure event rules shared by the dashboard form and tests. No Next.js or network imports.
import type { components } from "@markisha/contracts";

type S = components["schemas"];
export type Event = S["Event"];
export type EventCreate = S["EventCreate"];
export type EventPatch = S["EventPatch"];
export type EventAlternative = S["EventAlternative"];
export type Result<T> = { ok: true; data: T } | { ok: false; status: number; detail: string };

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

export type Phase = "past" | "active" | "announced" | "scheduled";

/** Contract EventMode phases plus the two outside it, for the dashboard list. */
export function phaseOf(
  e: Pick<Event, "starts_at" | "ends_at" | "announce_from">,
  now: number,
  leadMinutes: number,
): Phase {
  if (Date.parse(e.ends_at) <= now) return "past";
  if (Date.parse(e.starts_at) - leadMinutes * 60_000 <= now) return "active";
  if (Date.parse(e.announce_from) <= now) return "announced";
  return "scheduled";
}

export type RuleError = { ok: false; status: 422; detail: string; field: string };

function invalid(start: string, end: string, announce: string): RuleError | null {
  if (!Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end))) {
    return { ok: false, status: 422, field: "starts_at", detail: "Isi tanggal dan jam yang valid." };
  }
  if (Date.parse(end) <= Date.parse(start)) {
    return { ok: false, status: 422, field: "ends_at", detail: "Selesai harus setelah waktu mulai." };
  }
  if (Date.parse(announce) > Date.parse(start)) {
    return { ok: false, status: 422, field: "announce_from", detail: "Pengumuman harus tayang sebelum acara mulai." };
  }
  return null;
}

function alternativesClash(affected: string[], alternatives: EventAlternative[]): boolean {
  const areas = new Set(affected);
  return alternatives.some((alternative) => "lot_id" in alternative && areas.has(alternative.lot_id));
}

/** RB-12 and form-level checks. The API repeats these rules and also checks lot existence. */
export function validateEventCreate(
  input: EventCreate,
  opts: { announceDays: number; now?: number },
): RuleError | null {
  const now = opts.now ?? Date.now();
  const announce = input.announce_from ?? iso(Date.parse(input.starts_at) - opts.announceDays * DAY);
  const bad = invalid(input.starts_at, input.ends_at, announce);
  if (bad) return bad;
  if (Date.parse(input.starts_at) < now + opts.announceDays * DAY) {
    return {
      ok: false,
      status: 422,
      field: "starts_at",
      detail: `Acara harus didaftarkan paling lambat H-${opts.announceDays} (RB-12).`,
    };
  }
  if (alternativesClash(input.affected_lot_ids, input.alternatives)) {
    return { ok: false, status: 422, field: "alternatives", detail: "Lot alternatif tidak boleh sekaligus area acara." };
  }
  return null;
}

/** H-3 only blocks moving the start; editing the end of an announced event stays allowed. */
export function validateEventPatch(
  current: Event,
  patch: EventPatch,
  opts: { announceDays: number; now?: number },
): RuleError | null {
  const now = opts.now ?? Date.now();
  const starts = patch.starts_at ?? current.starts_at;
  const ends = patch.ends_at ?? current.ends_at;
  const announce = patch.announce_from ?? current.announce_from;
  const affected = patch.affected_lot_ids ?? current.affected_lot_ids;
  const alternatives = patch.alternatives ?? current.alternatives;

  const bad = invalid(starts, ends, announce);
  if (bad) return bad;
  if (
    patch.starts_at !== undefined &&
    patch.starts_at !== current.starts_at &&
    Date.parse(starts) < now + opts.announceDays * DAY
  ) {
    return {
      ok: false,
      status: 422,
      field: "starts_at",
      detail: `Acara harus didaftarkan paling lambat H-${opts.announceDays} (RB-12).`,
    };
  }
  if (alternativesClash(affected, alternatives)) {
    return { ok: false, status: 422, field: "alternatives", detail: "Lot alternatif tidak boleh sekaligus area acara." };
  }
  return null;
}
