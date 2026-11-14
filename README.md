# Durable workflow demo

An LLM authors a workflow as JavaScript; **Pi Durable + djs execute it**, publish progress and a decision view, wait for approval, and recover after a process crash.

This preserves the November 2026 experiment and its context as a starting point for a real application. It is a demo, not a production workflow service. All procurement actions are local simulations.

## The user request

> Please arrange 10 certified units for delivery within five days, spending no more than EUR 1,100. Show me your recommendation for approval before placing the order.

The model receives that request, a generic [workflow skill](skills/durable-workflow/SKILL.md), a short simulation wrapper, and Pi's code-mode/tool instructions. No workflow source or prescribed sequence is supplied.

The live model generated two code-mode stages, compared three offers, recommended Birch (€1,080, certified, four days), published progress and a comparison, then waited for approval. We killed the process with SIGKILL, reopened the same execution in a fresh process and approved through an OpenClaw widget. Exactly one simulated order invocation and effect were recorded.

**Read the [actual generated code and evidence](examples/live-ui-20261112-a/TRACE.md).** The completed [UI markup](examples/live-ui-20261112-a/view.html) is also preserved; it has no active approval buttons.

## Start here

- [Context, motivation and product direction](docs/CONTEXT.md)
- [Architecture and durability boundaries](docs/ARCHITECTURE.md)
- [Setup and running the experiments](docs/RUNNING.md)
- [Integration options and unfinished work](docs/NEXT.md)
- [Original live-test notes](docs/ORIGINAL-LIVE-TEST.md) — historical; current commands are in RUNNING.md

## Quick start

Requires Git, npm and Node **24.22.1+**. The first setup downloads pinned upstream source and installs dependencies; no Rust build is needed.

```sh
npm ci
npm run setup
npm test
```

The tests require **no model credential**. They use scripted responses to verify crash recovery with QuickJS and djs, plus a standalone cross-process djs continuation restore. They are distinct from the preserved live-model evidence.

For a new live-model experiment, see [RUNNING.md](docs/RUNNING.md). Live inference costs money and requires compatible model access.

## Important limits

- Combined Pi+djs cross-process recovery uses **Pi journal replay**, not persisted djs continuation dumps.
- djs continuation-file recovery was demonstrated **separately**.
- The original UI was rendered through OpenClaw with an agent relaying approvals. No automatic callback service is included.
- File-backed effects/UI artifacts are demo fixtures, not a transactional outbox.
- No daemon, production scheduler, multi-worker coordination or safe active-workflow editing is implemented.
- One successful crash position does not establish exactly-once behavior under arbitrary failures.

## Repository map

| File | Purpose |
|---|---|
| `live-proof.ts` | Live LLM, skill, business tools, progress, approval, simulated order |
| `proof.ts` | Scripted parent/child agent and crash/resume assertions |
| `djs-launcher.ts` | Pi code-mode adapter using djs continuation mode |
| `dump-proof.mjs` | Separate djs dump-to-file / fresh-process restore proof |
| `render-ui-demo.ts` | Structured events → OpenClaw widget markup and code export |
| `scripts/setup.mjs` | Fetch pinned sources and reproduce compatibility wiring |
| `examples/` | Curated historical generated code, UI events and effect evidence |

Upstream [Pi](https://github.com/earendil-works/pi) and [djs](https://github.com/earendil-works/djs) retain their respective licenses. They are fetched at setup, not vendored. No new license for this repository's own code has been selected.
