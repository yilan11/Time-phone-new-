# Architecture governance task pool

A task is complete only after callers migrate, replaced code is removed where safe, and regression checks are added.

## P0 — main adoption first
- [x] Architecture-only PR #54 merged at `7abac40` after latest static/browser CI and separate-context AI review.
- [x] Main protection enabled; branch summary confirms both required GitHub Actions checks enforced for everyone. Detailed administration endpoint remains inaccessible.
- [x] All-branch push and PR workflows verified on post-adoption PR #56; protected main checks passed on `cc030c4`.

## P1 — source and release reconciliation
- [x] Replace three photo-widget line-art absolute URLs with relative assets; PR #56 merged at `cc030c4`, candidate #57 tested and reported deployed at `5f03b3c`.
- [x] Fast-forward deployment source branch to exact reported production SHA `5f03b3c`; no production upload in this bookkeeping operation.
- [x] Scan both fixed source trees for literal URLs targeting existing hosting domains (66 distinct runtime text blobs; no matches). Dynamic URLs, vendor code, user settings and external consumers are not covered.
- [ ] Reconcile deployment-specific course timetable app/widget: exact deployed baseline candidate staged on the post-release checkpoint, excluding widget-fit and gate code; baseline, shared record and background failure tests passed on `ab40c5c` (144/144); lifecycle/guardrail candidate `108e982` passed PR static/browser CI (47070909354 / 47070909436); time-type regression `7d3fa49` passed static/browser (47080970381 / 47080970361); bounded legacy course editor span regression pending fresh CI; independent review and main retarget remain before adoption. Background Blob backup scope remains separately deferred. See PR #3 checkpoint.
- [ ] Reconcile widget-fit CSS separately: exact deployed overlay baseline `c7ee48a` passed 155/155; migrated responsive declarations into desktop.css/ins.css, deleted overlay and link, added checker regression fixture. Identical baseline tests and fresh CI pending on consolidated candidate; no permanent override layer.
- [ ] Review platform-specific gate adapter and publishing workflow without exposing private deployment configuration; retain exact SHA release artifact verification and rollback safeguards.
- [ ] Resolve PR #55 documentation inconsistencies and publish only non-sensitive deployment records.
- [ ] Audit external consumers and platform configuration before separately authorized public preview decommissioning.

## P0 — evidence and guardrails
- [x] Map runtime, entrypoints, script order, global APIs, initial storage keys and protected boundary.
- [x] Add static validation for primary-shell references and JS syntax.
- [x] Add a CI workflow to run static validation on PRs and relevant pushes.
- [x] Add browser smoke/contract tests for shell, storage contracts and selected standalone pages (coverage is focused, not exhaustive).
- [x] All-page literal HTML/CSS/inline script checks and regression fixtures adopted via #54; dynamic references and full graph remain open.
- [ ] Complete dependency graph: adopted literal checks from #9; dynamic selectors, generated routes and ownership remain open.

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
- [x] Narrow literal-key ownership/communications order checks adopted via #54.
- [ ] Add broader storage-owner checks against unauthorized direct writes; literal-key write guard for three established keys adopted; broader coverage remains open. Alias/computed key and generic backup ownership remain open.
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
