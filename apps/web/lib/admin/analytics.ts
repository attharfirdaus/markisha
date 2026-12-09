// Dashboard analytics (F-07) and reports (F-11) in the contract's shapes.
// Reads the authenticated /admin/analytics/*, /admin/incidents and /admin/reports/* endpoints.
import type { components } from "@markisha/contracts";
import type { Event } from "../events";
import { adminCall, adminRead } from "./store";

type S = components["schemas"];
export type OccupancySeries = S["OccupancySeries"];
export type ImbalanceReport = S["ImbalanceReport"];
export type ResponseTimesReport = S["ResponseTimesReport"];
export type ResponseTimeStats = S["ResponseTimeStats"];
export type Incident = S["Incident"];
export type IncidentList = S["IncidentList"];
export type EventReport = S["EventReport"];
type LotRef = { id: string; kind: "faculty_lot" | "event_pocket" };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WIB = 7 * HOUR;
const enc = encodeURIComponent;
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

export type Range = { from: number; to: number };

export async function occupancySeries(
  lots: LotRef[],
  range: Range,
  granularity: "hour" | "day",
): Promise<OccupancySeries> {
  const result = await adminRead<OccupancySeries>(
    `/admin/analytics/occupancy?from=${enc(iso(range.from))}&to=${enc(iso(range.to))}&granularity=${granularity}`,
  );
  const ids = new Set(lots.map((lot) => lot.id));
  return { ...result, series: result.series.filter((series) => ids.has(series.lot_id)) };
}

export async function imbalance(range: Range): Promise<ImbalanceReport> {
  return adminRead<ImbalanceReport>(
    `/admin/analytics/imbalance?from=${enc(iso(range.from))}&to=${enc(iso(range.to))}`,
  );
}

export async function responseTimes(
  lots: LotRef[],
  range: Range,
): Promise<ResponseTimesReport> {
  const result = await adminRead<ResponseTimesReport>(
    `/admin/analytics/response-times?from=${enc(iso(range.from))}&to=${enc(iso(range.to))}`,
  );
  const ids = new Set(lots.map((lot) => lot.id));
  return { ...result, by_lot: result.by_lot.filter((entry) => ids.has(entry.lot_id)) };
}

export type IncidentFilter = { type?: Incident["type"]; status?: Incident["status"]; lot_id?: string };

export async function listIncidents(
  range: Range,
  filter: IncidentFilter,
  page: { cursor?: string; limit: number },
): Promise<IncidentList> {
  const params = new URLSearchParams({
    from: iso(range.from),
    to: iso(range.to),
    limit: String(page.limit),
  });
  if (filter.type) params.set("type", filter.type);
  if (filter.status) params.set("status", filter.status);
  if (filter.lot_id) params.set("lot_id", filter.lot_id);
  if (page.cursor) params.set("cursor", page.cursor);
  return adminRead<IncidentList>(`/admin/incidents?${params.toString()}`);
}

export async function eventReport(
  event: Event,
): Promise<{ ok: true; data: EventReport } | { ok: false; status: 409 }> {
  const result = await adminCall<EventReport>(
    "GET",
    `/admin/reports/events/${enc(event.id)}`,
  );
  if (result.ok) return { ok: true, data: result.data };
  if (result.status === 409) return { ok: false, status: 409 };
  throw new Error(result.detail);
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
