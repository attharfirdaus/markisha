import type { LotStatus } from "./types.ts";

/** Occupancy percentage rounded to one decimal, as used by the contract. */
export function occupancyPct(occupied: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((occupied / total) * 1000) / 10;
}

/** RB-05 colour boundaries. `unavailable` is set by the caller when data is stale. */
export function statusForPct(pct: number): LotStatus {
  if (pct >= 100) return "red";
  if (pct >= 75) return "orange";
  if (pct >= 50) return "yellow";
  if (pct >= 25) return "light_green";
  return "dark_green";
}
