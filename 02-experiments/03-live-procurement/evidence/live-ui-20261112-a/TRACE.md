# Live progress/UI skill test

Model: gpt-6.1-sol, medium. Engine: djs.

User request (unchanged):

> Please arrange 10 certified units for delivery within five days, spending no more than EUR 1,100. Show me your recommendation for approval before placing the order.

## Observed state

- 3 model-authored progress tool calls and 1 model-authored comparison view(s) persisted.
- Approval task: 31.
- Proposal: Birch, EUR 1080.
- Current decision: approved.
- Simulated order effects: 1.
- Start process self-terminated with SIGKILL after approval parked inside code mode.
- This run was resumed; inspect entries-after-resume.json for outcome.
- Exact generated code: [stage-1.js](stage-1.js), [stage-2.js](stage-2.js).
- [Model-authored UI/progress events](ui-events.json).

## UI and recovery boundary

Pi tools persist structured progress/table data before the approval wait. render-ui-demo.ts converts that data into OpenClaw widget markup. The OpenClaw agent relays it using show_widget. Buttons send an explicit user message; a subsequent agent turn must deliver the decision to the same Pi task and refresh the view. There is no autonomous background callback bridge, no arbitrary model-generated HTML, and no verified viewer rendering merely from publishing an event.

Cross-process recovery is Pi journal replay, not persisted djs continuation dumps. This is a local simulated procurement fixture; file-backed UI/effects are not a production transactional outbox.

Artifacts: original local run (database not committed)

## Human approval and completion verification

The real OpenClaw widget Approve button delivered Miguel's correlated approval for task 31. The agent resumed this same execution with `node --conditions=source live-proof.ts resume djs ./out/live-ui-20261112-a approved`; exit 0, status done, all assertions passed. Exactly one `placeOrder` invocation (task 33) and one local simulated order effect: Birch, EUR 1080, EUR 20 headroom. No real purchase. The refreshed view removes decision buttons. Approval click delivery is verified; refreshed client rendering is not independently verified.

Portable evidence: `effects.jsonl` and `order-invocations.jsonl` are included here. The full SQLite database and raw conversation exports remain in the original local spike and are not committed.
