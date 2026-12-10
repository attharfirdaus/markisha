// Postgres persistence for MemoryStore (any Postgres 15+, e.g. Supabase or infra/docker-compose.yml).
// Start: apply db/schema.sql if missing, then load every table into the maps (or seed an empty DB).
// Run: every change the store reports is written back by a single serial writer, grouped per table.
// ponytail: the API process holds the working set, so run exactly one API instance per database;
// move reads to SQL (a real repository) if it ever needs to scale out or history outgrows memory.
import { readFile } from "node:fs/promises";
import pg from "pg";
import type {
  CameraRecord,
  DashboardUserRecord,
  EventRecord,
  IncidentRecord,
  NotificationRecord,
  OccupancySample,
  SlotObservationBatch,
} from "../domain/types.ts";
import { toWire } from "../domain/time.ts";
import { MemoryStore, type Table } from "./memory.ts";

// Wire format everywhere: timestamptz → "…Z" strings, numeric → number.
pg.types.setTypeParser(1184, (v) => toWire(new Date(v)));
pg.types.setTypeParser(1700, (v) => Number(v));

const SCHEMA = new URL("../../db/schema.sql", import.meta.url);
/** History kept in memory after a restart; older rows stay in the database. */
const HISTORY_DAYS = 92;
/** Observation ids remembered for idempotency after a restart (detector retries within minutes). */
const OBSERVATION_DAYS = 1;
const MAX_ATTEMPTS = 5;

type Row = Record<string, unknown>;
type Writer = {
  /** Current row for a key, or undefined when it was deleted. */
  row(store: MemoryStore, key: string, payload: unknown): Row | Row[] | undefined;
  upsert?: string;
  remove?: string;
};

/** `insert … select from jsonb_to_recordset($1)`: one statement per table per flush. */
const upsert = (table: string, cols: string, conflict: string, update: string) =>
  `insert into ${table} select * from jsonb_to_recordset($1) as x(${cols}) on conflict ${conflict} ${
    update ? `do update set ${update}` : "do nothing"
  }`;
const set = (cols: string) =>
  cols
    .split(",")
    .map((c) => c.trim().split(" ")[0])
    .map((c) => `${c} = excluded.${c}`)
    .join(", ");

const LOT = "id text, name text, kind text, lat double precision, lng double precision, capacity_official integer, is_active boolean";
const BLOCK = "id text, lot_id text, name text";
const CAMERA = "id text, block_id text, source_type text, source_uri text, last_seen_at timestamptz, health text, config_updated_at timestamptz";
const SLOT = "id text, block_id text, code text, polygon jsonb, is_reserved boolean, reserved_label text";
const STATE = "slot_id text, occupied boolean, confidence numeric, observed_at timestamptz";
const USER = "id uuid, username text, name text, password_salt text, password_hash text, roles text[]";
const OFFICER = "id uuid, name text, phone_e164 text, telegram_chat_id text, role text";
const SHIFT = "id uuid, officer_id uuid, lot_ids text[], starts_at timestamptz, ends_at timestamptz";
const EVENT = "id uuid, name text, starts_at timestamptz, ends_at timestamptz, announce_from timestamptz, affected_lot_ids text[], created_by text, created_at timestamptz";
const ALT = "id uuid, event_id uuid, lot_id text, label text, note text, position integer";
const INCIDENT = "id uuid, type text, lot_id text, block_id text, started_at timestamptz, confirmed_at timestamptz, status text, photo_ref text, event_id uuid";
const NOTIFICATION = "id uuid, incident_id uuid, officer_id uuid, channel text, sent_at timestamptz, delivered_at timestamptz, acknowledged_at timestamptz, resolved_at timestamptz";
const HISTORY = "lot_id text, captured_at timestamptz, occupied integer, total_slots integer, occupancy_pct numeric, status text, is_partial boolean";
const THRESHOLD_COLS = [
  "slot_overlap_threshold",
  "slot_debounce_seconds",
  "violation_minutes",
  "stale_after_seconds",
  "event_warning_pct",
  "event_warning_cooldown_minutes",
  "event_announce_days_before",
  "event_mode_lead_minutes",
  "review_period_days",
  "camera_heartbeat_seconds",
] as const;

