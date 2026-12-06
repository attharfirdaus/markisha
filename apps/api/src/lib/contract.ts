import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { SlotObservationBatch, ViolationReport } from "../domain/types.ts";

const require = createRequire(import.meta.url);
const addFormats = require("ajv-formats") as (ajv: Ajv2020) => unknown;

const schemaRoot = new URL("../../../../packages/contracts/schemas/", import.meta.url);

function loadSchema(relativePath: string): object {
  return JSON.parse(readFileSync(new URL(relativePath, schemaRoot), "utf8")) as object;
}

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

for (const schema of [
  "common/uuid.schema.json",
  "common/slug.schema.json",
  "common/timestamp.schema.json",
  "common/bounding-box.schema.json",
]) {
  ajv.addSchema(loadSchema(schema));
}

const validateBatch = ajv.compile<SlotObservationBatch>(
  loadSchema("ingest/slot-observation-batch.schema.json"),
);
const validateViolation = ajv.compile<ViolationReport>(
  loadSchema("ingest/violation-report.schema.json"),
);

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: string };

function errorsText(): string {
  return ajv.errorsText(ajv.errors, { separator: "; " });
}

/** Validates a request body against the committed contract schema (2020-12). */
export function parseObservationBatch(body: unknown): Validation<SlotObservationBatch> {
  if (!validateBatch(body)) return { ok: false, errors: errorsText() };
  return { ok: true, value: body as SlotObservationBatch };
}

export function parseViolationReport(body: unknown): Validation<ViolationReport> {
  if (!validateViolation(body)) return { ok: false, errors: errorsText() };
  return { ok: true, value: body as ViolationReport };
}
