// contracts:gen — regenerate committed code from the bundled spec.
//   TypeScript: openapi-typescript  -> packages/contracts/generated/ts/openapi.ts
//   Python:     datamodel-codegen   -> services/detector/src/markisha_detector/contracts_generated/models.py
// datamodel-codegen runs from the detector's uv environment, so its version is pinned in uv.lock.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import openapiTS, { astToString } from "openapi-typescript";
import { DEFAULT_OUT, writeBundle } from "./bundle.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DETECTOR = join(ROOT, "../../services/detector");
export const TS_OUT = join(ROOT, "generated/ts");
export const PY_OUT = join(DETECTOR, "src/markisha_detector/contracts_generated");

export async function generate({ bundlePath = DEFAULT_OUT, tsOut = TS_OUT, pyOut = PY_OUT } = {}) {
  writeBundle(bundlePath);

  mkdirSync(tsOut, { recursive: true });
  const ast = await openapiTS(pathToFileURL(bundlePath));
  writeFileSync(join(tsOut, "openapi.ts"), astToString(ast));

  mkdirSync(pyOut, { recursive: true });
  // prettier-ignore
  execFileSync("uv", [
    "run", "--quiet", "--project", DETECTOR, "datamodel-codegen",
    "--input", bundlePath, "--input-file-type", "openapi",
    "--output", join(pyOut, "models.py"),
    "--output-model-type", "pydantic_v2.BaseModel",
    "--target-python-version", "3.14",
    "--use-standard-collections", "--use-union-operator", "--use-annotated", "--field-constraints",
    "--use-schema-description", "--use-field-description", "--use-double-quotes",
    "--collapse-root-models", "--naming-strategy", "parent-prefixed", "--disable-timestamp", "--formatters", "builtin",
  ], { stdio: "inherit" });
}

if (import.meta.main) {
  await generate();
  console.log(`Generated ${join(TS_OUT, "openapi.ts")} and ${join(PY_OUT, "models.py")}`);
}
