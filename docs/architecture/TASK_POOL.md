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

## ADR-0006 — swipe-back / streaming toggle / server keep-alive (branch `feature/swipe-stream-keepalive-2026-12-03`, draft PR)
- [x] ADR-0006 written; client code, cloud function and tests on the feature branch.
- [ ] CI green on the draft PR (static + unit + Playwright).
- [ ] User device acceptance on Xiaomi: system edge-swipe walks back chat → 通讯 → desktop, then leaves the page.
- [ ] Preview deployment of `cloud-functions/` and live verification: function keeps running after the browser disconnects; Blob store works with the chosen deploy method; gate middleware covers `/api/reply-job`.
- [ ] Decide deploy method for functions (direct-upload zip vs Git-connected project / EdgeOne CLI) — see ADR-0006 unverified points.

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
