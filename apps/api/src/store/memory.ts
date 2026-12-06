import { randomUUID } from "node:crypto";
import type {
  BlockRecord,
  CameraConfig,
  CameraHealth,
  CameraRecord,
  CameraSourceType,
  DisplayPayload,
  DisplayRecord,
  IncidentRecord,
  IncidentType,
  LotRecord,
  LotSnapshot,
  NotificationRecord,
  OfficerRecord,
  ShiftRecord,
  SlotObservationBatch,
  SlotRecord,
  SlotState,
  Thresholds,
} from "../domain/types.ts";
import { computeBlockSnapshot, computeLotSnapshot } from "../domain/snapshot.ts";
import { latestWire, toWire } from "../domain/time.ts";

const CONFIG_UPDATED = "2026-12-01T00:00:00Z";
const PATROL_OFFICER_ID = "c2a1b0d9-e8f7-4a6b-9c5d-4e3f2a1b0c9d";
const GATE_OFFICER_ID = "d3b2c1e0-f9a8-4b7c-8d6e-5f4a3b2c1d0e";

export type ObservationOutcome =
  | { kind: "unknown_camera" }
  | { kind: "unknown_slot"; slotId: string }
  | { kind: "conflict" }
  | {
      kind: "ok";
      duplicate: boolean;
      changedLot?: LotSnapshot;
      lotBecameFull: boolean;
    };

export interface NewIncident {
  type: IncidentType;
  lotId: string;
  blockId: string | null;
  startedAt: string;
  confirmedAt: string;
  eventId?: string | null;
}

export interface NewBlock {
  block: Omit<BlockRecord, "cameraId">;
  slotCount: number;
  reserved: number;
  occupied: number;
  observedAt: Date;
  source?: { type: CameraSourceType; uri: string };
}

