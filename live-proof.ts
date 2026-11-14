import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import { openaiProvider } from "./node_modules/@earendil-works/pi-ai.published/dist/providers/openai.js";
import { obj, str, num, arr } from "@earendil-works/pi-schema";
import { createRegistry, defineExtension, defineSignal, defineTool, Harness, LiveDoc, ToolResultEntry, configure } from "./pi/packages/durable/src/index.ts";
import { openNodeSqliteStorage } from "./pi/packages/durable/src/storage/sqlite/node.ts";
import { createCodemodeExtension } from "./pi/packages/durable/src/codemode/index.ts";
import { CodemodeSandbox } from "@earendil-works/pi-codemode";
import { djsSandbox } from "./djs-launcher.ts";

const [mode, engine = "djs", dirArg = "./out/live", decision] = process.argv.slice(2);
if (!["start", "resume", "preflight"].includes(mode)) throw new Error("Use preflight, start, or resume");
if (!["djs", "quickjs"].includes(engine)) throw new Error("Use djs or quickjs");
if (mode === "resume" && !["approved", "rejected"].includes(decision ?? "")) throw new Error("Resume requires an explicit approved or rejected decision");
const modelId = "gpt-6.1-sol";
const skillPath = fileURLToPath(new URL("./skills/durable-workflow/SKILL.md", import.meta.url));
const userRequest = readFileSync(new URL("./user-request.txt", import.meta.url), "utf8").trim();
const skill = readFileSync(skillPath, "utf8");
const models = createModels();
models.setProvider(openaiProvider());
if (!models.getModel("openai", modelId)) throw new Error("Exact requested model is absent from Pi catalog; do not silently substitute.");
if (mode === "preflight") {
  console.log(JSON.stringify({ provider: "openai", modelId, reasoning: "medium", credentials: process.env.OPENAI_API_KEY ? "present (not printed)" : "missing", skillPath, userRequest, registered: true }));
  process.exit(0);
}
if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is required through protected credentials.");
const dir = resolve(dirArg);
if (mode === "start" && existsSync(join(dir, "session.sqlite"))) throw new Error("Start needs a fresh directory");
mkdirSync(dir, { recursive: true });
const instructionsPath = join(dir, "prompt.json");
// Snapshot the loaded skill: a resumed run keeps its original instructions.
const prompt = mode === "start" ? {
  skillPath, modelId, reasoning: "medium", userRequest,
  instructions: "You are operating a local business-workflow simulation. The tools cannot make real purchases. Apply the following workflow skill to the user's goal.\n\n" + skill,
} : JSON.parse(readFileSync(instructionsPath, "utf8"));
if (mode === "start") writeFileSync(instructionsPath, JSON.stringify(prompt, null, 2));
const events = join(dir, "effects.jsonl");
const rows = () => existsSync(events) ? readFileSync(events, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line)) : [];
const log = (event: object) => appendFileSync(events, JSON.stringify(event) + "\n");
const result = (value: unknown) => ({ output: [{ type: "text" as const, text: JSON.stringify(value) }] });
const Approval = defineSignal({ name: "proof.approval", version: 1, schema: obj({ text: str() }) });
const catalog = [
  { supplier: "Atlas", totalEUR: 950, deliveryDays: 9, certified: true },
  { supplier: "Birch", totalEUR: 1080, deliveryDays: 4, certified: true },
  { supplier: "Cedar", totalEUR: 900, deliveryDays: 3, certified: false },
];
const offers = defineTool({
  name: "offers", description: "Read available supplier offers. Each price is the total EUR for 10 units. Returns JSON text.", parameters: obj({}), replay: "safe",
  async execute() { return result(catalog); },
});
// Stable task IDs prevent duplicate UI events when a tool is replayed.
const uiPath = join(dir, "ui.jsonl");
const publish = (taskId: string, view: object) => {
  const events = existsSync(uiPath) ? readFileSync(uiPath, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line)) : [];
  if (!events.some(event => event.taskId === taskId))
    appendFileSync(uiPath, JSON.stringify({ taskId, at: new Date().toISOString(), ...view }) + "\n");
  return result({ status: "published", id: taskId, delivery: "saved for OpenClaw agent relay; not automatically displayed" });
};
const progress = defineTool({
  name: "progress", description: "Publish a concise user-facing workflow milestone to the progress view. Use at meaningful transitions, not every tool call. Returns JSON text. The demo persists events for an OpenClaw agent to render; publication alone is not verified display.",
  parameters: obj({ stage: str(), message: str() }), replay: "safe",
  async execute(value, api) { return publish(api.taskId, { type: "progress", ...value }); },
});
const presentView = defineTool({
  name: "presentView", description: "Publish a user-facing comparison/decision view from actual evidence. Supply meaningful column labels and matching text cells for each row, plus your recommendation summary. This does not request approval: call approval separately and await its decision. Returns JSON text; the OpenClaw agent relays the saved view to its renderer.",
  parameters: obj({ title: str(), summary: str(), columns: arr(str()), rows: arr(arr(str())) }), replay: "safe",
  async execute(view, api) {
    if (!view.columns.length || view.rows.some(row => row.length !== view.columns.length)) throw new Error("View rows must match columns");
    return publish(api.taskId, { type: "comparison", ...view });
  },
});
const approval = defineTool({
  name: "approval", description: "Present a proposed supplier order for approval and wait durably for the decision. Returns JSON text with status approved or rejected. The host saves a pending approval for the OpenClaw UI relay. Publish a useful comparison with presentView first. The UI can be displayed while this call is pending; only a correlated decision resolves it.",
  parameters: obj({ supplier: str(), totalEUR: num(), reason: str() }), replay: "safe",
  async execute(proposal, api, context) {
    const answer = await api.readSignal(Approval, "answer", context);
    if (answer && "value" in answer) {
      const status = answer.value.text === "approved" ? "approved" : "rejected";
      if (!rows().some(r => r.type === "decision" && r.taskId === api.taskId))
        log({ type: "decision", taskId: api.taskId, status, ...proposal });
      return result({ status, ...proposal });
    }
    publish(api.taskId, { type: "approval", ...proposal, status: "waiting" });
    writeFileSync(join(dir, "approval.json"), JSON.stringify({ taskId: api.taskId, ...proposal }, null, 2));
    return { sleep: { signals: [Approval.key("answer")] } };
  },
});
const placeOrder = defineTool({
  name: "placeOrder", description: "Place a LOCAL SIMULATED order for 10 units after matching approval. The host enforces certification, delivery within 5 days and EUR 1100 budget. Returns JSON text. Never makes a real purchase.",
  parameters: obj({ supplier: str(), totalEUR: num() }), replay: "safe",
  async execute(order, api) {
    appendFileSync(join(dir, "order-invocations.jsonl"), JSON.stringify({ taskId: api.taskId, ...order }) + "\n");
    const offer = catalog.find(o => o.supplier === order.supplier && o.totalEUR === order.totalEUR);
    if (!offer || !offer.certified || offer.deliveryDays > 5 || offer.totalEUR > 1100) throw new Error("Order violates the business constraints");
    const approved = rows().some(r => r.type === "decision" && r.status === "approved" && r.supplier === order.supplier && r.totalEUR === order.totalEUR);
    if (!approved) throw new Error("No matching approval was recorded");
    const existing = rows().find(r => r.type === "order" && r.taskId === api.taskId);
    if (existing) return result(existing);
    const value = { type: "order", taskId: api.taskId, simulated: true, ...order, headroomEUR: 1100 - order.totalEUR };
    log(value);
    return result(value);
  },
});
const sleep = defineTool({
  name: "sleep", description: "Wait durably until an absolute Unix timestamp in milliseconds. Use only for a requested deadline or business wait, not to delay ordinary work. Returns JSON text.",
  parameters: obj({ until: num() }), replay: "safe",
  async execute({ until }, api) {
    if (api.now() >= until) return result({ status: "due", until });
    return { sleep: { until } };
  },
});
const subagent = defineTool({
  name: "subagent", description: "Ask a specialist for judgment or an independent check. Include evidence and constraints in task: the child has no tools and cannot see local variables. Returns JSON text containing its answer.",
  parameters: obj({ task: str() }), replay: "safe",
  async execute({ task }, api, context) {
    const childId = await api.commit(async tx => {
      const existing = (await tx.scanConversations({ ownerTaskId: api.taskId }, 1)).items[0];
      if (existing) return existing.id;
      const child = await tx.createConversation({ ownership: { kind: "task", taskId: api.taskId } });
      await configure(tx, child.id, {
        tools: [], instructions: "Evaluate the supplied evidence against the task's constraints. Return a concise independent judgment with reasons. Do not call tools or assume evidence that was not supplied.", maxTurns: 2,
      });
      log({ type: "child", childId: child.id, taskId: api.taskId });
      return child.id;
    }, context);
    const child = await api.conversation(childId, context);
    const done = await (await child.submit({ type: "input", content: task, requestId: "child:" + api.taskId }, context)).wait(context);
    assert.equal(done.status, "done");
    const entries = await child.entries({}, 40, undefined, context);
    writeFileSync(join(dir, "child-" + childId + ".json"), JSON.stringify(entries.items, null, 2));
    const messages = entries.items.flatMap(e => e.model ?? []).filter(m => m.role === "assistant");
    const answer = messages.flatMap(m => Array.isArray(m.content) ? m.content.filter(c => c.type === "text").map(c => c.text) : [m.content]).join("\n");
    return result({ answer });
  },
});
const registry = createRegistry();
registry.install(defineExtension({ name: "proof", tools: [offers, subagent, approval, placeOrder, sleep, progress, presentView] }));
const sandbox = engine === "djs" ? djsSandbox() : new CodemodeSandbox({});
registry.install(createCodemodeExtension({ sandbox }));
const harness = await Harness.open(await openNodeSqliteStorage(join(dir, "session.sqlite")), { models, registry }, ctx);
const root = await harness.root(ctx, { agent: {
  model: { provider: "openai", modelId }, thinkingLevel: "medium", maxTurns: 8,
  instructions: prompt.instructions,
} });
if (mode === "start") {
  const submission = await root.submit({ type: "input", content: prompt.userRequest }, ctx);
  writeFileSync(join(dir, "submission.json"), JSON.stringify({ id: submission.id }));
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    const live = await harness.snapshot(LiveDoc, root.id, ctx);
    if (live?.nestedTools?.some(t => t.name === "approval" && t.status === "sleeping")) {
      const page = await root.entries({}, 100, undefined, ctx);
      writeFileSync(join(dir, "entries-before-crash.json"), JSON.stringify(page.items, null, 2));
      // Preserve exactly what the live model wrote, rather than a hand-authored fixture.
      const calls = page.items.slice().reverse().flatMap(e => e.model ?? []).filter(m => m.role === "assistant").flatMap(m => Array.isArray(m.content) ? m.content : []).filter(c => c.type === "toolCall" && c.name === "codemode");
      writeFileSync(join(dir, "generated-codemode.json"), JSON.stringify(calls, null, 2));
      console.log("READY: live skill-guided workflow parked at approval; pid", process.pid);
      process.kill(process.pid, "SIGKILL");
    }
    await new Promise(r => setTimeout(r, 25));
  }
  throw new Error("Approval park not reached; inspect SQLite task failures");
} else {
  assert.ok(["approved", "rejected"].includes(decision), "Decision must be approved or rejected");
  const { taskId } = JSON.parse(readFileSync(join(dir, "approval.json"), "utf8"));
  assert.equal(await harness.signal(taskId, Approval, "answer", { text: decision }, ctx), "delivered");
  const { id } = JSON.parse(readFileSync(join(dir, "submission.json"), "utf8"));
  const done = await (await harness.submission(id, ctx)).wait(ctx);
  assert.equal(done.status, "done");
  const page = await root.entries({}, 100, undefined, ctx);
  writeFileSync(join(dir, "entries-after-resume.json"), JSON.stringify(page.items, null, 2));
  const toolResults = page.items.filter(e => ToolResultEntry.is(e));
  assert.ok(toolResults.length > 0, "No tool results recorded");
  assert.ok(toolResults.every(e => !e.model?.some(m => m.isError)), "A tool result contains an error; inspect trace");
  const calls = JSON.parse(readFileSync(join(dir, "generated-codemode.json"), "utf8"));
  assert.ok(calls.length > 0, "The model did not use code mode");
  const invocationPath = join(dir, "order-invocations.jsonl");
  const invocations = existsSync(invocationPath) ? readFileSync(invocationPath, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line)) : [];
  assert.equal(invocations.length, decision === "approved" ? 1 : 0, "Unexpected order invocation count");
  const orders = rows().filter(r => r.type === "order");
  assert.equal(orders.length, decision === "approved" ? 1 : 0);
  if (decision === "approved") {
    assert.equal(orders[0].supplier, "Birch");
    assert.equal(orders[0].totalEUR, 1080);
    assert.equal(orders[0].headroomEUR, 20);
  }
  console.log("PASS live skill", { engine, modelId, reasoning: "medium", status: done.status, codeCalls: calls.length, children: rows().filter(r => r.type === "child").length, orders });
  await harness.close(ctx);
  await sandbox.close();
}
