import type { EventMode, EventRecord, LotSnapshot } from "./types.ts";
import { toPublicEvent } from "./convert.ts";

export type EventPhase = "announced" | "active";

const MINUTE_MS = 60_000;

/** Events are announced from `announce_from` and enter the active window before they start. */
export function eventPhase(
  event: EventRecord,
  now: Date,
  leadMinutes: number,
): EventPhase | null {
  const nowMs = now.getTime();
  const startsAt = Date.parse(event.startsAt);
  const endsAt = Date.parse(event.endsAt);
  const announceFrom = Date.parse(event.announceFrom);

  if (nowMs >= endsAt || nowMs < announceFrom) return null;
  return nowMs >= startsAt - leadMinutes * MINUTE_MS ? "active" : "announced";
}

export function eventOverlaps(event: EventRecord, fromMs: number, toMs: number): boolean {
  return Date.parse(event.startsAt) < toMs && Date.parse(event.endsAt) > fromMs;
}

export function eventModeEntry(
  event: EventRecord,
  phase: EventPhase,
  snapshotFor: (lotId: string) => LotSnapshot | undefined,
): EventMode["events"][number] {
  const internal: Array<{
    lot_id: string;
    name: string;
    free: number | null;
    status: LotSnapshot["status"];
  }> = [];
  const external: Array<{ label: string; note: string | null }> = [];

  for (const alternative of event.alternatives) {
    if (alternative.lotId) {
      const snapshot = snapshotFor(alternative.lotId);
      internal.push({
        lot_id: alternative.lotId,
        name: snapshot?.name ?? alternative.lotId,
        free: snapshot?.free ?? null,
        status: snapshot?.status ?? "unavailable",
      });
    } else if (alternative.label) {
      external.push({ label: alternative.label, note: alternative.note ?? null });
    }
  }

  // RB-13: UPT K3L chooses the alternatives; the system only orders internal ones by live free slots.
  internal.sort(
    (left, right) => (right.free ?? -1) - (left.free ?? -1) || left.name.localeCompare(right.name),
  );

  return {
    event: toPublicEvent(event),
    phase,
    alternatives: [...internal, ...external],
  };
}
