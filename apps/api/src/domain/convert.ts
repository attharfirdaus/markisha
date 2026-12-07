import type {
  Block,
  BlockRecord,
  Incident,
  IncidentRecord,
  Lot,
  LotRecord,
  Notification,
  NotificationRecord,
  Officer,
  OfficerRecord,
  Slot,
  SlotRecord,
} from "./types.ts";

export function toNotification(record: NotificationRecord): Notification {
  return {
    id: record.id,
    incident_id: record.incidentId,
    officer_id: record.officerId,
    channel: record.channel,
    sent_at: record.sentAt,
    delivered_at: record.deliveredAt,
    acknowledged_at: record.acknowledgedAt,
    resolved_at: record.resolvedAt,
  };
}

export function toIncident(record: IncidentRecord): Incident {
  return {
    id: record.id,
    type: record.type,
    lot_id: record.lotId,
    block_id: record.blockId,
    started_at: record.startedAt,
    confirmed_at: record.confirmedAt,
    status: record.status,
    photo_ref: record.photoRef,
    event_id: record.eventId,
  };
}

export function toBlock(record: BlockRecord): Block {
  return {
    id: record.id,
    lot_id: record.lotId,
    name: record.name,
    camera_id: record.cameraId,
  };
}

export function toSlot(record: SlotRecord): Slot {
  return {
    id: record.id,
    block_id: record.blockId,
    code: record.code,
    polygon: record.polygon,
    is_reserved: record.isReserved,
    reserved_label: record.reservedLabel,
  };
}

export function toLot(record: LotRecord): Lot {
  return {
    id: record.id,
    name: record.name,
    kind: record.kind,
    location: record.location,
    capacity_official: record.capacityOfficial,
    is_active: record.isActive,
  };
}

export function toOfficer(record: OfficerRecord): Officer {
  return {
    id: record.id,
    name: record.name,
    phone_e164: record.phoneE164,
    role: record.role,
  };
}
