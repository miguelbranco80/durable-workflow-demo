import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join, basename } from "node:path";

const dir = resolve(process.argv[2] ?? "");
if (!existsSync(join(dir, "approval.json"))) throw new Error("Expected a real parked workflow");
const read = (name: string) => JSON.parse(readFileSync(join(dir, name), "utf8"));
const lines = (name: string) => existsSync(join(dir, name)) ? readFileSync(join(dir, name), "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line)) : [];
const ui = lines("ui.jsonl");
const effects = lines("effects.jsonl");
const approval = read("approval.json");
const prompt = read("prompt.json");
// Pi entry pages are newest-first; show stages in execution order.
const calls = read("entries-before-crash.json").slice().reverse().flatMap(e => e.model ?? []).filter(m => m.role === "assistant").flatMap(m => Array.isArray(m.content) ? m.content : []).filter(c => c.type === "toolCall" && c.name === "codemode");
writeFileSync(join(dir, "generated-codemode.json"), JSON.stringify(calls, null, 2));
const decision = effects.find(e => e.type === "decision" && e.taskId === approval.taskId);
const orders = effects.filter(e => e.type === "order");
const waiting = !decision;
const esc = (value: unknown) => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c]!));
const views = ui.filter(e => e.type === "comparison");
const progress = ui.filter(e => e.type === "progress");
const commands = Object.fromEntries(["approved", "rejected"].map(status => [status,
  (status === "approved" ? "Approve" : "Reject") + " the LOCAL SIMULATED procurement proposal in " + dir +
  " (approval task " + approval.taskId + ", supplier " + approval.supplier + ", EUR " + approval.totalEUR +
  "). Resume this SAME Pi execution with decision " + status +
  " using 02-experiments/03-live-procurement/live-proof.ts resume djs and the existing directory. This is not a real purchase. Check and refresh the evidence and UI afterward."]));