/**
 * Write order respects foreign keys; deletes run in reverse first. `block_cameras` is a second pass
 * over blocks because blocks.camera_id and cameras.block_id point at each other.
 */
const ORDER = [
  "lots",
  "blocks",
  "cameras",
  "block_cameras",
  "slots",
  "slot_states",
  "dashboard_users",
  "officers",
  "shift_assignments",
  "events",
  "event_alternatives",
  "incidents",
  "violation_keys",
  "notifications",
  "displays",
  "display_lots",
  "thresholds",
  "occupancy_history",
  "slot_observations",
] as const;
type Group = (typeof ORDER)[number];

const WRITERS: Record<Group, Writer> = {
  lots: {
    row: (s, k) => {
      const l = s.lots.get(k);
      return l && { id: l.id, name: l.name, kind: l.kind, lat: l.location.lat, lng: l.location.lng, capacity_official: l.capacityOfficial, is_active: l.isActive };
    },
    upsert: upsert("lots (id, name, kind, lat, lng, capacity_official, is_active)", LOT, "(id)", `${set(LOT)}, updated_at = now()`),
    remove: "delete from lots where id = any($1)",
  },
  blocks: {
    row: (s, k) => {
      const b = s.blocks.get(k);
      return b && { id: b.id, lot_id: b.lotId, name: b.name };
    },
    upsert: upsert("blocks (id, lot_id, name)", BLOCK, "(id)", set(BLOCK)),
    remove: "delete from blocks where id = any($1)",
  },
  cameras: {
    row: (s, k) => {
      const c: CameraRecord | undefined = s.cameras.get(k);
      return c && { id: c.id, block_id: c.blockId, source_type: c.source.type, source_uri: c.source.uri, last_seen_at: c.lastSeenAt, health: c.health, config_updated_at: c.configUpdatedAt };
    },
    upsert: upsert("cameras", CAMERA, "(id)", set(CAMERA)),
    remove: "delete from cameras where id = any($1)",
  },
  block_cameras: {
    row: (s, k) => {
      const b = s.blocks.get(k);
      return b && { id: b.id, camera_id: b.cameraId };
    },
    upsert: "update blocks b set camera_id = x.camera_id from jsonb_to_recordset($1) as x(id text, camera_id text) where b.id = x.id",
  },
  slots: {
    row: (s, k) => {
      const sl = s.slots.get(k);
      return sl && { id: sl.id, block_id: sl.blockId, code: sl.code, polygon: sl.polygon, is_reserved: sl.isReserved, reserved_label: sl.reservedLabel };
    },
    upsert: upsert("slots", SLOT, "(id)", set(SLOT)),
    remove: "delete from slots where id = any($1)",
  },
  slot_states: {
    row: (s, k) => {
      const st = s.slotStates.get(k);
      return st && { slot_id: st.slotId, occupied: st.occupied, confidence: st.confidence, observed_at: st.observedAt };
    },
    upsert: upsert("slot_states", STATE, "(slot_id)", set(STATE)),
    remove: "delete from slot_states where slot_id = any($1)",
  },
  dashboard_users: {
    row: (s, k) => {
      const u: DashboardUserRecord | undefined = s.dashboardUsers.get(k);
      return u && { id: u.id, username: u.username, name: u.name, password_salt: u.passwordSalt, password_hash: u.passwordHash, roles: u.roles };
    },
    upsert: upsert("dashboard_users (id, username, name, password_salt, password_hash, roles)", USER, "(id)", set(USER)),
  },
  officers: {
    row: (s, k) => {
      const o = s.officers.get(k);
      return o && { id: o.id, name: o.name, phone_e164: o.phoneE164, telegram_chat_id: o.telegramChatId, role: o.role };
    },
    upsert: upsert("officers", OFFICER, "(id)", set(OFFICER)),
  },
  shift_assignments: {
    row: (s, k) => {
      const sh = s.shifts.find((x) => x.id === k);
      return sh && { id: sh.id, officer_id: sh.officerId, lot_ids: sh.lotIds, starts_at: sh.startsAt, ends_at: sh.endsAt };
    },
    upsert: upsert("shift_assignments", SHIFT, "(id)", set(SHIFT)),
  },
  events: {
    row: (s, k) => {
      const e: EventRecord | undefined = s.events.get(k);
      return e && { id: e.id, name: e.name, starts_at: e.startsAt, ends_at: e.endsAt, announce_from: e.announceFrom, affected_lot_ids: e.affectedLotIds, created_by: e.createdBy, created_at: e.createdAt };
    },
    upsert: upsert("events (id, name, starts_at, ends_at, announce_from, affected_lot_ids, created_by, created_at)", EVENT, "(id)", set(EVENT)),
    remove: "delete from events where id = any($1)",
  },
  // Replaced wholesale per event: delete the event's rows, insert the current list.
  event_alternatives: {
    row: (s, k) =>
      s.events.get(k)?.alternatives.map((a, position) => ({
        id: crypto.randomUUID(),
        event_id: k,
        lot_id: a.lotId ?? null,
        label: a.label ?? null,
        note: a.note ?? null,
        position,
      })) ?? [],
    upsert: upsert("event_alternatives", ALT, "(id)", ""),
    remove: "delete from event_alternatives where event_id = any($1::uuid[])",
  },
  incidents: {
    row: (s, k) => {
      const i: IncidentRecord | undefined = s.incidents.get(k);
      return i && { id: i.id, type: i.type, lot_id: i.lotId, block_id: i.blockId, started_at: i.startedAt, confirmed_at: i.confirmedAt, status: i.status, photo_ref: i.photoRef, event_id: i.eventId };
    },
    upsert: upsert("incidents (id, type, lot_id, block_id, started_at, confirmed_at, status, photo_ref, event_id)", INCIDENT, "(id)", set(INCIDENT)),
  },
  violation_keys: {
    row: (_s, k, incidentId) => ({ key: k, incident_id: incidentId }),
    upsert: upsert("violation_keys", "key text, incident_id uuid", "(key)", ""),
  },
  notifications: {
    row: (s, k) => {
      const n: NotificationRecord | undefined = s.notifications.get(k);
      return n && { id: n.id, incident_id: n.incidentId, officer_id: n.officerId, channel: n.channel, sent_at: n.sentAt, delivered_at: n.deliveredAt, acknowledged_at: n.acknowledgedAt, resolved_at: n.resolvedAt };
    },
    upsert: upsert("notifications", NOTIFICATION, "(id)", set(NOTIFICATION)),
  },
  displays: {
    row: (s, k) => {
      const d = s.displays.get(k);
      return d && { id: d.id, name: d.name };
    },
    upsert: upsert("displays", "id text, name text", "(id)", "name = excluded.name"),
    remove: "delete from displays where id = any($1)",
  },
  display_lots: {
    row: (s, k) => s.displays.get(k)?.lots.map((l, position) => ({ display_id: k, lot_id: l.lotId, direction: l.direction, position })) ?? [],
    upsert: upsert("display_lots", "display_id text, lot_id text, direction text, position integer", "(display_id, lot_id)", "direction = excluded.direction, position = excluded.position"),
    remove: "delete from display_lots where display_id = any($1)",
  },
  thresholds: {
    row: (s) => ({ ...s.thresholds }),
    upsert: `update thresholds t set ${THRESHOLD_COLS.map((c) => `${c} = x.${c}`).join(", ")} from jsonb_to_recordset($1) as x(${THRESHOLD_COLS.map((c) => `${c} numeric`).join(", ")})`,
  },
  occupancy_history: {
    row: (s, k) => {
      const o: OccupancySample | undefined = s.occupancySamples.get(k);
      return o && { lot_id: o.lotId, captured_at: o.capturedAt, occupied: o.occupied, total_slots: o.totalSlots, occupancy_pct: o.occupancyPct, status: o.status, is_partial: o.isPartial };
    },
    upsert: upsert("occupancy_history", HISTORY, "(lot_id, captured_at)", ""),
  },
  slot_observations: {
    row: (_s, k, p) => {
      const { cameraId, batch, hash } = p as { cameraId: string; batch: SlotObservationBatch; hash: string };
      return { observation_id: k, camera_id: cameraId, observed_at: batch.observed_at, payload: batch, payload_hash: hash };
    },
    upsert: upsert(
      "slot_observations (observation_id, camera_id, observed_at, payload, payload_hash)",
      "observation_id uuid, camera_id text, observed_at timestamptz, payload jsonb, payload_hash text",
      "(observation_id)",
      "",
    ),
  },
};