function makeSlots(blockId: string, count: number, reserved: number): SlotRecord[] {
  return Array.from({ length: count }, (_, index) => {
    const column = index % 4;
    const row = Math.floor(index / 4);
    const x = 60 + column * 300;
    const y = 60 + row * 130;
    return {
      id: `${blockId}-a${String(index + 1).padStart(2, "0")}`,
      blockId,
      code: `A${String(index + 1).padStart(2, "0")}`,
      polygon: [
        [x, y],
        [x + 180, y],
        [x + 190, y + 90],
        [x - 10, y + 90],
      ] as [number, number][],
      isReserved: index < reserved,
      reservedLabel: index < reserved ? "Dekan" : null,
    };
  });
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * Prototype repository. The Postgres DDL lives in `apps/api/db/schema.sql`; this in-memory
 * implementation keeps the demo and tests independent of a database while preserving the
 * contract and the business rules.
 */
export class MemoryStore {
  readonly lots = new Map<string, LotRecord>();
  readonly blocks = new Map<string, BlockRecord>();
  readonly cameras = new Map<string, CameraRecord>();
  readonly slots = new Map<string, SlotRecord>();
  readonly slotStates = new Map<string, SlotState>();
  readonly displays = new Map<string, DisplayRecord>();
  readonly officers = new Map<string, OfficerRecord>();
  readonly shifts: ShiftRecord[] = [];
  readonly incidents = new Map<string, IncidentRecord>();
  readonly notifications = new Map<string, NotificationRecord>();
  readonly photos = new Map<string, Buffer>();

  private readonly observationHashes = new Map<string, string>();
  private readonly violationKeys = new Map<string, string>();

  constructor(now: Date = new Date()) {
    this.seed(now);
  }

  private seed(now: Date): void {
    const fresh = new Date(now.getTime() - 60_000);
    const stale = new Date(now.getTime() - 300_000);

    this.addLot({
      id: "labtek-5",
      name: "Labtek V",
      kind: "faculty_lot",
      location: { lat: -6.8907, lng: 107.6101 },
      capacityOfficial: 40,
      isActive: true,
    });
    this.addLot({
      id: "labtek-8",
      name: "Labtek VIII",
      kind: "faculty_lot",
      location: { lat: -6.8919, lng: 107.6107 },
      capacityOfficial: 32,
      isActive: true,
    });
    this.addLot({
      id: "aula-timur",
      name: "Kantong Aula Timur",
      kind: "event_pocket",
      location: { lat: -6.891, lng: 107.6113 },
      capacityOfficial: 60,
      isActive: true,
    });
    this.addLot({
      id: "aula-barat",
      name: "Kantong Aula Barat",
      kind: "event_pocket",
      location: { lat: -6.8906, lng: 107.6108 },
      capacityOfficial: 60,
      isActive: true,
    });

    this.addBlock({
      block: { id: "labtek-5-b1", lotId: "labtek-5", name: "Blok 1 (utara)" },
      slotCount: 20,
      reserved: 2,
      occupied: 10,
      observedAt: fresh,
    });
    this.addBlock({
      block: { id: "labtek-5-b2", lotId: "labtek-5", name: "Blok 2 (selatan)" },
      slotCount: 18,
      reserved: 0,
      occupied: 11,
      observedAt: stale,
    });
    this.addBlock({
      block: { id: "labtek-8-b1", lotId: "labtek-8", name: "Blok 1" },
      slotCount: 16,
      reserved: 1,
      occupied: 14,
      observedAt: fresh,
    });
    this.addBlock({
      block: { id: "labtek-8-b2", lotId: "labtek-8", name: "Blok 2" },
      slotCount: 16,
      reserved: 0,
      occupied: 16,
      observedAt: fresh,
    });
    this.addBlock({
      block: { id: "aula-timur-b1", lotId: "aula-timur", name: "Kantong utama" },
      slotCount: 20,
      reserved: 0,
      occupied: 10,
      observedAt: fresh,
    });
    this.addBlock({
      block: { id: "aula-barat-b1", lotId: "aula-barat", name: "Kantong utama" },
      slotCount: 20,
      reserved: 0,
      occupied: 20,
      observedAt: fresh,
    });

    this.displays.set("gerbang-utara", {
      id: "gerbang-utara",
      name: "Layar Gerbang Utara",
      lots: [
        { lotId: "labtek-5", direction: "lurus" },
        { lotId: "labtek-8", direction: "kiri" },
      ],
    });
    this.displays.set("gerbang-timur", {
      id: "gerbang-timur",
      name: "Layar Gerbang Timur",
      lots: [
        { lotId: "aula-timur", direction: "kanan" },
        { lotId: "aula-barat", direction: "lurus" },
      ],
    });

    this.officers.set(PATROL_OFFICER_ID, {
      id: PATROL_OFFICER_ID,
      name: "Petugas Area",
      phoneE164: "+6281111111111",
      telegramChatId: "-100200300400",
      role: "patrol",
    });
    this.officers.set(GATE_OFFICER_ID, {
      id: GATE_OFFICER_ID,
      name: "Petugas Gerbang",
      phoneE164: "+6282222222222",
      telegramChatId: "-100200300401",
      role: "gate",
    });
    this.shifts.push({
      id: "5e6f7a8b-9c0d-4e1f-a2b3-c4d5e6f7a8b9",
      officerId: PATROL_OFFICER_ID,
      lotIds: ["labtek-5", "labtek-8", "aula-timur", "aula-barat"],
      startsAt: toWire(new Date(now.getTime() - 8 * 60 * 60 * 1000)),
      endsAt: toWire(new Date(now.getTime() + 8 * 60 * 60 * 1000)),
    });
  }

  private addLot(lot: LotRecord): void {
    this.lots.set(lot.id, lot);
  }

  private addBlock(input: NewBlock): void {
    const cameraId = `cam-${input.block.id}`;
    const block: BlockRecord = { ...input.block, cameraId };
    this.blocks.set(block.id, block);

    const camera: CameraRecord = {
      id: cameraId,
      blockId: block.id,
      source: input.source ?? { type: "rtsp", uri: `rtsp://127.0.0.1/${block.id}` },
      lastSeenAt: toWire(input.observedAt),
      health: "online" as CameraHealth,
      configUpdatedAt: CONFIG_UPDATED,
    };
    this.cameras.set(cameraId, camera);

    const slots = makeSlots(block.id, input.slotCount, input.reserved);
    let remaining = input.occupied;
    for (const [index, slot] of slots.entries()) {
      this.slots.set(slot.id, slot);
      let occupied = false;
      if (slot.isReserved) {
        occupied = index === 0;
      } else if (remaining > 0) {
        occupied = true;
        remaining -= 1;
      }
      this.slotStates.set(slot.id, {
        slotId: slot.id,
        occupied,
        confidence: 0.9,
        observedAt: toWire(input.observedAt),
      });
    }
  }

  lot(lotId: string): LotRecord | undefined {
    return this.lots.get(lotId);
  }

  block(blockId: string): BlockRecord | undefined {
    return this.blocks.get(blockId);
  }

  camera(cameraId: string): CameraRecord | undefined {
    return this.cameras.get(cameraId);
  }

  blocksForLot(lotId: string): BlockRecord[] {
    return [...this.blocks.values()].filter((block) => block.lotId === lotId);
  }

  slotsForBlock(blockId: string): SlotRecord[] {
    return [...this.slots.values()].filter((slot) => slot.blockId === blockId);
  }

  cameraForBlock(blockId: string): CameraRecord | undefined {
    const block = this.blocks.get(blockId);
    return block?.cameraId ? this.cameras.get(block.cameraId) : undefined;
  }

  stateFor(slotId: string): SlotState | undefined {
    return this.slotStates.get(slotId);
  }

  snapshotForLot(lotId: string, now: Date, staleAfterSeconds: number): LotSnapshot | undefined {
    const lot = this.lots.get(lotId);
    if (!lot || !lot.isActive) return undefined;
    return computeLotSnapshot({
      lot,
      blocks: this.blocksForLot(lotId),
      slotsFor: (blockId) => this.slotsForBlock(blockId),
      cameraFor: (blockId) => this.cameraForBlock(blockId),
      stateFor: (slotId) => this.slotStates.get(slotId),
      now,
      staleAfterSeconds,
    });
  }

  display(displayId: string, now: Date, staleAfterSeconds: number): DisplayPayload | undefined {
    const display = this.displays.get(displayId);
    if (!display) return undefined;
    const lots = display.lots.flatMap((entry) => {
      const snapshot = this.snapshotForLot(entry.lotId, now, staleAfterSeconds);
      return snapshot ? [{ direction: entry.direction, snapshot }] : [];
    });
    return {
      display_id: display.id,
      name: display.name,
      generated_at: toWire(now),
      lots,
    };
  }

  cameraConfig(cameraId: string, thresholds: Thresholds): CameraConfig | undefined {
    const camera = this.cameras.get(cameraId);
    if (!camera) return undefined;
    const block = this.blocks.get(camera.blockId);
    if (!block) return undefined;
    const lot = this.lots.get(block.lotId);
    if (!lot) return undefined;
    return {
      camera_id: camera.id,
      block_id: block.id,
      lot_id: lot.id,
      updated_at: camera.configUpdatedAt,
      slots: this.slotsForBlock(block.id).map((slot) => ({
        slot_id: slot.id,
        code: slot.code,
        polygon: slot.polygon,
        is_reserved: slot.isReserved,
      })),
      thresholds: {
        slot_overlap_threshold: thresholds.slot_overlap_threshold,
        slot_debounce_seconds: thresholds.slot_debounce_seconds,
        violation_minutes: thresholds.violation_minutes,
        camera_heartbeat_seconds: thresholds.camera_heartbeat_seconds,
      },
    };
  }

  recordObservation(
    cameraId: string,
    batch: SlotObservationBatch,
    now: Date,
    staleAfterSeconds: number,
  ): ObservationOutcome {
    const camera = this.cameras.get(cameraId);
    if (!camera) return { kind: "unknown_camera" };

    const hash = stableStringify(batch);
    const stored = this.observationHashes.get(batch.observation_id);
    if (stored !== undefined) {
      if (stored === hash) {
        return { kind: "ok", duplicate: true, lotBecameFull: false };
      }
      return { kind: "conflict" };
    }

    for (const slot of batch.slots) {
      const record = this.slots.get(slot.slot_id);
      if (!record || record.blockId !== camera.blockId) {
        return { kind: "unknown_slot", slotId: slot.slot_id };
      }
    }

    const block = this.blocks.get(camera.blockId);
    if (!block) return { kind: "unknown_camera" };
    const before = this.snapshotForLot(block.lotId, now, staleAfterSeconds);

    this.observationHashes.set(batch.observation_id, hash);
    const observedMs = Date.parse(batch.observed_at);
    for (const slot of batch.slots) {
      const existing = this.slotStates.get(slot.slot_id);
      if (!existing || Date.parse(existing.observedAt) <= observedMs) {
        this.slotStates.set(slot.slot_id, {
          slotId: slot.slot_id,
          occupied: slot.occupied,
          confidence: slot.confidence,
          observedAt: batch.observed_at,
        });
      }
    }
    camera.lastSeenAt = latestWire(camera.lastSeenAt, batch.observed_at);
    camera.health = "online";

    const after = this.snapshotForLot(block.lotId, now, staleAfterSeconds);
    const changed =
      before && after && JSON.stringify(before) !== JSON.stringify(after) ? after : undefined;
    const lotBecameFull = after?.status === "red" && before?.status !== "red";
    return { kind: "ok", duplicate: false, changedLot: changed, lotBecameFull };
  }

  createIncident(input: NewIncident): IncidentRecord {
    const incident: IncidentRecord = {
      id: randomUUID(),
      type: input.type,
      lotId: input.lotId,
      blockId: input.blockId,
      startedAt: input.startedAt,
      confirmedAt: input.confirmedAt,
      status: "open",
      photoRef: null,
      eventId: input.eventId ?? null,
    };
    this.incidents.set(incident.id, incident);
    return incident;
  }

  createNotification(incidentId: string, officerId: string, at: string): NotificationRecord {
    const notification: NotificationRecord = {
      id: randomUUID(),
      incidentId,
      officerId,
      channel: "telegram",
      sentAt: at,
      deliveredAt: null,
      acknowledgedAt: null,
      resolvedAt: null,
    };
    this.notifications.set(notification.id, notification);
    return notification;
  }

  officerOnDuty(lotId: string, at: Date): OfficerRecord | undefined {
    const ms = at.getTime();
    for (const shift of this.shifts) {
      if (!shift.lotIds.includes(lotId)) continue;
      if (!(Date.parse(shift.startsAt) <= ms && ms < Date.parse(shift.endsAt))) continue;
      const officer = this.officers.get(shift.officerId);
      if (officer?.role === "patrol") return officer;
    }
    return undefined;
  }

  incident(incidentId: string): IncidentRecord | undefined {
    return this.incidents.get(incidentId);
  }

  notification(notificationId: string): NotificationRecord | undefined {
    return this.notifications.get(notificationId);
  }

  acknowledgeNotification(
    notificationId: string,
    at: string,
  ): NotificationRecord | "not_found" | "conflict" {
    const notification = this.notifications.get(notificationId);
    if (!notification) return "not_found";
    if (notification.resolvedAt) return "conflict";
    if (notification.acknowledgedAt) return { ...notification };
    notification.acknowledgedAt = at;
    const incident = this.incidents.get(notification.incidentId);
    if (incident && incident.status === "open") incident.status = "acknowledged";
    return { ...notification };
  }

  resolveNotification(
    notificationId: string,
    at: string,
  ): NotificationRecord | "not_found" | "conflict" {
    const notification = this.notifications.get(notificationId);
    if (!notification) return "not_found";
    if (notification.resolvedAt) return { ...notification };
    if (!notification.acknowledgedAt) return "conflict";
    notification.resolvedAt = at;
    const incident = this.incidents.get(notification.incidentId);
    if (incident) {
      incident.status = "resolved";
      if (incident.photoRef) {
        this.photos.delete(incident.id);
        incident.photoRef = null;
      }
    }
    return { ...notification };
  }

  rememberViolation(key: string, incidentId: string): void {
    this.violationKeys.set(key, incidentId);
  }

  violationIncident(key: string): string | undefined {
    return this.violationKeys.get(key);
  }

  savePhoto(incidentId: string, bytes: Buffer): string {
    this.photos.set(incidentId, bytes);
    return `photos/${incidentId}.jpg`;
  }

  photo(incidentId: string): Buffer | undefined {
    return this.photos.get(incidentId);
  }
}
