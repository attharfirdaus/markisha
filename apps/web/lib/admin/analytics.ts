// Dashboard analytics (F-07) and reports (F-11) in the contract's shapes: OccupancySeries, ImbalanceReport,
// ResponseTimesReport, IncidentList, EventReport.
// ponytail: generated from lib/history.ts because apps/api has no /admin/analytics/*, /admin/incidents or
// /admin/reports/* yet. Every number derives from one hourly sample, so charts, tiles and the incident
// table agree with each other. Replace each export with an API read when the endpoints ship.
import type { components } from "@markisha/contracts";
import type { Event } from "../events";
import { noise, sampledPct } from "../history";

type S = components["schemas"];
export type OccupancySeries = S["OccupancySeries"];
export type ImbalanceReport = S["ImbalanceReport"];
export type ResponseTimesReport = S["ResponseTimesReport"];
export type ResponseTimeStats = S["ResponseTimeStats"];
export type Incident = S["Incident"];
export type EventReport = S["EventReport"];
type LotRef = { id: string; kind: "faculty_lot" | "event_pocket" };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WIB = 7 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Incident plus the officer timings the Notification entity would hold. */
type Row = Incident & { ack_s: number | null; resolve_s: number | null };

function hours(from: number, to: number): number[] {
  const out: number[] = [];
  for (let t = Math.floor(from / HOUR) * HOUR; t < to; t += HOUR) out.push(t);
  return out;
}

/** Violations in one lot-hour: more likely when the lot is busy (drivers park outside the markings). */
function violationsAt(lot: LotRef, t: number, pct: number): number {
  if (lot.kind === "event_pocket") return 0;
  const r = noise(`v:${lot.id}:${t}`);
  return pct > 85 ? (r < 0.35 ? 1 : 0) + (r < 0.08 ? 1 : 0) : pct > 60 && r < 0.1 ? 1 : 0;
}

