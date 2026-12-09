import type { FastifyInstance } from "fastify";
import type { Deps } from "../deps.ts";
import type {
  EventReport,
  NotificationRecord,
  OccupancySeries,
  PeriodicReport,
  ResponseTimeStats,
} from "../domain/types.ts";
import { bucketStart, jakartaHour, mean, median, stddev } from "../domain/reports.ts";
import { toWire } from "../domain/time.ts";
import { sendProblem } from "../lib/problem.ts";
import { timeRange } from "../lib/query.ts";
import { requireRoles } from "../lib/roles.ts";

const BASE = "/api/v1";
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MAX_BUCKETS = 2_000;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function responseStats(
  deps: Deps,
  fromMs: number,
  toMs: number,
  lotId?: string,
): ResponseTimeStats {
  const incidents = [...deps.store.incidents.values()].filter((incident) => {
    const started = Date.parse(incident.startedAt);
    return (
      started >= fromMs &&
      started < toMs &&
      (lotId === undefined || incident.lotId === lotId)
    );
  });
  const byId = new Map(incidents.map((incident) => [incident.id, incident]));
  const byIncident = new Map<string, NotificationRecord[]>();
  for (const notification of deps.store.notifications.values()) {
    if (!byId.has(notification.incidentId)) continue;
    const list = byIncident.get(notification.incidentId) ?? [];
    list.push(notification);
    byIncident.set(notification.incidentId, list);
  }

  const k1: number[] = [];
  const k5: number[] = [];
  const k10: number[] = [];

  for (const [incidentId, notifications] of byIncident) {
    const incident = byId.get(incidentId);
    if (!incident) continue;

    const acknowledged = notifications.flatMap((notification) =>
      notification.acknowledgedAt
        ? [{ notification, at: Date.parse(notification.acknowledgedAt) }]
        : [],
    );
    if (acknowledged.length > 0) {
      const firstAck = Math.min(...acknowledged.map((entry) => entry.at));
      k1.push((firstAck - Date.parse(incident.startedAt)) / 1000);
    }

    const resolved = notifications.flatMap((notification) =>
      notification.acknowledgedAt && notification.resolvedAt
        ? [
            (Date.parse(notification.resolvedAt) -
              Date.parse(notification.acknowledgedAt)) /
              1000,
          ]
        : [],
    );
    if (resolved.length > 0) k5.push(Math.min(...resolved));

    for (const { notification, at } of acknowledged) {
      const officer = deps.store.officers.get(notification.officerId);
      if (incident.type === "event_early_warning" && officer?.role === "gate") {
        k10.push((at - Date.parse(notification.sentAt)) / 1000);
      }
    }
  }

  return {
    incident_count: incidents.length,
    k1_median_ack_seconds: median(k1),
    k5_median_resolve_seconds: median(k5),
    k10_median_gate_ack_seconds: median(k10),
  };
}

function violationsInBucket(
  deps: Deps,
  lotId: string,
  startMs: number,
  endMs: number,
): number {
  let count = 0;
  for (const incident of deps.store.incidents.values()) {
    if (incident.type !== "outside_marking" || incident.lotId !== lotId) continue;
    const started = Date.parse(incident.startedAt);
    if (started >= startMs && started < endMs) count += 1;
  }
  return count;
}

