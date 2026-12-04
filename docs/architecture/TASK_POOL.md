# Architecture governance task pool

A task is complete only after callers migrate, replaced code is removed where safe, and regression checks are added.

## P0 — evidence and guardrails
- [x] Map runtime, entrypoints, script order, global APIs, initial storage keys and protected boundary.
- [x] Add static validation for primary-shell references and JS syntax.
- [x] Add a CI workflow to run static validation on PRs and relevant pushes.
- [x] Add browser smoke/contract tests for shell, storage contracts and selected standalone pages (coverage is focused, not exhaustive).
- [ ] Complete dependency graph: dynamic selectors, inline scripts, CSS URLs/imports and HTML-app routes.

## P1 — ownership and dependency direction
- [x] Make desktop layout persistence single-owner and protect unrelated V4 widget records with browser regression coverage.
- [x] Add narrow read-only communications snapshot contract and migrate worldbook/memory/wardrobe consumers; preserve communications storage schema.
- [x] Verify and cover deferred profiles/masks load-order contract.
- [x] Route theme global CSS reads/writes through the theme owner API with browser coverage.
- [ ] Continue per-domain schema/version/migration ownership audit; current inventory remains a first-pass contract map.

## P2 — duplicate representations
- [x] Trace/canonicalize identical root/assets images after reference audit (2026-12-02; enforced by static check).
- [ ] Compare calendar page semantics before deciding to share/delete.
- [ ] Audit standalone pages/templates for copied implementations without erasing standalone contracts.
- [ ] Audit repeated helpers and API/error handling before adding shared abstractions.

## P3 — enforce boundaries
- [ ] Add global/import dependency policy after public contracts are documented.
- [ ] Add storage-owner checks against unauthorized direct writes.
- [x] Add focused backup import/export contracts for validation, secrets, localStorage rollback, calendar photo Blob round-trip, and rollback failure reporting.
- [ ] Add CSS ownership/design-token checks after cascade contracts are understood.
- [ ] Audit MCP proxy dependencies/security and lockfile strategy.

## Deferred — product/architecture decision
- [ ] Whether root app should migrate to ES modules.
- [ ] Whether standalone tools remain separate HTML artifacts or become shell modules.
- [ ] Whether a root package/build system is justified.
- [ ] Whether calendar experiences should converge; differences need product review.


## Current acceptance gate
- [x] Latest PR #4 static architecture workflow passed at `3721f5f`.
- [x] Latest PR #4 browser smoke workflow passed at `3721f5f`.
- [ ] User Android/mobile acceptance of backup/restore, communications preservation, desktop 4×6 layout and viewport behavior.
- [ ] Final PR review and explicit user approval before merge; PR #4 remains Draft and `main` remains untouched.

- [ ] 聊天回复与输入栏的发布候选待独立审查及测试站验收。
