import { randomUUID } from "node:crypto";
import type {
  BlockCreate,
  BlockPatch,
  BlockRecord,
  CameraConfig,
  CameraHealth,
  CameraRecord,
  CameraSourceType,
  DashboardRole,
  DashboardUserRecord,
  DisplayPayload,
  DisplayRecord,
  EventMode,
  EventPatch,
  EventRecord,
  IncidentRecord,
  IncidentType,
  Lot,
  LotPatch,
  LotRecord,
  LotSnapshot,
  NotificationRecord,
  OccupancySample,
  OfficerRecord,
  ShiftRecord,
  SlotInput,
  SlotObservationBatch,
  SlotRecord,
  SlotState,
  Thresholds,
} from "../domain/types.ts";
import { computeBlockSnapshot, computeLotSnapshot } from "../domain/snapshot.ts";
import { eventModeEntry, eventPhase } from "../domain/events.ts";
import { syntheticOccupancyPct } from "../domain/history.ts";
import { statusForPct } from "../domain/status.ts";
import { latestWire, toWire } from "../domain/time.ts";
import { DEFAULT_THRESHOLDS } from "../domain/thresholds.ts";
import { hashPassword, newSalt, verifyPassword } from "../lib/password.ts";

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

/** Tables in `db/schema.sql` that the store writes to (see `onChange`). */
export type Table =
  | "lots"
  | "blocks"
  | "cameras"
  | "slots"
  | "slot_states"
  | "dashboard_users"
  | "officers"
  | "shift_assignments"
  | "events"
  | "incidents"
  | "notifications"
  | "displays"
  | "thresholds"
  | "occupancy_history"
  | "slot_observations"
  | "violation_keys";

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
 * Working set of the API. Business rules run against these maps synchronously. Without
 * DATABASE_URL it is the whole store (demo, tests); with it, `store/pg.ts` loads the maps from
 * Postgres at start and writes every change back through `onChange`.
 */
export class MemoryStore {
  thresholds: Thresholds;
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
  readonly dashboardUsers = new Map<string, DashboardUserRecord>();
  readonly events = new Map<string, EventRecord>();
  readonly occupancySamples = new Map<string, OccupancySample>();

  readonly observationHashes = new Map<string, string>();
  readonly violationKeys = new Map<string, string>();
  readonly earlyWarningLastSent = new Map<string, string>();

  /**
   * Called after each change with the changed row's key. The persistence layer reads the row's
   * current value from the maps (gone = deleted); append-only tables also pass the row itself.
   */
  onChange?: (table: Table, key: string, row?: unknown) => void;

  private readonly seedHistory: boolean;

  constructor(
    now: Date = new Date(),
    options: { demoUsers?: boolean; seed?: boolean; seedHistory?: boolean } = {},
  ) {
    this.thresholds = { ...DEFAULT_THRESHOLDS };
    this.seedHistory = options.seedHistory ?? true;
    const demoUsers =
      options.demoUsers ??
      (process.env.NODE_ENV !== "production" || process.env.MARKISHA_DEMO_AUTH === "1");
    if (options.seed !== false) this.seed(now, demoUsers);
  }

  private changed(table: Table, key: string, row?: unknown): void {
    this.onChange?.(table, key, row);
  }

  private seed(now: Date, demoUsers: boolean): void {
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
    this.shifts.push({
      id: "6f7a8b9c-0d1e-4f2a-b3c4-d5e6f7a8b9c0",
      officerId: GATE_OFFICER_ID,
      lotIds: ["labtek-5", "labtek-8", "aula-timur", "aula-barat"],
      startsAt: toWire(new Date(now.getTime() - 8 * 60 * 60 * 1000)),
      endsAt: toWire(new Date(now.getTime() + 8 * 60 * 60 * 1000)),
    });

    if (this.seedHistory) this.seedOccupancyHistory(now);

    for (const lot of this.lots.values()) {
      const snapshot = this.snapshotForLot(lot.id, now, this.thresholds.stale_after_seconds);
      if (snapshot) this.recordOccupancy(snapshot, toWire(now));
    }

    if (demoUsers) {
      this.addDashboardUser("k3l", "Petugas UPT K3L", ["upt_k3l"]);
      this.addDashboardUser("satpam", "Kepala Satpam", ["head_security"]);
      this.addDashboardUser("pimpinan", "Pimpinan", ["leadership"]);
      this.addDashboardUser("admin", "Admin Sistem", ["system_admin"]);
    }
  }

