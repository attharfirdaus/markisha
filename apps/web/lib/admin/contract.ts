// Server-side validation against the contract's JSON Schemas (same files the API validates with).
import Ajv2020, { type ErrorObject } from "ajv/dist/2020.js";
import slug from "@markisha/contracts/schemas/common/slug.schema.json";
import lotId from "@markisha/contracts/schemas/common/lot-id.schema.json";
import geoPoint from "@markisha/contracts/schemas/common/geo-point.schema.json";
import polygon from "@markisha/contracts/schemas/common/polygon.schema.json";
import lotKind from "@markisha/contracts/schemas/domain/lot-kind.schema.json";
import lot from "@markisha/contracts/schemas/domain/lot.schema.json";
import lotPatch from "@markisha/contracts/schemas/domain/lot-patch.schema.json";
import thresholds from "@markisha/contracts/schemas/domain/thresholds.schema.json";
import slot from "@markisha/contracts/schemas/domain/slot.schema.json";
import slotInput from "@markisha/contracts/schemas/domain/slot-input.schema.json";
import slotReplace from "@markisha/contracts/schemas/domain/slot-replace-request.schema.json";
import loginRequest from "@markisha/contracts/schemas/domain/login-request.schema.json";
import uuid from "@markisha/contracts/schemas/common/uuid.schema.json";
import timestamp from "@markisha/contracts/schemas/common/timestamp.schema.json";
import eventAlternative from "@markisha/contracts/schemas/domain/event-alternative.schema.json";
import event from "@markisha/contracts/schemas/domain/event.schema.json";
import eventCreate from "@markisha/contracts/schemas/domain/event-create.schema.json";
import eventPatch from "@markisha/contracts/schemas/domain/event-patch.schema.json";

// No ajv-formats: the timestamp pattern already pins the wire format; uuids are server-made.
const ajv = new Ajv2020({ allErrors: true, strict: true, formats: { "date-time": true, uuid: true } });
const SCHEMAS = {
  lotKind, slug, lotId, geoPoint, polygon, lot, lotPatch, thresholds, slot, slotInput, slotReplace, loginRequest,
  uuid, timestamp, eventAlternative, event, eventCreate, eventPatch,
};
for (const s of Object.values(SCHEMAS)) ajv.addSchema(s);

export type SchemaName = keyof typeof SCHEMAS;
/** Field path ("name", "location.lat", "slots.2.code") → Indonesian message. */
export type FieldErrors = Record<string, string>;

function message(e: ErrorObject): string {
  const p = e.params as Record<string, unknown>;
  switch (e.keyword) {
    case "required":
      return "Wajib diisi.";
    case "minimum":
      return `Minimal ${p.limit}.`;
    case "maximum":
      return `Maksimal ${p.limit}.`;
    case "exclusiveMinimum":
      return `Harus lebih dari ${p.limit}.`;
    case "minLength":
      return p.limit === 1 ? "Wajib diisi." : `Minimal ${p.limit} karakter.`;
    case "maxLength":
      return `Maksimal ${p.limit} karakter.`;
    case "pattern":
      return "Hanya huruf kecil, angka, dan tanda hubung (contoh: labtek-5).";
    case "type":
      return p.type === "integer" ? "Harus bilangan bulat." : p.type === "number" ? "Harus berupa angka." : "Format tidak valid.";
    case "enum":
      return "Pilihan tidak valid.";
    case "minItems":
      return p.limit === 1 ? "Pilih minimal satu." : `Minimal ${p.limit} titik.`;
    case "uniqueItems":
      return "Ada pilihan yang dobel.";
    default:
      return "Nilai tidak valid.";
  }
}

/** Returns null when valid, else one message per field (first error wins). */
export function check(name: SchemaName, data: unknown): FieldErrors | null {
  const validate = ajv.getSchema(SCHEMAS[name].$id)!;
  if (validate(data)) return null;
  const out: FieldErrors = {};
  for (const e of validate.errors ?? []) {
    // anyOf branches (nullable fields) repeat the same path; keep the first, skip the anyOf summary.
    if (e.keyword === "anyOf") continue;
    const base = e.instancePath.slice(1).replaceAll("/", ".");
    const field = e.keyword === "required" ? [base, (e.params as { missingProperty: string }).missingProperty].filter(Boolean).join(".") : base;
    out[field || "_"] ??= message(e);
  }
  return out;
}

export const THRESHOLDS_SCHEMA = thresholds;
