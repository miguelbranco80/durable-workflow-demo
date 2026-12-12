# Proposed integration: Pi Durable as an OpenClaw harness

> **Status:** Proposal, written 2026-12-12. Nothing in this document is implemented, prototyped or decided. It expands option 2 under "Host ownership" in [case-service-spec.md](case-service-spec.md).
>
> **Provenance:** Source reading only, by AI coding agents under the direction of Miguel Branco, between 2026-11-16 and 2026-11-19. OpenClaw `main` was read at `89e05eb8ed1` and `5230147ebfe`; Pi at the pinned `eaa719f4`. No code was run against OpenClaw. Sections marked **Read** report what the source and docs say at those commits. Sections marked **Inference** are design reasoning that has not been tested. The full source report, with file and line citations, is preserved in [archive/OPENCLAW-SOURCE-REPORT.md](../archive/OPENCLAW-SOURCE-REPORT.md).

## Why this document exists

The case-service spec describes a standalone headless service. A later discussion leaned the other way: change OpenClaw where needed and run Pi Durable underneath it as a harness, because the user experience (chat, channels, session list, approvals, tools) already lives in OpenClaw. This document records what was found in both codebases and the design that followed, so the work is not lost.

It relies on **Pi journal replay** for recovery. Persisted `djs` continuations are not part of this design; they would only change how a waiting script is woken (see [execution-model.md](execution-model.md)).

## What OpenClaw does today (Read)

- **Restart recovery saves facts and does not resume execution.** A root session that was running gets its turn aborted (`stopReason: "restart"`) and receives one resume input. Tool calls, sub-agents and background processes from the old process are not continued (`docs/gateway/restart-recovery.md`, `src/gateway/session-restart-resume.ts`).
- **OpenClaw's own code mode is in memory.** Runs live in a process-local map (at most 64), a waiting run expires after at most 24 hours, and every run is released when the outer agent run ends (`src/agents/code-mode-state.ts`, `code-mode-runtime.ts`). The executor id is closed to `"node" | "quickjs"`, so a plugin cannot add one.
- **Codex's native code mode** under the Codex harness is separate from OpenClaw's and is not durable either.
- **Plugin approvals cannot wait long.** The timeout defaults to 120 s and is capped at 600 s, the waiter is in process, and pending approvals are cancelled with reason `gateway-restart` (`src/infra/plugin-approvals.ts`, `operator-approval-store.transitions.worker.ts`).
- **The harness contract has one required entry, `runAttempt`.** There is no restart, recover or resume hook (`src/agents/harness/types.ts`). An attempt result can already report a yield (`yieldDetected`, `yieldAcknowledgment`).
- **Restart recovery skips sessions with an external owner.** `restartResumeSkipReason` returns `"external-owner"` for ACP sessions and for entries with `modelSelectionLocked`. A plugin can set that flag when it creates a session bound to its harness (`createSessionEntry`); Codex does this for adopted and forked sessions.
- **A yielded session keeps its wait across a restart only when the wake source is a sub-agent registry child.** A harness's own wait is not such a source.
- **OpenClaw tools exist only inside a live, admitted turn.** The tool surface is bound to that attempt and cleared when it ends.
- **A plugin can act outside a turn** with `enqueueSessionEvent` (admits a new turn), `postSessionNotice` (text and buttons to the channel, with an idempotency key), `registerInteractiveHandler` and `registerHttpRoute`.
- **Stop does not reach waiting work.** Reset and delete call the harness. Channel `/stop` has no harness hook when no turn is active.

## What Pi Durable does with a parked call (Read)

- **A park is stored and holds no process.** A tool returns `{ sleep: { signals, until, checkpoint } }`. A restart while it is parked runs no tool code. A signal or the deadline wakes it, and `execute()` runs again with `api.wake` and `api.checkpoint`.
- **Pi stores only the signal keys and the deadline.** The host keeps its own record of what the wait is for (the question, the evidence).
- **A parked call keeps its run busy.** New messages queue until the tool round ends; stopping the run is the only way out (`docs/suspendable/spec.md`, footgun 9).
- **Code mode keeps its VM while a nested call is parked** (footgun 8; upstream issue `earendil-works/pi#11981`).
- **Replay is refused after an upgrade.** A script is not replayed if the code-mode module version or the sandbox fingerprint changed, or if its own `timeout_ms` deadline passed. The call ends with an error that lists the calls already made.
- **Relevant examples** in `pi/packages/durable/test/examples/`: `22` (a background child conversation that reports back), `41` (a tool that polls), `43` (a sub-agent tool that parks until its child answers) and `44` (an approval gate that parks a risky call).
- **Pi's planned chat app (p3)** is described in `pi/packages/chord/docs/p3-features/book.md`. Two ideas carry over: sub-agents listed under their session, and a `Questions.ask` object that a tool calls when it needs a person, which works from any client or none.

## Design sketch (Inference)

**The chat never waits. Workflows wait in their own child sessions as stored Pi tasks, and a signal wakes them.**

### Shape

