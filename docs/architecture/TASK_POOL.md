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
- [x] Calendar core duplicate verified identical at `7bb1dbd`; #63 adopted canonical `apps/calendar/runtime.js`, removed both inline copies and added guards/browser test. Product-level convergence remains deferred.
- [ ] Audit remaining standalone pages/templates for copied implementations without erasing standalone contracts; photo-widget migration is complete via #61, not an open migration.
- [ ] Audit repeated helpers and API/error handling before adding shared abstractions.

## P3 — enforce boundaries
- [ ] Add global/import dependency policy after public contracts are documented; review existing PR #1 before duplicating its guardrails.
- [x] Narrow literal-key ownership/communications order checks adopted via #54.
- [ ] Extend storage-owner enforcement beyond the 17 established literal keys and calendar photo DB literal; #62 covers executable inline scripts, #63/#64/#67 added established owner and load constraints. Aliases, computed keys, event attributes, dynamic scripts and generic backup writes remain open.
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

## Phase 3 — accepted code baseline
- [x] #65 theme section owner encapsulation: frozen definitions/APIs, detached JSON data snapshots and persisted save input; public names, keys and UI unchanged.
- [x] #66 calendar/backup validation parity: characterized date, Unicode, ID, createdAt and color differences; owner predicates shared with backup; owner-valid legacy raw restore accepted, owner-invalid rejected before writes. No schema migration.
- [x] #67 canonical calendar photo IndexedDB owner: both callers migrated, duplicate I/O removed, precise raw compensation, fail-closed malformed export. No DB upgrade or expanded backup scope.
- [x] Final main `af0939ccba5adbf7f65bd7cb6aabaaafd33f9bcc` post-merge static 47265624760 (15/15), browser 47265624662 (201/201), original logs checked. No production or physical device acceptance.

- [x] #68 documentation closure merged at `1c30b1e861c5758e1e448501896b6d301f5b4a3c`; post-merge architecture 47283900585 (15/15), browser 47283900484 (201/201) verified from exact main logs.

## Phase 4 — bounded follow-ups within existing task pool
Use existing P1/P2/P3 items above, not a parallel backlog. Start with a bounded provider/consumer inventory for one domain and validate actual usage before adding or removing interfaces. Preserve protected communications and intentional app differences.
- [ ] Dependency policy: identify actual global provider/consumer and initialization paths; add narrow positive/negative guardrails only for verified edges. Review historical PR #1 before reusing old rules. Add focused negative fixtures for dynamic database names, privileged rollback misuse and calendar validation-call bypass where enforceable; do not confuse name matching with actual data flow. Evaluate reproducible dependency inventory generation/document consistency checks against real drift before adding tooling. First candidate: calendar literal API/entrypoint and established call-shape guards, revised after #69 HOLD to distinguish code tokens, known receivers and actual arguments; #69 independent incremental PASS and merged at `8f036e3` (24/24 and 201/201 pre-merge, identical tree; post-merge architecture 47337016947 and browser 47337016861 passed (201/201)). Follow up block-adjacent regex false positives and ASI alias false negatives with narrow fixtures; dynamic database name/dataflow analysis remains open.
- [ ] Theme contract review follow-up: clarify JSON-only input expectations, test toJSON/accessor effects on unknown fields and setItem quota failure; distinguish freezing objects from replacing window properties. Preserve current data/merge precedence. Candidate: bounded section save descriptor snapshot and regression tests. Independent #70 HOLD (review 6189527364): migrate the actual file import staging caller to null-prototype own-key copying and add real JSON export/import round-trip regression. Preset transactions, broader file import/rollback audit, backup validation parity, global replacement and concurrency remain separate. Track non-blocking descriptor/realm coverage in this item. Fresh CI and independent incremental review pending. Desktop theme backup parity candidate (five mismatches) old-base CI 25/25 and 211/211; updated to #70 correction for integration CI. Six section/preset parity mismatches remain separate. Preset transaction candidate old-main CI 24/24 and 204/204; reconcile independently after main acceptance. #70 accepted at main 1dcf6b098573906ad87d7f1e005e03f87fe26b25 after review 6189713721; follow-up multi-group quota/failed compensation, PNG/DOCX regression and descriptor coverage remain non-blocking. Desktop parity integration CI 25/25 and 212/212 passed before main reconciliation. Preset transaction candidate reconciled to #71 head 85383f12d2cf8bfa47baef643def7cff2ba8eef4; old independent branch CI 24/24 and 204/204, fresh integrated CI pending. Scope: detached edit draft + success-only list refresh; invalid draft validation separate. #71 accepted at main 59ff1bd24b7d92f6c5142d2f63d905cbaa762374 after review 6189908130; follow-up missing method fixture, shape type edge, no-secrets raw backup roundtrip and dead-code guard remain non-blocking. Preset integrated CI 25/25 and 215/215 passed; fresh PR CI/review required. Next candidate resolves six observed parts/sets backup mismatches with the existing owner predicates; no changes to invalid preset drafts or owner acceptance. Fresh CI/review required. #72 accepted by independent PASS comment 7413622529 and merged at fe527308a5b78723209917c308087264f4231d93; parity candidate CI 26/26 and 221/221, fresh PR CI/review required. Keep separate: empty comm bgImage draft, empty selection coercion, exact raw desktop-theme rollback on failed multi-group import (7413496108). #73 independently accepted PASS review 6191056167 and merged at `2aae960a9547bcc4047391c1e5fa27a03d996da0`; main static 26/26, browser post-merge pending at checkpoint. Current narrow follow-up fixes blank comm bgImage preset draft and empty selection coerced to index 0; exact raw desktop-theme compensation remains separate. #74 merged at `e8e9bb5`. Follow-up on that base covers owner-managed compensation in theme-file import, including absence, partial records, failed writes and retry.
- [ ] Calendar record review follow-up: assess local-date validation in historical time-zone skip days (e.g. Pacific/Apia), add cross-zone fixtures before any contract change. Keep invalid legacy backup files intact; do not silently rewrite.
- [ ] Backup/photo safety review follow-up: audit concurrent restore/normal writes, track attempted writes, consider narrowly scoped coordination; test actual transaction abort, blocked open and failed compensation. Clarify damaged-record rescue guidance without claiming incomplete backups succeed. No crash-safe cross-store atomicity claim. Characterize zero-byte/undecodable photo Blobs (MIME/size alone is not decodability) with compatibility fixtures before tightening acceptance. Audit generic backup writes, runtime caches and the calendar rain adapter/localStorage dual-write failure behavior by domain.
- [ ] Audit remaining duplicated validation, persistence, helpers and error handling by domain; migrate all real callers and delete replaced code before closure.
- [ ] CSS: trace actual cascade and selectors before consolidation; maintain mobile appearance and existing intentional scopes.
- [ ] Historical PR audit: compare actual content with current main; retain evidence, do not mass close or resurrect superseded implementations. Audit MCP proxy dependencies/lockfile and GitHub Actions Node.js 20 deprecation separately.
