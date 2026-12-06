// contracts:bundle — single-file OpenAPI at dist/openapi.bundled.yaml.
//
// Every schema file is registered in openapi.yaml `components.schemas` under its `title`.
// This inlines each file there and rewrites file refs (incl. `#/properties/...` pointers)
// to `#/components/schemas/<Title>...`, so generated code gets readable names.
// `$schema`/`$id` are dropped: inside one document they would change ref resolution bases.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SPEC = join(ROOT, "openapi/openapi.yaml");
export const DEFAULT_OUT = join(ROOT, "dist/openapi.bundled.yaml");

export function bundle() {
  const spec = parse(readFileSync(SPEC, "utf8"));
  const schemas = spec.components.schemas;

  const fileToName = new Map();
  for (const [name, value] of Object.entries(schemas)) {
    if (typeof value.$ref === "string" && !value.$ref.startsWith("#"))
      fileToName.set(resolve(dirname(SPEC), value.$ref), name);
  }

  const rewrite = (node, baseDir, selfName) => {
    if (Array.isArray(node)) return node.map((v) => rewrite(v, baseDir, selfName));
    if (!node || typeof node !== "object") return node;
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === "$ref" && typeof v === "string") {
        const [file, fragment = ""] = v.split("#");
        if (!file) {
          out.$ref = selfName ? `#/components/schemas/${selfName}${fragment}` : v;
          continue;
        }
        const target = fileToName.get(resolve(baseDir, file));
        if (!target) throw new Error(`${v}: file is not registered in components.schemas`);
        out.$ref = `#/components/schemas/${target}${fragment}`;
      } else {
        out[k] = rewrite(v, baseDir, selfName);
      }
    }
    return out;
  };

  for (const [file, name] of fileToName) {
    const { $schema, $id, ...schema } = JSON.parse(readFileSync(file, "utf8"));
    if (schema.title !== name) throw new Error(`${file}: title "${schema.title}" must equal component name "${name}"`);
    schemas[name] = rewrite(schema, dirname(file), name);
  }
  for (const key of Object.keys(spec)) if (key !== "components") spec[key] = rewrite(spec[key], dirname(SPEC));
  return spec;
}

export function writeBundle(out = DEFAULT_OUT) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, stringify(bundle(), { lineWidth: 0 }));
  return out;
}

if (import.meta.main) console.log(`Bundled to ${writeBundle()}`);
