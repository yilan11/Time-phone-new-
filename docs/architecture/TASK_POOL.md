# Architecture governance task pool

A task is complete only after callers migrate, replaced code is removed where safe, and regression checks are added.

## P0 — main adoption first
- [ ] Merge architecture-only PR #54 after latest static/browser CI and review; photo tests do not block it.
- [ ] Enable and verify required static-architecture-check and browser-smoke checks in GitHub main branch protection/ruleset; integration cannot edit admin settings.
- [ ] Verify all-branch push and PR workflows after adoption.

## P0 — evidence and guardrails
- [x] Map runtime, entrypoints, script order, global APIs, initial storage keys and protected boundary.
- [x] Add static validation for primary-shell references and JS syntax.
- [x] Add a CI workflow to run static validation on PRs and relevant pushes.
- [x] Add browser smoke/contract tests for shell, storage contracts and selected standalone pages (coverage is focused, not exhaustive).
- [x] Candidate all-page literal HTML/CSS/inline script checks and regression fixtures passed on `ad220d5` (not yet merged).
- [ ] Complete dependency graph: integrated candidate from PR #9 in this branch; verify CI before marking complete. Dynamic selectors, generated routes and ownership remain open.

## P1 — ownership and dependency direction
- [x] Make desktop layout persistence single-owner and protect unrelated V4 widget records with browser regression coverage.
- [x] Add narrow read-only communications snapshot contract and migrate worldbook/memory/wardrobe consumers; preserve communications storage schema.
- [x] Verify and cover deferred profiles/masks load-order contract.
- [x] Route theme global CSS reads/writes through the theme owner API with browser coverage.
- [ ] Continue per-domain schema/version/migration ownership audit; current inventory remains a first-pass contract map.

## P2 — duplicate representations
- [x] Trace/canonicalize identical root/assets images after reference audit (2026-12-02; enforced by static check).
- [ ] Compare calendar page semantics before deciding to share/delete.
- [ ] Audit standalone pages/templates for copied implementations without erasing standalone contracts; photo-widget extraction from PR #1 was not adopted and must be re-evaluated after PR #48. Saved tests at 28330f4 on test/photo-widget-baseline-2026-12-03; repair failing baseline, then atomically migrate pw/pl/dc HTML to one runtime and remove all three inline scripts in a separate PR based on adopted main.
- [ ] Audit repeated helpers and API/error handling before adding shared abstractions.

## P3 — enforce boundaries
- [ ] Add global/import dependency policy after public contracts are documented; review existing PR #1 before duplicating its guardrails.
- [x] Candidate narrow literal-key ownership/communications order checks passed on `ad220d5` (not yet merged).
- [ ] Add broader storage-owner checks against unauthorized direct writes; candidate literal-key write guard for three established keys added on this branch; verify CI. Alias/computed key and generic backup ownership remain open.
- [x] Add focused backup import/export contracts for validation, secrets, localStorage rollback, calendar photo Blob round-trip, and rollback failure reporting.
- [ ] Add CSS ownership/design-token checks after cascade contracts are understood.
- [ ] Audit MCP proxy dependencies/security and lockfile strategy.

## Deferred — product/architecture decision
- [ ] Whether root app should migrate to ES modules.
- [ ] Whether standalone tools remain separate HTML artifacts or become shell modules.
- [ ] Whether a root package/build system is justified.
- [ ] Whether calendar experiences should converge; differences need product review.


## Current acceptance gate — 2026-12-03
- [x] PR #4 merged; PR #48 fail-closed sweep, PR #49 image cleanup, PR #50 compression and PR #52 communications IndexedDB merged into main.
- [x] Main `b26957f2` architecture checks and browser smoke CI completed successfully (runs `46931540749` and `46931540741`).
- [ ] Reconcile historical open PRs #1, #2, #7, #8, #9 and storage-domain PRs integrated through #48 before parallel work. Do not close or merge automatically.
- [ ] Android/mobile acceptance: current device behavior not independently verified in this checkpoint.
- [ ] Add protected communications hydration/backup regression fixtures for review candidates in STORAGE_SCHEMA_INVENTORY.md before changing runtime; coordinate with draft PR #53.
- [ ] Review each new branch and obtain explicit merge approval. Architecture adoption is explicitly authorized after the agreed gates; no direct main commit.

### Photo-widget rebaseline checkpoint
- [ ] Reuse saved `28330f4` tests on current protected main; correct confirmed UTF-8 direct/iframe decoding failure using explicit charset; add fail-closed write-failure coverage. Baseline `18b784e` passed 135/135; migrated all three pages and deleted old inline scripts on this candidate, added checker rules and negative fixture. Migration `a13c9a0` passed static 47073427794 and browser 47073427677. Added local upload generation/epoch guards and three focused regressions (out-of-order reads, post-reset stale upload, large image compression); fresh CI and independent review before adoption. Do not merge stale #1 implementation. Existing task above remains open until full migration and guardrails.
