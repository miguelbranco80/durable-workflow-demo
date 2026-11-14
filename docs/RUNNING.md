# Run the preserved experiments

## Setup

Use Node 24.22.1 or newer, npm, Git, and a Unix-like environment supporting SIGKILL.

```sh
npm ci
npm run setup
npm test
```

Setup downloads these exact commits into ignored directories:

| Component | Revision |
|---|---|
| Pi | eaa719f4c2bff51c5994f9c28c5395cddb4d0632 |
| djs adapter source | 0e58f62c80252fc3f4156ab7a3744746434ed860 |
| djs WASM/helpers | npm 0.1.0, integrity pinned by package-lock.json |

Published Pi 1.5.2 lacked source APIs needed by the proof. Setup preserves npm packages under .published names, links six packages to pinned Pi source, adds source exports to pi-ai, and patches djs's heap-reading helpers to match the published WASM. A plain npm ci resets node_modules; rerun setup afterward. No upstream repositories are changed remotely.

npm test uses scripted model fixtures, intentionally SIGKILLs its own child processes at approval, resumes them and checks results. It runs both QuickJS and djs and separately restores a continuation file. No live inference is performed.

## Live generation

Supply OPENAI_API_KEY through your environment or credential manager; do not put it in a committed file or command argument. The demo's live model is intentionally pinned to gpt-6.1-sol, medium. Access/catalog compatibility is required; it does not silently substitute a model.

```sh
npm run preflight
node --conditions=source live-proof.ts start djs ./out/my-live-run
```

Start intentionally exits via SIGKILL after approval parks inside code mode (typically shell status 137). This is expected only if it printed READY and saved approval.json and entries-before-crash.json. Do not chain start and resume with &&. Inspect failures rather than calling every nonzero exit a successful crash test.

Inspect the recommendation:

```sh
node --conditions=source render-ui-demo.ts ./out/my-live-run
```

The renderer writes ui-widget.html in the run directory and a readable trace/code export under trace/. Read the HTML locally for inspection, or publish its contents through OpenClaw's show_widget. A browser alone cannot deliver the widget's OpenClaw-specific button callback.

After deciding, run exactly one of:

```sh
node --conditions=source live-proof.ts resume djs ./out/my-live-run approved
# OR
node --conditions=source live-proof.ts resume djs ./out/my-live-run rejected
```

The repository version requires an explicit decision; it no longer defaults to approval. Resume is a test driver, not an authenticated approval API. The directory must be the SAME execution. A live model may be called again to summarize after resume, so credentials remain necessary.

Regenerate the view after completion. Approved runs assert one order invocation and one compliant simulated effect; rejected runs assert zero. These checks concern this fixture and crash position, not general exactly-once semantics.

Artifacts are ignored by Git. Preserve any useful new evidence deliberately, after checking for personal data and credentials.

## Optional OpenClaw protected egress

The original live experiment used a protected-store sentinel rather than a plaintext key. Pi's published provider treated non-sk credentials as subscription tokens, so the original environment required:

```sh
python3 apply-provider-compat.py
```

This narrow patch recognizes the documented sentinel prefix; it does not make arbitrary clients compatible with protected egress. Use only the host's approved proxy, trust settings and credential binding. It is unnecessary for normal supported API-key authentication. The repository contains no key or Gateway configuration.

## Standalone continuation proof

```sh
node dump-proof.mjs start
node dump-proof.mjs resume
```

The file out/continuation.js represents the remaining computation. The second process restores it and waits only until the saved deadline. No daemon launches that second process automatically.

## Historical evidence

examples/live-ui-20261112-a contains exact model-generated stages, original UI events, recorded decision/order effects and invocation counts. These are readable evidence, not a resumable database. Raw SQLite state, full conversation exports, authentication files and original machine-specific widget URLs are intentionally excluded.
