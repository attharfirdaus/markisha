// contracts:check — regenerate into a temp dir and fail if committed generated files differ.
// Compares file bytes directly; does not use git.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PY_OUT, TS_OUT, generate } from "./gen.mjs";

const tmp = mkdtempSync(join(tmpdir(), "markisha-contracts-"));
try {
  const tsOut = join(tmp, "ts");
  const pyOut = join(tmp, "py");
  // Same bundle filename as contracts:gen, because datamodel-codegen writes it into its header.
  await generate({ bundlePath: join(tmp, "openapi.bundled.yaml"), tsOut, pyOut });

  const pairs = [
    [join(TS_OUT, "openapi.ts"), join(tsOut, "openapi.ts")],
    [join(PY_OUT, "models.py"), join(pyOut, "models.py")],
  ];
  const stale = pairs.filter(([committed, fresh]) => {
    try {
      return !readFileSync(committed).equals(readFileSync(fresh));
    } catch {
      return true;
    }
  });
  if (stale.length) {
    console.error(`✗ Generated code is out of date:\n${stale.map(([f]) => `  ${f}`).join("\n")}`);
    console.error("Run `pnpm contracts:gen` and commit the result.");
    process.exit(1);
  }
  console.log("✓ Generated code matches the contract.");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
