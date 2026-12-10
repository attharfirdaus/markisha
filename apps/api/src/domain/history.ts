import type { LotKind } from "./types.ts";

const HOUR = 3_600_000;
const WIB_OFFSET = 7 * HOUR;

// Percent occupancy by WIB hour. A faculty lot fills for the morning and afternoon peaks and
// empties at night. Event pockets stay low because they are only used during events.
const WEEKDAY = [8, 6, 5, 5, 6, 12, 28, 58, 82, 88, 84, 76, 72, 80, 78, 66, 52, 38, 26, 18, 14, 11, 9, 8];
const WEEKEND = [5, 4, 4, 3, 4, 6, 10, 18, 28, 34, 38, 40, 38, 36, 34, 30, 26, 22, 18, 14, 12, 10, 8, 6];
const POCKET = [8, 6, 5, 5, 6, 8, 10, 14, 18, 22, 24, 22, 20, 18, 16, 14, 14, 16, 18, 20, 18, 14, 12, 10];

/** Stable pseudo-random in [0, 1) from a string key (FNV-1a). */
function noise(key: string): number {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * Synthetic historical occupancy for the demo. It gives the baseline predictor the same hour and
 * weekday history it expects without waiting for real camera data. Deterministic per lot and hour.
 */
export function syntheticOccupancyPct(lotId: string, kind: LotKind, ms: number): number {
  const wib = new Date(ms + WIB_OFFSET);
  const hour = wib.getUTCHours();
  const day = wib.getUTCDay();
  const weekend = day === 0 || day === 6;
  const base = kind === "event_pocket" ? POCKET[hour] : weekend ? WEEKEND[hour] : WEEKDAY[hour];
  const scale =
    kind === "event_pocket" ? 0.55 + noise(lotId) * 0.3 : 0.85 + noise(lotId) * 0.3;
  const jitter = (noise(`${lotId}:${Math.floor(ms / HOUR)}`) - 0.5) * 10;
  return Math.max(0, Math.min(100, round1(base * scale + jitter)));
}
