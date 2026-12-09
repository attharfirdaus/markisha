import type {
  Block,
  BlockRecord,
  Event,
  EventRecord,
  Incident,
  IncidentRecord,
  Lot,
  LotRecord,
  Notification,
  NotificationRecord,
  Officer,
  OfficerRecord,
  PublicEvent,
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

export function toEvent(record: EventRecord): Event {
  return {
    id: record.id,
    name: record.name,
    starts_at: record.startsAt,
    ends_at: record.endsAt,
    affected_lot_ids: record.affectedLotIds,
    alternatives: record.alternatives.map((alternative) =>
      alternative.lotId
        ? { lot_id: alternative.lotId }
        : { label: alternative.label ?? "", note: alternative.note ?? null },
    ),
    announce_from: record.announceFrom,
    created_by: record.createdBy,
  };
}

export function toPublicEvent(record: EventRecord): PublicEvent {
  const event = toEvent(record);
  return {
    id: event.id,
    name: event.name,
    starts_at: event.starts_at,
    ends_at: event.ends_at,
    affected_lot_ids: event.affected_lot_ids,
    alternatives: event.alternatives,
    announce_from: event.announce_from,
  };
}
