// Public read model for the driver web (FE-PUB-02/04) and campus screens (FE-PUB-01).
// Lots, displays, events, event mode and predictions come from the API. The failure scenarios remain
// local so FE-PUB-03 QA (U4, G1, G3) still works without changing the server.
import type { components } from "@markisha/contracts";
import { cache } from "react";
import { ApiError, apiGet } from "./api";

type S = components["schemas"];
export type LotSnapshot = S["LotSnapshot"];
export type EventMode = S["EventMode"];
export type PublicEvent = S["PublicEvent"];
export type DisplayPayload = S["DisplayPayload"];
export type Prediction = S["Prediction"];
export type Forecast = S["Forecast"];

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

async function fetchEvents(from: number, to: number): Promise<PublicEvent[]> {
  const out: PublicEvent[] = [];
  let cursor: string | undefined;
  do {
    const res = await apiGet("/public/events", {
      query: { from: iso(from), to: iso(to), limit: 200, cursor },
    });
    out.push(...res.data);
    cursor = res.page.next_cursor ?? undefined;
  } while (cursor);
  return out;
}

/** Calendar: events overlapping [from, to), like GET /public/events. Scenario mode stays local. */
export async function getPublicEvents(
  scenario: Scenario = "normal",
  from = Date.now(),
  to = from + 90 * DAY,
): Promise<PublicEvent[]> {
  if (scenario !== "normal") return [];
  const { value } = await live(`events:${from}:${to}`, () => fetchEvents(from, to));
  return value;
}

export async function getEventMode(scenario: Scenario = "normal"): Promise<EventMode> {
  if (scenario !== "normal") {
    // Scenario mode is for lot freshness QA; keep the page deterministic without a live event feed.
    return { generated_at: iso(clockFor(scenario)), events: [] };
  }
  const { value } = await live("event-mode", () => apiGet("/public/event-mode"));
  return value;
}

async function predictionFor(lotId: string, eta: number): Promise<Prediction | null> {
  try {
    return await apiGet("/public/lots/{lot_id}/prediction", {
      path: { lot_id: lotId },
      query: { eta_minutes: eta },
    });
  } catch {
    return null;
  }
}

export async function getPredictions(scenario: Scenario = "normal"): Promise<Record<string, Prediction[]>> {
  if (scenario !== "normal") return {};
  const { lots } = await lotsFor("normal");
  const eligible = lots.filter((lot) => !lot.is_stale && !lot.is_partial);
  const entries = await Promise.all(
    eligible.map(async (lot) => {
      const list = (
        await Promise.all(ETA_OPTIONS.map((eta) => predictionFor(lot.lot_id, eta)))
      ).filter((prediction): prediction is Prediction => prediction !== null);
      return [lot.lot_id, list] as const;
    }),
  );
  return Object.fromEntries(entries.filter(([, list]) => list.length > 0));
}

async function forecastFor(lotId: string, date: string): Promise<Forecast | null> {
  try {
    return await apiGet("/public/lots/{lot_id}/forecast", {
      path: { lot_id: lotId },
      query: { date },
    });
  } catch {
    return null;
  }
}

/** Today's hourly forecast per lot. One extra API read per lot; the public page is dynamic anyway. */
export async function getForecasts(scenario: Scenario = "normal"): Promise<Record<string, Forecast>> {
  if (scenario !== "normal") return {};
  const { lots, now } = await lotsFor("normal");
  const date = new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);
  const entries = await Promise.all(
    lots.map(async (lot) => [lot.lot_id, await forecastFor(lot.lot_id, date)] as const),
  );
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, Forecast] => entry[1] !== null));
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
