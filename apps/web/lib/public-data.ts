// Public read model for the driver web (FE-PUB-02/04) and campus screens (FE-PUB-01).
// Lots and displays come from the API. Events, event mode and predictions are not served by apps/api yet
// (contract: /public/events, /public/event-mode, /public/lots/{id}/prediction), so they come from the shared
// event registry (lib/events.ts) and the dummy history (lib/history.ts), applied to the live lot counts.
import type { components } from "@markisha/contracts";
import { cache } from "react";
import { ApiError, apiGet } from "./api";
import { listEvents, phaseOf } from "./events";
import { historicalPct } from "./history";

type S = components["schemas"];
export type LotSnapshot = S["LotSnapshot"];
export type EventMode = S["EventMode"];
export type PublicEvent = S["PublicEvent"];
export type DisplayPayload = S["DisplayPayload"];
export type Prediction = S["Prediction"];

export const ETA_OPTIONS = [5, 10, 15] as const;

/**
 * `normal` reads the API. The others are dummy failure scenarios for FE-PUB-03 QA (U4, G1, G3), picked with
 * `?skenario=` on public pages:
 * - `sebagian`: one camera per multi-block lot is down (OQ-1, `is_partial`).
 * - `basi`: every camera is down; the server still answers (RB-07, all `unavailable`).
 * - `terputus`: the client stopped receiving updates; the last payload is 5 minutes old (G3).
 */
export const SCENARIOS = ["normal", "sebagian", "basi", "terputus"] as const;
export type Scenario = (typeof SCENARIOS)[number];
export const toScenario = (v: unknown): Scenario => (SCENARIOS.includes(v as Scenario) ? (v as Scenario) : "normal");

// "terputus" freezes the payload in the past; everything else is generated now.
const clockFor = (scenario: Scenario) => Date.now() - (scenario === "terputus" ? 300_000 : 0);

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const ago = (now: number, seconds: number) => iso(now - seconds * 1000);
const DAY = 86_400_000;

function baseLots(now: number): LotSnapshot[] {
  return [
    {
      lot_id: "labtek-5",
      name: "Labtek V",
      kind: "faculty_lot",
      total_slots: 20,
      occupied: 14,
      free: 6,
      occupancy_pct: 70,
      status: "yellow",
      updated_at: ago(now, 8),
      is_stale: false,
      is_partial: true,
      blocks: [
        { block_id: "labtek-5-b1", name: "Blok utara", total_slots: 20, occupied: 14, free: 6, status: "yellow", updated_at: ago(now, 8), is_stale: false },
        { block_id: "labtek-5-b2", name: "Blok selatan", total_slots: 18, occupied: null, free: null, status: "unavailable", updated_at: ago(now, 190), is_stale: true },
      ],
    },
    {
      lot_id: "labtek-8",
      name: "Labtek VIII",
      kind: "faculty_lot",
      total_slots: 30,
      occupied: 6,
      free: 24,
      occupancy_pct: 20,
      status: "dark_green",
      updated_at: ago(now, 5),
      is_stale: false,
      is_partial: false,
      blocks: [
        { block_id: "labtek-8-b1", name: "Blok depan", total_slots: 16, occupied: 4, free: 12, status: "dark_green", updated_at: ago(now, 5), is_stale: false },
        { block_id: "labtek-8-b2", name: "Blok belakang", total_slots: 14, occupied: 2, free: 12, status: "dark_green", updated_at: ago(now, 6), is_stale: false },
      ],
    },
    {
      lot_id: "aula-timur",
      name: "Kantong Aula Timur",
      kind: "event_pocket",
      total_slots: 45,
      occupied: 45,
      free: 0,
      occupancy_pct: 100,
      status: "red",
      updated_at: ago(now, 3),
      is_stale: false,
      is_partial: false,
      blocks: [
        { block_id: "aula-timur-b1", name: "Blok utama", total_slots: 45, occupied: 45, free: 0, status: "red", updated_at: ago(now, 3), is_stale: false },
      ],
    },
    {
      lot_id: "aula-barat",
      name: "Kantong Aula Barat",
      kind: "event_pocket",
      total_slots: 40,
      occupied: null,
      free: null,
      occupancy_pct: null,
      status: "unavailable",
      updated_at: ago(now, 260),
      is_stale: true,
      is_partial: false,
      blocks: [
        { block_id: "aula-barat-b1", name: "Blok utama", total_slots: 40, occupied: null, free: null, status: "unavailable", updated_at: ago(now, 260), is_stale: true },
      ],
    },
  ];
}

