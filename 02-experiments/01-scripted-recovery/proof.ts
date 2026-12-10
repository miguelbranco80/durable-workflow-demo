import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { obj, str } from "@earendil-works/pi-schema";
import { createRegistry, defineExtension, defineSignal, defineTool, Harness, LiveDoc, ToolResultEntry, configure } from "../../pi/packages/durable/src/index.ts";
import { openNodeSqliteStorage } from "../../pi/packages/durable/src/storage/sqlite/node.ts";
import { createCodemodeExtension } from "../../pi/packages/durable/src/codemode/index.ts";
import { CodemodeSandbox } from "@earendil-works/pi-codemode";
import { djsSandbox } from "../djs-launcher.ts";

const [mode, engine = "quickjs", dirArg = "./out/quickjs"] = process.argv.slice(2);
const dir = resolve(dirArg);
mkdirSync(dir, { recursive: true });
const events = join(dir, "effects.jsonl");
const log = (event: object) => appendFileSync(events, JSON.stringify(event) + "\n");
const Approval = defineSignal({ name: "proof.approval", version: 1, schema: obj({ text: str() }) });
const record = defineTool({
  name: "record", description: "Record a step", parameters: obj({ text: str() }), replay: "safe",
  execute: async ({ text }, api) => {
    appendFileSync(join(dir, "record-invocations.jsonl"), JSON.stringify({text, taskId:api.taskId}) + "\n");
    // Local stand-in for an idempotent external service, keyed by the stable tool task ID.
    const rows = existsSync(events) ? readFileSync(events, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse) : [];
    if (!rows.some(r => r.taskId === api.taskId)) log({ text, taskId: api.taskId });
    return { output: [{ type: "text", text }] };
  },
});
const approval = defineTool({
  name: "approval", description: "Wait for approval", parameters: obj({}), replay: "safe",
  async execute(_, api, context) {
    const answer = await api.readSignal(Approval, "answer", context);
    if (answer && "value" in answer) return { output: [{ type: "text", text: answer.value.text }] };
    writeFileSync(join(dir, "approval.json"), JSON.stringify({ taskId: api.taskId }));
    return { sleep: { signals: [Approval.key("answer")] } };
  },
});
const sleep = defineTool({
  name: "sleep", description: "Durable timer", parameters: obj({}), replay: "safe",
  async execute(_, api) {
    if (api.wake) return { output: [{ type: "text", text: "timer expired" }] };
    return { sleep: { until: api.now() + 30 } };
  },
});
const subagent = defineTool({
  name: "subagent", description: "Run child agent", parameters: obj({ task: str() }), replay: "safe",
  async execute({ task }, api, context) {
    const childId = await api.commit(async tx => {
      const existing = (await tx.scanConversations({ ownerTaskId: api.taskId }, 1)).items[0];
      if (existing) return existing.id;
      const child = await tx.createConversation({ ownership: { kind: "task", taskId: api.taskId } });
      await configure(tx, child.id, { tools: [] });
      log({ childId: child.id });
      return child.id;
    }, context);
    const child = await api.conversation(childId, context);
    const done = await (await child.submit({ type: "input", content: task, requestId: "child:" + api.taskId }, context)).wait(context);
    assert.equal(done.status, "done");
    return { output: [{ type: "text", text: "child completed" }] };
  },
});
const code = `
await tools.record({text:"before"});
const results = [];
for (const item of ["one", "two"]) results.push(item.toUpperCase());
await tools.subagent({task:"Inspect proposal"});
await tools.approval({});
await tools.sleep({});
await tools.record({text:"after:" + results.join(",")});
return results;
`;
const faux = fauxProvider();
faux.setResponses(mode === "start" ? [
  fauxAssistantMessage(fauxToolCall("codemode", { code }), { stopReason: "toolUse" }),
  fauxAssistantMessage("Child inspected proposal"),
] : [fauxAssistantMessage("Workflow complete")]);
const models = createModels();
models.setProvider(faux.provider);
const registry = createRegistry();
registry.install(defineExtension({name:"proof", tools:[record, subagent, approval, sleep]}));
const sandbox = engine === "djs" ? djsSandbox() : new CodemodeSandbox({});
registry.install(createCodemodeExtension({ sandbox }));
const harness = await Harness.open(await openNodeSqliteStorage(join(dir,"session.sqlite")), { models, registry }, ctx);
const root = await harness.root(ctx, { agent: { model: { provider: "faux", modelId: "faux-1" } } });
if (mode === "start") {
  const submission = await root.submit({ type:"input", content:"Run workflow" }, ctx);
  writeFileSync(join(dir,"submission.json"), JSON.stringify({ id:submission.id }));
  // A bounded observation loop, not a scheduling service.
  const deadline = Date.now()+15000;
  while (Date.now()<deadline) {
    const live = await harness.snapshot(LiveDoc, root.id, ctx);
    if (live?.nestedTools?.some(t => t.name === "approval" && t.status === "sleeping")) {
      console.log("READY: completed record and child; waiting on persisted approval; pid", process.pid);
      process.kill(process.pid, "SIGKILL");
    }
    await new Promise(r => setTimeout(r,10));
  }
  throw new Error("Approval park not reached");
} else {
  const {taskId} = JSON.parse(readFileSync(join(dir,"approval.json"),"utf8"));
  assert.equal(await harness.signal(taskId, Approval, "answer", {text:"approved"}, ctx), "delivered");
  const {id} = JSON.parse(readFileSync(join(dir,"submission.json"),"utf8"));
  const result = await (await harness.submission(id,ctx)).wait(ctx);
  assert.equal(result.status,"done");
  const page = await root.entries({},100,undefined,ctx);
  const tool = page.items.find(e=>ToolResultEntry.is(e));
  const rendered = JSON.stringify(tool);
  assert.ok(rendered.includes("ONE") && rendered.includes("TWO"), rendered);
  assert.equal(tool?.model?.[0]?.isError, false, rendered);
  const invocations=readFileSync(join(dir,"record-invocations.jsonl"),"utf8").trim().split("\n").map(JSON.parse);
  assert.deepEqual(invocations.map(r=>r.text), ["before","after:ONE,TWO"]);
  const rows = readFileSync(events,"utf8").trim().split("\n").map(JSON.parse);
  assert.equal(rows.filter(r=>r.text==="before").length,1);
  assert.equal(rows.filter(r=>r.text==="after:ONE,TWO").length,1);
  assert.equal(rows.filter(r=>r.childId).length,1);
  console.log("PASS", engine, {status:result.status, effects:rows, output:tool?.model});
  await harness.close(ctx);
  await sandbox.close();
}