const html = `<style>
#pi-demo{font-family:var(--font-body,system-ui);color:var(--text);line-height:1.5}
#pi-demo .eyebrow{font:11px var(--font-mono,monospace);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
#pi-demo h2{font-size:25px;margin:8px 0} #pi-demo p{margin:8px 0}
#pi-demo .top{display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center}
#pi-demo .state{border:1px solid var(--border);border-radius:30px;padding:6px 12px;font-size:12px}
#pi-demo .milestones{border-left:2px solid var(--border);padding-left:20px;margin:24px 0}
#pi-demo .milestone{padding:0 0 17px;position:relative}
#pi-demo .milestone:before{content:"";position:absolute;left:-26px;top:7px;width:10px;height:10px;background:var(--accent);border-radius:50%}
#pi-demo .milestone strong{font-size:13px} #pi-demo .milestone p{color:var(--muted);font-size:13px;margin:2px 0}
#pi-demo .comparison{overflow-x:auto;margin:20px 0}
#pi-demo table{width:100%;border-collapse:collapse;font-size:13px}
#pi-demo th,#pi-demo td{text-align:left;padding:12px;border-bottom:1px solid var(--border)}
#pi-demo th{color:var(--muted);font-weight:500}
#pi-demo .decision{padding:20px;border:1px solid var(--border);border-radius:12px;background:var(--card)}
#pi-demo .price{font-size:28px;font-weight:650}
#pi-demo .actions{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}
#pi-demo button{padding:10px 18px;cursor:pointer;border:1px solid var(--border);border-radius:7px;background:var(--card);color:var(--text)}
#pi-demo button.primary{background:var(--accent);color:var(--accent-fg)}
#pi-demo .footnote{font-size:12px;color:var(--muted)}
#pi-demo pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.6 var(--font-mono,monospace)}
</style>
<section id="pi-demo">
<div class="top"><span class="eyebrow">Pi Durable · djs · live model</span><span class="state">${waiting ? "Waiting for your decision" : esc(decision.status)}</span></div>
<h2>Ten certified units. One decision.</h2>
<p class="footnote">Unchanged user request · GPT-6.1 Sol / medium · local simulation</p>
<div class="milestones">${progress.map(p => `<div class="milestone"><strong>${esc(p.stage)}</strong><p>${esc(p.message)}</p></div>`).join("")}</div>
${views.map(v => `<h3>${esc(v.title)}</h3><p>${esc(v.summary)}</p><div class="comparison"><table><thead><tr>${v.columns.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${v.rows.map(row => `<tr>${row.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`).join("")}
<div class="decision"><div class="eyebrow">${waiting ? "Recommendation · awaiting approval" : "Recorded decision"}</div><div class="top"><h3>${esc(approval.supplier)}</h3><span class="price">€${esc(approval.totalEUR.toLocaleString("en"))}</span></div><p>${esc(approval.reason)}</p>
${waiting ? '<div class="actions"><button class="primary" data-decision="approved">Approve simulated order</button><button data-decision="rejected">Reject</button></div><p id="decision-feedback" role="status" class="footnote">Buttons send your decision to this OpenClaw agent, which resumes the saved workflow. No automatic backend bridge.</p>' : `<p><strong>${decision.status === "approved" ? "Approved by you" : "Rejected by you"} · ${orders.length} simulated orders recorded.</strong></p><p class="footnote">The decision was delivered to the saved Pi execution. No real purchase was made.</p>`}
</div>
<p class="footnote">${waiting ? "The process was killed at approval; SQLite retains the waiting workflow. No order has been placed." : "The process was killed at approval, then restarted from the same SQLite database with your decision. The milestones and comparison above are the original model-authored history."} UI publication was persisted before the wait; this OpenClaw agent is the rendering relay.</p>
<details><summary>Inspect the actual generated code</summary>${calls.map((call, i) => `<h4>Code-mode stage ${i+1}</h4><pre>${esc(call.arguments.code)}</pre>`).join("")}</details>
</section>
<script>
const requests = ${JSON.stringify(commands).replace(/</g, "\\u003c")};
document.querySelectorAll("#pi-demo button[data-decision]").forEach(button => button.addEventListener("click", async () => {
  const feedback = document.querySelector("#decision-feedback");
  try {
    if (!window.openclaw?.prompt?.send) throw new Error("Open this view in OpenClaw to send a decision");
    document.querySelectorAll("#pi-demo button").forEach(b => b.disabled = true);
    await openclaw.prompt.send(requests[button.dataset.decision]);
    feedback.textContent = "Decision sent to the agent. It is not yet recorded in Pi; wait for its confirmation.";
  } catch (error) {
    feedback.textContent = error.message;
    document.querySelectorAll("#pi-demo button").forEach(b => b.disabled = false);
  }
}));
</script>`;
writeFileSync(join(dir, "ui-widget.html"), html);
const traceDir = resolve("trace", basename(dir));
mkdirSync(traceDir, { recursive: true });
calls.forEach((call, i) => writeFileSync(join(traceDir, "stage-" + (i+1) + ".js"), call.arguments.code));
writeFileSync(join(traceDir, "ui-events.json"), JSON.stringify(ui, null, 2));
writeFileSync(join(traceDir, "TRACE.md"), `# Live progress/UI skill test

Model: ${prompt.modelId}, ${prompt.reasoning}. Engine: djs.

User request (unchanged):

> ${prompt.userRequest}

## Observed state

- ${progress.length} model-authored progress tool calls and ${views.length} model-authored comparison view(s) persisted.
- Approval task: ${approval.taskId}.
- Proposal: ${approval.supplier}, EUR ${approval.totalEUR}.
- Current decision: ${decision?.status ?? "pending — no decision delivered"}.
- Simulated order effects: ${orders.length}.
- Start process self-terminated with SIGKILL after approval parked inside code mode.
- This run ${waiting ? "has NOT yet been resumed; waiting for a real user decision" : "was resumed; inspect entries-after-resume.json for outcome"}.
- Exact generated code: ${calls.map((_, i) => "[stage-" + (i+1) + ".js](stage-" + (i+1) + ".js)").join(", ")}.
- [Model-authored UI/progress events](ui-events.json).

## UI and recovery boundary

Pi tools persist structured progress/table data before the approval wait. render-ui-demo.ts converts that data into OpenClaw widget markup. The OpenClaw agent relays it using show_widget. Buttons send an explicit user message; a subsequent agent turn must deliver the decision to the same Pi task and refresh the view. There is no autonomous background callback bridge, no arbitrary model-generated HTML, and no verified viewer rendering merely from publishing an event.

Cross-process recovery is Pi journal replay, not persisted djs continuation dumps. This is a local simulated procurement fixture; file-backed UI/effects are not a production transactional outbox.

Artifacts: ${dir}
`);
console.log(JSON.stringify({ dir, traceDir, progress: progress.length, views: views.length, decision: decision?.status ?? "waiting", orders: orders.length }));
