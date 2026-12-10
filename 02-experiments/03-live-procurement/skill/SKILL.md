---
name: durable-workflow
description: Turn multi-step user requests into resumable code-mode workflows with tool actions, specialist judgment, approvals, and event or timer waits.
---

# Durable workflow

## Plan from the user's goal

1. Identify the desired outcome, constraints, available evidence, and decisions that need the user. Keep business requirements separate from execution mechanics; do not ask the user to specify JavaScript, tool names, checkpoints, or a workflow graph.
2. Split the work into bounded stages with clear inputs and results. Use code for calculations, filtering, validation, branching, and combining results. Use a specialist agent for material judgment or an independent check, not routine arithmetic. Give it the relevant evidence, constraints, and expected result; an agent does not inherit local JavaScript variables.
3. Read the host's tool declarations and discover missing contracts with describeTool/searchTools. Use only available APIs. Without an output schema a tool returns text; parse JSON text explicitly when needed. Do not assume every result has an output field.

## Execute and compose

4. Use codemode for dependent tool orchestration. Keep a coherent operation in one async program across its waits; return to the outer model when new planning is needed and no callable agent/model tool fits. Avoid one huge speculative program for an uncertain goal.
5. Await calls whose results or effects matter. Run independent calls concurrently when useful, then validate their outputs before dependent actions. Use named local values for stage results and return a concise structured outcome.
6. When reasoning is needed during a running program, explicitly invoke an available agent or model-backed tool. Awaiting an ordinary tool does not ask the outer LLM to reason again. Check task outputs against the user's constraints rather than treating a specialist's recommendation as authorization.

## Wait, approval, and recovery

7. Request approval through the host's durable approval tool when the user or business contract requires it. Supply the proposed action and enough evidence for a decision. Branch on its actual response; a rejection or timeout is not approval. Do not invent approvals or replace a pending request with a new one after restart.
8. Use host-backed event waits and durable timers for requested deadlines or real business waits. Do not use polling loops, JavaScript timers, busy waits, or add arbitrary sleeps to demonstrate suspension. If a required wait/notification mechanism is absent, report the missing capability rather than promise a future wake-up.
9. Let the host persist the exact code, tool identities, and delivered results. Continue the existing execution after interruption instead of generating replacement code or blindly repeating a consequential action. Use idempotency/reconciliation contracts where supplied; continuation state alone does not make an external effect exactly-once.
10. Escalate a concrete unresolved decision through an available human/agent handoff, carrying evidence and the decision needed. Keep a bounded stopping condition for failed retries; do not interpret uncertainty as permission to continue.

## Progress and interactive UI

11. Discover available progress and view tools alongside business tools. For multi-stage work, publish a brief initial intent and meaningful transitions: evidence gathered, recommendation ready, waiting for a decision, and final outcome when reached. Use concrete results and the next action; avoid tool-by-tool chatter, invented percentages, or claiming success before an effect completes. The user should not need to ask for progress separately.
12. At a consequential choice, publish a comparison or decision view from the actual evidence before calling the durable approval tool. Show the relevant options, constraints, trade-offs, and recommendation; include ineligible options with reasons when that helps explain the choice. Prefer the host's structured renderer over arbitrary generated HTML. Adapt the layout to the decision rather than filling a mandatory template.
13. Keep publishing and waiting distinct: a view tool publishes data; an approval/event tool waits for a correlated response. Publish the waiting status before awaiting, so the UI is available while the computation is suspended. Let the host own rendering, request identity, response persistence, and wake-up. Treat a publication receipt as publication, not verified display; do not invent UI APIs or claim suspension generates UI. If the host exposes no UI tools, use concise text and continue through its supported approval mechanism.
14. Finish with the outcome, evidence, pending decisions, and any actual execution limits. Separate completed work from a proposed or waiting action. Do not claim crash recovery or UI delivery was verified merely because the program can express it.
