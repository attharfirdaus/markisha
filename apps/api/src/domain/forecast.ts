import { jakartaHour, jakartaWeekday, mean, stddev } from "./reports.ts";
import { toWire } from "./time.ts";
import type { OccupancySample } from "./types.ts";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export type ForecastMethod = "seasonal_baseline" | "current";

export type ForecastPoint = {
  at: string;
  predictedFree: number;
  predictedOccupied: number;
  predictedOccupancyPct: number;
  freeLow: number;
  freeHigh: number;
  sampleCount: number;
};

export type ForecastResult = {
  method: ForecastMethod;
  points: ForecastPoint[];
};

const clampPct = (value: number) => Math.max(0, Math.min(100, value));
const round1 = (value: number) => Math.round(value * 10) / 10;

/** `YYYY-MM-DD` in Jakarta → UTC milliseconds at 00.00 WIB. */
export function jakartaDayStart(date: string): number {
  return Date.parse(`${date}T00:00:00+07:00`);
}

/** Add calendar days to a `YYYY-MM-DD` string without involving the host timezone. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Strict calendar date: `2026-02-30` is rejected instead of being normalised to March. */
export function isCalendarDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

/**
 * Seasonal baseline forecast. For each hour of the target Jakarta day, average the occupancy of
 * the same weekday and hour over the review window. When a weekday has fewer than two samples,
 * fall back to the same hour across all weekdays. The one-standard-deviation band becomes the
 * `free_low`/`free_high` range, inverted because more occupancy means fewer free slots.
 */
export function seasonalForecast(input: {
  samples: OccupancySample[];
  date: string;
  nowMs: number;
  reviewPeriodDays: number;
  totalSlots: number;
  currentFree: number;
}): ForecastResult {
  const dayStart = jakartaDayStart(input.date);
  const windowStart = input.nowMs - input.reviewPeriodDays * DAY_MS;
  const totalSlots = Math.max(0, input.totalSlots);
  const currentFree = Math.max(0, Math.min(totalSlots, input.currentFree));
  const recent = input.samples.filter((sample) => {
    const captured = Date.parse(sample.capturedAt);
    return captured >= windowStart && captured <= input.nowMs;
  });

  let anyHistory = false;
  const points: ForecastPoint[] = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const at = dayStart + hour * HOUR_MS;
    const targetHour = jakartaHour(at);
    const targetWeekday = jakartaWeekday(at);
    const sameHour = recent.filter((sample) => jakartaHour(Date.parse(sample.capturedAt)) === targetHour);
    const sameHourAndWeekday = sameHour.filter(
      (sample) => jakartaWeekday(Date.parse(sample.capturedAt)) === targetWeekday,
    );
    const history = sameHourAndWeekday.length >= 2 ? sameHourAndWeekday : sameHour;
    const averagePct = mean(history.map((sample) => sample.occupancyPct));

    if (averagePct === null || totalSlots === 0) {
      const occupied = totalSlots - currentFree;
      points.push({
        at: toWire(new Date(at)),
        predictedFree: currentFree,
        predictedOccupied: occupied,
        predictedOccupancyPct: totalSlots === 0 ? 0 : round1((occupied / totalSlots) * 100),
        freeLow: currentFree,
        freeHigh: currentFree,
        sampleCount: 0,
      });
      continue;
    }

    anyHistory = true;
    const deviation = stddev(history.map((sample) => sample.occupancyPct)) ?? 0;
    const predictedOccupied = Math.round((totalSlots * averagePct) / 100);
    const freeHigh = totalSlots - Math.round((totalSlots * clampPct(averagePct - deviation)) / 100);
    const freeLow = totalSlots - Math.round((totalSlots * clampPct(averagePct + deviation)) / 100);
    points.push({
      at: toWire(new Date(at)),
      predictedFree: totalSlots - predictedOccupied,
      predictedOccupied,
      predictedOccupancyPct: round1(averagePct),
      freeLow: Math.max(0, Math.min(totalSlots, freeLow)),
      freeHigh: Math.max(0, Math.min(totalSlots, freeHigh)),
      sampleCount: history.length,
    });
  }

  return { method: anyHistory ? "seasonal_baseline" : "current", points };
}
