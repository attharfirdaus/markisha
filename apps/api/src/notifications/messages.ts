import type {
  BlockRecord,
  EventRecord,
  IncidentRecord,
  LotRecord,
  NotificationRecord,
  OfficerRecord,
  TelegramOutbound,
} from "../domain/types.ts";
import { signAction } from "../lib/action-token.ts";

export interface MessageContext {
  baseUrl: string;
  secret: string;
  now: Date;
}

function wib(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function links(
  notification: NotificationRecord,
  ctx: MessageContext,
): TelegramOutbound["action_links"] {
  const acknowledge = signAction(ctx.secret, notification.id, "ack", ctx.now);
  const resolve = signAction(ctx.secret, notification.id, "resolve", ctx.now);
  return {
    acknowledge: `${ctx.baseUrl}/api/v1/officer/notifications/${notification.id}/acknowledge?token=${acknowledge.token}`,
    resolve: `${ctx.baseUrl}/api/v1/officer/notifications/${notification.id}/resolve?token=${resolve.token}`,
  };
}

export function violationMessage(args: {
  notification: NotificationRecord;
  officer: OfficerRecord;
  incident: IncidentRecord;
  lot: LotRecord;
  block: BlockRecord;
  photoUrl: string;
  ctx: MessageContext;
}): TelegramOutbound {
  const { notification, officer, incident, lot, block, photoUrl, ctx } = args;
  return {
    notification_id: notification.id,
    kind: "violation",
    recipient_officer_id: officer.id,
    chat_id: officer.telegramChatId,
    text: `Mobil di luar marka: ${lot.name}, ${block.name}, sejak ${wib(incident.startedAt)} WIB. Mohon tindak lanjut.`,
    photo_url: photoUrl,
    action_links: links(notification, ctx),
  };
}

export function lotFullMessage(args: {
  notification: NotificationRecord;
  officer: OfficerRecord;
  incident: IncidentRecord;
  lot: LotRecord;
  ctx: MessageContext;
}): TelegramOutbound {
  const { notification, officer, incident, lot, ctx } = args;
  return {
    notification_id: notification.id,
    kind: "lot_full",
    recipient_officer_id: officer.id,
    chat_id: officer.telegramChatId,
    text: `${lot.name} penuh (100%) sejak ${wib(incident.startedAt)} WIB. Mohon atur arus kendaraan.`,
    photo_url: null,
    action_links: links(notification, ctx),
  };
}

export function eventEarlyWarningMessage(args: {
  notification: NotificationRecord;
  officer: OfficerRecord;
  incident: IncidentRecord;
  lot: LotRecord;
  event: EventRecord;
  occupancyPct: number;
  thresholdPct: number;
  ctx: MessageContext;
}): TelegramOutbound {
  const { notification, officer, incident, lot, event, occupancyPct, thresholdPct, ctx } = args;
  return {
    notification_id: notification.id,
    kind: "event_early_warning",
    recipient_officer_id: officer.id,
    chat_id: officer.telegramChatId,
    text: `Peringatan dini acara ${event.name}: ${lot.name} sudah ${occupancyPct}% (ambang ${thresholdPct}%). Mohon siapkan arus kendaraan di area acara dan pos gerbang.`,
    photo_url: null,
    action_links: links(notification, ctx),
  };
}
