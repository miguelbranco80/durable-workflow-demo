import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

function run(args, expected = 0) {
  const result = spawnSync(process.execPath, args, {
    cwd: resolve("."), encoding: "utf8", timeout: 60000,
    // Scripted tests never need a model key.
    env: { ...process.env, OPENAI_API_KEY: "" },
  });
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  if (expected === "SIGKILL") {
    assert.equal(result.signal, "SIGKILL", "Start must reach approval and kill only itself");
  } else {
    assert.equal(result.status, expected, "Child process failed");
  }
}
mkdirSync("out", { recursive: true });
run(["--conditions=source", "live-proof.ts", "preflight"]);
for (const engine of ["quickjs", "djs"]) {
  const dir = mkdtempSync(resolve("out/smoke-" + engine + "-"));
  run(["--conditions=source", "proof.ts", "start", engine, dir], "SIGKILL");
  run(["--conditions=source", "proof.ts", "resume", engine, dir]);
}
run(["dump-proof.mjs", "start"]);
run(["dump-proof.mjs", "resume"]);
console.log("PASS: scripted crash recovery on both engines and standalone continuation restore.");
