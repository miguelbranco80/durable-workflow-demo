# `durable-workflow-demo` — Can LLM-Authored Durable Code Compete with Workflow Engines?

> **AI authorship notice:** This repository — including the essay, compatibility wiring, tests, and documentation — was written and organized by AI coding agents under the direction of Miguel Branco, preserving local experiments run in November 2026 against pinned checkouts of [`earendil-works/pi`](https://github.com/earendil-works/pi/tree/eaa719f4c2bff51c5994f9c28c5395cddb4d0632) (`eaa719f4`) and [`earendil-works/djs`](https://github.com/earendil-works/djs/tree/0e58f62c80252fc3f4156ab7a3744746434ed860) (`0e58f62c`, plus `@earendil-works/djs@0.1.0` WASM). All procurement actions are local simulations — this is an experiment and architectural starting point, not a production workflow service.

**Start here:** [ESSAY.md](ESSAY.md) — standalone technical essay exploring what long-lived workflows require, how LLM-authored durable code compares to traditional workflow engines (BPMN/Camunda/Temporal), how the Pi Durable + `djs` architecture works, and what a production service still needs.

**Question:** Can an LLM author executable, durable orchestration on the fly for a long-lived business case — combining deterministic code, explicit judgment, durable human waits, and host-enforced rules — and survive a hard `SIGKILL`?

## Folder map

```text
ESSAY.md              Standalone technical essay (blog-ready synthesis)
01-architecture/      Execution model, replay vs. continuations, and proposed case-service spec
02-experiments/       Runnable QuickJS/djs recovery tests, standalone djs dump, and live procurement evidence
archive/              Verbatim November 2026 historical spike notes and extraction log
patches/              Compatibility patch aligning djs adapter imports with published WASM
scripts/              Pinned upstream setup (setup.mjs) and no-key smoke test runner (smoke.mjs)
```

### 1. Architecture & spec — [`01-architecture/`](01-architecture/execution-model.md)

- [Execution model and durability boundaries](01-architecture/execution-model.md) — Layers, code vs. judgment vs. host enforcement, **Pi journal replay vs. `djs` continuations**, structured UI relay, and explicit durability limits.
- [Proposed product spec: headless durable case service](01-architecture/case-service-spec.md) — Proposed v1 domain model (`Case`, `Stage`, `Execution`, `Decision`, `Event`, `Effect`, `Preference`), 5-operation interface (`start`, `message`, `inspect`, `decide`, `cancel`), ownership/model-access options, and the pre-build qualification test.
- [Proposed integration: Pi Durable as an OpenClaw harness](01-architecture/openclaw-integration.md) — Source-reading findings on OpenClaw restart recovery, code mode and approvals, how Pi Durable treats a parked call, and an untested design sketch for running Pi Durable as an OpenClaw harness.

### 2. Experiments & evidence — [`02-experiments/`](02-experiments/README.md)

- **[01 · Scripted recovery (`QuickJS` & `djs`)](02-experiments/01-scripted-recovery/README.md)** — **No API key.** Scripted parent + durable child conversation + approval signal + `SIGKILL` + fresh-process SQLite resume + durable timer. Verifies identical assertions on QuickJS and `djs` (`dumpEveryIdle: true` in process; Pi journal replay across restart).
- **[02 · Standalone `djs` continuation](02-experiments/02-djs-continuation/README.md)** — **No API key.** Suspends an async JS script with captured local state (`["ONE", "TWO"]`) and a sleep deadline into a 187-byte plain-JS continuation file (`"djs-dump"; $djs.k(...)`) and resumes it in a new process with zero replay.
- **[03 · Live procurement workflow](02-experiments/03-live-procurement/README.md)** — **Preserved Nov 12, 2026 evidence + runnable driver.** Given only a 29-word natural-language request and a generic [`SKILL.md`](02-experiments/03-live-procurement/skill/SKILL.md), `gpt-6.1-sol` (medium) authored two code-mode stages ([`stage-1.js`](02-experiments/03-live-procurement/evidence/live-ui-20261112-a/stage-1.js), [`stage-2.js`](02-experiments/03-live-procurement/evidence/live-ui-20261112-a/stage-2.js)), published progress and a supplier comparison ([`view.html`](02-experiments/03-live-procurement/evidence/live-ui-20261112-a/view.html)), parked on approval, survived `SIGKILL`, and placed exactly one simulated Birch order (EUR 1,080, EUR 20 headroom) after human approval via an OpenClaw widget relay.

## Quick start (no API key required)

Requires **Node 24.22.1+**, npm, Git, and a Unix-like environment supporting `SIGKILL`. No Rust build is needed.

```sh
npm ci
npm run setup
npm test
```

`npm test` strips `OPENAI_API_KEY` from child environments and verifies catalog preflight, QuickJS and `djs` scripted `SIGKILL`/resume recovery, and standalone `djs` continuation restore. For optional live inference (which incurs API cost), see [`02-experiments/03-live-procurement/README.md`](02-experiments/03-live-procurement/README.md).

## Key limits at a glance

- Combined Pi + `djs` cross-process recovery uses **Pi journal replay**, not persisted `djs` continuation dumps; cross-process continuation restore is proved separately in Experiment 02.
- The live UI demo used an OpenClaw agent relay for widget clicks, not an autonomous authenticated callback server.
- Demo UI and effect JSONL files sit outside Pi's SQLite transaction and are not a production transactional outbox.
- No daemon, offline timer scheduler, multi-worker coordination, or safe live-stage code editing is implemented.

---

Upstream [Pi](https://github.com/earendil-works/pi) and [djs](https://github.com/earendil-works/djs) retain their respective licenses; they are fetched at setup, not vendored. No license has been selected yet for this repository's own code.
