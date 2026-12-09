// Dummy occupancy history (F-07, F-12). Deterministic, so the same bucket always reads the same value.
// ponytail: stands in for stored LotSnapshot history until apps/api serves /admin/analytics/* and
// /public/lots/{id}/prediction; delete once it does.

// Typical weekday occupancy (%) of a faculty lot by WIB hour.
const WEEKDAY = [4, 3, 3, 3, 4, 8, 18, 45, 74, 90, 94, 91, 80, 86, 84, 70, 50, 30, 16, 10, 8, 6, 5, 4];
const WIB_MS = 7 * 3_600_000;

/** Stable pseudo-random in [0, 1) from a string key (FNV-1a + xorshift). */
export function noise(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h ^= h << 13;
  h ^= h >>> 17;
  h ^= h << 5;
  return (h >>> 0) / 4294967296;
}

/** Historical average occupancy (%) of a lot at a moment: same WIB hour and weekday/weekend. */
export function historicalPct(lotId: string, kind: "faculty_lot" | "event_pocket", ms: number): number {
  const wib = new Date(ms + WIB_MS);
  const h = wib.getUTCHours();
  const frac = wib.getUTCMinutes() / 60;
  const curve = WEEKDAY[h] + (WEEKDAY[(h + 1) % 24] - WEEKDAY[h]) * frac;
  const weekend = wib.getUTCDay() === 0 || wib.getUTCDay() === 6;
  // Each lot fills to its own level; event pockets see little use outside events.
  const scale = (kind === "event_pocket" ? 0.25 : 0.8) + noise(lotId) * 0.25;
  return Math.min(100, curve * scale * (weekend ? 0.3 : 1));
}

/** One sampled bucket: the average plus day-to-day noise, clamped to 0..100. */
export function sampledPct(lotId: string, kind: "faculty_lot" | "event_pocket", ms: number): number {
  const jitter = (noise(`${lotId}:${Math.floor(ms / 3_600_000)}`) - 0.5) * 16;
  return Math.max(0, Math.min(100, historicalPct(lotId, kind, ms) + jitter));
}
