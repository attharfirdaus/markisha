// Dummy admin backend: in-memory stand-in for /admin/* until apps/api implements them.
// ponytail: one process, lost on restart; swap each function for apiGet/apiSend against the contract paths.
import type { components } from "@markisha/contracts";
import { THRESHOLDS_SCHEMA } from "./contract";

export type Lot = components["schemas"]["Lot"];
export type Block = components["schemas"]["Block"];
export type Slot = components["schemas"]["Slot"];
export type SlotInput = components["schemas"]["SlotInput"];
export type Thresholds = components["schemas"]["Thresholds"];
export type Role = components["schemas"]["LoginResponse"]["roles"][number];

export const DEFAULT_THRESHOLDS = Object.fromEntries(
  Object.entries(THRESHOLDS_SCHEMA.properties).map(([k, v]) => [k, v.default]),
) as Thresholds;

// Perspective-ish row of six bays across a 1280×720 camera frame.
const bay = (i: number): [number, number][] => {
  const x = 150 + i * 170;
  return [
    [x, 330],
    [x + 150, 330],
    [x + 175, 600],
    [x - 15, 600],
  ];
};

function seed() {
  const lots: Lot[] = [
    { id: "labtek-5", name: "Labtek V", kind: "faculty_lot", location: { lat: -6.8907, lng: 107.6101 }, capacity_official: 40, is_active: true },
    { id: "labtek-8", name: "Labtek VIII", kind: "faculty_lot", location: { lat: -6.8899, lng: 107.6098 }, capacity_official: 30, is_active: true },
    { id: "aula-timur", name: "Kantong Aula Timur", kind: "event_pocket", location: { lat: -6.8935, lng: 107.6112 }, capacity_official: 45, is_active: true },
    { id: "aula-barat", name: "Kantong Aula Barat", kind: "event_pocket", location: { lat: -6.8936, lng: 107.6091 }, capacity_official: 35, is_active: true },
  ];
  const blocks: Block[] = [
    { id: "labtek-5-b1", lot_id: "labtek-5", name: "Blok utara", camera_id: "cam-labtek-5-a" },
    { id: "labtek-5-b2", lot_id: "labtek-5", name: "Blok selatan", camera_id: "cam-labtek-5-b" },
    { id: "labtek-8-b1", lot_id: "labtek-8", name: "Blok depan", camera_id: "cam-labtek-8-a" },
    { id: "aula-timur-b1", lot_id: "aula-timur", name: "Kantong timur", camera_id: null },
    { id: "aula-barat-b1", lot_id: "aula-barat", name: "Kantong barat", camera_id: "cam-aula-barat-a" },
  ];
  const slots = new Map<string, Slot[]>([
    [
      "labtek-5-b1",
      [0, 1, 2, 3, 4, 5].map((i) => {
        const code = `A0${i + 1}`;
        return {
          id: `labtek-5-b1-${code.toLowerCase()}`,
          block_id: "labtek-5-b1",
          code,
          polygon: bay(i),
          is_reserved: i === 0,
          reserved_label: i === 0 ? "Dekan" : null,
        };
      }),
    ],
  ]);
  return { lots, blocks, slots, thresholds: { ...DEFAULT_THRESHOLDS } };
}

const g = globalThis as { __markishaAdmin?: ReturnType<typeof seed> };
const db = (g.__markishaAdmin ??= seed());

export const listLots = () => db.lots;
export const getLot = (id: string) => db.lots.find((l) => l.id === id);
export const createLot = (lot: Lot) => void db.lots.push(lot);
export function patchLot(id: string, patch: Partial<Omit<Lot, "id">>) {
  const lot = getLot(id);
  if (lot) Object.assign(lot, patch);
}
/** Contract: 409 while blocks still reference the lot. */
export function deleteLot(id: string): "ok" | "conflict" {
  if (db.blocks.some((b) => b.lot_id === id)) return "conflict";
  db.lots = db.lots.filter((l) => l.id !== id);
  return "ok";
}

export const listBlocks = (lotId?: string) => db.blocks.filter((b) => !lotId || b.lot_id === lotId);
export const getBlock = (id: string) => db.blocks.find((b) => b.id === id);
export const listSlots = (blockId: string) => db.slots.get(blockId) ?? [];
export function replaceSlots(blockId: string, slots: SlotInput[]): Slot[] {
  const next = slots.map((s) => ({ ...s, block_id: blockId, reserved_label: s.reserved_label ?? null }));
  db.slots.set(blockId, next);
  return next;
}

export const getThresholds = () => db.thresholds;
export const putThresholds = (t: Thresholds) => void (db.thresholds = t);
