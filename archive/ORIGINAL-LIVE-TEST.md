> Historical spike notes, preserved for provenance. Paths, logs and some status statements describe the original local workspace and may be stale. Use README.md and RUNNING.md for the current repository.

# Skill-guided live-model test

## User request

The only user message is read from `user-request.txt`:

> Please arrange 10 certified units for delivery within five days, spending no more than EUR 1,100. Show me your recommendation for approval before placing the order.

No JavaScript, tool names, child-agent instructions, crash mechanics, record prefixes, or stage sequence appear in that message.

## How the skill is loaded

`live-proof.ts` explicitly reads `skills/durable-workflow/SKILL.md` relative to its own source and passes it as the Pi conversation's `instructions`. Pi separately supplies the code-mode tool description and callable tool declarations. This is deliberate eager loading for this one-purpose spike, not native skill discovery or a skill installed in the user's global agent library.

The skill covers decomposition, code versus judgment, specialist context, dependent/concurrent calls, durable approval/event/timer waits, explicit model invocation, safe recovery contracts, and UI handoffs only when supported. It does not supply a workflow implementation or require a particular supplier, a subagent for every task, or an unnecessary timer.

A start run saves the skill instructions, user request, and model in `prompt.json`. Resume uses that snapshot rather than substituting edited skill instructions. Pi retains the exact generated workflow code in its own journal/transcript.

## Business tools and enforcement

The local fixture supplies offers, subagent, approval, placeOrder, and sleep. Tool declarations describe the JSON-text results. `approval` saves the proposed order and waits for a durable signal. `placeOrder` checks matching approval and validates the supplier against the fixture's certification, five-day delivery and EUR 1100 budget rules. Its effect is local and simulated only. There is no real purchase or notification.

The approval tool writes `approval.json` and a pending event in `ui.jsonl`. The `progress` and `presentView` tools persist model-authored milestones and comparison data. `render-ui-demo.ts` turns these artifacts into an OpenClaw widget; the OpenClaw agent publishes it with `show_widget`. Buttons send a correlated approval/rejection message to this agent, which must then resume the existing Pi execution. This is an explicit agent relay, not automatic background rendering or an authenticated backend callback. A plain resume command defaults to TEST approval; run it for the interactive demo only after the user selects a decision, passing `approved` or `rejected` explicitly. Sleep is a real host-backed timer tool but is not required by this user request. A child is available for judgment; whether the model chooses one is evidence to inspect, not a preordained pass condition.

## Verification status

- Skill structure validator: passed.
- Harness import, skill loading, and exact gpt-6.1-sol catalog preflight: passed.
- Live model execution with the skill: **passed on 2026-11-12**, using actual GPT-6.1 Sol, medium through protected Gateway egress. Two model-generated code-mode stages fetched offers and then selected Birch, waited for approval and placed one simulated order. Start self-terminated with SIGKILL (exit 137); a separate resume process reopened SQLite and completed (exit 0). Exactly one order invocation and one order effect were recorded. No child, timer, classifier or UI was used. See [exact generated code and evidence](trace/live-skill-20261112-1951/TRACE.md). The key was used through protected egress, never copied as plaintext.
- Earlier proof.ts traces remain scripted recovery tests and are not evidence for this skill's model behavior.

## Reproduce through protected Gateway egress

Pi's published provider assumes every non-sk credential is a ChatGPT subscription token. Apply the narrow local sentinel compatibility patch after reinstalling dependencies. Do not alter the key/sentinel or use a plaintext workaround. Node v24.22.1 global fetch honors the injected NODE_USE_ENV_PROXY and CA settings.

```sh
python3 apply-provider-compat.py
node --conditions=source live-proof.ts preflight
node --conditions=source live-proof.ts start djs ./out/live-skill-001
node --conditions=source live-proof.ts resume djs ./out/live-skill-001
```

Use a fresh directory. Start deliberately kills its own process after the approval tool parks inside code mode. Resume opens the same SQLite database and delivers the test approval. Assertions check code-mode use, no tool errors, the compliant supplier and price, and exactly one order invocation/effect across restart. Child count is reported rather than forced. A model that uses only direct tools will not satisfy the code-mode crash test; inspect its trace instead of treating this as success.

Artifacts include prompt.json, approval.json, generated-codemode.json, entries-before-crash.json, entries-after-resume.json, child-<id>.json when used, effects.jsonl, order-invocations.jsonl, and session.sqlite. Keep this evidence separate from earlier scripted traces.

Use OPENAI_API_KEY through protected Gateway-host egress to api.openai.com only. Never copy a raw key into this directory, logs or command arguments. Pi journal replay remains the cross-process recovery mechanism with either the QuickJS or djs launcher; the generic skill does not alter that guarantee. The approval/order fixture stores some local artifacts outside SQLite and is not a production transactional effect service.

## Progress and decision UI demo

On 2026-11-12, run `out/live-ui-20261112-a` used the **unchanged** user-request.txt and updated generic skill with GPT-6.1 Sol, medium. It generated two progress calls and one supplier comparison with all three offers, constraint failures, and a Birch recommendation. It then called approval inside code mode; the process self-terminated with SIGKILL (137). **Completed after Miguel approved through the OpenClaw widget on 2026-11-12.** A fresh process resumed the same SQLite execution with `approved`, exited 0, and passed all assertions: one `placeOrder` invocation, one simulated Birch order for EUR 1080, EUR 20 headroom, and no tool errors. See `out/live-ui-20261112-a-resume.log`, `order-invocations.jsonl`, `effects.jsonl`, and `entries-after-resume.json` in the run directory. Cross-process recovery used Pi journal replay.

[Readable evidence and exact code](../examples/live-ui-20261112-a/TRACE.md).

The skill encourages user-facing milestones and decision evidence. The host supplies structured publishing tools; the LLM chooses the text, columns, rows and call placement. A fixed renderer owns HTML/styles and approval buttons. Suspension only preserves the waiting computation. Tool events deduplicate by Pi task identity on replay; file artifacts are demo storage, not a production transactional outbox.

```sh
node --conditions=source render-ui-demo.ts ./out/live-ui-20261112-a
# Relay out/live-ui-20261112-a/ui-widget.html via OpenClaw show_widget.
# Only after the user's explicit choice, using that exact decision:
node --conditions=source live-proof.ts resume djs ./out/live-ui-20261112-a approved
# or rejected, not both. Then regenerate the widget and relay its updated state.
```

Validation: skill validator, live-model publication and park, unchanged user prompt, chronological code export, widget JavaScript syntax, and mock approval/rejection callback dispatch all passed. The mock confirms no send on load and correlated decision messages. After configuring the Tailscale widget origin, the real Approve button delivered the correlated user request to this OpenClaw agent; the agent resumed Pi and refreshed the widget. This verifies real client click delivery for approval, not the rejection path. No auto-approval was sent for this UI demo. Resume assertions support both approval (one order) and rejection (zero orders).