/** Store tables that also dirty a derived write group. */
const ALSO: Partial<Record<Table, Group[]>> = {
  blocks: ["blocks", "block_cameras"],
  events: ["events", "event_alternatives"],
  displays: ["displays", "display_lots"],
};

export class PgWriter {
  private dirty = new Map<Group, Map<string, { payload: unknown; attempts: number }>>();
  private running: Promise<void> | null = null;
  private retry: NodeJS.Timeout | null = null;
  private readonly pool: pg.Pool;
  private readonly store: MemoryStore;

  constructor(pool: pg.Pool, store: MemoryStore) {
    this.pool = pool;
    this.store = store;
  }

  mark(table: Table, key: string, payload?: unknown): void {
    for (const group of ALSO[table] ?? [table as Group]) {
      const keys = this.dirty.get(group) ?? new Map();
      keys.set(key, { payload, attempts: keys.get(key)?.attempts ?? 0 });
      this.dirty.set(group, keys);
    }
    this.schedule();
  }

  private schedule(): void {
    if (!this.running && !this.retry) setImmediate(() => void this.flush());
  }

  /** Writes everything pending, including rows marked meanwhile. Failed rows retry every 2 s. */
  flush(): Promise<void> {
    this.running ??= (async () => {
      while (this.dirty.size > 0) {
        if (await this.write()) continue;
        this.retry ??= setTimeout(() => {
          this.retry = null;
          void this.flush();
        }, 2000).unref();
        break;
      }
    })().finally(() => (this.running = null));
    return this.running;
  }

