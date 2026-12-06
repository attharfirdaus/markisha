const MILLIS = /\.\d{3}Z$/;

/** RFC 3339 UTC with a `Z` suffix, no fractional seconds (N-10). */
export function toWire(date: Date): string {
  return date.toISOString().replace(MILLIS, "Z");
}

export function wireMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function latestWire(a: string | null, b: string | null): string | null {
  const am = wireMs(a);
  const bm = wireMs(b);
  if (am === null) return b;
  if (bm === null) return a;
  return am >= bm ? a : b;
}

export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}
