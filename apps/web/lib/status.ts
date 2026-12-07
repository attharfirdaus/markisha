import type { LotSnapshot } from "./public-data";

export type LotStatus = LotSnapshot["status"];

// RB-05 colour buckets. `level` drives the bar icon, so status never depends on colour alone (N-05).
export const STATUS: Record<LotStatus, { label: string; level: number }> = {
  dark_green: { label: "Sangat lega", level: 1 },
  light_green: { label: "Lega", level: 2 },
  yellow: { label: "Mulai ramai", level: 3 },
  orange: { label: "Hampir penuh", level: 4 },
  red: { label: "Penuh", level: 5 },
  unavailable: { label: "Data tidak tersedia", level: 0 },
};

export const STATUS_ORDER: LotStatus[] = ["dark_green", "light_green", "yellow", "orange", "red", "unavailable"];

export const STATUS_RANGE: Record<LotStatus, string> = {
  dark_green: "0–24%",
  light_green: "25–49%",
  yellow: "50–74%",
  orange: "75–99%",
  red: "100%",
  unavailable: "data basi",
};

// ponytail: public API has no thresholds endpoint; 120 s is the PRD §6 default of stale_after_seconds.
export const STALE_AFTER_MS = 120_000;

/**
 * Client-side guard for RB-07: a screen left open must not keep showing an old number
 * if updates stop arriving. `now` is null before hydration, then the server flag is trusted.
 */
export function freshView(lot: LotSnapshot, now: number | null): LotSnapshot {
  const tooOld = now !== null && (lot.updated_at === null || now - Date.parse(lot.updated_at) > STALE_AFTER_MS);
  if (!tooOld || lot.status === "unavailable") return lot;
  return { ...lot, status: "unavailable", is_stale: true, free: null, occupied: null, occupancy_pct: null };
}

export type Connection = "live" | "offline" | "lost";

/**
 * Page-level freshness (G3): `offline` as soon as the browser says so; `lost` once the newest
 * payload is older than stale_after_seconds, i.e. refreshes stopped arriving.
 */
export function connectionState(generatedAt: string, now: number | null, online: boolean): Connection {
  if (!online) return "offline";
  if (now !== null && now - Date.parse(generatedAt) > STALE_AFTER_MS) return "lost";
  return "live";
}
