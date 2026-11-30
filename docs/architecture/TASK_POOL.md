# Architecture governance task pool

A task is complete only after callers migrate, replaced code is removed where safe, and regression checks are added. Documentation-only audits must identify their evidence and limitations; they do not authorize behavior changes.

## P0 — evidence and guardrails
- [x] Map runtime, entrypoints, script order, global APIs, initial storage keys and protected boundary.
- [x] Add static validation for primary-shell references and JS syntax.
- [x] Add a CI workflow to run static validation on PRs and relevant pushes.
- [x] Add browser smoke/contract tests for shell, storage contracts and selected standalone pages (coverage is focused, not exhaustive).
- [ ] Complete dependency graph: dynamic selectors, inline scripts, CSS URLs/imports and HTML-app routes.
- [ ] Reconcile the dependency graph against all tracked runtime entrypoints and record generated-vs-manual coverage boundaries.

## P1 — ownership and dependency direction
- [x] Make desktop layout persistence single-owner and protect unrelated V4 widget records with browser regression coverage.
- [x] Add narrow read-only communications snapshot contract and migrate worldbook/memory/wardrobe consumers; preserve communications storage schema.
- [x] Verify and cover deferred profiles/masks load-order contract.
- [x] Route theme global CSS reads/writes through the theme owner API with browser coverage.
- [ ] Continue per-domain schema/version/migration ownership audit; current inventory remains a first-pass contract map.
- [ ] Add focused preservation/idempotency tests for high-risk startup migrations before changing their behavior (masks, theater, wallet, profiles, music, tarot).

## P2 — duplicate representations
- [ ] Trace/canonicalize identical root/assets images after reference audit.
- [ ] Compare calendar page semantics before deciding to share/delete.
- [ ] Audit standalone pages/templates for copied implementations without erasing standalone contracts.
- [ ] Audit repeated helpers and API/error handling before adding shared abstractions.

## P3 — enforce boundaries
- [ ] Add global/import dependency policy after public contracts are documented.
- [ ] Add storage-owner checks against unauthorized direct writes.
- [x] Add focused backup import/export contracts for validation, secrets, localStorage rollback, calendar photo Blob round-trip, and rollback failure reporting.
- [ ] Add CSS ownership/design-token checks after cascade contracts are understood.
- [ ] Audit MCP proxy dependencies/security and lockfile strategy.
- [ ] Expand backup contract validation per domain only after each domain's accepted schema and recovery behavior are documented.

## Deferred — product/architecture decision
- [ ] Whether root app should migrate to ES modules.
- [ ] Whether standalone tools remain separate HTML artifacts or become shell modules.
- [ ] Whether a root package/build system is justified.
- [ ] Whether calendar experiences should converge; differences need product review.
- [ ] Whether excluded standalone/widget keys should be added to system backup; requires an explicit product scope decision.

## Current acceptance gate
- [x] PR #4 static architecture workflow passed on head `87bec3254212a9b28ae7e16a43dcfb44620bceb7`.
- [x] PR #4 browser smoke workflow passed on head `87bec3254212a9b28ae7e16a43dcfb44620bceb7`.
- [x] PR #4 preview deployment was `READY` for the same head SHA.
- [x] User completed the agreed Android preview checks for communications, role creation/message persistence, music, wardrobe, theme, and backup import/export. Real publication of feed posts is deferred until that product feature exists.
- [x] PR #4 merged to `main` by squash at `edde87e6161f0ff50c83076c500010619d8025c`.
- [ ] Continue Android acceptance for future features when those features are implemented; do not treat unavailable product flows as current blockers.
