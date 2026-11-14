import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, renameSync, symlinkSync, lstatSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
function run(command, args, cwd = root) {
  return execFileSync(command, args, { cwd, stdio: "inherit" });
}
const pins = {
  pi: ["https://github.com/earendil-works/pi.git", "eaa719f4c2bff51c5994f9c28c5395cddb4d0632"],
  djs: ["https://github.com/earendil-works/djs.git", "0e58f62c80252fc3f4156ab7a3744746434ed860"],
};
for (const [name, [url, commit]] of Object.entries(pins)) {
  if (!existsSync(name)) {
    run("git", ["init", name]);
    run("git", ["remote", "add", "origin", url], resolve(name));
    run("git", ["fetch", "--depth", "1", "origin", commit], resolve(name));
    run("git", ["checkout", "--detach", "FETCH_HEAD"], resolve(name));
  }
  const actual = execFileSync("git", ["rev-parse", "HEAD"], {cwd: resolve(name), encoding: "utf8"}).trim();
  if (actual !== commit) throw new Error(name + " revision differs from the tested pin; refusing to overwrite");
}
const aiPackage = "pi/packages/ai/package.json";
const ai = JSON.parse(readFileSync(aiPackage, "utf8"));
for (const [key, value] of Object.entries(ai.exports)) {
  if (typeof value === "object") {
    const source = value.import.replace("./dist/", "./src/").replace(/\.js$/, ".ts");
    ai.exports[key] = { source, ...value };
  }
}
writeFileSync(aiPackage, JSON.stringify(ai, null, 2) + "\n");
const patch = resolve("patches/djs-engine.patch");
try {
  execFileSync("git", ["apply", "--reverse", "--check", patch], {cwd: resolve("djs"), stdio: "ignore"});
  console.log("djs compatibility patch already applied");
} catch {
  run("git", ["apply", "--check", patch], resolve("djs"));
  run("git", ["apply", patch], resolve("djs"));
}
for (const [name, directory] of Object.entries({
  chord: "chord", "pi-ai": "ai", "pi-schema": "schema",
  "pi-codemode": "codemode", "pi-telemetry": "telemetry", "pi-durable": "durable",
})) {
  const installed = resolve("node_modules/@earendil-works", name);
  const published = installed + ".published";
  const target = resolve("pi/packages", directory);
  if (!existsSync(installed)) throw new Error("Run npm ci before npm run setup: " + installed);
  if (lstatSync(installed).isSymbolicLink()) {
    if (realpathSync(installed) !== target) throw new Error("Unexpected symlink: " + installed);
    continue;
  }
  if (existsSync(published)) throw new Error("Conflicting package backup; run npm ci to reset node_modules");
  renameSync(installed, published);
  symlinkSync(target, installed, "dir");
}
console.log("Pinned source wiring ready. Run npm test; live inference is optional.");
