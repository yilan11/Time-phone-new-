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
- [x] Reconcile deployment-specific course timetable app/widget: #59 merged at `68f53bb` after canonical record, background compensation, lifecycle and P1 stale-write protection; exact P1 fix passed 157/157 and retargeted candidate passed both checks. Background Blob backup scope remains separately deferred.
- [x] Reconcile widget-fit CSS: #60 merged at `84dd1ec2` after 167/167 browser tests; CSS owner consolidation and retired-overlay guard adopted.
- [ ] Review platform-specific gate adapter and publishing workflow without exposing private deployment configuration; retain exact SHA release artifact verification and rollback safeguards.
- [x] Resolve PR #55 documentation inconsistencies and publish only non-sensitive deployment records; merged at `a6754bab`.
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
- [ ] Calendar core duplicate verified identical at `7bb1dbd`; candidate migrates both callers to `apps/calendar/runtime.js` and deletes two inline copies, preserves distinct features, adds guards and browser cross-entrypoint test. CI/review/adoption pending. Product-level convergence remains deferred.
- [ ] Audit remaining standalone pages/templates for copied implementations without erasing standalone contracts; photo-widget migration is complete via #61, not an open migration.
- [ ] Audit repeated helpers and API/error handling before adding shared abstractions.

## P3 — enforce boundaries
- [ ] Add global/import dependency policy after public contracts are documented; review existing PR #1 before duplicating its guardrails.
- [x] Narrow literal-key ownership/communications order checks adopted via #54.
- [ ] Add broader storage-owner checks against unauthorized direct writes; thirteen established keys covered on main. Phase 2 candidate extends the same literal matcher to executable inline scripts; fresh CI required. Aliases, computed keys, event attributes, dynamic scripts and generic backup writes remain open.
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
- [x] Photo-widget baseline and canonical runtime migration adopted via #61 at `7bb1dbd`; three old inline implementations removed, shared runtime and nine key/variant guardrails adopted; final main 182/182. Retain intentional per-page keys and behavior; do not merge stale #1 implementation.

## Phase 1 final acceptance
- [x] #55/#58/#59/#60/#61 merged; final main `7bb1dbd` static 47138705036 and browser 47138704801 (182/182) passed. No production deployment or physical Android verification.

- [x] Desktop/theme/settings boundary audit: verified factory and preview dependencies; candidate migrates statusbar preview read to settings owner and adds load-order/owner guards. Review follow-up pins existing classic script execution modes (not just tag order) and strengthens statusbar API guard. Adopted #64 at main `5862df8`, final main 187/187. Remaining dynamic dependencies separate.

## Phase 3
- [ ] Theme section owner encapsulation: freeze definitions/APIs, detach data snapshots and persisted save input; preserve public names, JSON fields and owner save/preview behavior. Candidate review/CI pending.
- [ ] Calendar/backup validation parity: characterize date, Unicode length, ID, createdAt and color validation differences; establish owner record contract and compatibility fixtures before any behavior changes.
- [ ] Calendar record candidate: owner predicates shared with backup; exact stored schema/keys retained, legacy owner-valid raw restore accepted, owner-invalid restore rejected preflight. Fresh CI and review required. Adapter cross-store atomicity and photo DB duplication remain separate.
- [ ] Calendar photo store: canonical IndexedDB owner; migrate photo UI/settings, preserve exact raw compensation and fail closed on malformed export. Candidate CI/review pending; no database upgrade or backup scope expansion.
