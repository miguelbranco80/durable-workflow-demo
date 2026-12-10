# Experiments

Three small, focused experiments separate execution mechanics, standalone continuation persistence, and live LLM workflow generation.

| Experiment | Subject | Requires API key? | Recovery mechanism verified | Status |
| --- | --- | --- | --- | --- |
| [01 · Scripted recovery](01-scripted-recovery/README.md) | Scripted parent + child agent + approval + timer across `SIGKILL` on QuickJS and `djs` | No | Pi Durable journal replay (`djs` also exercises `dumpEveryIdle: true` in process) | Runnable locally & in CI |
| [02 · Standalone `djs` continuation](02-djs-continuation/README.md) | Suspend JS async computation + captured state + timer deadline to a file; resume in a fresh PID | No | Persisted `djs` continuation file (`out/continuation.js`, 187 bytes) | Runnable locally & in CI |
| [03 · Live procurement run](03-live-procurement/README.md) | Live `gpt-6.1-sol` (medium) generating two code-mode stages, progress, comparison UI, and approval across `SIGKILL` | Yes (optional); Nov 2026 evidence preserved | Pi Durable journal replay + OpenClaw widget agent relay | Preserved evidence + runnable driver |

Shared adapter: [`djs-launcher.ts`](djs-launcher.ts) adapts `djs`'s `startVm` (`shape: "next"`, `dumpEveryIdle: true`) to Pi's `CodemodeSandboxBase`.

## Prerequisites and setup

Requires **Node 24.22.1+**, npm, Git, and a Unix-like environment supporting `SIGKILL`. No Rust toolchain is needed.

```sh
npm ci
npm run setup
npm test
```

`scripts/setup.mjs` fetches exact upstream commits into gitignored `pi/` and `djs/` directories and wires compatibility links:

| Component | Pinned revision |
| --- | --- |
| [`earendil-works/pi`](https://github.com/earendil-works/pi) | `eaa719f4c2bff51c5994f9c28c5395cddb4d0632` |
| [`earendil-works/djs`](https://github.com/earendil-works/djs) (adapter source) | `0e58f62c80252fc3f4156ab7a3744746434ed860` |
| `@earendil-works/djs` (WASM & helpers) | npm `0.1.0` (integrity pinned in `package-lock.json`) |

Why setup wiring is needed: published Pi `1.5.2` lacked source exports (such as `defineSignal`) used by the experiments. Setup backs up the published npm packages under `.published` suffixes, symlinks six `@earendil-works/*` packages to pinned `pi/packages/*` source, adds `source` exports to `pi/packages/ai/package.json`, and applies [`patches/djs-engine.patch`](../patches/djs-engine.patch) so `djs`'s source adapter reads the published WASM heap layout cleanly. Running `npm ci` resets `node_modules`; re-run `npm run setup` afterward.

`npm test` (`scripts/smoke.mjs`) strips `OPENAI_API_KEY` from child environments and runs:

1. Live-model catalog preflight (no network call).
2. Experiment 01 on QuickJS (`start` → `SIGKILL` → `resume`).
3. Experiment 01 on `djs` (`start` → `SIGKILL` → `resume`).
4. Experiment 02 standalone continuation suspend and cross-process resume.

Runtime artifacts are written under gitignored `out/` and `trace/`.

---

[Essay](../ESSAY.md) · [Execution model](../01-architecture/execution-model.md) · [Case service spec](../01-architecture/case-service-spec.md) · [Home](../README.md)