function staleBlock(b: LotSnapshot["blocks"][number], now: number): LotSnapshot["blocks"][number] {
  return { ...b, occupied: null, free: null, status: "unavailable", is_stale: true, updated_at: ago(now, 300) };
}

// Same rule as the server (OQ-1): counts come from fresh blocks only; no fresh block means unavailable.
function fromBlocks(lot: LotSnapshot, blocks: LotSnapshot["blocks"]): LotSnapshot {
  const fresh = blocks.filter((b) => !b.is_stale);
  if (fresh.length === 0) {
    const updated_at = blocks.map((b) => b.updated_at).filter((t) => t !== null).sort().at(-1) ?? null;
    return { ...lot, blocks, occupied: null, free: null, occupancy_pct: null, status: "unavailable", is_stale: true, is_partial: false, updated_at };
  }
  const total = fresh.reduce((n, b) => n + b.total_slots, 0);
  const occupied = fresh.reduce((n, b) => n + (b.occupied ?? 0), 0);
  const pct = total === 0 ? 0 : Math.round((occupied / total) * 1000) / 10;
  const status: LotSnapshot["status"] =
    pct >= 100 ? "red" : pct >= 75 ? "orange" : pct >= 50 ? "yellow" : pct >= 25 ? "light_green" : "dark_green";
  return { ...lot, blocks, total_slots: total, occupied, free: total - occupied, occupancy_pct: pct, status, is_stale: false, is_partial: fresh.length < blocks.length };
}

function lotSnapshots(now: number, scenario: Scenario = "normal"): LotSnapshot[] {
  const lots = baseLots(now);
  if (scenario === "basi") return lots.map((l) => fromBlocks(l, l.blocks.map((b) => staleBlock(b, now))));
  if (scenario === "sebagian")
    return lots.map((l) => (l.blocks.length > 1 ? fromBlocks(l, l.blocks.map((b, i) => (i === 1 ? staleBlock(b, now) : b))) : l));
  return lots;
}

// Last good API answer per key. If the API stops answering, pages keep the old payload and its old
// timestamp, so the client shows the G3 banner and RB-07 marks lots unavailable instead of erroring.
const lastGood = new Map<string, { value: unknown; at: number }>();
async function live<T>(key: string, load: () => Promise<T>): Promise<{ value: T; at: number }> {
  try {
    const hit = { value: await load(), at: Date.now() };
    lastGood.set(key, hit);
    return hit;
  } catch (err) {
    const hit = lastGood.get(key) as { value: T; at: number } | undefined;
    if (hit && !(err instanceof ApiError && err.status === 404)) return hit;
    throw err;
  }
}

async function allLots(): Promise<LotSnapshot[]> {
  const out: LotSnapshot[] = [];
  let cursor: string | undefined;
  do {
    const res = await apiGet("/public/lots", { query: { limit: 200, cursor } });
    out.push(...res.data);
    cursor = res.page.next_cursor ?? undefined;
  } while (cursor);
  return out;
}

// One API read per request, shared by every getter on the page.
const lotsFor = cache(async (scenario: Scenario): Promise<{ lots: LotSnapshot[]; now: number }> => {
  if (scenario !== "normal") {
    const now = clockFor(scenario);
    return { lots: lotSnapshots(now, scenario), now };
  }
  const { value, at } = await live("lots", allLots);
  return { lots: value, now: at };
});

export async function getLotSnapshots(scenario: Scenario = "normal"): Promise<LotSnapshot[]> {
  return (await lotsFor(scenario)).lots;
}

const toPublic = ({ created_by: _, ...e }: ReturnType<typeof listEvents>[number]): PublicEvent => e;

// ponytail: public API has no thresholds; PRD §6 default event_mode_lead_minutes.
const LEAD_MINUTES = 120;

/** Calendar: events overlapping [from, to), like GET /public/events. */
export async function getPublicEvents(from = Date.now(), to = from + 90 * DAY): Promise<PublicEvent[]> {
  return listEvents(from, to).map(toPublic);
}

