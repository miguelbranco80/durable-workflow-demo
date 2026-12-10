# Experiment 01 · Scripted crash recovery (QuickJS and `djs`)

Isolates durable execution mechanics from LLM planning by driving Pi Durable with scripted (`fauxProvider`) model responses across a real `SIGKILL`. No API key is required.

## What runs

A single scripted code-mode workflow executes:

```js
await tools.record({ text: "before" });
const results = [];
for (const item of ["one", "two"]) results.push(item.toUpperCase());
await tools.subagent({ task: "Inspect proposal" });
await tools.approval({});
await tools.sleep({});
await tools.record({ text: "after:" + results.join(",") });
return results;
```

1. `start` opens a fresh SQLite store, records `"before"`, computes `["ONE", "TWO"]`, runs a durable child conversation owned by the `subagent` tool task, and parks on the `proof.approval` signal.
2. Once `LiveDoc` shows `approval` sleeping, the process kills itself with `SIGKILL`.
3. `resume` opens the **same** SQLite directory in a new OS process, delivers the `"approved"` signal, completes the durable `sleep` timer, records `"after:ONE,TWO"`, and asserts:
   - Workflow settles with `status: "done"` and no tool error.
   - Retained local array `["ONE", "TWO"]` survives the crash.
   - Exactly one child conversation was created.
   - `record` was invoked exactly once for `"before"` and once for `"after:ONE,TWO"` (no duplicate re-execution of completed calls).

## Re-run

Use a fresh directory for each pair. `start` exits via `SIGKILL` (shell status 137); do not chain `start` and `resume` with `&&`.

```sh
# QuickJS engine
node --conditions=source 02-experiments/01-scripted-recovery/proof.ts start quickjs ./out/manual-quickjs
node --conditions=source 02-experiments/01-scripted-recovery/proof.ts resume quickjs ./out/manual-quickjs

# Custom djs launcher (next mode, dumpEveryIdle: true)
node --conditions=source 02-experiments/01-scripted-recovery/proof.ts start djs ./out/manual-djs
node --conditions=source 02-experiments/01-scripted-recovery/proof.ts resume djs ./out/manual-djs
```

## Boundaries

- Verifies **runtime mechanics**, not LLM planning quality.
- In the `djs` run, [`../djs-launcher.ts`](../djs-launcher.ts) dumps and reconstructs the VM at every idle boundary in process, but **cross-process recovery after `SIGKILL` still uses Pi Durable's journal replay**.
- The process is killed at the approval boundary, not during the post-approval timer or between an external effect and its commit.

---

[All experiments](../README.md) · [Next: Experiment 02](../02-djs-continuation/README.md) · [Essay](../../ESSAY.md)