  /** One pass over the dirty rows; false when something failed and was requeued. */
  private async write(): Promise<boolean> {
    const batch = this.dirty;
    this.dirty = new Map();
    const failed = new Map<Group, Map<string, { payload: unknown; attempts: number }>>();
    const fail = (group: Group, keys: Map<string, { payload: unknown; attempts: number }>, err: unknown) => {
      const keep = new Map([...keys].filter(([, v]) => v.attempts + 1 < MAX_ATTEMPTS).map(([k, v]) => [k, { ...v, attempts: v.attempts + 1 }]));
      const dropped = keys.size - keep.size;
      console.error(`[db] write to ${group} failed (${(err as Error).message}); ${keep.size} row(s) will retry${dropped ? `, ${dropped} NOT SAVED after ${MAX_ATTEMPTS} attempts` : ""}`);
      if (keep.size) failed.set(group, keep);
    };

    // Deletes first, children before parents.
    for (const group of [...ORDER].reverse()) {
      const keys = batch.get(group);
      const writer = WRITERS[group];
      if (!keys || !writer.remove) continue;
      // event_alternatives / display_lots are cleared for every dirty parent, then re-inserted.
      const replaceAll = group === "event_alternatives" || group === "display_lots";
      const gone = [...keys.keys()].filter((k) => replaceAll || writer.row(this.store, k, keys.get(k)!.payload) === undefined);
      if (!gone.length) continue;
      try {
        await this.pool.query(writer.remove, [gone]);
      } catch (err) {
        fail(group, keys, err);
        batch.delete(group);
      }
    }
    for (const group of ORDER) {
      const keys = batch.get(group);
      const writer = WRITERS[group];
      if (!keys || !writer.upsert) continue;
      const rows = [...keys].flatMap(([k, v]) => writer.row(this.store, k, v.payload) ?? []);
      if (!rows.length) continue;
      try {
        await this.pool.query(writer.upsert, [JSON.stringify(rows)]);
      } catch (err) {
        fail(group, keys, err);
      }
    }
    for (const [group, keys] of failed) {
      const merged = this.dirty.get(group) ?? new Map();
      for (const [k, v] of keys) if (!merged.has(k)) merged.set(k, v);
      this.dirty.set(group, merged);
    }
    return failed.size === 0;
  }

