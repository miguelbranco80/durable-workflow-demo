import { Sandbox } from "@earendil-works/djs/dump";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const source = `
const retained = ["one", "two"].map(x => x.toUpperCase());
await tools.sleep(60);
return retained;
`;
const sleep = {
  async call(ms) { this.state={due:Date.now()+ms}; await wait(this.state.due, this.signal); return "slept"; },
  async resume(state, call) { await wait(state.due,call.signal); return "slept"; }
};
function wait(due,signal) { return new Promise(resolve=>{const timer=setTimeout(resolve, Math.max(0,due-Date.now())); signal.addEventListener("abort",()=>clearTimeout(timer));});}
const options = {frozenBuiltins:true,asyncFunctions:{"tools.sleep":sleep},sources:name=>name==="proof.js"?source:undefined};
if(process.argv[2]==="start") {
  mkdirSync("out", {recursive:true});
  const sb=await Sandbox.create(options);
  const task=sb.start(source, {}, {filename:"proof.js"});
  const dump=await task.suspend();
  writeFileSync("out/continuation.js",dump);
  sb.dispose();
  console.log("SUSPENDED", process.pid, dump.length, "bytes");
} else {
  const task=await Sandbox.resume(readFileSync("out/continuation.js","utf8"),options);
  const result=await task.result;
  assert.deepEqual(result,["ONE","TWO"]);
  task.sandbox.dispose();
  console.log("PASS persisted continuation",process.pid,result);
}
