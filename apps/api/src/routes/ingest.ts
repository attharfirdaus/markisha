import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Deps } from "../deps.ts";
import type {
  IngestAck,
  NotificationRecord,
  OfficerRecord,
  TelegramOutbound,
} from "../domain/types.ts";
import { eventPhase } from "../domain/events.ts";
import { toWire } from "../domain/time.ts";
import { signAction } from "../lib/action-token.ts";
import { authenticateIngest } from "../lib/auth.ts";
import { parseObservationBatch, parseViolationReport } from "../lib/contract.ts";
import { parseMultipart } from "../lib/multipart.ts";
import { sendProblem } from "../lib/problem.ts";
import {
  eventEarlyWarningMessage,
  lotFullMessage,
  violationMessage,
  type MessageContext,
} from "../notifications/messages.ts";

const BASE = "/api/v1";

function messageContext(deps: Deps): MessageContext {
  return { baseUrl: deps.baseUrl, secret: deps.actionSecret, now: deps.now() };
}

function deny(reply: FastifyReply, request: FastifyRequest, status: 401 | 403): void {
  sendProblem(
    reply,
    request,
    status,
    status === 401 ? "Unauthorized" : "Forbidden",
    status === 401
      ? "A valid service token is required."
      : "The service token is not valid for this camera.",
  );
}

function ack(now: Date, duplicate: boolean, incidentId: string | null): IngestAck {
  return { received_at: toWire(now), duplicate, incident_id: incidentId };
}

/**
 * Delivery is best effort: the incident and notification are already persisted, so a Telegram
 * failure must not turn a successful ingest into a 500 (the detector would retry with the same
 * observation_id and the duplicate would never be resent).
 */
async function deliver(
  deps: Deps,
  notification: NotificationRecord,
  message: TelegramOutbound,
): Promise<void> {
  // A single UPT K3L group receives outside-marking reports only. Lot-full and event warnings
  // stay in the dashboard so the demo does not flood the group or hit Telegram rate limits.
  if (process.env.TELEGRAM_CHAT_ID && message.kind !== "violation") return;

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await deps.telegram.send(message);
      deps.store.markDelivered(notification.id, toWire(deps.now()));
      return;
    } catch (error) {
      lastError = error;
    }
  }
  console.error(
    `Telegram delivery failed for notification ${notification.id}:`,
    lastError instanceof Error ? lastError.message : lastError,
  );
}

async function notifyLotFull(
  deps: Deps,
  cameraId: string,
  observedAt: string,
): Promise<string | null> {
  const camera = deps.store.camera(cameraId);
  const block = camera ? deps.store.block(camera.blockId) : undefined;
  const lot = block ? deps.store.lot(block.lotId) : undefined;
  if (!camera || !block || !lot) return null;

  const now = deps.now();
  const incident = deps.store.createIncident({
    type: "lot_full",
    lotId: lot.id,
    blockId: null,
    startedAt: observedAt,
    confirmedAt: observedAt,
  });
  const officer = deps.store.officerOnDuty(lot.id, now);
  if (officer) {
    const notification = deps.store.createNotification(incident.id, officer.id, toWire(now));
    await deliver(
      deps,
      notification,
      lotFullMessage({ notification, officer, incident, lot, ctx: messageContext(deps) }),
    );
  }
  return incident.id;
}

/**
 * F-10/RB-14/RB-15: warn the area and gate officers once per pocket per cooldown while an
 * active event pocket stays at or above `event_warning_pct`.
 */
async function notifyEventEarlyWarnings(deps: Deps, cameraId: string, now: Date): Promise<void> {
  const camera = deps.store.camera(cameraId);
  const block = camera ? deps.store.block(camera.blockId) : undefined;
  const lot = block ? deps.store.lot(block.lotId) : undefined;
  if (!lot) return;

  const snapshot = deps.store.snapshotForLot(
    lot.id,
    now,
    deps.thresholds.stale_after_seconds,
  );
  if (!snapshot || snapshot.occupancy_pct === null) return;
  if (snapshot.occupancy_pct < deps.thresholds.event_warning_pct) return;

  for (const event of deps.store.listEvents()) {
    if (!event.affectedLotIds.includes(lot.id)) continue;
    if (eventPhase(event, now, deps.thresholds.event_mode_lead_minutes) !== "active") continue;
    if (
      !deps.store.earlyWarningAllowed(
        lot.id,
        now,
        deps.thresholds.event_warning_cooldown_minutes,
      )
    ) {
      continue;
    }

    const recipients: OfficerRecord[] = [];
    const patrol = deps.store.officerOnDuty(lot.id, now);
    if (patrol) recipients.push(patrol);
    const gate = deps.store.gateOfficerOnDuty(now);
    if (gate && !recipients.some((officer) => officer.id === gate.id)) recipients.push(gate);
    if (recipients.length === 0) continue;

    const incident = deps.store.createIncident({
      type: "event_early_warning",
      lotId: lot.id,
      blockId: null,
      startedAt: toWire(now),
      confirmedAt: toWire(now),
      eventId: event.id,
    });

    for (const officer of recipients) {
      const notification = deps.store.createNotification(incident.id, officer.id, toWire(now));
      await deliver(
        deps,
        notification,
        eventEarlyWarningMessage({
          notification,
          officer,
          incident,
          lot,
          event,
          occupancyPct: snapshot.occupancy_pct,
          thresholdPct: deps.thresholds.event_warning_pct,
          ctx: messageContext(deps),
        }),
      );
    }
    deps.store.markEarlyWarning(lot.id, toWire(now));
  }
}

