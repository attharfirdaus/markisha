// contracts:validate
// 1. Every schema compiles under JSON Schema 2020-12 and its inline `examples` validate.
// 2. Every examples/<group>/<name>.json validates against schemas/<group>/<name>.schema.json.
// 3. Every examples/invalid/<group>/<name>--<case>.json FAILS validation.
// 4. Privacy guard (N-04): no property or parameter name may match /plate|nopol|license/i.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SCHEMAS = join(ROOT, "schemas");
const EXAMPLES = join(ROOT, "examples");
const INVALID = join(EXAMPLES, "invalid");

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
const rel = (base, file) => relative(base, file).split(sep).join("/");
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

// Recursively collect names a client could send or receive: schema property names,
// `required` entries, and OpenAPI parameter names.
function findForbiddenNames(node, path = "$", hits = []) {
  const BAD = /plate|nopol|license/i;
  if (Array.isArray(node)) {
    node.forEach((v, i) => findForbiddenNames(v, `${path}[${i}]`, hits));
    return hits;
  }
  if (!node || typeof node !== "object") return hits;
  for (const [k, v] of Object.entries(node)) {
    if (k === "properties" && v && typeof v === "object")
      for (const name of Object.keys(v)) if (BAD.test(name)) hits.push(`${path}.properties.${name}`);
    if (k === "required" && Array.isArray(v))
      for (const name of v) if (typeof name === "string" && BAD.test(name)) hits.push(`${path}.required[${name}]`);
    if (k === "name" && typeof v === "string" && "in" in node && BAD.test(v)) hits.push(`${path}.name=${v}`);
    findForbiddenNames(v, `${path}.${k}`, hits);
  }
  return hits;
}

const failures = [];
const fail = (msg) => failures.push(msg);

// Guard self-check: a schema with a plate field must be caught.
assert.deepEqual(findForbiddenNames({ properties: { plate_number: { type: "string" } } }), ["$.properties.plate_number"]);

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);

const schemaFiles = walk(SCHEMAS).filter((f) => f.endsWith(".schema.json"));
const schemas = new Map(); // "domain/lot" -> schema
for (const file of schemaFiles) {
  const schema = readJson(file);
  const key = rel(SCHEMAS, file).replace(/\.schema\.json$/, "");
  const expectedId = `https://markisha.local/contracts/schemas/${key}.schema.json`;
  if (schema.$id !== expectedId) fail(`${key}: $id must be ${expectedId}`);
  for (const k of ["title", "description", "examples"]) if (!(k in schema)) fail(`${key}: missing ${k}`);
  schemas.set(key, schema);
  ajv.addSchema(schema);
}

const validatorFor = (key) => {
  const schema = schemas.get(key);
  return schema ? ajv.getSchema(schema.$id) : undefined;
};

let checked = 0;
for (const [key, schema] of schemas) {
  const validate = validatorFor(key);
  for (const [i, ex] of (schema.examples ?? []).entries()) {
    checked++;
    if (!validate(ex)) fail(`${key}: inline examples[${i}] invalid: ${ajv.errorsText(validate.errors)}`);
  }
}

const exampleFiles = walk(EXAMPLES).filter((f) => f.endsWith(".json") && !f.startsWith(INVALID + sep));
const covered = new Set();
for (const file of exampleFiles) {
  const key = rel(EXAMPLES, file).replace(/\.json$/, "");
  const validate = validatorFor(key);
  if (!validate) { fail(`examples/${key}.json: no schema ${key}.schema.json`); continue; }
  covered.add(key);
  checked++;
  if (!validate(readJson(file))) fail(`examples/${key}.json invalid: ${ajv.errorsText(validate.errors)}`);
}
for (const key of schemas.keys()) if (!covered.has(key)) fail(`${key}: no example file examples/${key}.json`);

const invalidFiles = walk(INVALID).filter((f) => f.endsWith(".json"));
for (const file of invalidFiles) {
  const name = rel(INVALID, file);
  const key = name.replace(/--[^/]+\.json$/, "");
  const validate = validatorFor(key);
  if (!validate) { fail(`examples/invalid/${name}: no schema ${key}.schema.json`); continue; }
  checked++;
  if (validate(readJson(file))) fail(`examples/invalid/${name} unexpectedly PASSED validation`);
}
if (invalidFiles.length === 0) fail("examples/invalid/ is empty");

const openapi = parse(readFileSync(join(ROOT, "openapi/openapi.yaml"), "utf8"));
const privacyHits = [
  ...[...schemas].flatMap(([key, s]) => findForbiddenNames(s, key)),
  ...findForbiddenNames(openapi, "openapi.yaml"),
];
for (const hit of privacyHits) fail(`privacy (N-04): forbidden plate-like name at ${hit}`);