function buildSeries(
  deps: Deps,
  lotIds: string[],
  fromMs: number,
  toMs: number,
  granularity: "hour" | "day",
): OccupancySeries["series"] | { error: string } {
  const step = granularity === "hour" ? HOUR_MS : DAY_MS;
  const firstBucket = bucketStart(fromMs, granularity);
  const lastBucket = bucketStart(toMs - 1, granularity);
  const bucketCount = Math.floor((lastBucket - firstBucket) / step) + 1;
  if (bucketCount > MAX_BUCKETS) {
    return { error: `The requested range has more than ${MAX_BUCKETS} ${granularity} buckets.` };
  }

  const selected = new Set(lotIds);
  const samples = deps.store.samplesInRange(fromMs, toMs).filter((sample) => selected.has(sample.lotId));
  const buckets = new Map<string, { sum: number; count: number; max: number }>();
  for (const sample of samples) {
    const start = bucketStart(Date.parse(sample.capturedAt), granularity);
    const key = `${sample.lotId}:${start}`;
    const bucket = buckets.get(key) ?? { sum: 0, count: 0, max: 0 };
    bucket.sum += sample.occupancyPct;
    bucket.count += 1;
    bucket.max = Math.max(bucket.max, sample.occupancyPct);
    buckets.set(key, bucket);
  }

  return lotIds.map((lotId) => {
    const points: OccupancySeries["series"][number]["points"] = [];
    for (let start = firstBucket; start <= lastBucket; start += step) {
      const bucket = buckets.get(`${lotId}:${start}`);
      points.push({
        bucket_start: toWire(new Date(start)),
        avg_occupancy_pct: bucket ? round1(bucket.sum / bucket.count) : null,
        max_occupancy_pct: bucket ? round1(bucket.max) : null,
        violation_count: violationsInBucket(
          deps,
          lotId,
          Math.max(start, fromMs),
          Math.min(start + step, toMs),
        ),
      });
    }
    return { lot_id: lotId, points };
  });
}

function medianAckSeconds(
  notifications: NotificationRecord[],
): number | null {
  const values = notifications
    .filter((notification) => notification.acknowledgedAt)
    .map(
      (notification) =>
        (Date.parse(notification.acknowledgedAt!) - Date.parse(notification.sentAt)) / 1000,
    );
  return median(values);
}

