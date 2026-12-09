// Wire timestamps are UTC; everything shown to people is Asia/Jakarta (N-10).
const TZ = "Asia/Jakarta";

const clockFmt = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dateFmt = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const shortDateFmt = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });

export const clock = (ms: number | string) => clockFmt.format(new Date(ms));
export const longDate = (ms: number | string) => dateFmt.format(new Date(ms));

export function relativeAgo(iso: string | null, now: number): string {
  if (!iso) return "belum ada data";
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 10) return "baru saja";
  if (s < 60) return `${s} detik lalu`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} menit lalu`;
  return `pukul ${clock(iso)}`;
}

/** "Sab, 12 Des · 08.00–14.00 WIB", or with the end date when it spans days. */
export function eventRange(startIso: string, endIso: string): string {
  const sameDay = dayKeyFmt.format(new Date(startIso)) === dayKeyFmt.format(new Date(endIso));
  const start = `${shortDateFmt.format(new Date(startIso))} · ${clock(startIso)}`;
  const end = sameDay ? clock(endIso) : `${shortDateFmt.format(new Date(endIso))} · ${clock(endIso)}`;
  return `${start}–${end} WIB`;
}

export function daysUntil(iso: string, now: number): number {
  const day = (ms: number) => Date.parse(dayKeyFmt.format(new Date(ms)));
  return Math.round((day(Date.parse(iso)) - day(now)) / 86_400_000);
}

/** UTC wire timestamp → `datetime-local` value in WIB ("2026-12-12T08:00"). */
export const wibInput = (iso: string) => new Date(Date.parse(iso) + 7 * 3_600_000).toISOString().slice(0, 16);

/** Seconds → "4 mnt 5 dtk" / "45 dtk"; null → "–" (no data). */
export function duration(seconds: number | null): string {
  if (seconds === null) return "–";
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  return m === 0 ? `${s} dtk` : s % 60 === 0 ? `${m} mnt` : `${m} mnt ${s % 60} dtk`;
}

const dayMonthFmt = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, day: "numeric", month: "short" });
/** "12 Des" */
export const dayMonth = (ms: number | string) => dayMonthFmt.format(new Date(ms));
/** WIB hour of day, 0–23. */
export const wibHour = (ms: number | string) => new Date(new Date(ms).getTime() + 7 * 3_600_000).getUTCHours();
