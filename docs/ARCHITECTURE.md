# Architecture and guarantees

## Layers

```text
Business request + generic composition skill + tool contracts
                          |
                    Pi agent loop
           LLM generates a codemode tool call
                          |
                    Pi Durable
             task/conversation/result journal
                          |
                         djs
          execute generated JS; await host calls
                          |
      business tools / agents / approvals / timers
                          |
            persisted events -> UI projection
                          |
              correlated human decision
```

Pi's conversation is its model interaction history; it does not require an open chat window or an OpenClaw conversation. The model connection is separate from execution ownership.

A normal await does not invoke more reasoning. If judgment is needed inside running code, explicitly call an available agent/model tool; alternatively finish the stage and let the outer Pi agent plan the next one. Pi exposes classifier and image-model conveniences through durable internal tool calls, but these were not exercised in the procurement run.

## Where state lives

Each run directory contains a SQLite database for Pi conversation, tasks and durable execution records. It also contains a snapshot of the skill/request, generated code exports, pending approval, progress events, and local effect/invocation logs.

Those JSON/JSONL artifacts are deliberately simple demo storage. They do not share an atomic transaction with SQLite. Approval matching, file deduplication and single-process assumptions are not production authorization or concurrency controls.

## Replay versus continuations

The custom djs launcher uses next mode with dumpEveryIdle. Within the running adapter, djs exports and reconstructs continuation state at idle boundaries.

On a full process restart, Pi reconstructs the generated code's execution from its **journal of tool operations/results**. This repository does not persist djs dumps as Pi's restart checkpoints.

The separate dump-proof.mjs demonstrates saving a djs continuation file, then restoring captured variables and a pending sleep deadline in a new process. It does not integrate that recovery mechanism into Pi storage or install a scheduler.

A continuation represents the remaining computation and its environment. CPS makes continuation flow explicit as functions; defunctionalization and explicit VM frames can represent control as data. djs is related to these principles, not merely a textbook CPS transformation. Persisting control state does not itself provide reliable external effects, event delivery or wake-ups.

## UI

progress/presentView publish model-authored structured data. A fixed renderer produces HTML. approval is a separate pending operation; the view can exist before that await resolves.

Original transport:

1. Pi persists events and parks approval.
2. OpenClaw agent runs render-ui-demo.ts and publishes ui-widget.html through show_widget.
3. A widget button sends a correlated message to that agent.
4. The agent resumes the same Pi directory with an explicit decision.
5. It renders and publishes the updated state.

This verifies an agent relay, not an autonomous authenticated callback bridge. A plain browser can inspect the generated HTML, but its decision buttons require the OpenClaw widget host. Publication alone is not proof of rendering. Real approval click delivery was verified in the original run; rejection click delivery was not.

## What durability does not imply

- A replayed program must follow compatible tool/control-flow assumptions.
- A crash after an external effect but before its committed result still needs idempotency or reconciliation.
- A saved timer needs a service to launch/recover due work.
- A durable child identity needs reattachment and completion delivery.
- Parked nested calls do not demonstrate clean whole-workflow process-free eviction.
- Model errors remain possible even if execution is perfectly recovered.
- Changing tool implementations, code or schemas beneath an old execution needs versioning.

The test kills at an approval boundary. It does not exercise every instruction, effect/result ambiguity, concurrent workers, upgrades, cancellation races or offline scheduling.