  /** Marks every row the store holds, e.g. to write a freshly seeded store into an empty database. */
  markAll(): void {
    const s = this.store;
    for (const k of s.lots.keys()) this.mark("lots", k);
    for (const k of s.blocks.keys()) this.mark("blocks", k);
    for (const k of s.cameras.keys()) this.mark("cameras", k);
    for (const k of s.slots.keys()) this.mark("slots", k);
    for (const k of s.slotStates.keys()) this.mark("slot_states", k);
    for (const k of s.dashboardUsers.keys()) this.mark("dashboard_users", k);
    for (const k of s.officers.keys()) this.mark("officers", k);
    for (const sh of s.shifts) this.mark("shift_assignments", sh.id);
    for (const k of s.events.keys()) this.mark("events", k);
    for (const k of s.incidents.keys()) this.mark("incidents", k);
    for (const [k, v] of s.violationKeys) this.mark("violation_keys", k, v);
    for (const k of s.notifications.keys()) this.mark("notifications", k);
    for (const k of s.displays.keys()) this.mark("displays", k);
    this.mark("thresholds", "singleton");
    for (const k of s.occupancySamples.keys()) this.mark("occupancy_history", k);
  }
}

async function load(pool: pg.Pool, store: MemoryStore, now: Date): Promise<void> {
  const q = async <T extends Row>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
  const since = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

  for (const r of await q("select * from lots"))
    store.lots.set(r.id as string, {
      id: r.id as string,
      name: r.name as string,
      kind: r.kind as never,
      location: { lat: r.lat as number, lng: r.lng as number },
      capacityOfficial: r.capacity_official as number,
      isActive: r.is_active as boolean,
    });
  for (const r of await q("select * from blocks"))
    store.blocks.set(r.id as string, { id: r.id as string, lotId: r.lot_id as string, name: r.name as string, cameraId: (r.camera_id as string) ?? null });
  for (const r of await q("select * from cameras"))
    store.cameras.set(r.id as string, {
      id: r.id as string,
      blockId: r.block_id as string,
      source: { type: r.source_type as never, uri: r.source_uri as string },
      lastSeenAt: (r.last_seen_at as string) ?? null,
      health: r.health as never,
      configUpdatedAt: r.config_updated_at as string,
    });
  for (const r of await q("select * from slots order by block_id, code"))
    store.slots.set(r.id as string, {
      id: r.id as string,
      blockId: r.block_id as string,
      code: r.code as string,
      polygon: r.polygon as [number, number][],
      isReserved: r.is_reserved as boolean,
      reservedLabel: (r.reserved_label as string) ?? null,
    });
  for (const r of await q("select * from slot_states"))
    store.slotStates.set(r.slot_id as string, { slotId: r.slot_id as string, occupied: r.occupied as boolean, confidence: r.confidence as number, observedAt: r.observed_at as string });
  for (const r of await q("select * from dashboard_users where is_active"))
    store.dashboardUsers.set(r.username as string, {
      id: r.id as string,
      username: r.username as string,
      name: r.name as string,
      passwordSalt: r.password_salt as string,
      passwordHash: r.password_hash as string,
      roles: r.roles as never,
    });
  for (const r of await q("select * from officers"))
    store.officers.set(r.id as string, { id: r.id as string, name: r.name as string, phoneE164: r.phone_e164 as string, telegramChatId: r.telegram_chat_id as string, role: r.role as never });
  for (const r of await q("select * from shift_assignments order by starts_at"))
    store.shifts.push({ id: r.id as string, officerId: r.officer_id as string, lotIds: r.lot_ids as string[], startsAt: r.starts_at as string, endsAt: r.ends_at as string });

  const alternatives = new Map<string, EventRecord["alternatives"]>();
  for (const r of await q("select * from event_alternatives order by event_id, position")) {
    const list = alternatives.get(r.event_id as string) ?? [];
    list.push(r.lot_id ? { lotId: r.lot_id as string } : { label: r.label as string, note: (r.note as string) ?? null });
    alternatives.set(r.event_id as string, list);
  }
  for (const r of await q("select * from events"))
    store.events.set(r.id as string, {
      id: r.id as string,
      name: r.name as string,
      startsAt: r.starts_at as string,
      endsAt: r.ends_at as string,
      affectedLotIds: r.affected_lot_ids as string[],
      alternatives: alternatives.get(r.id as string) ?? [],
      announceFrom: r.announce_from as string,
      createdBy: r.created_by as string,
      createdAt: r.created_at as string,
    });

  for (const r of await q("select * from incidents order by started_at"))
    store.incidents.set(r.id as string, {
      id: r.id as string,
      type: r.type as never,
      lotId: r.lot_id as string,
      blockId: (r.block_id as string) ?? null,
      startedAt: r.started_at as string,
      confirmedAt: r.confirmed_at as string,
      status: r.status as never,
      // Photos lived in memory (RB-09), so they are gone after a restart.
      photoRef: null,
      eventId: (r.event_id as string) ?? null,
    });
  // RB-15 cooldown survives a restart: last early warning per pocket.
  for (const i of store.incidents.values())
    if (i.type === "event_early_warning" && (store.earlyWarningLastSent.get(i.lotId) ?? "") < i.confirmedAt) store.earlyWarningLastSent.set(i.lotId, i.confirmedAt);
  for (const r of await q("select * from violation_keys")) store.violationKeys.set(r.key as string, r.incident_id as string);
  for (const r of await q("select * from notifications order by sent_at"))
    store.notifications.set(r.id as string, {
      id: r.id as string,
      incidentId: r.incident_id as string,
      officerId: r.officer_id as string,
      channel: "telegram",
      sentAt: r.sent_at as string,
      deliveredAt: (r.delivered_at as string) ?? null,
      acknowledgedAt: (r.acknowledged_at as string) ?? null,
      resolvedAt: (r.resolved_at as string) ?? null,
    });

  const displayLots = await q("select * from display_lots order by display_id, position");
  for (const r of await q("select * from displays"))
    store.displays.set(r.id as string, {
      id: r.id as string,
      name: r.name as string,
      lots: displayLots.filter((l) => l.display_id === r.id).map((l) => ({ lotId: l.lot_id as string, direction: l.direction as string })),
    });

  const [t] = await q("select * from thresholds");
  if (t) for (const c of THRESHOLD_COLS) (store.thresholds as Record<string, number>)[c] = t[c] as number;

  for (const r of await q("select * from occupancy_history where captured_at >= $1 order by captured_at", [since(HISTORY_DAYS)]))
    store.occupancySamples.set(`${r.lot_id}:${r.captured_at}`, {
      lotId: r.lot_id as string,
      capturedAt: r.captured_at as string,
      occupied: r.occupied as number,
      totalSlots: r.total_slots as number,
      occupancyPct: r.occupancy_pct as number,
      status: r.status as never,
      isPartial: r.is_partial as boolean,
    });
  for (const r of await q("select observation_id, payload_hash from slot_observations where received_at >= $1", [since(OBSERVATION_DAYS)]))
    store.observationHashes.set(r.observation_id as string, r.payload_hash as string);
}

export interface PgStore {
  store: MemoryStore;
  writer: PgWriter;
  /** Flush pending writes and close the pool (graceful shutdown, tests). */
  close(): Promise<void>;
}

/** Opens the database, creating the schema and seed data on first use. */
export async function openPgStore(connectionString: string, now = new Date()): Promise<PgStore> {
  const pool = new pg.Pool({ connectionString, max: 4 });
  pool.on("error", (err) => console.error(`[db] idle client error: ${err.message}`));

  const { rows } = await pool.query<{ ok: string | null }>("select to_regclass('lots')::text as ok");
  if (!rows[0].ok) await pool.query(await readFile(SCHEMA, "utf8"));

  const empty = (await pool.query("select 1 from lots limit 1")).rowCount === 0;
  const store = new MemoryStore(now, { seed: empty });
  const writer = new PgWriter(pool, store);
  if (empty) {
    writer.markAll();
    await writer.flush();
  } else {
    await load(pool, store, now);
  }
  store.onChange = (table, key, row) => writer.mark(table, key, row);
  return {
    store,
    writer,
    close: async () => {
      await writer.flush();
      await pool.end();
    },
  };
}
