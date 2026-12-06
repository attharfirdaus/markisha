import type {
  BlockRecord,
  BlockSnapshot,
  CameraRecord,
  LotRecord,
  LotSnapshot,
  SlotRecord,
  SlotState,
} from "./types.ts";
import { latestWire, wireMs } from "./time.ts";
import { occupancyPct, statusForPct } from "./status.ts";

export interface BlockSnapshotInput {
  block: BlockRecord;
  slots: SlotRecord[];
  camera: CameraRecord | undefined;
  stateFor: (slotId: string) => SlotState | undefined;
  now: Date;
  staleAfterSeconds: number;
}

export interface LotSnapshotInput {
  lot: LotRecord;
  blocks: BlockRecord[];
  slotsFor: (blockId: string) => SlotRecord[];
  cameraFor: (blockId: string) => CameraRecord | undefined;
  stateFor: (slotId: string) => SlotState | undefined;
  now: Date;
  staleAfterSeconds: number;
}

function freshness(
  camera: CameraRecord | undefined,
  now: Date,
  staleAfterSeconds: number,
): { stale: boolean; updatedAt: string | null } {
  const lastMs = wireMs(camera?.lastSeenAt);
  const stale = lastMs === null || now.getTime() - lastMs > staleAfterSeconds * 1000;
  return { stale, updatedAt: camera?.lastSeenAt ?? null };
}

function countedSlots(slots: SlotRecord[]): SlotRecord[] {
  return slots.filter((slot) => !slot.isReserved);
}

/** One block; counts are null while the block is stale (OQ-1, RB-07). */
export function computeBlockSnapshot(input: BlockSnapshotInput): BlockSnapshot {
  const slots = countedSlots(input.slots);
  const total = slots.length;
  const { stale, updatedAt } = freshness(input.camera, input.now, input.staleAfterSeconds);

  if (stale) {
    return {
      block_id: input.block.id,
      name: input.block.name,
      total_slots: total,
      occupied: null,
      free: null,
      status: "unavailable",
      updated_at: updatedAt,
      is_stale: true,
    };
  }

  let occupied = 0;
  for (const slot of slots) {
    if (input.stateFor(slot.id)?.occupied) occupied += 1;
  }
  const pct = occupancyPct(occupied, total);

  return {
    block_id: input.block.id,
    name: input.block.name,
    total_slots: total,
    occupied,
    free: total - occupied,
    status: statusForPct(pct),
    updated_at: updatedAt,
    is_stale: false,
  };
}

/**
 * Derived lot status. Counts come only from fresh blocks; a partly stale lot is `is_partial`
 * and an entirely stale lot is `unavailable` with null counts (OQ-1, RB-07).
 */
export function computeLotSnapshot(input: LotSnapshotInput): LotSnapshot {
  const blockSnapshots = input.blocks.map((block) =>
    computeBlockSnapshot({
      block,
      slots: input.slotsFor(block.id),
      camera: input.cameraFor(block.id),
      stateFor: input.stateFor,
      now: input.now,
      staleAfterSeconds: input.staleAfterSeconds,
    }),
  );

  const configuredTotal = input.blocks.reduce(
    (sum, block) => sum + countedSlots(input.slotsFor(block.id)).length,
    0,
  );

  const fresh = blockSnapshots.filter((block) => !block.is_stale);
  if (fresh.length === 0) {
    const updatedAt = blockSnapshots.reduce<string | null>(
      (latest, block) => latestWire(latest, block.updated_at),
      null,
    );
    return {
      lot_id: input.lot.id,
      name: input.lot.name,
      kind: input.lot.kind,
      total_slots: configuredTotal,
      occupied: null,
      free: null,
      occupancy_pct: null,
      status: "unavailable",
      updated_at: updatedAt,
      is_stale: true,
      is_partial: false,
      blocks: blockSnapshots,
    };
  }

  const total = fresh.reduce((sum, block) => sum + block.total_slots, 0);
  const occupied = fresh.reduce((sum, block) => sum + (block.occupied ?? 0), 0);
  const pct = occupancyPct(occupied, total);
  const updatedAt = fresh.reduce<string | null>(
    (latest, block) => latestWire(latest, block.updated_at),
    null,
  );

  return {
    lot_id: input.lot.id,
    name: input.lot.name,
    kind: input.lot.kind,
    total_slots: total,
    occupied,
    free: total - occupied,
    occupancy_pct: pct,
    status: statusForPct(pct),
    updated_at: updatedAt,
    is_stale: false,
    is_partial: fresh.length !== blockSnapshots.length,
    blocks: blockSnapshots,
  };
}
