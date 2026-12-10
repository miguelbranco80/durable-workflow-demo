# Working on this repository

Read [README.md](README.md), [ESSAY.md](ESSAY.md), [01-architecture/execution-model.md](01-architecture/execution-model.md), and [01-architecture/case-service-spec.md](01-architecture/case-service-spec.md) before proposing product architecture changes.

- Preserve the distinction between **Pi journal replay** (combined cross-process recovery) and **persisted `djs` continuations** (in-process `dumpEveryIdle` + standalone `dump-proof.mjs`).
- Keep historical live-run evidence in `02-experiments/03-live-procurement/evidence/live-ui-20261112-a/` and historical spike provenance in `archive/` unchanged; mark any new evidence with its provenance.
- Keep simulations local. No real purchases or notifications are authorized by the procurement fixture.
- Do not commit credentials, raw runtime SQLite databases, `out/`/`trace/` artifacts, or private conversation exports.
- Keep the generic workflow skill (`02-experiments/03-live-procurement/skill/SKILL.md`) free of business-specific rules; enforce business contracts in host tools.
- Run `npm ci`, `npm run setup`, and `npm test` for dependency, setup, or runtime changes. Scripted tests require no model key.
- Live inference is separate from scripted tests and incurs cost. Never silently substitute models or fabricate live evidence.
- Treat upstream checkouts in gitignored `pi/` and `djs/` as pinned dependencies; record required compatibility changes in `scripts/setup.mjs` or `patches/`.
- Prefer narrowly scoped changes. This is a preserved experiment, essay, and starting point — not an already chosen production framework.