- **One Pi Durable store per OpenClaw agent.** The harness plugin opens it when the Gateway starts and calls `harness.resume()`. Pi records execution (entries, tasks, sleeps, signals, script journals). OpenClaw keeps channels, the session list, tool authority and the approval UI.
- **Chat session.** The conversation the person types in. Its tools never park.
- **Workflow session.** A child Pi conversation, shown as a child OpenClaw session. The chat starts one with a tool that returns at once (the pattern in example `22`). Parking tools (approval, wait for an event, sleep until) exist only here.
- **Reports.** When a workflow finishes or needs someone, it posts a follow-up into the chat.
- **An OpenClaw turn never spans a park.** `runAttempt` returns when the Pi run parks, and the session shows as waiting.

### What waits while a workflow is parked

| Thing | State |
| --- | --- |
| The chat | Free. |
| OpenClaw turn | None open. |
| Process and memory | A parked tool call holds nothing. A script waiting inside code mode keeps its VM in memory at this Pi pin. |
| The workflow conversation | Busy by Pi's rules: a message typed into it queues until it wakes. |

A person can answer a waiting workflow (send its signal), ask the chat about it (a tool that reads Pi's task graph), revise it (stop it, then send a new instruction, so the model writes a new stage from the history) or cancel it.

### Signals

Every wait has an address: a Pi task id and a signal key. When a tool parks, the plugin also stores a wait record in the Pi store: the question, the evidence, who may answer, and the deadline.

All sources end in `harness.signal(...)`:

1. **A person.** OpenClaw's buttons or approval UI. The button carries the wait id, so it still works after a restart. OpenClaw authenticates the sender; the plugin checks that they may answer. A model tool call must never be able to answer a wait reserved for a person.
2. **An external system.** One webhook route per wait, with an unguessable token. Pi's `delivered`, `duplicate` and `closed` results are all final answers to the sender.
3. **Time.** The wait's deadline, on Pi's own timer.

The signal is stored in Pi first; only then does the plugin ask OpenClaw for a turn on that session. Waking needs a turn because model calls and OpenClaw tools run only inside one, with authority checked again.

### A Gateway restart at any moment

| The Gateway dies… | On start |
| --- | --- |
| While parked | Nothing to do. The sleep and the wait record are in the store. |
| After a signal is stored, before the turn | Pi reports runnable work and the plugin asks for the turn again. |
| While down, and a deadline passes | It fires once at `resume()`. |
| While down, and a webhook arrives | The sender must retry. For senders that do not, poll instead (example `41`). |
| While the model is answering | Pi keeps the partial answer as an aborted entry and retries the request. |
| While a script is running | The VM is lost. Pi reruns the script against its journal without repeating finished calls. |
| During an OpenClaw tool call | Replay-safe tools rerun with the same idempotency key. Others end `interrupted`, and the model must check before repeating. |
| After Pi commits an answer, before channel delivery | The plugin re-sends undelivered entries, keyed by Pi entry id. |

One gap remains, as in the rest of this repository: an effect that happened but whose result was never journaled. Consequential tools need an idempotency key or a ledger check, as `placeOrder` does in the demo.

### Long waits

A wait inside a script will not survive a Pi or sandbox upgrade, and a wait of months will cross one. For long waits, park as a top-level tool call between stages, which needs no replay. Keep waits inside a script for short ones.

## OpenClaw changes

| Change | Needed? | Size |
| --- | --- | --- |
| A harness declares that it owns restart for its sessions, with an optional recover hook | Workable today only with harness-created `modelSelectionLocked` sessions | Small |
| Channel `/stop` reaches waiting harness work when no turn is active | Yes | Small |
| A public SDK for harnesses outside the bundled plugins (transcript mirroring and attempt helpers are private today) | Yes, or ship Pi as a bundled plugin. This is the real gate. | Medium, mostly an API-contract decision |
| Approvals that a plugin stores, with long expiry, shown in `/approve` and the approval UI | Optional: the harness can own its approvals through notices, buttons and interactive handlers, at the cost of not appearing in the shared approval list | Large |
| A typed "wake" turn requested by the harness | Optional: `enqueueSessionEvent` likely suffices | Small |
| A "waiting on X until Y" status in the session list | Optional | Small |

For comparison, making OpenClaw's own code mode durable was estimated at eight core changes, two of them large: separating a waiting run from its agent run, and durable approvals.

## Not verified

- How to keep Pi's work inside an OpenClaw turn. Pi's scheduler runs a woken task at once; the sketch assumes the OpenClaw tool and model wrappers wait for a live turn first. This is the riskiest piece.
- How the plugin detects "parked" while code mode holds its VM, since `harness.wake()` may stay active.
- Whether a third-party plugin passes the owner checks for creating child sessions and enqueueing session events.
- How model credentials reach Pi (see "Model access" in the spec).
- Whether the resume input after a restart carries a structured marker that `runAttempt` can recognise, for sessions that are not locked.
- Whether Pi should run inside the Gateway process or in a separate process that the plugin reconnects to.

---

[Essay](../ESSAY.md) · [Execution model](execution-model.md) · [Case service spec](case-service-spec.md) · [Experiments](../02-experiments/README.md) · [Home](../README.md)