export function registerReportRoutes(app: FastifyInstance, deps: Deps): void {
  app.get<{
    Querystring: { lot_id?: string; from?: string; to?: string; granularity?: string };
  }>(`${BASE}/admin/analytics/occupancy`, async (request, reply) => {
    const context = requireRoles(request, reply, deps, ["upt_k3l"]);
    if (!context) return;

    const now = deps.now();
    const range = timeRange(
      request.query.from,
      request.query.to,
      now.getTime() - deps.thresholds.review_period_days * DAY_MS,
      now.getTime(),
    );
    if (!range.ok) return sendProblem(reply, request, 400, "Bad Request", range.message);

    const granularity = request.query.granularity ?? "hour";
    if (granularity !== "hour" && granularity !== "day") {
      return sendProblem(
        reply,
        request,
        400,
        "Bad Request",
        "Query parameter 'granularity' must be 'hour' or 'day'.",
      );
    }

    let lotIds: string[];
    if (request.query.lot_id) {
      if (!deps.store.lot(request.query.lot_id)) {
        return sendProblem(
          reply,
          request,
          404,
          "Not Found",
          `Lot '${request.query.lot_id}' does not exist.`,
        );
      }
      lotIds = [request.query.lot_id];
    } else {
      lotIds = deps.store
        .listAllLots()
        .map((lot) => lot.id)
        .sort((left, right) => left.localeCompare(right));
    }

    const series = buildSeries(deps, lotIds, range.fromMs, range.toMs, granularity);
    if ("error" in series) {
      return sendProblem(reply, request, 400, "Bad Request", series.error);
    }
    return {
      granularity,
      from: toWire(new Date(range.fromMs)),
      to: toWire(new Date(range.toMs)),
      series,
    };
  });

  app.get<{ Querystring: { from?: string; to?: string } }>(
    `${BASE}/admin/analytics/imbalance`,
    async (request, reply) => {
      const context = requireRoles(request, reply, deps, ["upt_k3l"]);
      if (!context) return;
      const now = deps.now();
      const range = timeRange(
        request.query.from,
        request.query.to,
        now.getTime() - deps.thresholds.review_period_days * DAY_MS,
        now.getTime(),
      );
      if (!range.ok) return sendProblem(reply, request, 400, "Bad Request", range.message);

      // K2 compares faculty lots; event pockets have their own peak pattern and would skew the spread.
      const faculty = deps.store.listAllLots().filter((lot) => lot.kind === "faculty_lot");
      const step = HOUR_MS;
      const firstBucket = bucketStart(range.fromMs, "hour");
      const lastBucket = bucketStart(range.toMs - 1, "hour");
      const bucketCount = Math.floor((lastBucket - firstBucket) / step) + 1;
      if (bucketCount > MAX_BUCKETS) {
        return sendProblem(
          reply,
          request,
          400,
          "Bad Request",
          `The requested range has more than ${MAX_BUCKETS} hourly buckets.`,
        );
      }

      const samples = deps.store.samplesInRange(range.fromMs, range.toMs);
      const points: Array<{
        bucket_start: string;
        stddev_occupancy_pct: number | null;
        lot_count: number;
      }> = [];
      for (let start = firstBucket; start <= lastBucket; start += step) {
        const byLot = new Map<string, number[]>();
        for (const sample of samples) {
          const captured = Date.parse(sample.capturedAt);
          if (captured < start || captured >= start + step) continue;
          if (!faculty.some((lot) => lot.id === sample.lotId)) continue;
          const values = byLot.get(sample.lotId) ?? [];
          values.push(sample.occupancyPct);
          byLot.set(sample.lotId, values);
        }
        const averages = [...byLot.values()].map((values) => mean(values) ?? 0);
        const deviation = stddev(averages);
        points.push({
          bucket_start: toWire(new Date(start)),
          stddev_occupancy_pct: deviation === null ? null : round1(deviation),
          lot_count: averages.length,
        });
      }

      const deviations = points.flatMap((point) =>
        point.stddev_occupancy_pct === null ? [] : [point.stddev_occupancy_pct],
      );
      return {
        from: toWire(new Date(range.fromMs)),
        to: toWire(new Date(range.toMs)),
        interval_minutes: 60,
        points,
        mean_stddev_occupancy_pct:
          deviations.length > 0 ? round1(mean(deviations) ?? 0) : null,
      };
    },
  );

  app.get<{ Querystring: { from?: string; to?: string } }>(
    `${BASE}/admin/analytics/response-times`,
    async (request, reply) => {
      const context = requireRoles(request, reply, deps, ["upt_k3l", "head_security"]);
      if (!context) return;
      const now = deps.now();
      const range = timeRange(
        request.query.from,
        request.query.to,
        now.getTime() - deps.thresholds.review_period_days * DAY_MS,
        now.getTime(),
      );
      if (!range.ok) return sendProblem(reply, request, 400, "Bad Request", range.message);

      return {
        from: toWire(new Date(range.fromMs)),
        to: toWire(new Date(range.toMs)),
        overall: responseStats(deps, range.fromMs, range.toMs),
        by_lot: deps.store.listAllLots().map((lot) => ({
          lot_id: lot.id,
          stats: responseStats(deps, range.fromMs, range.toMs, lot.id),
        })),
      };
    },
  );

  app.get<{ Params: { event_id: string } }>(
    `${BASE}/admin/reports/events/:event_id`,
    async (request, reply) => {
      const context = requireRoles(request, reply, deps, ["upt_k3l"]);
      if (!context) return;
      const event = deps.store.event(request.params.event_id);
      if (!event) {
        return sendProblem(
          reply,
          request,
          404,
          "Not Found",
          `Event '${request.params.event_id}' does not exist.`,
        );
      }
      const now = deps.now();
      if (now.getTime() < Date.parse(event.endsAt)) {
        return sendProblem(
          reply,
          request,
          409,
          "Conflict",
          "The event report is available after the event ends.",
        );
      }

      const leadMs = deps.thresholds.event_mode_lead_minutes * 60_000;
      const fromMs = Date.parse(event.startsAt) - leadMs;
      const toMs = Date.parse(event.endsAt);

      const pockets = event.affectedLotIds.map((lotId) => {
        const samples = deps.store.samplesForLot(lotId, fromMs, toMs);
        const threshold = samples.find(
          (sample) => sample.occupancyPct >= deps.thresholds.event_warning_pct,
        );
        const full = samples.find((sample) => sample.occupancyPct >= 100);
        return {
          lot_id: lotId,
          threshold_reached_at: threshold?.capturedAt ?? null,
          full_at: full?.capturedAt ?? null,
        };
      });

      const alternatives = event.alternatives.flatMap((alternative) => {
        if (!alternative.lotId) return [];
        const samples = deps.store.samplesForLot(alternative.lotId, fromMs, toMs);
        const values = samples.map((sample) => sample.occupancyPct);
        return [
          {
            lot_id: alternative.lotId,
            avg_occupancy_pct: values.length > 0 ? round1(mean(values) ?? 0) : null,
            max_occupancy_pct: values.length > 0 ? round1(Math.max(...values)) : null,
          },
        ];
      });

      const warnings = [...deps.store.incidents.values()].filter(
        (incident) => incident.type === "event_early_warning" && incident.eventId === event.id,
      );
      const warningIds = new Set(warnings.map((incident) => incident.id));
      const warningNotifications = [...deps.store.notifications.values()].filter((notification) =>
        warningIds.has(notification.incidentId),
      );

      const report: EventReport = {
        event_id: event.id,
        generated_at: toWire(now),
        pockets,
        alternatives,
        early_warnings: {
          count: warnings.length,
          median_ack_seconds: medianAckSeconds(warningNotifications),
        },
        vehicles_entered_after_full: null,
      };
      return report;
    },
  );

  app.get<{ Querystring: { from?: string; to?: string } }>(
    `${BASE}/admin/reports/periodic`,
    async (request, reply) => {
      const context = requireRoles(request, reply, deps, ["upt_k3l", "leadership"]);
      if (!context) return;
      const now = deps.now();
      const range = timeRange(
        request.query.from,
        request.query.to,
        now.getTime() - deps.thresholds.review_period_days * DAY_MS,
        now.getTime(),
      );
      if (!range.ok) return sendProblem(reply, request, 400, "Bad Request", range.message);

      const lots = deps.store.listAllLots().map((lot) => {
        const samples = deps.store.samplesForLot(lot.id, range.fromMs, range.toMs);
        const values = samples.map((sample) => sample.occupancyPct);
        const byHour = new Map<number, number[]>();
        for (const sample of samples) {
          const hour = jakartaHour(Date.parse(sample.capturedAt));
          const bucket = byHour.get(hour) ?? [];
          bucket.push(sample.occupancyPct);
          byHour.set(hour, bucket);
        }
        let peakHour: number | null = null;
        let peakAverage = -1;
        for (const [hour, hourValues] of byHour) {
          const average = mean(hourValues) ?? 0;
          if (average > peakAverage) {
            peakAverage = average;
            peakHour = hour;
          }
        }

        return {
          lot_id: lot.id,
          avg_occupancy_pct: values.length > 0 ? round1(mean(values) ?? 0) : null,
          peak_hour: peakHour,
          violation_count: [...deps.store.incidents.values()].filter(
            (incident) =>
              incident.type === "outside_marking" &&
              incident.lotId === lot.id &&
              Date.parse(incident.startedAt) >= range.fromMs &&
              Date.parse(incident.startedAt) < range.toMs,
          ).length,
        };
      });

      const hourly = new Map<number, Map<string, number[]>>();
      for (const sample of deps.store.samplesInRange(range.fromMs, range.toMs)) {
        const hour = bucketStart(Date.parse(sample.capturedAt), "hour");
        const byLot = hourly.get(hour) ?? new Map<string, number[]>();
        const values = byLot.get(sample.lotId) ?? [];
        values.push(sample.occupancyPct);
        byLot.set(sample.lotId, values);
        hourly.set(hour, byLot);
      }
      const deviations: number[] = [];
      for (const byLot of hourly.values()) {
        if (byLot.size < 2) continue;
        const averages = [...byLot.values()].map((values) => mean(values) ?? 0);
        const deviation = stddev(averages);
        if (deviation !== null) deviations.push(deviation);
      }

      const report: PeriodicReport = {
        from: toWire(new Date(range.fromMs)),
        to: toWire(new Date(range.toMs)),
        generated_at: toWire(now),
        lots,
        mean_stddev_occupancy_pct:
          deviations.length > 0 ? round1(mean(deviations) ?? 0) : null,
        response_times: responseStats(deps, range.fromMs, range.toMs),
      };
      return report;
    },
  );
}
