# Proposed product spec: headless durable case service

> **Status:** Proposal (originally drafted 2026-11-15, consolidated here with open design choices from the November 2026 experiments). Nothing in this document is implemented or decided. All demo limits in [execution-model.md](execution-model.md) still apply.

## Summary

A useful product built from this prototype is a **durable case with an evolving executable plan**, managed through a continuing conversation.

A long-running local service owns Pi conversations and durable workflow executions. It has no chat UI of its own. Clients (an OpenClaw skill/widget, a CLI, later a web view) talk to it through a small interface and can disconnect at any time without affecting running work.

**The runtime is separate; the product is not.** The service exists because something must outlive every conversation, not because users need another chat application.

## Goals

- A case keeps running, waiting, and recovering with no client attached.
- A human decision reaches the service directly, without an intermediary agent relaying it.
- Any reconnecting client can rebuild the full state of a case from the service alone.
- Pi Durable and `djs` remain the central execution components (not replaced with a generic chat loop plus ad hoc background shell commands).

## Non-goals for v1

- Its own chat interface, user accounts, or notification channels.
- Multiple workers or distributed hosts — one service process owns all executions.
- Persisted `djs` continuations as Pi's restart checkpoints — restart recovery stays Pi journal replay; [Experiment 02](../02-experiments/02-djs-continuation/README.md) stays a separate proof until replay cost justifies integration.
- Real external side effects — tools stay local simulations until the crash windows are qualified.
- Live editing or hot-patching the code of a running stage.

## Core concepts

Each entity carries a stable ID issued by the service. Clients never invent IDs.

| Term | Meaning |
| --- | --- |
| **Case** | One user goal with its constraints, history, and outcome. The unit a client refers to. |
| **Stage** | One model-generated code-mode program within a case. A case evolves as a sequence of stages. |
| **Execution** | The durable run of a stage: its code, tool calls, and journaled results. |
| **Decision** | A pending question to a human, with a stable ID, the proposal, and the evidence shown. |
| **Event** | A persisted progress or view record. Clients render events; they do not own them. |
| **Effect** | A recorded consequential tool action, keyed so replay cannot repeat it. |
| **Preference** | A standing instruction for future cases, stored apart from any individual case. |

## Interface

Five operations. Transport (CLI over a local Unix socket, or local HTTP) remains open.

| Operation | Behavior |
| --- | --- |
| `start` | Create a case from a natural-language request. Returns the case ID immediately; work continues in the background. |
| `message` | Send text to a case's managerial conversation. The service classifies it as a status question, a preference for future cases, or a revision of this case, and states which action it applied. |
| `inspect` | Return the case's status, stages, events, pending decisions, and recorded effects. Read-only and sufficient to render any view. |
| `decide` | Answer one decision by ID. First valid answer wins; repeating the same answer is a no-op; a conflicting answer or an answer to an obsolete decision is refused. |
| `cancel` | Stop a case. Pending decisions close as cancelled and no further stage starts. Completed effects are reported, not undone. |

### Why `message` must distinguish user intent

In a continuing managerial conversation, requests that sound similar have different semantics:

- *"What is blocked, and what do you need from me?"* — Read-only status query.
- *"For future orders, prioritize delivery speed."* — Updates standing preferences without touching active runs.
- *"For this pending case, increase the budget and reconsider."* — Revises an active case at a safe boundary.
- *"Use the approach that worked last time."* — Retrieves a past pattern for planning or template selection.

Updating future instructions is not rewriting a live continuation, and revising active work must never silently discard already-completed effects.

## Service behavior

- **Recovery:** On start, the service opens its store, finds unfinished executions, and resumes them via Pi journal replay. A wait pending before restart remains pending after it with the same decision ID.
- **Wake-ups:** The service maintains a timer schedule and reconstructs it on start. A timer that came due while the service was down fires once when it returns.
- **Revisions:** A revision never patches a running program. The service lets the current stage reach a wait or finish, closes decisions made obsolete by the revision, and asks the model for a new stage given the completed effects and updated constraints. Every revision records what it replaced.
- **Storage:** Events, decisions, and effects move out of the demo's separate JSON/JSONL files into the same store as the Pi journal so a tool's result and its effect record cannot disagree after a crash.
- **Enforcement:** The generic workflow skill stays free of business rules. Each tool validates its own constraints and checks for a matching recorded decision, as `placeOrder` does in the demo.
- **Model access:** One directly supported provider connection, pinned per case with no silent model substitution.

