# From demo to application

These are open design choices, not implemented features or a fixed delivery plan.

## Preferred ownership

A standalone durable agent application can own Pi conversations and background workflow executions. OpenClaw can manage it through a skill/CLI or an API, project progress/decision interfaces, and optionally supply inference.

Alternatively a native OpenClaw harness plugin can make Pi own the entire agent loop inside OC. That requires deeper session, cancellation, context, permissions and result-delivery integration. A plugin is packaging; it does not automatically supply those semantics.

Keep one clear managerial owner initially. Do not let Codex and Pi independently revise the same workflow.

## Model access

1. Direct supported provider connection: simplest boundary, but separate credentials/billing.
2. Pi's own ChatGPT sign-in: avoids a separate API key but has its own login/refresh lifecycle. It does not automatically inherit OC's login; classifier endpoint support differs.
3. Optional OC inference adapter: OC's caller-tool HTTP protocol can return a codemode call for Pi to execute locally. OC does not need to run djs.

Option 3 remains **unverified end to end**. A live attempt failed with a socket error before confirmed Codex inference. Proxy routing was a hypothesis, not a proven cause. Temporary endpoint configuration was restored afterward.

OC's endpoint is an agent interface, not a transparent raw-model proxy: it translates history, applies its own instructions/tools/policies, and selects the configured agent runtime. Qualify tool calls/results, history, streaming, failures, authority and recursive routing with a dedicated narrow agent before adopting it. Never copy private subscription credentials between harnesses.

Reference: https://docs.openclaw.ai/gateway/openai-http-api

## Work needed before production claims

- Define stable case, conversation, execution and decision identities.
- Provide start/message/inspect/decide/cancel interfaces, not only a start CLI.
- Persist user corrections and preferences separately from running-code revisions.
- Implement transactional event/effect delivery and authenticated, deduplicated decisions.
- Run a service that reconstructs waits and schedules due work after restart.
- Qualify crash windows around both tool execution and result recording.
- Handle safe revisions, cancellation, retries, child reattachment and schema/tool versions.
- Decide whether replay is sufficient initially, or integrate durable djs checkpoints with Pi journal consistency. Do not present today's in-process dumps as integrated cross-process checkpoints.
- Provide persistent progress projections so missing a chat notification does not lose state.
- Evaluate realistic multi-stage cases, exception handling, planning quality and interventions.
- Turn validated historical lessons into retrieval, skills/templates and measured improvements.

## Product stance

The aim is not “an LLM is always a better workflow designer.” Traditional processes already have extensions. The hypothesis is that an LLM can construct and adapt case-specific orchestration with less human modelling effort, while durable execution and enforced contracts retain discipline.

Keep fixed processes where they are useful. Compose approved patterns with generated stages where facts or exceptions require it. History should inform explicit, evaluated improvements—not silent mutation of active executions.
