# Experiment 02 · Standalone `djs` continuation persistence

Isolates `djs`'s **persistence-as-code** mechanism directly, without Pi Durable or any LLM. No API key is required.

## What runs

[`dump-proof.mjs`](dump-proof.mjs) uses `@earendil-works/djs/dump` to execute a small async script:

```js
const retained = ["one", "two"].map(x => x.toUpperCase());
await tools.sleep(60);
return retained;
```

1. `start` runs the script until it awaits `tools.sleep(60)`, calls `task.suspend()`, writes the resulting continuation to `out/continuation.js` (~187 bytes), disposes the sandbox, and exits.
2. The generated file is plain, readable JavaScript capturing both the live lexical variable and the pending host call's deadline:

```js
"djs-dump";
$djs.k(async function (retained) {
await $djs.resume(1, "tools.sleep", [60], {"due":1796907259388});
return retained;
}, $djs.source("proof.js", "6ee76d7c"))(["ONE", "TWO"]);
```

3. `resume` runs in a brand new OS process, passes the file to `Sandbox.resume()`, waits only until the saved deadline (resolving immediately if already overdue), and asserts the return value is `["ONE", "TWO"]`.

## Re-run

```sh
node 02-experiments/02-djs-continuation/dump-proof.mjs start
node 02-experiments/02-djs-continuation/dump-proof.mjs resume
```

## Boundaries

- Demonstrates cross-process continuation resumption with **zero replay** of prior JavaScript execution.
- Does **not** integrate continuation storage with Pi Durable's SQLite journal or install an external daemon/scheduler to launch the second process when the timer comes due.

---

[All experiments](../README.md) · [Prev: Experiment 01](../01-scripted-recovery/README.md) · [Next: Experiment 03](../03-live-procurement/README.md) · [Essay](../../ESSAY.md)
