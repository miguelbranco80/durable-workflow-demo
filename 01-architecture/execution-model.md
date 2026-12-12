# Execution model and durability boundaries

This document captures the technical architecture demonstrated in `02-experiments/`, separating what is actually wired today from what remains unintegrated or out of scope. For the broader synthesis and motivation, see [ESSAY.md](../ESSAY.md).

## Layers

```text
Business request + generic workflow skill + tool contracts
                          |
                    Pi agent loop
           LLM generates a codemode tool call
                          |
                     Pi Durable
            task / conversation / result journal
                          |
                 QuickJS or djs sandbox
           execute generated JS; await host calls
                          |
      business tools / subagents / signals / timers
                          |
            persisted events -> UI projection
                          |
               correlated human decision
```

Pi's conversation is its persisted model-interaction transcript; it does not require an open chat window or an OpenClaw session. Model access is separate from execution ownership.

## Code, judgment, and enforcement

The execution model separates three responsibilities:

- **Code** handles deterministic work inside a stage: filtering, sorting, arithmetic, schema checking, branching, and concurrent tool fan-out.
- **Explicit judgment calls** enter only when the script invokes a specialist/model tool (such as `subagent`, which runs a separate Pi conversation with no implicit access to local JS variables) or finishes a bounded stage so the outer Pi agent can plan the next one. **Awaiting an ordinary host tool does not wake up an LLM to reason again.** Pi Durable also exposes durable internal helpers (`models.classify`, `generateImages`), though they were not exercised in the procurement run.
- **Host tools** enforce business invariants. The generic workflow skill ([`SKILL.md`](../02-experiments/03-live-procurement/skill/SKILL.md)) intentionally contains no procurement rules; `placeOrder` validates certification, five-day delivery, the EUR 1,100 cap, and a matching recorded approval itself.

## Where state lives

Each run directory holds a SQLite database (`session.sqlite`) managed by Pi Durable for conversations, tasks, signals, and code-mode journal records. Alongside it, the demo writes simple JSON/JSONL artifacts: `prompt.json` (snapshotted instructions/model so a resumed run keeps its original skill), `generated-codemode.json`, `approval.json`, `ui.jsonl`, `effects.jsonl`, and `order-invocations.jsonl`.

Those JSON/JSONL files are deliberately minimal demo storage. They do **not** share an atomic transaction with SQLite; approval matching, task-ID deduplication, and single-process assumptions are fixture checks, not a production transactional outbox or authorization layer.

## Journal replay vs. persisted continuations

Keeping this distinction sharp is essential when reading the experiments:

| Mechanism | How recovery works | Where it is demonstrated | What it does **not** supply |
| --- | --- | --- | --- |
| **Pi Durable journal replay** | On restart, `codemode` starts a fresh sandbox from stored start data (`startedAt`, PRNG `seed`, tools, store) and re-delivers committed results in exact order from `pi.codemode.journal`. Nested calls reattach by key (`c<VM call id>`). Divergence or a changed VM/module version fails the replay. | Combined `SIGKILL` / fresh-process recovery in [Experiment 01](../02-experiments/01-scripted-recovery/README.md) (QuickJS and `djs`) and [Experiment 03](../02-experiments/03-live-procurement/README.md). | Zero-replay hibernation; external-effect atomicity; automatic wake-ups. |
| **`djs` continuation dumps** | `djs` keeps VM state in one byte arena without host-stack recursion, so an idle waiting script can be serialized as a plain JavaScript continuation (`"djs-dump"; $djs.k(...)`) and resumed directly without replaying prior steps. | In-process round-tripping (`shape: "next"`, `dumpEveryIdle: true`) in [`djs-launcher.ts`](../02-experiments/djs-launcher.ts); cross-process file save and restore in [Experiment 02](../02-experiments/02-djs-continuation/README.md). | Integration with Pi's SQLite journal; open-call reconciliation across restarts; a wake-up scheduler. |

In the combined Pi + `djs` runs, `djs` exercises continuation dumping at every idle boundary *in process*, while **cross-process recovery after `SIGKILL` still uses Pi journal replay**. Pi does not persist the adapter's dumps as its restart checkpoint.

Conceptually, a continuation represents the remaining computation and its environment (related to CPS, defunctionalization, and explicit VM frames, though `djs` is an explicit bytecode VM rather than a textbook CPS compiler transform). Persisting control state solves resumption of in-VM execution — not reliable external side effects, event delivery, or offline scheduling.

### Pinned source contracts

- `pi/packages/durable/src/codemode/codemode.ts` — `pi.codemode.run`, `pi.codemode.journal`, deterministic replay, and divergence refusal.
- `pi/packages/durable/src/codemode/models.ts` — native `models.classify` and `generateImages` conveniences.
- `pi/packages/durable/README.md` — parking tools, signals, timers, task graphs, and subagents.
- `djs/js/pi/vm.ts` — `startVm`, `dumpSession`, `resumeFromDump`, and `next` mode (`dumpEveryIdle`).
- `djs/examples/sleep-dump/` — upstream standalone continuation-dump example.

## Structured UI projection and approval relay

The model never emits raw HTML. Instead, `progress` and `presentView` persist model-authored structured records (milestones, columns, rows, summary) to `ui.jsonl`, deduplicated by Pi task ID on replay. A fixed renderer ([`render-ui-demo.ts`](../02-experiments/03-live-procurement/render-ui-demo.ts)) turns those records into widget markup. Calling `approval` is a separate durable wait, so the comparison view is available while the workflow process is suspended or dead.

In the preserved November 2026 live run, UI delivery used an explicit agent relay:

1. Pi persisted events and parked `approval` before `SIGKILL`.
2. An OpenClaw agent ran `render-ui-demo.ts` and published `ui-widget.html` via `show_widget`.
3. Clicking **Approve** sent a correlated user message back to that agent.
4. The agent resumed the same SQLite directory with an explicit `approved` decision and refreshed the widget.

This proves an agent-relayed handoff, not an autonomous authenticated callback bridge. A plain browser can inspect the generated HTML, but decision buttons depend on the OpenClaw widget host. Real approval click delivery was verified in the preserved run; rejection click delivery was exercised only via the CLI/assertions, not a live widget click.

## What durability does not guarantee

- **Determinism under replay:** A replayed program must stay compatible with journaled tool/control-flow order.
- **External effect crash windows:** A crash *after* an external side effect completes and *before* its tool result commits still needs idempotency keys or reconciliation.
- **Offline wake-ups:** Saved timers and parked approvals sit idle until an external service reopens storage and delivers due work.
- **Whole-workflow eviction:** A parked nested tool suspends itself, while the enclosing code-mode invocation stays live until the process exits or is explicitly evicted.
- **Child reattachment and cancellation races:** Durable child conversations need reattachment and completion delivery across restarts and aborts.
- **Model errors:** Perfect execution recovery does not prevent a flawed plan or bad recommendation.
- **Upgrades:** Changing tool implementations, schemas, or VM versions underneath an active execution requires explicit versioning or migration.

The repo's tests kill processes at one approval boundary. They do not exercise arbitrary crash points, effect/result ambiguity, concurrent workers, schema upgrades, cancellation races, or offline timer scheduling.

---

[Essay](../ESSAY.md) · [Case service spec](case-service-spec.md) · [OpenClaw integration](openclaw-integration.md) · [Experiments](../02-experiments/README.md) · [Home](../README.md)
