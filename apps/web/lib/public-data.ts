// Public read model for the driver web (FE-PUB-02) and campus screens (FE-PUB-01).
// Lots and displays come from the API. Events, event mode and predictions are not served by apps/api yet
// (contract: /public/events, /public/event-mode, /public/lots/{id}/prediction), so they stay dummy but are
// computed from the live lot counts.
import type { components } from "@markisha/contracts";
import { cache } from "react";
import { ApiError, apiGet } from "./api";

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

function publicEvents(now: number): PublicEvent[] {
  const today = new Date(now);
  const at = (days: number, utcHour: number) =>
    iso(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days, utcHour));
  return [
    {
      id: "4f1c2b3a-9d8e-4c7b-a6f5-0e1d2c3b4a59",
      name: "Sidang Terbuka Dies Natalis",
      starts_at: iso(Math.floor(now / 3_600_000) * 3_600_000 - 3_600_000),
      ends_at: iso(Math.floor(now / 3_600_000) * 3_600_000 + 4 * 3_600_000),
      affected_lot_ids: ["aula-timur"],
      alternatives: [{ lot_id: "labtek-8" }, { lot_id: "labtek-5" }, { label: "Sabuga", note: "Di luar area kajian; jalan kaki ±10 menit ke Aula." }],
      announce_from: iso(now - 3 * DAY),
    },
    {
      id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
      name: "Wisuda Desember",
      starts_at: at(3, 1),
      ends_at: at(3, 7),
      affected_lot_ids: ["aula-timur", "aula-barat"],
      alternatives: [{ lot_id: "labtek-8" }, { label: "Sabuga", note: "Di luar area kajian; jalan kaki ±10 menit ke Aula." }],
      announce_from: at(0, 1),
    },
    {
      id: "2b3c4d5e-6f70-4a81-92a3-b4c5d6e7f809",
      name: "Seminar Nasional Teknik Sipil",
      starts_at: at(9, 2),
      ends_at: at(9, 9),
      affected_lot_ids: ["aula-barat"],
      alternatives: [{ lot_id: "labtek-5" }],
      announce_from: at(6, 2),
    },
  ];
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

export async function getPublicEvents(): Promise<PublicEvent[]> {
  return publicEvents(Date.now());
}

// Mirrors the server rule in EventMode: announced from `announce_from`, active from 2 h before start
// (event_mode_lead_minutes) until end; internal alternatives sorted by free slots, then external text.
export async function getEventMode(scenario: Scenario = "normal"): Promise<EventMode> {
  const { lots: list, now } = await lotsFor(scenario);
  const lots = new Map(list.map((l) => [l.lot_id, l]));
  const LEAD_MS = 120 * 60_000;
  const events = publicEvents(now)
    .filter((e) => Date.parse(e.announce_from) <= now && Date.parse(e.ends_at) > now)
    .map((event) => {
      const internal = event.alternatives
        .filter((a): a is { lot_id: string } => "lot_id" in a)
        .map(({ lot_id }) => {
          const lot = lots.get(lot_id);
          return { lot_id, name: lot?.name ?? lot_id, free: lot?.free ?? null, status: lot?.status ?? "unavailable" };
        })
        .sort((a, b) => (b.free ?? -1) - (a.free ?? -1));
      const external = event.alternatives.filter((a) => "label" in a);
      return {
        event,
        phase: Date.parse(event.starts_at) - LEAD_MS <= now ? ("active" as const) : ("announced" as const),
        alternatives: [...internal, ...external],
      };
    });
  return { generated_at: iso(now), events };
}

// ponytail: naive baseline from current free slots until the API serves /public/lots/{id}/prediction.
export async function getPredictions(scenario: Scenario = "normal"): Promise<Record<string, Prediction[]>> {
  const { lots, now } = await lotsFor(scenario);
  const out: Record<string, Prediction[]> = {};
  for (const lot of lots) {
    if (lot.free === null) continue;
    const drift = lot.kind === "event_pocket" ? 0 : -1; // faculty lots keep filling in the morning
    out[lot.lot_id] = ETA_OPTIONS.map((eta) => ({
      lot_id: lot.lot_id,
      eta_minutes: eta,
      predicted_free: Math.max(0, (lot.free ?? 0) + drift * Math.round(eta / 5)),
      method: "baseline",
      generated_at: iso(now),
    }));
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