function uuidFrom(key: string): string {
  const hex = Array.from({ length: 4 }, (_, i) => Math.floor(noise(`${key}:${i}`) * 0xffffffff).toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function incidentRows(lots: LotRef[], from: number, to: number, now: number, violationMinutes: number): Row[] {
  const rows: Row[] = [];
  for (const lot of lots) {
    let wasFull = false;
    for (const t of hours(from, Math.min(to, now))) {
      const pct = sampledPct(lot.id, lot.kind, t);
      const add = (type: Incident["type"], startedAt: number, k: string) => {
        const r = noise(`i:${k}`);
        const confirmed = startedAt + (type === "outside_marking" ? violationMinutes * 60_000 : 0);
        const age = now - confirmed;
        // Officers acknowledge within ~1-8 min and clear within ~3-20 min (K1, K5); 5% are never picked up.
        const ack_s = r < 0.05 ? null : Math.round(60 + noise(`a:${k}`) * 420);
        const resolve_s = ack_s === null ? null : Math.round(180 + noise(`r:${k}`) * 1000);
        const status: Incident["status"] =
          ack_s === null ? (age > HOUR ? "expired" : "open") : age < ack_s * 1000 ? "open" : age < (ack_s + (resolve_s ?? 0)) * 1000 ? "acknowledged" : "resolved";
        rows.push({
          id: uuidFrom(k),
          type,
          lot_id: lot.id,
          block_id: type === "outside_marking" ? `${lot.id}-b${1 + Math.floor(noise(`b:${k}`) * 2)}` : null,
          started_at: iso(startedAt),
          confirmed_at: iso(confirmed),
          status,
          // RB-09: the photo is gone once the incident is closed.
          photo_ref: type === "outside_marking" && (status === "open" || status === "acknowledged") ? `photos/${uuidFrom(k).slice(0, 8)}.jpg` : null,
          event_id: null,
          ack_s: status === "open" ? null : ack_s,
          resolve_s: status === "resolved" ? resolve_s : null,
        });
      };
      const n = violationsAt(lot, t, pct);
      for (let i = 0; i < n; i++) add("outside_marking", t + Math.floor(noise(`m:${lot.id}:${t}:${i}`) * 50) * 60_000, `${lot.id}:${t}:${i}`);
      // F-06: one lot_full message per transition into red.
      const full = pct >= 97;
      if (full && !wasFull) add("lot_full", t + 5 * 60_000, `${lot.id}:${t}:full`);
      wasFull = full;
    }
  }
  return rows.sort((a, b) => b.started_at.localeCompare(a.started_at));
}

export type Range = { from: number; to: number };

export function occupancySeries(lots: LotRef[], { from, to }: Range, granularity: "hour" | "day"): OccupancySeries {
  const series = lots.map((lot) => {
    const hourly = hours(from, to).map((t) => {
      const avg = sampledPct(lot.id, lot.kind, t);
      return { t, avg, max: Math.min(100, avg + noise(`x:${lot.id}:${t}`) * 12), v: violationsAt(lot, t, avg) };
    });
    if (granularity === "hour")
      return {
        lot_id: lot.id,
        points: hourly.map((h) => ({ bucket_start: iso(h.t), avg_occupancy_pct: round1(h.avg), max_occupancy_pct: round1(h.max), violation_count: h.v })),
      };
    // Day buckets start at WIB midnight.
    const days = new Map<number, typeof hourly>();
    for (const h of hourly) {
      const d = Math.floor((h.t + WIB) / DAY) * DAY - WIB;
      days.set(d, [...(days.get(d) ?? []), h]);
    }
    return {
      lot_id: lot.id,
      points: [...days].map(([d, hs]) => ({
        bucket_start: iso(d),
        avg_occupancy_pct: round1(hs.reduce((n, h) => n + h.avg, 0) / hs.length),
        max_occupancy_pct: round1(Math.max(...hs.map((h) => h.max))),
        violation_count: hs.reduce((n, h) => n + h.v, 0),
      })),
    };
  });
  return { granularity, from: iso(from), to: iso(to), series };
}

/** K2: population standard deviation of occupancy across lots, hourly here (contract allows any interval). */
export function imbalance(lots: LotRef[], { from, to }: Range): ImbalanceReport {
  const faculty = lots.filter((l) => l.kind === "faculty_lot");
  const points = hours(from, to).map((t) => {
    const xs = faculty.map((l) => sampledPct(l.id, l.kind, t));
    const mean = xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
    const sd = Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (xs.length || 1));
    return { bucket_start: iso(t), stddev_occupancy_pct: xs.length ? round1(sd) : null, lot_count: xs.length };
  });
  const vals = points.map((p) => p.stddev_occupancy_pct).filter((v) => v !== null);
  const mean = vals.length ? round1(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  return { from: iso(from), to: iso(to), interval_minutes: 60, points, mean_stddev_occupancy_pct: mean };
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function stats(rows: Row[], gateAcks: number[]): ResponseTimeStats {
  return {
    incident_count: rows.length,
    k1_median_ack_seconds: median(rows.flatMap((r) => (r.ack_s === null ? [] : [r.ack_s]))),
    k5_median_resolve_seconds: median(rows.flatMap((r) => (r.resolve_s === null ? [] : [r.resolve_s]))),
    k10_median_gate_ack_seconds: median(gateAcks),
  };
}

/** Gate-officer acknowledgements of event early warnings (K10) for events that started in range. */
function gateAcks(events: Event[], { from, to }: Range, now: number): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const e of events) {
    const start = Date.parse(e.starts_at);
    if (start < from || start >= to || start > now) continue;
    for (const lot of e.affected_lot_ids) {
      const n = 1 + Math.floor(noise(`w:${e.id}:${lot}`) * 2);
      const acks = Array.from({ length: n }, (_, i) => Math.round(30 + noise(`g:${e.id}:${lot}:${i}`) * 150));
      out.set(lot, [...(out.get(lot) ?? []), ...acks]);
    }
  }
  return out;
}

export type AnalyticsOpts = { now?: number; violationMinutes?: number; events?: Event[] };

export function responseTimes(lots: LotRef[], range: Range, opts: AnalyticsOpts = {}): ResponseTimesReport {
  const now = opts.now ?? Date.now();
  const rows = incidentRows(lots, range.from, range.to, now, opts.violationMinutes ?? 3);
  const gates = gateAcks(opts.events ?? [], range, now);
  return {
    from: iso(range.from),
    to: iso(range.to),
    overall: stats(rows, [...gates.values()].flat()),
    by_lot: lots.map((l) => ({ lot_id: l.id, stats: stats(rows.filter((r) => r.lot_id === l.id), gates.get(l.id) ?? []) })),
  };
}

export type IncidentFilter = { type?: Incident["type"]; status?: Incident["status"]; lot_id?: string };

/** Newest first, like GET /admin/incidents. Cursor is an offset here. */
export function listIncidents(lots: LotRef[], range: Range, filter: IncidentFilter, page: { cursor?: string; limit: number }, opts: AnalyticsOpts = {}) {
  const now = opts.now ?? Date.now();
  const rows = incidentRows(lots, range.from, range.to, now, opts.violationMinutes ?? 3).filter(
    (r) => (!filter.type || r.type === filter.type) && (!filter.status || r.status === filter.status) && (!filter.lot_id || r.lot_id === filter.lot_id),
  );
  const start = Math.max(0, Number(page.cursor) || 0);
  const data: Incident[] = rows.slice(start, start + page.limit).map(({ ack_s: _a, resolve_s: _r, ...i }) => i);
  const next = start + page.limit < rows.length ? String(start + page.limit) : null;
  return { data, page: { next_cursor: next, limit: page.limit }, total: rows.length };
}

/**
 * Post-event report (F-11). The contract answers 409 while the event has not ended.
 * Pockets cross the warning threshold, then maybe fill, around the start; alternatives absorb the overflow.
 */
export function eventReport(event: Event, now = Date.now()): { ok: true; data: EventReport } | { ok: false; status: 409 } {
  if (Date.parse(event.ends_at) > now) return { ok: false, status: 409 };
  const start = Date.parse(event.starts_at);
  const pockets = event.affected_lot_ids.map((lot_id) => {
    const r = noise(`p:${event.id}:${lot_id}`);
    const reached = start - (20 + Math.round(r * 50)) * 60_000;
    const fills = r > 0.25;
    return { lot_id, threshold_reached_at: iso(reached), full_at: fills ? iso(reached + (8 + Math.round(r * 20)) * 60_000) : null };
  });
  const alternatives = event.alternatives.flatMap((a) => {
    if (!("lot_id" in a)) return [];
    const r = noise(`alt:${event.id}:${a.lot_id}`);
    const avg = round1(55 + r * 35);
    return [{ lot_id: a.lot_id, avg_occupancy_pct: avg, max_occupancy_pct: round1(Math.min(100, avg + 8 + r * 20)) }];
  });
  const acks = gateAcks([event], { from: start, to: start + 1 }, now);
  const all = [...acks.values()].flat();
  return {
    ok: true,
    data: {
      event_id: event.id,
      generated_at: iso(now),
      pockets,
      alternatives,
      early_warnings: { count: all.length, median_ack_seconds: median(all) },
      // OQ-7: no gate-log source yet.
      vehicles_entered_after_full: null,
    },
  };
}

const MAX_DAYS = 92;
const dayKey = (ms: number) => new Date(ms + WIB).toISOString().slice(0, 10);
const dayStart = (key: string) => Date.parse(`${key}T00:00:00+07:00`);

/**
 * Filter dates (`YYYY-MM-DD`, WIB, both inclusive) → UTC range capped at now. Bad input falls back to the
 * last `defaultDays` days (review_period_days, F-07) with a message, instead of an error page.
 */
export function parseRange(dari: string | undefined, sampai: string | undefined, defaultDays: number, now = Date.now()) {
  const fallback = () => {
    const end = dayKey(now);
    return { dari: dayKey(dayStart(end) - (defaultDays - 1) * DAY), sampai: end };
  };
  let keys = dari || sampai ? { dari: dari ?? "", sampai: sampai ?? dayKey(now) } : fallback();
  let error: string | undefined;
  const from = dayStart(keys.dari);
  const to = dayStart(keys.sampai) + DAY;
  if (Number.isNaN(from) || Number.isNaN(to)) error = "Tanggal tidak valid.";
  else if (from >= to) error = "Tanggal awal harus sebelum tanggal akhir.";
  else if (to - from > MAX_DAYS * DAY) error = `Rentang maksimal ${MAX_DAYS} hari.`;
  else if (from > now) error = "Tanggal awal belum terjadi.";
  if (error) keys = fallback();
  const range = { from: dayStart(keys.dari), to: Math.min(dayStart(keys.sampai) + DAY, Math.ceil(now / HOUR) * HOUR) };
  return { ...keys, range, error };
}