  private seedOccupancyHistory(now: Date): void {
    const samples = this.thresholds.review_period_days * 24;
    for (const lot of this.lots.values()) {
      const total = this.configuredSlotCount(lot.id);
      if (total === 0) continue;
      for (let offset = samples; offset >= 1; offset -= 1) {
        const at = new Date(now.getTime() - offset * 3_600_000);
        const occupancyPct = syntheticOccupancyPct(lot.id, lot.kind, at.getTime());
        const occupied = Math.round((total * occupancyPct) / 100);
        this.recordOccupancy(
          {
            lot_id: lot.id,
            name: lot.name,
            kind: lot.kind,
            total_slots: total,
            occupied,
            free: total - occupied,
            occupancy_pct: occupancyPct,
            status: statusForPct(occupancyPct),
            updated_at: toWire(at),
            is_stale: false,
            is_partial: false,
            blocks: [],
          },
          toWire(at),
        );
      }
    }
  }

  private addDashboardUser(
    username: string,
    name: string,
    roles: DashboardRole[],
  ): void {
    const passwordSalt = newSalt();
    this.dashboardUsers.set(username, {
      id: randomUUID(),
      username,
      name,
      passwordSalt,
      passwordHash: hashPassword("markisha-demo", passwordSalt),
      roles,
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

  configuredSlotCount(lotId: string): number {
    return this.blocksForLot(lotId).reduce(
      (sum, block) =>
        sum + this.slotsForBlock(block.id).filter((slot) => !slot.isReserved).length,
      0,
    );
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
    this.changed("slot_observations", batch.observation_id, { cameraId, batch, hash });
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
        this.changed("slot_states", slot.slot_id);
      }
    }
    camera.lastSeenAt = latestWire(camera.lastSeenAt, batch.observed_at);
    camera.health = "online";
    this.changed("cameras", camera.id);

    const after = this.snapshotForLot(block.lotId, now, staleAfterSeconds);
    if (after) this.recordOccupancy(after, batch.observed_at);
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
    this.changed("incidents", incident.id);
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
    this.changed("notifications", notification.id);
    return notification;
  }

  markDelivered(notificationId: string, at: string): void {
    const notification = this.notifications.get(notificationId);
    if (!notification) return;
    notification.deliveredAt = at;
    this.changed("notifications", notificationId);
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

  gateOfficerOnDuty(at: Date): OfficerRecord | undefined {
    const ms = at.getTime();
    for (const shift of this.shifts) {
      if (!(Date.parse(shift.startsAt) <= ms && ms < Date.parse(shift.endsAt))) continue;
      const officer = this.officers.get(shift.officerId);
      if (officer?.role === "gate") return officer;
    }
    return undefined;
  }

  event(eventId: string): EventRecord | undefined {
    return this.events.get(eventId);
  }

  listEvents(): EventRecord[] {
    return [...this.events.values()].sort(
      (left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt),
    );
  }

  addEvent(event: EventRecord): EventRecord {
    this.events.set(event.id, event);
    this.changed("events", event.id);
    return event;
  }

  patchEvent(eventId: string, patch: EventPatch): EventRecord | "not_found" {
    const event = this.events.get(eventId);
    if (!event) return "not_found";
    if (patch.name !== undefined) event.name = patch.name;
    if (patch.starts_at !== undefined) event.startsAt = patch.starts_at;
    if (patch.ends_at !== undefined) event.endsAt = patch.ends_at;
    if (patch.affected_lot_ids !== undefined) event.affectedLotIds = patch.affected_lot_ids;
    if (patch.alternatives !== undefined) {
      event.alternatives = patch.alternatives.map((alternative) =>
        "lot_id" in alternative
          ? { lotId: alternative.lot_id }
          : { label: alternative.label, note: alternative.note ?? null },
      );
    }
    if (patch.announce_from !== undefined) event.announceFrom = patch.announce_from;
    this.changed("events", eventId);
    return event;
  }

  removeEvent(eventId: string): boolean {
    const removed = this.events.delete(eventId);
    if (removed) this.changed("events", eventId);
    return removed;
  }

  eventMode(now: Date, staleAfterSeconds: number): EventMode {
    const events = this.listEvents().flatMap((event) => {
      const phase = eventPhase(event, now, this.thresholds.event_mode_lead_minutes);
      if (!phase) return [];
      return [
        eventModeEntry(event, phase, (lotId) =>
          this.snapshotForLot(lotId, now, staleAfterSeconds),
        ),
      ];
    });
    return { generated_at: toWire(now), events };
  }

  recordOccupancy(snapshot: LotSnapshot, capturedAt: string): void {
    if (snapshot.occupancy_pct === null || snapshot.occupied === null) return;
    const key = `${snapshot.lot_id}:${capturedAt}`;
    if (this.occupancySamples.has(key)) return;
    this.occupancySamples.set(key, {
      lotId: snapshot.lot_id,
      capturedAt,
      occupied: snapshot.occupied,
      totalSlots: snapshot.total_slots,
      occupancyPct: snapshot.occupancy_pct,
      status: snapshot.status,
      isPartial: snapshot.is_partial,
    });
    this.changed("occupancy_history", key);
  }

  samplesForLot(lotId: string, fromMs: number, toMs: number): OccupancySample[] {
    return [...this.occupancySamples.values()]
      .filter((sample) => {
        const captured = Date.parse(sample.capturedAt);
        return sample.lotId === lotId && captured >= fromMs && captured < toMs;
      })
      .sort((left, right) => Date.parse(left.capturedAt) - Date.parse(right.capturedAt));
  }

  samplesInRange(fromMs: number, toMs: number): OccupancySample[] {
    return [...this.occupancySamples.values()]
      .filter((sample) => {
        const captured = Date.parse(sample.capturedAt);
        return captured >= fromMs && captured < toMs;
      })
      .sort((left, right) => Date.parse(left.capturedAt) - Date.parse(right.capturedAt));
  }

  earlyWarningAllowed(lotId: string, now: Date, cooldownMinutes: number): boolean {
    const last = this.earlyWarningLastSent.get(lotId);
    if (!last) return true;
    return now.getTime() - Date.parse(last) >= cooldownMinutes * 60_000;
  }

  markEarlyWarning(lotId: string, sentAt: string): void {
    this.earlyWarningLastSent.set(lotId, sentAt);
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
    this.changed("notifications", notificationId);
    const incident = this.incidents.get(notification.incidentId);
    if (incident && incident.status === "open") {
      incident.status = "acknowledged";
      this.changed("incidents", incident.id);
    }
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
    this.changed("notifications", notificationId);
    const incident = this.incidents.get(notification.incidentId);
    if (incident) {
      incident.status = "resolved";
      if (incident.photoRef) {
        this.photos.delete(incident.id);
        incident.photoRef = null;
      }
      this.changed("incidents", incident.id);
    }
    return { ...notification };
  }

  rememberViolation(key: string, incidentId: string): void {
    this.violationKeys.set(key, incidentId);
    this.changed("violation_keys", key, incidentId);
  }

  violationIncident(key: string): string | undefined {
    return this.violationKeys.get(key);
  }

  /** Photos stay in memory only (RB-09: temporary, never in the database); the ref is stored. */
  savePhoto(incidentId: string, bytes: Buffer): string {
    this.photos.set(incidentId, bytes);
    const ref = `photos/${incidentId}.jpg`;
    const incident = this.incidents.get(incidentId);
    if (incident) {
      incident.photoRef = ref;
      this.changed("incidents", incidentId);
    }
    return ref;
  }

  photo(incidentId: string): Buffer | undefined {
    return this.photos.get(incidentId);
  }

  authenticate(username: string, password: string): DashboardUserRecord | undefined {
    const user = this.dashboardUsers.get(username);
    if (!user) return undefined;
    return verifyPassword(password, user.passwordSalt, user.passwordHash) ? user : undefined;
  }

  listAllLots(): LotRecord[] {
    return [...this.lots.values()];
  }

  createLot(lot: Lot): LotRecord | "conflict" {
    if (this.lots.has(lot.id)) return "conflict";
    const record: LotRecord = {
      id: lot.id,
      name: lot.name,
      kind: lot.kind,
      location: lot.location,
      capacityOfficial: lot.capacity_official,
      isActive: lot.is_active,
    };
    this.lots.set(record.id, record);
    this.changed("lots", record.id);
    return record;
  }

  patchLot(lotId: string, patch: LotPatch): LotRecord | undefined {
    const lot = this.lots.get(lotId);
    if (!lot) return undefined;
    if (patch.name !== undefined) lot.name = patch.name;
    if (patch.kind !== undefined) lot.kind = patch.kind;
    if (patch.location !== undefined) lot.location = patch.location;
    if (patch.capacity_official !== undefined) lot.capacityOfficial = patch.capacity_official;
    if (patch.is_active !== undefined) lot.isActive = patch.is_active;
    this.changed("lots", lotId);
    return lot;
  }

  deleteLot(lotId: string): "ok" | "not_found" | "conflict" {
    if (!this.lots.has(lotId)) return "not_found";
    if ([...this.blocks.values()].some((block) => block.lotId === lotId)) return "conflict";
    if (
      [...this.events.values()].some(
        (event) =>
          event.affectedLotIds.includes(lotId) ||
          event.alternatives.some((alternative) => alternative.lotId === lotId),
      )
    ) {
      return "conflict";
    }
    if (
      [...this.displays.values()].some((display) =>
        display.lots.some((entry) => entry.lotId === lotId),
      )
    ) {
      return "conflict";
    }
    this.lots.delete(lotId);
    this.changed("lots", lotId);
    return "ok";
  }

  createBlock(
    lotId: string,
    input: BlockCreate,
  ): BlockRecord | "lot_not_found" | "conflict" | "invalid_camera" {
    if (!this.lots.has(lotId)) return "lot_not_found";
    if (this.blocks.has(input.id)) return "conflict";
    const cameraId = input.camera_id ?? null;
    if (cameraId !== null) {
      const camera = this.cameras.get(cameraId);
      if (!camera || camera.blockId !== input.id) return "invalid_camera";
    }
    const block: BlockRecord = { id: input.id, lotId, name: input.name, cameraId };
    this.blocks.set(block.id, block);
    this.changed("blocks", block.id);
    return block;
  }

  patchBlock(
    blockId: string,
    patch: BlockPatch,
  ): BlockRecord | "not_found" | "invalid_camera" {
    const block = this.blocks.get(blockId);
    if (!block) return "not_found";
    if (patch.camera_id !== undefined) {
      if (patch.camera_id !== null) {
        const camera = this.cameras.get(patch.camera_id);
        if (!camera || camera.blockId !== blockId) return "invalid_camera";
      }
      block.cameraId = patch.camera_id;
    }
    if (patch.name !== undefined) block.name = patch.name;
    this.changed("blocks", blockId);
    return block;
  }

  deleteBlock(blockId: string): "ok" | "not_found" | "conflict" {
    if (!this.blocks.has(blockId)) return "not_found";
    if ([...this.cameras.values()].some((camera) => camera.blockId === blockId)) {
      return "conflict";
    }
    for (const slot of this.slotsForBlock(blockId)) {
      this.slots.delete(slot.id);
      this.slotStates.delete(slot.id);
      this.changed("slots", slot.id);
      this.changed("slot_states", slot.id);
    }
    this.blocks.delete(blockId);
    this.changed("blocks", blockId);
    return "ok";
  }

  replaceSlots(
    blockId: string,
    inputs: SlotInput[],
  ): SlotRecord[] | "not_found" | "duplicate" {
    if (!this.blocks.has(blockId)) return "not_found";
    const ids = new Set<string>();
    const codes = new Set<string>();
    for (const input of inputs) {
      if (ids.has(input.id) || codes.has(input.code)) return "duplicate";
      const existing = this.slots.get(input.id);
      if (existing && existing.blockId !== blockId) return "duplicate";
      ids.add(input.id);
      codes.add(input.code);
    }

    for (const slot of this.slotsForBlock(blockId)) {
      if (!ids.has(slot.id)) {
        this.slots.delete(slot.id);
        this.slotStates.delete(slot.id);
        this.changed("slots", slot.id);
        this.changed("slot_states", slot.id);
      }
    }

    const next: SlotRecord[] = inputs.map((input) => ({
      id: input.id,
      blockId,
      code: input.code,
      polygon: input.polygon,
      isReserved: input.is_reserved,
      reservedLabel: input.is_reserved ? (input.reserved_label ?? null) : null,
    }));
    for (const slot of next) {
      this.slots.set(slot.id, slot);
      this.changed("slots", slot.id);
    }
    return next;
  }

  getThresholds(): Thresholds {
    return { ...this.thresholds };
  }

  putThresholds(next: Thresholds): Thresholds {
    Object.assign(this.thresholds, next);
    this.changed("thresholds", "singleton");
    return { ...this.thresholds };
  }
}
