import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Deps } from "../deps.ts";
import type { OfficerNotificationDetail } from "../domain/types.ts";
import { toIncident, toLot, toNotification } from "../domain/convert.ts";
import { toWire } from "../domain/time.ts";
import { actionKey, signAction, verifyAction, type Action } from "../lib/action-token.ts";
import { sendProblem } from "../lib/problem.ts";

const BASE = "/api/v1";

function authorized(
  deps: Deps,
  notificationId: string,
  token: string | undefined,
  actions: Action[],
): Action | null {
  const now = deps.now();
  for (const action of actions) {
    if (verifyAction(deps.actionSecret, notificationId, action, token, now)) return action;
  }
  return null;
}

function tokenOf(request: FastifyRequest<{ Querystring: { token?: string } }>): string | undefined {
  return request.query.token;
}

function rejectToken(reply: Parameters<typeof sendProblem>[0], request: FastifyRequest): void {
  sendProblem(reply, request, 401, "Unauthorized", "A valid, unused action token is required.");
}

export function registerOfficerRoutes(app: FastifyInstance, deps: Deps): void {
  app.get<{ Params: { notification_id: string }; Querystring: { token?: string } }>(
    `${BASE}/officer/notifications/:notification_id`,
    async (request, reply) => {
      const notificationId = request.params.notification_id;
      const action = authorized(deps, notificationId, tokenOf(request), ["view", "ack", "resolve"]);
      if (!action) return rejectToken(reply, request);

      const notification = deps.store.notification(notificationId);
      if (!notification) {
        return sendProblem(reply, request, 404, "Not Found", "Notification does not exist.");
      }
      const incident = deps.store.incident(notification.incidentId);
      const lot = incident ? deps.store.lot(incident.lotId) : undefined;
      if (!incident || !lot) {
        return sendProblem(reply, request, 404, "Not Found", "Incident is no longer available.");
      }
      const block = incident.blockId ? deps.store.block(incident.blockId) : undefined;

      let photoUrl: string | null = null;
      let photoExpiresAt: string | null = null;
      if (incident.photoRef && deps.store.photo(incident.id)) {
        const signed = signAction(deps.actionSecret, incident.id, "photo", deps.now());
        photoUrl = `${deps.baseUrl}${BASE}/officer/photos/${incident.id}?token=${signed.token}`;
        photoExpiresAt = signed.expiresAt;
      }

      const detail: OfficerNotificationDetail = {
        notification: toNotification(notification),
        incident: toIncident(incident),
        lot: toLot(lot),
        block_name: block?.name ?? null,
        photo_url: photoUrl,
        photo_url_expires_at: photoExpiresAt,
      };
      return detail;
    },
  );

  app.post<{ Params: { notification_id: string }; Querystring: { token?: string } }>(
    `${BASE}/officer/notifications/:notification_id/acknowledge`,
    async (request, reply) => {
      const notificationId = request.params.notification_id;
      const token = tokenOf(request);
      const action = authorized(deps, notificationId, token, ["ack"]);
      if (!action) return rejectToken(reply, request);
      const key = actionKey(notificationId, "ack", token ?? "");
      if (deps.usedActionTokens.has(key)) return rejectToken(reply, request);

      const result = deps.store.acknowledgeNotification(notificationId, toWire(deps.now()));
      if (result === "not_found") {
        return sendProblem(reply, request, 404, "Not Found", "Notification does not exist.");
      }
      if (result === "conflict") {
        return sendProblem(reply, request, 409, "Conflict", "Notification is already resolved.");
      }
      deps.usedActionTokens.add(key);
      return toNotification(result);
    },
  );

  app.post<{ Params: { notification_id: string }; Querystring: { token?: string } }>(
    `${BASE}/officer/notifications/:notification_id/resolve`,
    async (request, reply) => {
      const notificationId = request.params.notification_id;
      const token = tokenOf(request);
      const action = authorized(deps, notificationId, token, ["resolve"]);
      if (!action) return rejectToken(reply, request);
      const key = actionKey(notificationId, "resolve", token ?? "");
      if (deps.usedActionTokens.has(key)) return rejectToken(reply, request);

      const result = deps.store.resolveNotification(notificationId, toWire(deps.now()));
      if (result === "not_found") {
        return sendProblem(reply, request, 404, "Not Found", "Notification does not exist.");
      }
      if (result === "conflict") {
        return sendProblem(
          reply,
          request,
          409,
          "Conflict",
          "A notification must be acknowledged before it can be resolved.",
        );
      }
      deps.usedActionTokens.add(key);
      return toNotification(result);
    },
  );

  app.get<{ Params: { incident_id: string }; Querystring: { token?: string } }>(
    `${BASE}/officer/photos/:incident_id`,
    async (request, reply) => {
      const incidentId = request.params.incident_id;
      const token = tokenOf(request);
      if (!verifyAction(deps.actionSecret, incidentId, "photo", token, deps.now())) {
        return rejectToken(reply, request);
      }
      const incident = deps.store.incident(incidentId);
      const bytes = deps.store.photo(incidentId);
      if (!incident?.photoRef || !bytes) {
        return sendProblem(reply, request, 404, "Not Found", "Photo is no longer available.");
      }
      return reply.type("image/jpeg").send(bytes);
    },
  );
}
