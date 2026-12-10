import type { OccupancySample } from "./types.ts";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const WIB_OFFSET_MS = 7 * HOUR_MS;

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1]! + sorted[middle]!) / 2
    : sorted[middle]!;
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Population standard deviation; K2 treats the lots as the whole population. */
export function stddev(values: number[]): number | null {
  if (values.length === 0) return null;
  const average = mean(values);
  if (average === null) return null;
  const variance =
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function bucketStart(ms: number, granularity: "hour" | "day"): number {
  if (granularity === "hour") return Math.floor(ms / HOUR_MS) * HOUR_MS;
  // Daily buckets follow the Jakarta calendar, not UTC, matching the dashboard and peak-hour reports.
  return Math.floor((ms + WIB_OFFSET_MS) / DAY_MS) * DAY_MS - WIB_OFFSET_MS;
}

export function jakartaHour(ms: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  return Number(parts.find((part) => part.type === "hour")?.value ?? 0);
}

export function jakartaWeekday(ms: number): number {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
  }).format(new Date(ms));
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

/** Jakarta calendar date as `YYYY-MM-DD`. */
export function jakartaDate(ms: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ms));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * Historical baseline: average occupancy for the same hour and weekday, then the same hour,
 * over the review window. When history is still too short, the current free count is the fallback.
 */
export function baselinePrediction(input: {
  samples: OccupancySample[];
  targetMs: number;
  reviewPeriodDays: number;
  totalSlots: number;
  currentFree: number;
}): { predictedFree: number; method: "baseline" } {
  const windowStart = input.targetMs - input.reviewPeriodDays * DAY_MS;
  const recent = input.samples.filter((sample) => {
    const captured = Date.parse(sample.capturedAt);
    return captured >= windowStart && captured <= input.targetMs;
  });

  const targetHour = jakartaHour(input.targetMs);
  const targetWeekday = jakartaWeekday(input.targetMs);
  const sameHour = recent.filter((sample) => jakartaHour(Date.parse(sample.capturedAt)) === targetHour);
  const sameHourAndWeekday = sameHour.filter(
    (sample) => jakartaWeekday(Date.parse(sample.capturedAt)) === targetWeekday,
  );

  const history = sameHourAndWeekday.length > 0 ? sameHourAndWeekday : sameHour;
  const averagePct = mean(history.map((sample) => sample.occupancyPct));
  if (averagePct === null || input.totalSlots <= 0) {
    return { predictedFree: Math.max(0, input.currentFree), method: "baseline" };
  }

  const predicted = Math.round(input.totalSlots * (1 - averagePct / 100));
  return {
    predictedFree: Math.min(input.totalSlots, Math.max(0, predicted)),
    method: "baseline",
  };
}