export function registerIngestRoutes(app: FastifyInstance, deps: Deps): void {
  app.get<{ Params: { camera_id: string } }>(
    `${BASE}/ingest/cameras/:camera_id/config`,
    async (request, reply) => {
      const cameraId = request.params.camera_id;
      const denied = authenticateIngest(request, cameraId, deps.ingestAuth);
      if (denied) return deny(reply, request, denied);

      const config = deps.store.cameraConfig(cameraId, deps.thresholds);
      if (!config) {
        return sendProblem(reply, request, 404, "Not Found", `Camera '${cameraId}' does not exist.`);
      }
      return config;
    },
  );

  app.post<{ Params: { camera_id: string } }>(
    `${BASE}/ingest/cameras/:camera_id/observations`,
    async (request, reply) => {
      const cameraId = request.params.camera_id;
      const denied = authenticateIngest(request, cameraId, deps.ingestAuth);
      if (denied) return deny(reply, request, denied);

      const parsed = parseObservationBatch(request.body);
      if (!parsed.ok) {
        return sendProblem(reply, request, 400, "Bad Request", parsed.errors);
      }
      if (parsed.value.camera_id !== cameraId) {
        return sendProblem(
          reply,
          request,
          422,
          "Unprocessable Entity",
          "`camera_id` in the body must match the camera in the path.",
        );
      }

      const now = deps.now();
      const outcome = deps.store.recordObservation(
        cameraId,
        parsed.value,
        now,
        deps.thresholds.stale_after_seconds,
      );

      switch (outcome.kind) {
        case "unknown_camera":
          return sendProblem(reply, request, 404, "Not Found", `Camera '${cameraId}' does not exist.`);
        case "unknown_slot":
          return sendProblem(
            reply,
            request,
            422,
            "Unprocessable Entity",
            `Slot '${outcome.slotId}' does not belong to camera '${cameraId}'.`,
          );
        case "conflict":
          return sendProblem(
            reply,
            request,
            409,
            "Conflict",
            "This `observation_id` was already used with a different body.",
          );
        case "ok": {
          let incidentId: string | null = null;
          if (!outcome.duplicate) {
            await notifyEventEarlyWarnings(deps, cameraId, now);
          }
          if (outcome.lotBecameFull) {
            incidentId = await notifyLotFull(deps, cameraId, parsed.value.observed_at);
          }
          if (outcome.changedLot) {
            deps.bus.publish({
              type: "lot.snapshot.updated",
              emitted_at: toWire(now),
              data: outcome.changedLot,
            });
          }
          return ack(now, outcome.duplicate, incidentId);
        }
      }
    },
  );

  app.post<{ Params: { camera_id: string } }>(
    `${BASE}/ingest/cameras/:camera_id/violations`,
    async (request, reply) => {
      const cameraId = request.params.camera_id;
      const denied = authenticateIngest(request, cameraId, deps.ingestAuth);
      if (denied) return deny(reply, request, denied);

      if (!Buffer.isBuffer(request.body)) {
        return sendProblem(
          reply,
          request,
          400,
          "Bad Request",
          "Expected a multipart/form-data body.",
        );
      }

      let parts: ReturnType<typeof parseMultipart>;
      try {
        parts = parseMultipart(request.body, request.headers["content-type"] ?? "");
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Malformed multipart body.";
        return sendProblem(reply, request, 400, "Bad Request", detail);
      }

      const metadata = parts.get("metadata");
      const photo = parts.get("photo");
      if (!metadata || !photo) {
        return sendProblem(
          reply,
          request,
          400,
          "Bad Request",
          "Both `metadata` and `photo` parts are required.",
        );
      }

      let metadataBody: unknown;
      try {
        metadataBody = JSON.parse(metadata.data.toString("utf8"));
      } catch {
        return sendProblem(reply, request, 400, "Bad Request", "`metadata` must be valid JSON.");
      }

      const parsed = parseViolationReport(metadataBody);
      if (!parsed.ok) {
        return sendProblem(reply, request, 400, "Bad Request", parsed.errors);
      }

      const camera = deps.store.camera(cameraId);
      if (!camera) {
        return sendProblem(reply, request, 404, "Not Found", `Camera '${cameraId}' does not exist.`);
      }
      if (parsed.value.block_id !== camera.blockId) {
        return sendProblem(
          reply,
          request,
          422,
          "Unprocessable Entity",
          `Block '${parsed.value.block_id}' does not belong to camera '${cameraId}'.`,
        );
      }

      const block = deps.store.block(camera.blockId);
      const lot = block ? deps.store.lot(block.lotId) : undefined;
      if (!block || !lot) {
        return sendProblem(reply, request, 404, "Not Found", "Block or lot is not configured.");
      }

      const now = deps.now();
      const key = `${cameraId}:${parsed.value.track_id}:${parsed.value.started_at}`;
      const existing = deps.store.violationIncident(key);
      if (existing) return ack(now, true, existing);

      const incident = deps.store.createIncident({
        type: "outside_marking",
        lotId: lot.id,
        blockId: block.id,
        startedAt: parsed.value.started_at,
        confirmedAt: parsed.value.confirmed_at,
      });
      deps.store.savePhoto(incident.id, photo.data);

      const officer = deps.store.officerOnDuty(lot.id, now);
      if (officer) {
        const notification = deps.store.createNotification(incident.id, officer.id, toWire(now));
        const signedPhoto = signAction(deps.actionSecret, incident.id, "photo", now);
        const photoUrl = `${deps.baseUrl}${BASE}/officer/photos/${incident.id}?token=${signedPhoto.token}`;
        await deliver(
          deps,
          notification,
          violationMessage({
            notification,
            officer,
            incident,
            lot,
            block,
            photoUrl,
            ctx: messageContext(deps),
          }),
        );
      }

      deps.store.rememberViolation(key, incident.id);
      return ack(now, false, incident.id);
    },
  );
}
