# Experiment 03 · Live LLM-authored procurement workflow

Tests whether a live model given only a natural-language business request, a generic workflow skill, and local business tools can synthesize a multi-stage durable workflow with progress updates, a comparison view, and a human approval gate that survives `SIGKILL`.

## Inputs

- **User request ([`user-request.txt`](user-request.txt)):**
  > Please arrange 10 certified units for delivery within five days, spending no more than EUR 1,100. Show me your recommendation for approval before placing the order.
- **Generic skill ([`skill/SKILL.md`](skill/SKILL.md)):** Teaches staged decomposition, code vs. judgment, durable waits, and structured progress/view publishing — with zero procurement rules or supplier names.
- **Local fixture ([`live-proof.ts`](live-proof.ts)):** Supplies three simulated offers (`Atlas`: EUR 950, 9 days, certified; `Birch`: EUR 1,080, 4 days, certified; `Cedar`: EUR 900, 3 days, not certified) and tools `offers`, `subagent`, `approval`, `placeOrder`, `sleep`, `progress`, and `presentView`. `placeOrder` enforces certification, five-day delivery, the EUR 1,100 budget, and a matching recorded approval independently of the prompt. No real purchases or notifications occur.

## Preserved live evidence (November 12, 2026)

[`evidence/live-ui-20261112-a/`](evidence/live-ui-20261112-a/TRACE.md) preserves the exact artifacts from the live run with **`gpt-6.1-sol` (medium reasoning)** on the `djs` launcher:

- **[`stage-1.js`](evidence/live-ui-20261112-a/stage-1.js) (4 lines):** Published an initial `review` milestone, called `offers`, stored results under `"supplierOffers"`, and returned the evidence.
- **[`stage-2.js`](evidence/live-ui-20261112-a/stage-2.js) (23 lines):** Filtered and sorted offers in code, published a 5-column comparison via `presentView`, published an `awaiting_approval` milestone, awaited `approval` (task 31), and placed the simulated order only if approved. The model did not invent an unnecessary subagent or timer.
- **Crash and human approval:** The process self-terminated with `SIGKILL` (exit 137) once approval parked. [`render-ui-demo.ts`](render-ui-demo.ts) rendered the structured events ([`ui-events.json`](evidence/live-ui-20261112-a/ui-events.json)) into OpenClaw widget markup ([`view.html`](evidence/live-ui-20261112-a/view.html)). After Miguel clicked **Approve** in OpenClaw, an OpenClaw agent resumed the same SQLite database in a fresh process with `approved`.
- **Recorded outcome ([`effects.jsonl`](evidence/live-ui-20261112-a/effects.jsonl), [`order-invocations.jsonl`](evidence/live-ui-20261112-a/order-invocations.jsonl)):** Exit 0, zero tool errors, **1** `placeOrder` invocation (task 33), **1** simulated Birch order (EUR 1,080, EUR 20 headroom), and refreshed view markup with decision buttons removed.

Raw SQLite databases, full conversation exports, credentials, and machine-specific widget URLs are excluded.

## Running a new live experiment (optional, incurs API cost)

The live driver intentionally pins `gpt-6.1-sol` (medium) and refuses to silently substitute models. Supply `OPENAI_API_KEY` through your environment or credential manager; never commit keys.

```sh
npm run preflight
node --conditions=source 02-experiments/03-live-procurement/live-proof.ts start djs ./out/my-live-run
```

`start` intentionally exits via `SIGKILL` (status 137) after printing `READY` and saving `approval.json` and `entries-before-crash.json`. Inspect failures rather than assuming every nonzero exit parked cleanly, and do not chain `start` and `resume` with `&&`.

Render the recommendation and trace export:

```sh
node --conditions=source 02-experiments/03-live-procurement/render-ui-demo.ts ./out/my-live-run
```

This writes `ui-widget.html` in the run directory and exports readable stages under `trace/`. Then resume with an explicit decision (`resume` no longer defaults to approval):

```sh
node --conditions=source 02-experiments/03-live-procurement/live-proof.ts resume djs ./out/my-live-run approved
# OR
node --conditions=source 02-experiments/03-live-procurement/live-proof.ts resume djs ./out/my-live-run rejected
```

`resume` may call the live model again to produce a final summary, so credentials remain required. Approved runs assert one `placeOrder` invocation and one compliant simulated order; rejected runs assert zero.

### Optional OpenClaw protected-egress compatibility

The original November 2026 run authenticated through an OpenClaw protected-store sentinel rather than a plaintext API key. Because Pi's published OpenAI provider treated non-`sk-` strings as ChatGPT OAuth tokens, that environment required:

```sh
python3 02-experiments/03-live-procurement/apply-provider-compat.py
```

This narrow patch is unnecessary for ordinary `OPENAI_API_KEY` authentication.

---

[All experiments](../README.md) · [Prev: Experiment 02](../02-djs-continuation/README.md) · [Essay](../../ESSAY.md)
