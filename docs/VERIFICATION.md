# Extraction verification

On 2026-11-14 the demo was extracted into a fresh directory, without copying node_modules or upstream checkouts.

Passed locally on Node v24.22.1:

- npm ci using the committed lockfile.
- npm run setup downloading both upstream pins and applying recorded compatibility wiring.
- npm test: model/catalog preflight with OPENAI_API_KEY removed from child environments; scripted QuickJS and djs SIGKILL/resume tests; fresh-process standalone continuation restore.
- A second npm run setup confirmed idempotent wiring.
- Rendering copied historical artifacts produced an approved state, three progress events, one comparison and one order; the completed view contains no active approval buttons.
- Generated widget JavaScript syntax check.
- Preserved effect logs contain one order invocation and one simulated order.
- Staged-file inspection excludes runtime databases, dependency directories, credentials and machine-specific paths.

No new live model inference was run during extraction. Historical live evidence remains from 2026-11-12. GitHub Actions runs the no-key recovery smoke tests on push and pull request; remote results are separate from these local results.
