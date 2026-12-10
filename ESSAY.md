# Can LLM-Authored Durable Code Compete with Workflow Engines?

> **AI authorship notice:** This essay, along with the scripts, compatibility wiring, and documentation in this repository, was written and executed by AI coding agents under the direction of Miguel Branco. The local experiments ran in November 2026 against pinned checkouts of [`earendil-works/pi`](https://github.com/earendil-works/pi/tree/eaa719f4c2bff51c5994f9c28c5395cddb4d0632) (`eaa719f4`) and [`earendil-works/djs`](https://github.com/earendil-works/djs/tree/0e58f62c80252fc3f4156ab7a3744746434ed860) (`0e58f62c`, with `@earendil-works/djs@0.1.0` WASM). All procurement actions are local simulations. Full architecture notes, exact generated files, and reproducible no-key tests live in [README.md](README.md) and [`02-experiments/`](02-experiments/README.md).

Workflow engines like Camunda, UiPath, and Temporal exist to make long-lived business processes boringly reliable. A workflow can run for days, weeks, or months, sit idle waiting on people and timers, survive server crashes and deployments, and never casually repeat a payment or violate a rule. The catch was never running those workflows — it was paying engineers to model every branch and exception up front before a single case could run.

AI agents flip that trade-off completely. Hand an agent a messy business request and it starts working immediately with zero upfront modeling — right up until the work has to stay alive for days or weeks, survive a crash, wait on a human approval, or obey a hard policy without drifting. Agents are adaptable; workflow engines are stable.

After a discussion with [Armin Ronacher](https://lucumr.pocoo.org/) at the AIE Code conference about **Pi Durable**, **`djs`**, and code mode, I wanted to see what happens when you put these building blocks together. Suddenly, something interesting starts to look possible: **can an LLM author very long-lived workflows on the fly that are as stable and disciplined as a traditional workflow engine?** (The experiments and conclusions below are our own local tests and interpretation, not quotations or claims about that conversation.)

## What a long-lived workflow actually requires

Even an ordinary business request — buying equipment under a budget, onboarding a vendor, resolving a billing dispute — mixes six very different kinds of work:

1. **Gathering evidence** from systems or people, sometimes in parallel, sometimes incrementally as earlier answers narrow what to ask next.
2. **Deterministic logic** — filtering, arithmetic, threshold checks, and branching where you want exact code, not approximation.
3. **Judgment** — weighing conflicting trade-offs, explaining why options were rejected, or calling in a specialist on an ambiguous edge case.
4. **Long waits** — pausing hours, days, or weeks for a human decision, an external callback, or a deadline. Most of a workflow's life is spent asleep.
5. **Consequential side effects** — placing orders, issuing refunds, or sending notices that must obey hard business rules and never casually repeat after a restart.
6. **Surviving interruption and revision** — machines reboot, deployments kill workers mid-flight, and halfway through a week-long wait someone changes the constraints.

An ordinary chat agent breaks across almost all six. Its state lives in one process and vanishes on restart; prompt-only rules drift over time instead of being enforced; and driving every filter or comparison one tool call per turn burns model reasoning on trivial arithmetic without providing durable waits or recovery.

## How workflow engines solve this — and where they get heavy

Workflow engines exist to make those six requirements boring and predictable.

**Graph-based process engines (BPMN, Camunda, UiPath)** model states, gateways, timers, human queues, and exceptions explicitly as diagrams. They are neither rigid nor outdated — they already handle exceptions and human approvals well. Their cost is *authoring and maintenance*: someone must design, test, deploy, and version the graph before a case can run, and unexpected edge cases spill back into email and spreadsheets.

**Code-first durable execution engines (Temporal, Microsoft Durable Functions, Restate)** replace diagrams with ordinary `async`/`await` code kept alive across crashes and weeks-long waits, typically via **deterministic record-and-replay** (recording external call results and replaying the function from the start on recovery, as formalized in [Burckhardt et al., OOPSLA 2021](https://www.microsoft.com/en-us/research/publication/durable-functions-semantics-for-stateful-serverless/)). Code is far more expressive than boxes and arrows, yet an engineer still has to write and deploy each workflow ahead of time.

The bottleneck in traditional workflow engines was never stability — it is the human effort of pre-modeling orchestration for messy, shifting cases. That is what makes combining **code mode**, **Pi Durable**, and **`djs`** such a compelling building block to explore.

## How code mode, Pi Durable, and `djs` come together

Put all three pieces side by side and you get a complete architecture for durable, LLM-authored workflows:

```text
Natural-language request + generic workflow skill
        │
        ▼
  LLM (outer agent)  ──►  authors bounded async JS in code mode
        │
        ▼
  Sandboxed JS runtime (QuickJS or djs)
    • deterministic JS for filtering, branching, concurrency
    • explicit calls to subagents only when judgment is needed
    • await tools.approval(...) / tools.sleep(...) parks durably
        │
        ▼
  Pi Durable (SQLite) + host tools
    • journals results & enforces business rules in host code
    • survives SIGKILL / restarts (replay today; djs continuations next)
    • persists structured UI events before parking on a human wait
```

Each layer solves a specific piece of the long-running workflow problem.

### 1. Code mode: the LLM writes executable orchestration

In a standard tool-calling loop, the model emits one tool call at a time and shuffles raw JSON back through its prompt context on every turn. You cannot express loops, `Promise.all` concurrency, exact arithmetic, or clean suspension points that way.

In **code mode**, the host instead gives the model a sandboxed JavaScript runtime whose `tools` object wraps the available host functions — business actions, durable waits, timers, specialist subagents, and structured UI views. Rather than stepping through a process one LLM turn at a time, the model writes a short async JavaScript program that *is* the orchestration.

Here is the shape of what a model writes for a procurement request (*arrange 10 certified units within 5 days under EUR 1,100, and ask for approval before ordering*), given only a generic workflow skill with no domain rules and local host tools (condensed from the live-generated code preserved verbatim in [`02-experiments/`](02-experiments/03-live-procurement/evidence/live-ui-20261112-a/TRACE.md)):

```js
const offers = JSON.parse(await tools.offers({}));
const eligible = offers
  .filter(o => o.certified === true && o.deliveryDays <= 5 && o.totalEUR <= 1100)
  .sort((a, b) => a.totalEUR - b.totalEUR || a.deliveryDays - b.deliveryDays);

const chosen = eligible[0];
await tools.presentView({
  title: "Supplier recommendation",
  summary: `Recommend ${chosen.supplier}: EUR ${chosen.totalEUR}, delivery in ${chosen.deliveryDays} days.`,
  columns: ["Supplier", "Total", "Delivery", "Certified"],
  rows: offers.map(o => [o.supplier, `EUR ${o.totalEUR}`, `${o.deliveryDays} days`, o.certified ? "Yes" : "No"]),
});

const decision = JSON.parse(await tools.approval({ supplier: chosen.supplier, totalEUR: chosen.totalEUR }));
if (decision.status !== "approved") return { status: "not_ordered", decision };

const order = JSON.parse(await tools.placeOrder({ supplier: chosen.supplier, totalEUR: chosen.totalEUR }));
return { supplier: chosen.supplier, order };
```

Notice why this behaves far more like a real workflow than a chat loop:

- **Deterministic code, no hidden LLM loops.** Once this script runs, `await` does **not** wake up an LLM. Filtering, sorting, and branching execute as plain deterministic JavaScript. Judgment enters only when the script explicitly invokes a specialist/model tool (passing explicit facts, since a child agent cannot see local JS variables), or finishes a short step so the outer agent can look at what arrived before writing the next step. In our live run, the model naturally fetched offers first, saw the actual quotes, and then wrote the comparison-and-approval code instead of guessing everything up front.
- **Host-enforced rules and structured UI.** The model never generates HTML: `presentView` saves structured rows *before* waiting, so a fixed renderer can show the recommendation even when no workflow process is alive. And `placeOrder` enforces certification, delivery window, budget, and a matching recorded approval itself — so business rules live in host code, not prompt instructions.
- **Durable waits look like ordinary `await`.** Pausing for ten seconds or ten days is just `await tools.approval(...)` or `await tools.sleep(until)`.

### 2. Pi Durable: parking tasks and surviving crashes via journal replay

Ordinary sandboxed JavaScript disappears the moment a process exits. [**Pi Durable**](https://github.com/earendil-works/pi/tree/eaa719f4c2bff51c5994f9c28c5395cddb4d0632) (`@earendil-works/pi-durable`) turns those `await` points into persistent SQLite state.

On the host side, parking a tool on a durable human signal takes only a few lines:

```ts
const Approval = defineSignal({ name: "proof.approval", version: 1, schema: obj({ text: str() }) });

const approval = defineTool({
  name: "approval",
  parameters: obj({ supplier: str(), totalEUR: num() }),
  replay: "safe",
  async execute(proposal, api, context) {
    const answer = await api.readSignal(Approval, "answer", context);
    if (answer && "value" in answer) return result({ status: answer.value.text, ...proposal });
    return { sleep: { signals: [Approval.key("answer")] } };
  },
});
```

When `execute` returns `{ sleep: { signals: [...] } }` (or `{ sleep: { until } }` for a timer), Pi commits the parked task to SQLite. If the Node process dies with `SIGKILL`, a fresh process reopens the same SQLite database, launches a clean sandbox with the recorded starting conditions (clock, PRNG seed, declared tools, initial store), and **replays** every previously committed tool result in delivery order without re-executing completed tools. Waiting child tasks and subagents reattach by key. Once the approval signal arrives, execution resumes right past `await tools.approval(...)` and calls `placeOrder` once — refusing to continue if replay ever diverges from the journal.

### 3. `djs`: pausing JavaScript mid-`await` and persisting continuations as code

Deterministic replay is well understood (it is how Temporal and Durable Functions work), but on very long workflows it carries real friction: replaying long histories gets heavier over time, and anything non-deterministic or version-shifted breaks replay.

That is why [**`djs`**](https://github.com/earendil-works/djs/tree/0e58f62c80252fc3f4156ab7a3744746434ed860) is such an interesting building block. `djs` is a small Rust/WebAssembly JavaScript engine built to replace QuickJS in code mode. Because its entire VM state lives in one byte arena and its interpreter never recurses on the host stack, it can suspend between any two instructions — including inside `async` functions — and serialize the remaining computation and its captured variables directly as plain JavaScript.

Take a three-line script that computes an array, awaits a host timer, and returns it:

```js
const retained = ["one", "two"].map(x => x.toUpperCase());
await tools.sleep(60);
return retained;
```

When `djs` suspends that execution mid-await, the saved continuation file is just a few lines of readable JavaScript ([Experiment 02](02-experiments/02-djs-continuation/README.md)):

```js
"djs-dump";
$djs.k(async function (retained) {
  await $djs.resume(1, "tools.sleep", [60], { "due": 1796907259388 });
  return retained;
}, $djs.source("proof.js", "6ee76d7c"))(["ONE", "TWO"]);
```

A brand-new OS process loads that file via `Sandbox.resume()`, restores `retained` and the saved deadline, and finishes with **zero replay** of earlier code.

One honest boundary in our prototype today: when we wired `djs` under Pi Durable, `djs` exercised continuation dumps in process at every idle point, **while cross-process crash recovery after `SIGKILL` still used Pi Durable's journal replay.** Pi does not yet persist `djs` continuations into SQLite as restart checkpoints; cross-process continuation restore is verified separately in [`02-experiments/`](02-experiments/02-djs-continuation/README.md).

## What we actually tested

To verify these pieces work together beyond a sketch, the repository includes three small local tests ([`02-experiments/`](02-experiments/README.md)): no-key scripted `SIGKILL`/resume tests across both QuickJS and `djs` (covering local state, a durable child agent, an approval signal, and a durable timer), the standalone cross-process `djs` continuation restore above, and a preserved live-model procurement run where the model authored its own orchestration from a plain request and generic skill, survived `SIGKILL` during human approval, and executed the simulated order exactly once after approval.

It is an early prototype — the live UI used an agent relay rather than a direct callback server, and one clean procurement case proves the mechanism rather than general planning reliability — yet it shows how little glue is needed before LLM-authored durable workflows actually run.

## Trade-offs: where traditional workflow engines are still far ahead

Turning an encouraging building block into a proper workflow service — one that stays boringly stable over weeks or months the way Temporal or Camunda do — still requires four hard pieces around the script (expanded in [`01-architecture/`](01-architecture/execution-model.md)):

- **An always-on owner.** Timers, retries, and authenticated human callbacks need a long-running service that outlives every chat session — not a parked file sitting on disk or a chat agent relaying clicks.
- **External side-effect boundaries.** Replay and continuations protect VM state, not external APIs; real orders still need atomic effect records and idempotency keys or reconciliation across crash windows.
- **Safe mid-flight changes.** Over a multi-week case, people ask what is blocked, set preferences for future work, or revise active constraints. Revising a live case means closing stale approvals and authoring a fresh step from completed effects — never hot-patching running code.
- **Long-horizon upgrades and fixed templates.** Workflows running for months face schema and runtime upgrades (where persisted continuations may eventually pay off over replay), and stable, repeating processes should graduate from generated scripts into engineered templates rather than staying ad hoc forever.

Before trusting a system like this with real side effects, it also needs to survive much harder tests than a clean procurement run — cases with post-approval failures, constraint changes arriving mid-wait, and timers spanning crashes.

## Conclusion

Traditional workflow engines made long-lived processes boringly stable decades ago. Their limitation is not stability; it is the human effort required to model and maintain explicit graphs or custom workflow code for every messy, changing business case.

Code mode, Pi Durable, and `djs` show why this middle ground is suddenly worth exploring: deterministic JavaScript handles logic, host tools enforce business rules independently of prompts, structured events drive human decision views, and durable execution carries state across waits and restarts.

Stable, high-volume processes should still stay engineered templates. What changes is the boundary: instead of choosing between rigid upfront workflow modeling and fragile chat loops, we can start combining fixed templates and on-the-fly durable code inside one persistent runtime that outlives the conversation.

---

## References and repository links

**Upstream runtimes and prior work**

- [Armin Ronacher’s blog (`lucumr.pocoo.org`)](https://lucumr.pocoo.org/).
- [`earendil-works/pi`](https://github.com/earendil-works/pi/tree/eaa719f4c2bff51c5994f9c28c5395cddb4d0632) (`packages/durable`, `packages/codemode`, pinned at `eaa719f4`).
- [`earendil-works/djs`](https://github.com/earendil-works/djs/tree/0e58f62c80252fc3f4156ab7a3744746434ed860) and [How djs works](https://earendil-works.github.io/djs/) (pinned at `0e58f62c`, WASM `@earendil-works/djs@0.1.0`).
- Sebastian Burckhardt et al., [*Durable Functions: Semantics for Stateful Serverless*](https://www.microsoft.com/en-us/research/publication/durable-functions-semantics-for-stateful-serverless/) (OOPSLA 2021).

**Detailed architecture, specs, and runnable experiments in this repository**

- [README.md](README.md) — repository map, experiment summary, and quick-start commands.
- [01-architecture/execution-model.md](01-architecture/execution-model.md) — execution layers, replay vs. continuations, UI relay, and durability limits.
- [01-architecture/case-service-spec.md](01-architecture/case-service-spec.md) — proposed headless durable case service spec, open choices, and pre-build qualification gate.
- [02-experiments/](02-experiments/README.md) — runnable no-key QuickJS/`djs` `SIGKILL` recovery (`01`), standalone `djs` continuation restore (`02`), and detailed November 2026 live procurement notes & artifacts (`03`).
- [archive/](archive/README.md) — verbatim November 2026 historical spike notes and extraction log.