// Operation rules (task CORE-01 §3.2) and PRD §10 coverage.
const PRD_OPERATIONS = `
  get /health; get /public/lots; get /public/lots/{lot_id}; get /public/lots/{lot_id}/prediction; get /public/events
  get /public/event-mode; get /public/displays/{display_id}; get /public/stream
  get /ingest/cameras/{camera_id}/config; post /ingest/cameras/{camera_id}/observations; post /ingest/cameras/{camera_id}/violations
  get /officer/notifications/{notification_id}; post /officer/notifications/{notification_id}/acknowledge
  post /officer/notifications/{notification_id}/resolve; post /auth/login
  get /admin/lots; post /admin/lots; get /admin/lots/{lot_id}; patch /admin/lots/{lot_id}; delete /admin/lots/{lot_id}
  get /admin/lots/{lot_id}/blocks; post /admin/lots/{lot_id}/blocks; patch /admin/blocks/{block_id}; delete /admin/blocks/{block_id}
  get /admin/cameras; post /admin/cameras; patch /admin/cameras/{camera_id}
  get /admin/blocks/{block_id}/slots; put /admin/blocks/{block_id}/slots
  get /admin/config/thresholds; put /admin/config/thresholds
  get /admin/events; post /admin/events; get /admin/events/{event_id}; patch /admin/events/{event_id}; delete /admin/events/{event_id}
  get /admin/officers; post /admin/officers; patch /admin/officers/{officer_id}; delete /admin/officers/{officer_id}
  get /admin/shifts; post /admin/shifts; patch /admin/shifts/{shift_id}; delete /admin/shifts/{shift_id}
  get /admin/incidents; get /admin/analytics/occupancy; get /admin/analytics/imbalance; get /admin/analytics/response-times
  get /admin/reports/events/{event_id}; get /admin/reports/periodic
  get /admin/displays; post /admin/displays; patch /admin/displays/{display_id}`
  .split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
const ROLES = new Set(["head_security", "upt_k3l", "leadership", "system_admin"]);
const TAGS = new Set(["public", "ingest", "officer", "admin", "auth"]);
const deref = (obj) => (obj?.$ref?.startsWith("#/") ? obj.$ref.slice(2).split("/").reduce((o, k) => o[k], openapi) : obj);
const seenOperationIds = new Set();
let operationCount = 0;
for (const [path, item] of Object.entries(openapi.paths)) {
  for (const method of ["get", "post", "put", "patch", "delete"]) {
    const op = item[method];
    if (!op) continue;
    operationCount++;
    const where = `${method.toUpperCase()} ${path}`;
    if (!op.operationId) fail(`${where}: missing operationId`);
    else if (seenOperationIds.has(op.operationId)) fail(`${where}: duplicate operationId ${op.operationId}`);
    seenOperationIds.add(op.operationId);
    if (!op.tags?.length || !op.tags.every((t) => TAGS.has(t))) fail(`${where}: tags must be from ${[...TAGS]}`);
    if (!Array.isArray(op.security)) fail(`${where}: security must be explicit`);
    if (!["mvp", "later"].includes(op["x-phase"])) fail(`${where}: x-phase must be mvp|later`);
    const schemes = (op.security ?? []).flatMap((s) => Object.keys(s));
    const expectedScheme = { public: undefined, auth: undefined, ingest: "serviceAuth", officer: "officerActionToken", admin: "bearerAuth" }[op.tags?.[0]];
    if (expectedScheme ? schemes.join() !== expectedScheme : schemes.length) fail(`${where}: security must be ${expectedScheme ?? "[]"}`);
    if (expectedScheme === "bearerAuth" && !(op["x-roles"]?.length && op["x-roles"].every((r) => ROLES.has(r))))
      fail(`${where}: bearerAuth operation needs x-roles from ${[...ROLES]}`);
    for (const [code, resp] of Object.entries(op.responses ?? {})) {
      for (const [mediaType, media] of Object.entries(deref(resp).content ?? {})) {
        const hasExample = media.example !== undefined || media.examples || media.schema?.$ref?.startsWith("#/components/schemas/");
        if (!hasExample) fail(`${where} ${code} ${mediaType}: no example (media example or $ref to a schema with examples)`);
        if (/^[45]/.test(code) && mediaType !== "application/problem+json") fail(`${where} ${code}: errors must be application/problem+json`);
      }
    }
  }
}
const present = new Set(Object.entries(openapi.paths).flatMap(([p, item]) => Object.keys(item).map((m) => `${m} ${p}`)));
for (const op of PRD_OPERATIONS) if (!present.has(op)) fail(`PRD §10 operation missing: ${op}`);

if (failures.length) {
  console.error(failures.map((f) => `✗ ${f}`).join("\n"));
  console.error(`\n${failures.length} failure(s).`);
  process.exit(1);
}
console.log(
  `✓ ${schemas.size} schemas compiled, ${checked} example checks (${invalidFiles.length} expected failures), privacy guard clean, ` +
    `${operationCount} operations checked (${PRD_OPERATIONS.length} PRD §10 operations present).`,
);