## Ownership and model-access options

Two architectural choices remain open beyond v1:

### Host ownership

1. **Standalone headless service (the option this spec describes):** Owns Pi conversations and executions independently. OpenClaw (or any other client) manages it through a skill, CLI, or local API, projects progress/decision views, and optionally supplies inference.
2. **Native OpenClaw harness plugin:** Makes Pi own the agent loop inside OpenClaw. Packaging as a plugin does not automatically supply session, cancellation, context, permission, or result-delivery semantics. A later discussion (2026-11-19) leaned toward this option for its user experience; the findings and an untested design sketch are in [openclaw-integration.md](openclaw-integration.md). Neither option is decided.

Either way, keep **one clear managerial owner** initially — do not let two agent harnesses independently revise the same workflow.

### Model access

1. **Direct supported provider connection:** Simplest boundary, separate credentials and billing.
2. **Pi's own ChatGPT sign-in:** Avoids a separate API key, but carries its own login/refresh lifecycle and differs in classifier endpoint support; does not automatically inherit OpenClaw's login.
3. **Optional OpenClaw inference adapter ([OpenClaw OpenAI HTTP API](https://docs.openclaw.ai/gateway/openai-http-api)):** Caller-tool HTTP protocol could return a `codemode` call for Pi to execute locally without OpenClaw running `djs`. **Unverified end to end:** a live attempt failed with a socket error before confirmed inference (proxy routing was hypothesized, not proved; temporary config was reverted). Because OpenClaw's endpoint is an agent interface — translating history and applying its own instructions, tools, and policies — rather than a transparent raw-model proxy, it would need narrow end-to-end qualification of tool calls, streaming, failures, authority, and recursive routing before adoption. Never copy private subscription credentials between harnesses.

## History, templates, and product stance

Keeping transcripts does not by itself improve workflow quality. A real learning loop requires relevant case retrieval, recorded outcomes and human corrections, explicit evaluations, and a deliberate promotion path from validated lessons into skills, contracts, or engineered templates.

The product stance is **not** *"an LLM is always a better workflow designer."* Traditional BPMN/Camunda/UiPath engines already handle extensions and exceptions. The hypothesis is that LLM-authored stages can reduce the human effort of constructing and adapting case-specific orchestration while durable execution and enforced contracts retain discipline. Keep fixed processes where workflows are stable; compose engineered templates with generated stages where facts or exceptions require adaptability. Evaluate changes on **completion time, human intervention rate, exception handling, and policy compliance** — not merely whether generated JavaScript executed.

## What v1 would — and would not — guarantee

- **Would guarantee:** A case survives service restarts at any wait; a decision applies at most once; a recorded effect is not repeated by replay.
- **Would not guarantee:** Exactly-once behavior if a crash lands between executing an external effect and recording it; compatibility if tool schemas change beneath an active execution; or the quality of the model's plan.

## Qualify before building

The service is only worth building if generated orchestration holds up on something materially harder than the two-stage procurement run. Before building a daemon, run one local simulated qualification case that combines:

1. At least **three stages**.
2. A **post-approval exception** (for example, the approved offer becomes unavailable when placing the order).
3. A **revision sent while a decision is pending**.
4. A **timer wait that spans `SIGKILL`**.

**Pass criteria:** Replay never diverges from the journal; no effect duplicates; the obsolete decision closes and refuses late answers; and human interventions are counted explicitly. Scripted tests can qualify the mechanics without a key; planning quality requires live inference recorded separately with its provenance.

## Open questions

1. Can Pi's storage API write an effect record in the same transaction as the tool result? (The demo's `subagent` tool uses `api.commit(...)`, but atomic co-recording of external-effect rows with tool results has not been verified.)
2. How are human decisions authenticated when the client is an OpenClaw widget?
3. Is replay deterministic enough for arbitrary model-generated code that might touch time, randomness, or iteration order?
4. At what workflow length or hibernation scale does replay cost justify integrating persisted `djs` continuations directly into Pi's journal?
5. Does one managerial conversation per case suffice, or does a user need a single cross-case conversation?

---

[Essay](../ESSAY.md) · [Execution model](execution-model.md) · [OpenClaw integration](openclaw-integration.md) · [Experiments](../02-experiments/README.md) · [Home](../README.md)