// Mirrors the server rule in EventMode: announced from `announce_from`, active from `event_mode_lead_minutes`
// before start until end; internal alternatives sorted by free slots, then external text (F-09, RB-13).
export async function getEventMode(scenario: Scenario = "normal"): Promise<EventMode> {
  const { lots: list, now } = await lotsFor(scenario);
  const lots = new Map(list.map((l) => [l.lot_id, l]));
  const events = listEvents(now)
    .filter((e) => Date.parse(e.announce_from) <= now)
    .map((e) => {
      const internal = e.alternatives
        .filter((a): a is { lot_id: string } => "lot_id" in a)
        .map(({ lot_id }) => {
          const lot = lots.get(lot_id);
          return { lot_id, name: lot?.name ?? lot_id, free: lot?.free ?? null, status: lot?.status ?? "unavailable" };
        })
        .sort((a, b) => (b.free ?? -1) - (a.free ?? -1));
      const external = e.alternatives.filter((a) => "label" in a);
      const phase = phaseOf(e, now, LEAD_MINUTES) === "active" ? ("active" as const) : ("announced" as const);
      return { event: toPublic(e), phase, alternatives: [...internal, ...external] };
    });
  return { generated_at: iso(now), events };
}

// Event pockets on event day fill well above their normal curve (PRD F-12: event days use the average of
// earlier event days). ponytail: flat 8 points of occupancy per 5 minutes until there is event history.
const EVENT_FILL_PER_5MIN = 8;

/**
 * Baseline prediction (F-12, `method: baseline`): current count moved by how much the historical average
 * for this hour and weekday changes between now and arrival. Same shape as /public/lots/{id}/prediction.
 */
export function predict(lot: LotSnapshot, eta: number, now: number, eventDay: boolean): Prediction | null {
  if (lot.free === null || lot.occupied === null) return null;
  const deltaPct = eventDay
    ? EVENT_FILL_PER_5MIN * (eta / 5)
    : historicalPct(lot.lot_id, lot.kind, now + eta * 60_000) - historicalPct(lot.lot_id, lot.kind, now);
  const occupied = Math.round(lot.occupied + (lot.total_slots * deltaPct) / 100);
  const predicted_free = Math.max(0, Math.min(lot.total_slots, lot.total_slots - occupied));
  return { lot_id: lot.lot_id, eta_minutes: eta, predicted_free, method: "baseline", generated_at: iso(now) };
}

export async function getPredictions(scenario: Scenario = "normal"): Promise<Record<string, Prediction[]>> {
  const { lots, now } = await lotsFor(scenario);
  const eventLots = new Set(
    listEvents(now)
      .filter((e) => phaseOf(e, now, LEAD_MINUTES) === "active")
      .flatMap((e) => e.affected_lot_ids),
  );
  const out: Record<string, Prediction[]> = {};
  for (const lot of lots) {
    const list = ETA_OPTIONS.map((eta) => predict(lot, eta, now, eventLots.has(lot.lot_id))).filter((p) => p !== null);
    if (list.length) out[lot.lot_id] = list;
  }
  return out;
}

// Dummy screen for the failure scenarios only.
const DISPLAYS: Record<string, { name: string; lots: { lot_id: string; direction: string }[] }> = {
  "gerbang-utara": {
    name: "Gerbang Utara",
    lots: [
      { lot_id: "labtek-8", direction: "kanan" },
      { lot_id: "labtek-5", direction: "lurus" },
      { lot_id: "aula-timur", direction: "kiri" },
      { lot_id: "aula-barat", direction: "kiri" },
    ],
  },
};

export async function getDisplayPayload(displayId: string, scenario: Scenario = "normal"): Promise<DisplayPayload | null> {
  if (scenario === "normal") {
    try {
      return (await live(`display:${displayId}`, () => apiGet("/public/displays/{display_id}", { path: { display_id: displayId } }))).value;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  }
  const display = DISPLAYS[displayId];
  if (!display) return null;
  const now = clockFor(scenario);
  const lots = new Map(lotSnapshots(now, scenario).map((l) => [l.lot_id, l]));
  return {
    display_id: displayId,
    name: display.name,
    generated_at: iso(now),
    lots: display.lots.flatMap(({ lot_id, direction }) => {
      const snapshot = lots.get(lot_id);
      return snapshot ? [{ direction, snapshot }] : [];
    }),
  };
}
