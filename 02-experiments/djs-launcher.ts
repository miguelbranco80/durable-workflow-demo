import { CodemodeSandboxBase } from "@earendil-works/pi-codemode";
import { loadModule } from "../djs/js/src/sandbox.ts";
import { startVm } from "../djs/js/pi/vm.ts";
import { PRELUDE_NEXT } from "../djs/tests/pi/prelude-next.ts";
const wasm = await loadModule(new URL("../node_modules/@earendil-works/djs/wasm/djs-dump.wasm", import.meta.url));
export function djsSandbox() {
  return new CodemodeSandboxBase({}, async (data, events) => {
    let stopped = false;
    const session = await startVm({
      data, wasm, prelude: PRELUDE_NEXT, shape: "next", dumpEveryIdle: true,
      shouldInterrupt: () => stopped,
      post: message => queueMicrotask(() => { if (message.type === "crash" || (message.type === "done" && !message.ok)) console.error("DJS FAILURE", message); if (!stopped) events.message(message); }),
    });
    return {
      post: message => { if (!stopped) session.deliver(message); },
      stop: async () => { stopped = true; session.dispose(); },
    };
  });
}
