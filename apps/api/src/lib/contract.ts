import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv";
import type {
  BlockCreate,
  BlockPatch,
  EventCreate,
  EventPatch,
  LoginRequest,
  Lot,
  LotPatch,
  SlotObservationBatch,
  SlotReplaceRequest,
  Thresholds,
  ViolationReport,
} from "../domain/types.ts";

const require = createRequire(import.meta.url);
const addFormats = require("ajv-formats") as (ajv: Ajv2020) => unknown;

const schemaRoot = new URL("../../../../packages/contracts/schemas/", import.meta.url);

function loadSchema(relativePath: string): object {
  return JSON.parse(readFileSync(new URL(relativePath, schemaRoot), "utf8")) as object;
}

const IDS = {
  uuid: "https://markisha.local/contracts/schemas/common/uuid.schema.json",
  slug: "https://markisha.local/contracts/schemas/common/slug.schema.json",
  timestamp: "https://markisha.local/contracts/schemas/common/timestamp.schema.json",
  boundingBox: "https://markisha.local/contracts/schemas/common/bounding-box.schema.json",
  geoPoint: "https://markisha.local/contracts/schemas/common/geo-point.schema.json",
  polygon: "https://markisha.local/contracts/schemas/common/polygon.schema.json",
  lotId: "https://markisha.local/contracts/schemas/common/lot-id.schema.json",
  lotKind: "https://markisha.local/contracts/schemas/domain/lot-kind.schema.json",
  lot: "https://markisha.local/contracts/schemas/domain/lot.schema.json",
  lotPatch: "https://markisha.local/contracts/schemas/domain/lot-patch.schema.json",
  block: "https://markisha.local/contracts/schemas/domain/block.schema.json",
  blockCreate: "https://markisha.local/contracts/schemas/domain/block-create.schema.json",
  blockPatch: "https://markisha.local/contracts/schemas/domain/block-patch.schema.json",
  slot: "https://markisha.local/contracts/schemas/domain/slot.schema.json",
  slotInput: "https://markisha.local/contracts/schemas/domain/slot-input.schema.json",
  slotReplace: "https://markisha.local/contracts/schemas/domain/slot-replace-request.schema.json",
  thresholds: "https://markisha.local/contracts/schemas/domain/thresholds.schema.json",
  eventAlternative: "https://markisha.local/contracts/schemas/domain/event-alternative.schema.json",
  event: "https://markisha.local/contracts/schemas/domain/event.schema.json",
  eventCreate: "https://markisha.local/contracts/schemas/domain/event-create.schema.json",
  eventPatch: "https://markisha.local/contracts/schemas/domain/event-patch.schema.json",
  loginRequest: "https://markisha.local/contracts/schemas/domain/login-request.schema.json",
  observationBatch: "https://markisha.local/contracts/schemas/ingest/slot-observation-batch.schema.json",
  violationReport: "https://markisha.local/contracts/schemas/ingest/violation-report.schema.json",
} as const;

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

for (const [file, id] of [
  ["common/uuid.schema.json", IDS.uuid],
  ["common/slug.schema.json", IDS.slug],
  ["common/timestamp.schema.json", IDS.timestamp],
  ["common/bounding-box.schema.json", IDS.boundingBox],
  ["common/geo-point.schema.json", IDS.geoPoint],
  ["common/polygon.schema.json", IDS.polygon],
  ["common/lot-id.schema.json", IDS.lotId],
  ["domain/lot-kind.schema.json", IDS.lotKind],
  ["domain/lot.schema.json", IDS.lot],
  ["domain/lot-patch.schema.json", IDS.lotPatch],
  ["domain/block.schema.json", IDS.block],
  ["domain/block-create.schema.json", IDS.blockCreate],
  ["domain/block-patch.schema.json", IDS.blockPatch],
  ["domain/slot.schema.json", IDS.slot],
  ["domain/slot-input.schema.json", IDS.slotInput],
  ["domain/slot-replace-request.schema.json", IDS.slotReplace],
  ["domain/thresholds.schema.json", IDS.thresholds],
  ["domain/event-alternative.schema.json", IDS.eventAlternative],
  ["domain/event.schema.json", IDS.event],
  ["domain/event-create.schema.json", IDS.eventCreate],
  ["domain/event-patch.schema.json", IDS.eventPatch],
  ["domain/login-request.schema.json", IDS.loginRequest],
  ["ingest/slot-observation-batch.schema.json", IDS.observationBatch],
  ["ingest/violation-report.schema.json", IDS.violationReport],
] as const) {
  const schema = loadSchema(file);
  const declared = (schema as { $id?: string }).$id;
  if (declared !== id) throw new Error(`Schema id mismatch for ${file}: ${declared}`);
  ajv.addSchema(schema);
}

function validator<T>(id: string): ValidateFunction<T> {
  const compiled = ajv.getSchema<T>(id);
  if (!compiled) throw new Error(`Schema not registered: ${id}`);
  return compiled;
}

const validateBatch = validator<SlotObservationBatch>(IDS.observationBatch);
const validateViolation = validator<ViolationReport>(IDS.violationReport);
const validateLogin = validator<LoginRequest>(IDS.loginRequest);
const validateLot = validator<Lot>(IDS.lot);
const validateLotPatch = validator<LotPatch>(IDS.lotPatch);
const validateBlockCreate = validator<BlockCreate>(IDS.blockCreate);
const validateBlockPatch = validator<BlockPatch>(IDS.blockPatch);
const validateSlotReplace = validator<SlotReplaceRequest>(IDS.slotReplace);
const validateThresholds = validator<Thresholds>(IDS.thresholds);
const validateEventCreate = validator<EventCreate>(IDS.eventCreate);
const validateEventPatch = validator<EventPatch>(IDS.eventPatch);

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: string };

function parse<T>(validate: ValidateFunction<T>, body: unknown): Validation<T> {
  if (!validate(body)) {
    return { ok: false, errors: ajv.errorsText(validate.errors, { separator: "; " }) };
  }
  return { ok: true, value: body as T };
}

/** Validates a request body against the committed contract schema (2020-12). */
export function parseObservationBatch(body: unknown): Validation<SlotObservationBatch> {
  return parse(validateBatch, body);
}

export function parseViolationReport(body: unknown): Validation<ViolationReport> {
  return parse(validateViolation, body);
}

export function parseLoginRequest(body: unknown): Validation<LoginRequest> {
  return parse(validateLogin, body);
}

export function parseLot(body: unknown): Validation<Lot> {
  return parse(validateLot, body);
}

export function parseLotPatch(body: unknown): Validation<LotPatch> {
  return parse(validateLotPatch, body);
}

export function parseBlockCreate(body: unknown): Validation<BlockCreate> {
  return parse(validateBlockCreate, body);
}

export function parseBlockPatch(body: unknown): Validation<BlockPatch> {
  return parse(validateBlockPatch, body);
}

export function parseSlotReplaceRequest(body: unknown): Validation<SlotReplaceRequest> {
  return parse(validateSlotReplace, body);
}

export function parseThresholds(body: unknown): Validation<Thresholds> {
  return parse(validateThresholds, body);
}

export function parseEventCreate(body: unknown): Validation<EventCreate> {
  return parse(validateEventCreate, body);
}

export function parseEventPatch(body: unknown): Validation<EventPatch> {
  return parse(validateEventPatch, body);
}
