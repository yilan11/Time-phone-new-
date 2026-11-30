# Architecture governance progress

## Checkpoint — 2026-11-29

- Repository: `yilan11/Time-phone-new-` (trailing hyphen is significant).
- Base: `fix/first-round-bugfix-2026-11-29` at `b70838662e7d27bf67f68801b08d2e45e351a634`.
- Governance branch: `architecture/governance-baseline-2026-11-29`.
- `main` untouched; communications behavior protected and unchanged.

### Completed

1. Enumerated tracked files and runtime entrypoints.
2. Confirmed no root package/build/test/lint configuration.
3. `node --check` passed for all non-vendor root/nested JS files.
4. Recorded script order, global APIs, cross-module references, storage namespaces, duplicate binary groups and protected scope.
5. Added architecture map, ADRs, task pool, static checker and CI workflow.
6. Extended the storage map to include calendar, theater, tarot and widget preview namespaces.
7. Added README development entrypoint and initial Agent collaboration constraints.

### Findings

- `desktop.js` and `widgets-ins.js` both write desktop layout state.
- Theme persistence spans `theme.js` and `theme-parts.js`.
- `worldbook.js` reads contacts through `window.comm`.
- Global APIs and script order are implicit.
- Identical images exist at multiple paths; calendar variants may differ.
- Browser regression automation is not configured.

### Validation status

The recorded baseline validation passed: `node scripts/check-architecture.mjs` checked 25 main-entry script references, 9 stylesheets, 27 JavaScript files and 1 inline shell script; `git diff --check` passed. Browser/e2e was not run. The static checker is not a substitute for browser behavior tests. No app runtime, persisted schema, or communications code changed in this checkpoint.

## Checkpoint — 2026-11-30: AI agent discoverability

- New branch: `architecture/agent-onboarding-2026-11-30`, based on governance commit `52387862d5fa48feaf748b25ca24a5d9cec26c7a`.
- Added root `AGENTS.md` as the repository-wide instruction entrypoint.
- Added `.github/copilot-instructions.md` for GitHub Copilot.
- Added `docs/architecture/AGENT_GUIDE.md` as the detailed architecture and contribution contract.
- Updated this README to link the agent entrypoints and architecture documents.
- Documentation-only change: no application runtime, communication behavior, persisted data, or production deployment changed.
- Validation limitation: files were committed through the GitHub API because a local checkout/worktree and browser runtime are not available in this execution environment. The new documentation has not yet received a local diff check or browser test. Existing architecture CI must be observed on this branch/PR before treating CI validation as complete.


## Checkpoint — 2026-11-30: initial browser verification harness

- Added Playwright Chromium smoke tests for the primary phone shell and standalone pages: calendar, calendar-snow, theater, tarot and notes demo.
- Added isolated-browser storage contract tests for notes autosave/reload, preservation of malformed existing data, and retired desktop-widget cleanup without losing an unrelated v4 widget record.
- Added `.github/workflows/browser-smoke.yml`; the test runner is installed ephemerally at a pinned version in CI. No root app build system or runtime dependency was introduced.
- Updated README and Agent guide with test commands and coverage boundaries.
- Scope is tests, CI and documentation only. No application runtime, communications code, user data schema or production deployment changed.
- Validation: GitHub Actions PR run #46285893848 passed all 9 Playwright tests in 4.7 seconds; architecture check run #46285893869 also passed. The first runs exposed and corrected three issues: Playwright 1.58.2 requires a supported runner (pinned to Ubuntu 24.04), the static server needed an explicit repository-root working directory, and the shell test needed to assert the rendered desktop grid rather than the source `.app-grid` after `desktop.js` relocates its nodes. The desktop storage fixture now seeds localStorage on the application origin and reloads before asserting cleanup. Local execution remains unavailable here; CI is the observed browser evidence.

### Next bounded tasks

1. Inspect the browser-smoke workflow result and repair any harness failures.
2. Complete CSS/dynamic selector/HTML route dependency inventory.
3. Add isolated fixtures and browser tests for desktop layout v4 plus legacy `letter` widget cleanup.
4. Only after those tests pass, consider consolidating desktop-layout storage ownership.


## Checkpoint — 2026-11-30: first-pass dependency inventory

- Added `docs/architecture/DEPENDENCY_INVENTORY.md` covering main-shell stylesheet order, standalone HTML/iframe routes, first-pass CSS selector-block counts, local CSS assets, and high-impact selector contracts.
- Recorded dynamic selector patterns found in `settings.js`, `desktop-widgets.js` and `theme-preview.js`.
- Recorded the desktop/Ins CSS overlap and the startup storage cleanup in `widgets-ins.js` as a concrete ownership defect to migrate later.
- Linked the inventory from README and Agent guide.
- Scope is documentation only; no runtime selectors, stylesheets, persistence or communications behavior changed.
- This is explicitly a first-pass inventory. Full dynamic concatenation, template and inline-script selector tracing remains open in P0.

### Next bounded tasks

1. Complete dynamic selector and HTML route tracing so reference checks do not miss generated selectors or inline templates.
2. Define a read-only contact interface for `worldbook.js` without modifying the protected communications domain.
3. Verify the `profiles.js`/`masks.js` load-order contract.
4. Trace duplicate assets and repeated implementations before deletion.


## Checkpoint — 2026-11-30: desktop layout storage ownership migration

- Established `desktop.js` as the sole runtime owner of `snowfall-desktop-layout-v4`.
- Moved retired `letter` widget normalization into the desktop layout read/validation path. The owner removes the retired widget and its matching stale item before validating the remaining v4 records; it persists only after a successful parse and validation.
- Removed the startup localStorage read/write block from `widgets-ins.js`; that module now owns only `snowfall-inswidgets-v1` and widget factory behavior.
- Added a static architecture guard requiring the v4 key to appear in exactly one runtime JavaScript owner: `desktop.js`.
- Updated ADR-0003, architecture map and dependency inventory.
- Browser contracts cover v4 retired-widget cleanup while preserving an unrelated widget, plus v3-to-v4 placement migration.
- Validation passed on the migration commit: GitHub Actions architecture check #46286564049 succeeded; Playwright browser run #46286563999 passed all 10 tests in 4.7 seconds. The static guard confirms `desktop.js` is the only runtime JavaScript owner of the v4 key. The P1 desktop-layout ownership task is closed.


## Checkpoint — 2026-11-30: theme storage ownership migration

- Established `theme.js` as the sole runtime owner of `little-phone-beauty-v1`.
- Added `window.snowfallTheme.getGlobalCSS()` and `setGlobalCSS(css)`; the setter validates CSS through the existing desktop rule parser, preserves all other theme fields, and persists through the owner's existing save path.
- Routed `theme-parts.js` bundle export and JSON import through the owner API. Removed its direct read/write of the theme serialization.
- Extended the static architecture checker to enforce that `theme.js` is the only runtime JavaScript owner of the theme key.
- Added browser tests for valid updates, invalid CSS rejection without overwriting storage, and theme-parts JSON import/export round-trip.
- Updated ADR-0003, architecture map, dependency inventory and task pool.
- Validation passed: architecture check run #46287002105 succeeded; Playwright browser run #46287006207 passed all 12 tests in 13.6 seconds. Theme ownership P1 task is closed.


## Checkpoint — 2026-11-30: read-only communications consumer boundary

- Confirmed `comm-read-contract.js` is loaded after `app.js` and before `worldbook.js`.
- The bridge exposes frozen contact and profile snapshots only; it does not expose mutable records or write operations.
- Migrated `worldbook.js` from direct `window.comm.contacts` access to `window.snowfallCommRead.contacts()`. The protected `app.js` file and communications behavior were not modified.
- Added architecture checks for the read-only bridge usage and required script order.
- Added a Playwright contract test for snapshot immutability and separation from source records.
- Validation: architecture PR check #46288387926 passed; browser PR check #46288387913 passed 13/13 tests.

## Checkpoint — 2026-11-30: profiles/masks load-order contract

- Traced the deferred script order: `profiles.js` loads before `masks.js`, but profile detail invokes `window.snowRefEditor` only after user interaction, after all deferred scripts have executed.
- Added a browser contract that loads a profile fixture, verifies both public APIs and the mask-owned reference editor, and opens profile detail.
- Validation: architecture check #46288521661 passed; browser run #46288521688 passed 14/14 tests.
- No runtime change was needed; this was a verified deferred-initialization dependency rather than an actual load-order defect.


## Checkpoint — 2026-11-30: duplicate image asset cleanup

- Compared tracked image blobs by Git blob SHA and searched code references for each duplicate filename before deletion.
- Removed ten byte-identical orphan files: root copies of `accent-marks.png`, `cat-crouch.png`, `cat-front.png`, `cat-leap.png`, `cat-pat-reference.png`, `paw-print.png`, `soft-dot.png`, `sparkle.png`, `star-outline.png`; and unused `snowfall-assets/blue-panel-avatar.png`.
- Preserved the canonical referenced assets under `snowfall-assets/`, including `widget-panel-avatar.png` used by `desktop-widgets.js`.
- Rechecked the tracked image tree: no remaining byte-identical image blobs were found.
- No HTML/CSS/JS references were changed. Static HTML/CSS resource checks and browser smoke tests are being rerun against the deletions before this task is treated as validated.

- Final validation for this cleanup: architecture PR run #46289087739 passed; browser PR run #46289087725 passed all 14 tests. No broken local HTML/CSS resources or browser smoke regressions were observed.


## Checkpoint — 2026-11-30: calendar variant semantic audit

- Compared both full standalone documents, including IDs, CSS footprint, inline script blocks, public storage namespaces and named functions.
- Confirmed both pages share the schedule event/month/reminder core and the same three schedule namespaces.
- Confirmed `calendar.html` additionally owns photo-background UI (`bgFile`, `bgPick`, `bgReset`, `bgStatus`), photo styles/logic and `snowfall-calendar-photo-v1`; `calendar-snow.html` does not.
- Decision ADR-0004: retain both entrypoints; do not blindly merge or delete. Shared-core extraction is deferred pending product direction and a testable presentation contract.
- Added a browser contract asserting the common calendar core and the distinct photo-background capability. CI validation is pending.
- Final validation: architecture PR run #46289413089 passed; browser PR run #46289413077 passed all 15 tests (15.6 seconds).


## Checkpoint — 2026-11-30: standalone widget duplication audit

- Compared the inline JavaScript in `widgets/pw.html`, `widgets/pl.html` and `widgets/dc.html`; all three had identical 2,142-byte behavior apart from the root fallback selector.
- Added `widgets/photo-widget-runtime.js` and replaced the three inline copies with a local shared script reference. Unique HTML, CSS, artwork, widget geometry and storage keys were preserved.
- Added browser contracts for all three pages covering image persistence and editable text persistence where present.
- Audited `lc`, `wk`, `nt`, `nw`, the iframe preview shell and the generic HTML app template. They have distinct responsibilities; tiny local persistence helpers were not abstracted.
- Validation: architecture check #46290173694 passed; browser run #46290173665 passed all 18 tests (16.5 seconds).


## Checkpoint — 2026-11-30: read-only bridge expanded to memory and wardrobe

- Extended `comm-read-contract.js` with `messages(contactId)`, returning immutable snapshots of only `text`, `mine` and `time` fields.
- Migrated read-only consumers `memory.js` and `wardrobe.js` from direct `window.comm` reads to the bridge. `worldbook.js` remains on contact snapshots.
- Explicit write integrations in `profiles.js` and `masks.js` remain unchanged; `app.js` remains untouched.
- Expanded the architecture checker to reject direct `comm.contacts` / `comm.profile` reads in the three read-only consumer modules.
- Added browser tests for immutable message snapshots, memory's role list and wardrobe AI context.
- Validation: architecture PR check #46291332012 passed; browser PR run #46291332067 passed all 20 tests (16.6 seconds).


## Checkpoint — 2026-11-30: repository-wide dependency and ownership map expansion

- Re-verified the actual repository and governance PR before continuing. Branch `architecture/agent-onboarding-2026-11-30` was at `75af71aa2ee4880fe280e662acf0b126e5c40b9f`; PR #1 remains open/unmerged and targets `architecture/governance-baseline-2026-11-29`. `main` remains `1d88947a235a2ab5ea2275f48cde792aefae3322`.
- Enumerated the complete Git tree: 120 entries; GitHub reported `truncated=false`.
- Rechecked the live `index.html` script/style/iframe references and key shell-module storage access sites. Corrected the script inventory count to 26 deferred scripts.
- Expanded `DEPENDENCY_INVENTORY.md` with a responsibility-level module dependency graph, exact deferred script sequence, persisted-state ownership matrix, high-impact public global inventory, explicit unresolved ownership seams, and audit confidence/closure gates.
- Identified two concrete P0 data-boundary seams: `little-phone-api-v1` is read/written by both `app.js` and `settings.js`; `settings.js` performs generic cross-domain backup restore writes. These are audit findings, not permission to refactor yet.
- Refreshed `AGENT_GUIDE.md` and `AGENTS.md` so completed migrations are no longer described as open defects and the next priorities match current evidence.
- No runtime code, communications behavior, storage schema, API payload or production deployment changed in this checkpoint.
- Current HEAD validation before these documentation commits: both architecture and browser CI check runs succeeded on `75af71aa2ee4880fe280e662acf0b126e5c40b9f`; the browser suite reported 20 passing tests. The documentation commits themselves still require fresh CI.
- Environment limitation: no local checkout/worktree or local browser runtime is available in this session. GitHub API commits and remote GitHub Actions are the observed editing/validation path; no local `git diff --check` or Playwright execution is claimed.

### Next closed-loop tasks

1. Generate exhaustive storage read/write and schema/version inventories, including inline scripts in standalone HTML and every widget document.
2. Add isolated browser contracts for API configuration save/restore and backup export/import, including secret retention, malformed payloads, partial failure and no-data-loss behavior.
3. Design the canonical API configuration owner only after tests capture current behavior; keep `app.js` protected unless a narrow, reviewed compatibility-preserving owner API can be proven.
4. Generate a global provider/consumer inventory and enforce a declared cross-module API allowlist.
5. Generate HTML/CSS/JS local-reference and dynamic selector/template inventories before CSS ownership refactors.


## Checkpoint — 2026-11-30: backup contract baseline

- Added `tests/browser/backup-contract.spec.js` with isolated browser tests for:
  - default backup export redacts API keys, MCP tokens and token-bearing URL parameters while retaining ordinary domain data;
  - importing a backup that excludes keys preserves matching secrets already stored on the device, and ignores keys outside the app allowlist;
  - an invalid top-level backup is rejected without overwriting existing domain data.
- This establishes baseline behavior before changing the cross-domain restore implementation. It does not yet prove per-domain schema validity, atomic rollback after partial write failure, or compatibility with every historical backup version.
- GitHub Actions browser-smoke run #46292117469 passed all 23 tests (27.6 seconds); static architecture check #46292117376 passed. These results correspond to the test commit before this progress-only update.
- No application runtime, communications behavior, storage key, persisted schema or backup format changed.


## Checkpoint — 2026-11-30: standalone persistence second pass

- Inspected persistence access in both calendar variants, theater, tarot, notes demo and widget HTML documents.
- Expanded the ownership inventory with per-widget keys (`pw*`, `pl*`, `dc*`, `ntText`, `wkTitle` / week-scoped `wkDone-*`, `nwText`, `nwColor`) and theater's `theater_theme`.
- Corrected `snowfall-calendar-photo-v1`: it is an IndexedDB database with object store `images` and record key `background`, not a localStorage key.
- Recorded optional `window.rain.storage` adapter/fallback behavior in calendar and tarot, theater's page-local adapter, and the calendar reminder path's explicit adapter-plus-localStorage write attempts.
- These adapter and dual-write paths are now explicit audit seams; no storage behavior was changed. The calendar adapter's intended host synchronization semantics need tests before any canonicalization.


## Evidence correction — API configuration ownership

A targeted search of all `little-phone-api-v1` access sites refined the earlier classification: `app.js` is the normal runtime owner (load/save/clear and `window.snowApi()`). `settings.js` reads the status summary and performs generic backup restore writes before reloading; it is not a competing normal save owner. The governance task is therefore to harden cross-domain backup restore and preserve the owner contract, not to invent a second API-config owner. Architecture and Agent guidance were corrected to reflect this.


## Checkpoint — 2026-11-30: main API configuration behavior baseline

- Added `tests/browser/api-config-contract.spec.js` to capture the existing `app.js` owner behavior without making runtime changes.
- Tests cover: unchecked "remember key" stores an empty key and requires re-entry after reload; checked "remember key" persists the configured key across reload; disabling the text API removes the serialized config and clears the visible key.
- Synthetic credentials only; no network request or real API key is used.
- GitHub Actions browser run #46292784749 passed all 26 tests (47.0 seconds), including the three new API configuration contracts; architecture checks on that test commit passed.
- This confirms the normal API configuration owner is `app.js`. Remaining work is to test and harden `settings.js` generic backup restore as a cross-domain operation, not to create a competing API config owner.


## Checkpoint — 2026-11-30: partial backup restore rollback

- Added a fault-injection browser contract that fails the second localStorage write during a multi-key import and asserts the first key is restored to its pre-import value.
- The new contract failed against the original implementation: the first key remained overwritten after the second write threw. GitHub Actions run #46293091311 reproduced the mixed-state defect (26 passed, 1 failed).
- Updated `settings.js` backup import to prepare values and snapshot all destination values before writing. Writes are tracked; on failure, completed writes are rolled back in reverse order. If rollback itself fails, the UI reports the exact keys that could not be restored rather than claiming success.
- The same fault-injection test passed after the fix. GitHub Actions browser run #46293332887 passed all 27 tests (49.3 seconds); architecture check run #46293327008 passed on the same runtime-fix commit.
- Backup format, key allowlist, secret redaction/preservation behavior and successful-import reload behavior remain unchanged. No communications runtime was modified.
- Scope is compensating rollback for ordinary partial write failures. This is not a database transaction: if the browser also rejects rollback writes, the UI warns with affected keys. Additional recovery testing and per-domain schema validation remain open.


## Checkpoint — 2026-11-30: backup rollback failure reporting contract

- Added a second fault-injection case where the import write fails and the compensating rollback write also fails.
- The browser contract verifies that the UI explicitly reports the exact key whose rollback failed and does not claim the previous data was restored.
- GitHub Actions browser run #46293599927 passed all 28 tests (54.6 seconds), including both partial-write rollback and rollback-failure reporting. Architecture check run #46293595374 passed on the same test commit.
- The implementation now has verified behavior for successful import, keyless secret preservation, invalid top-level rejection, partial failure with successful rollback, and explicit warning when rollback itself fails.


## Checkpoint — 2026-11-30: repository storage schema and migration inventory

- Added `docs/architecture/STORAGE_SCHEMA_INVENTORY.md` as the first repository-wide persisted-data contract map. It covers main-shell keys, standalone HTML apps, widget-specific keys, localStorage and IndexedDB representations, owner modules, validation/normalization, current migrations, backup inclusion/exclusion and explicit risk/decision boundaries.
- Identified 40+ persisted key namespaces plus one IndexedDB database, including dynamic weekly keys and page-local `window.rain.storage` adapters. Recorded that `calendar.html` and `calendar-snow.html` share event/preference/reminder keys, while only the former owns the photo-background IndexedDB store.
- Corrected the backup coverage matrix against the actual Settings allow-pattern: `snowfall-theater-char-v1` is included; `rain_theater_studio_v1`, `theater_theme`, standalone widget keys and IndexedDB photo data are not.
- Documented existing high-risk migration behavior without changing it: the protected `app.js` KK-only communications migration, theater startup content cleanup, profile commId backfill, wallet unknown-version fallback, calendar normalization and desktop V3→V4 migration.
- Added `tests/browser/storage-domain-contract.spec.js`: main-shell fixture preservation across character data, worldbook, wardrobe, memory, theme, wallet, music, MCP, settings, Gomoku and CSS preset domains; profile commId backfill idempotency; malformed profile and unsupported wallet version preservation; both calendar variants; IndexedDB Blob retention; Tarot keys; theater interrupted-run recovery/user-file preservation; nt/nw/wk widget key persistence, and the calendar reminder adapter/localStorage dual-write contract.
- GitHub Actions browser run #46296440331 passed all 41 tests (59.3 seconds), including the calendar reminder adapter + localStorage dual-write contract. Architecture check run #46296440416 passed on the same test commit.
- No business data was migrated, no storage key was renamed, no backup format or allowlist was changed, and no communications runtime was modified.
- Remaining P0 gaps: strict per-domain validation during backup import, adapter failure/fallback contracts, additional music/Gomoku/mask/worldbook/wardrobe edge fixtures, historical backup-version handling, and a generated read/write-site inventory. Backup inclusion for excluded standalone/widget/IndexedDB data and any change to the existing destructive communications migration require explicit product approval.


## P0 checkpoint — 2026-11-30: persisted-data safety audit

- Completed a read-only audit of storage owners, localStorage, optional `window.rain.storage` adapters, IndexedDB, Settings backup export/import, and compensating rollback paths. Evidence and boundaries are recorded in `P0_DATA_SAFETY_AUDIT.md`.
- Confirmed the current Settings exporter is not complete: it omits Theater studio/theme keys, all standalone widget namespaces, and the calendar photo Blob in IndexedDB. Calendar/Tarot adapter-only values are not proven reachable from the Settings exporter; Theater's adapter is page-local.
- Confirmed the importer is opaque and multi-key, does not enforce a supported backup version or per-domain schema, and silently filters unknown keys/non-string values. Existing rollback is compensating, not transactional.
- Inspected the last successful GitHub Actions job logs: architecture checks run `46296981114` passed; browser smoke run `46296981116` passed **41/41**. These are baseline checks only and do not prove full backup coverage.
- No runtime code, persisted user data, communications behavior, backup format, or `main` branch was changed in this read-only audit batch.
- Next bounded batch: add failing-first backup round-trip tests for standalone widget keys, Theater state/theme, IndexedDB Blob bytes, malformed/unsupported backup envelopes, and preservation of unknown serialized fields. Only after those tests define the safe contract should backup implementation change. KK-only removal remains out of scope until separate communications import/export/restore compatibility tests pass.


## P0 checkpoint — 2026-11-30: backup coverage repair

- Updated `settings.js` backup coverage for standalone widget key families (`pw*`, `pl*`, `dc*`, `ntText`, `nw*`, `wk*`) and theater studio/theme keys. Theater state/theme remain JSON-serialized in same-origin localStorage so Settings backup can capture them.
- Added the calendar photo IndexedDB Blob to the version-1 backup envelope as a MIME-typed base64 data URL. Import restores the original Blob bytes; older version-1 backups without this optional field remain supported and do not overwrite an existing photo.
- Import now rejects unsupported versions, malformed envelopes, invalid recognized key-value representations, and malformed/unsupported photo data before writing. It snapshots localStorage and the existing photo Blob, then uses bounded compensating rollback if a localStorage or IndexedDB write fails. This is not a cross-store atomic transaction.
- Unknown fields inside stored domain JSON are retained opaquely. Existing API/MCP secret redaction and keyless secret preservation behavior remains intact.
- Added 3 Playwright tests: widget/theater/IndexedDB photo round-trip (including exact Blob byte equality and unknown fields), malformed/unsupported backup rejection, and rollback after simulated IndexedDB write failure. Full browser suite: **44/44 passed** (run `46388582879`, job log inspected). Architecture checks: **Success** (run `46388582907`, job log inspected).
- No communications code, KK-only migration, or persisted communications records were changed. No changes were made to `main`; PR #1 remains Draft.
- Next P0 work remains the separate communications compatibility test matrix (imports/exports/restores, legacy records, unknown fields, groups, and non-KK roles) before any filter removal.


## P0 checkpoint — 2026-11-30: communications backup integrity contracts

- Added `tests/browser/communications-data-contract.spec.js` before any communications runtime change.
- The backup round-trip fixture covers multiple non-KK role records, a group conversation and member list, legacy message fields/attachments, unknown root/contact/profile/message fields, and historical message contents. It verifies the communications payload survives Settings export, import and application reload.
- A fault-injection contract makes a later domain write fail after the communications key has been written; it verifies compensating rollback restores the exact prior communications JSON.
- The fixtures set the existing `kkOnlyMigrated: true` marker and avoid the legacy names that the still-active migration filters. This deliberately verifies backup integrity without changing or bypassing the current KK-only migration. It does **not** prove preservation for an unmarked pre-migration legacy payload.
- First CI run exposed a test-harness omission (the test did not accept the import confirmation dialog); the test was corrected without changing runtime code.
- Final GitHub Actions: browser smoke runs `46392846971` (push) and `46392858452` (PR) both passed **46/46**; architecture checks `46392846750` (push) and `46392858373` (PR) both succeeded. All corresponding job logs were inspected.
- No communications runtime, KK-only filter, persisted user record, or `main` branch was changed. PR #1 remains Draft and unmerged.
- Remaining P0 gate: separately characterize and protect unmarked legacy imports/startup migration, profile-linked records, and all source formats before any decision to remove the KK-only filter. No filter removal is authorized by this checkpoint.


## P0 checkpoint — 2026-11-30: first-run legacy write-failure protection

- Added a Playwright fault-injection contract for an unmarked legacy communications payload. The test makes the startup migration's first write to `little-phone-communications-v1` throw a simulated `QuotaExceededError`, then verifies the original serialized legacy payload remains byte-for-byte unchanged in localStorage.
- The fixture includes a legacy KK record, a non-KK external role and historical messages, plus profile and unknown root/contact/message fields. This is a persistence-recovery assertion only; it does not claim the current startup migration preserves non-KK records in memory or after a later successful save.
- No runtime migration logic or KK-only filtering was changed.
- Browser smoke: **47/47 passed** on push run `46396641909` and PR run `46396650875`. Architecture checks: Success on push run `46396641873` and PR run `46396650074`. Job logs inspected.
- Next required test gate remains preservation of unmarked non-KK records through startup migration. The current migration still filters these records; no removal is authorized until a reviewed preservation strategy and passing regression tests exist.


## Checkpoint — 2026-11-30: failed first-run migration follow-up write guard

- Added a profile-linked communications fixture with `profileId` and `commId` and verified both fields survive Settings backup export/import.
- Added a one-time startup write-failure test that subsequently invokes the normal `commPersist()` path. The test first reproduced a real overwrite defect: the follow-up save replaced the original legacy payload with the filtered in-memory contacts.
- Added a narrow page-session guard in `app.js`: when the initial communications-key write fails, later `commPersist()` calls are blocked and a single warning explains that the original data is being protected. The unrelated shell-state write is isolated from this guard.
- Final validation on `dd490f36bfd4b3cf9fabcd5cce5d8f2c3b773146`: Browser smoke run `46399396209` passed **47/47**; Architecture check run `46399396235` passed. Job logs inspected.
- No KK-only or legacy-name filtering was removed; no migration behavior was redesigned; no real user data was touched. PR #1 remains Draft and `main` remains unchanged.
- Open P0 risk: a successful first-run migration still filters non-KK contacts. The new guard only protects the original persisted payload after a failed migration write, not the successful destructive path.


## Checkpoint — 2026-11-30: stop destructive KK-only startup filtering

- Added an unmarked legacy migration test covering the KK contact, the old `ayao` / 阿遥 contact, external-platform characters, groups, profile associations, old messages, and unknown fields.
- The test-only commit reproduced the destructive behavior (only `kk` remained). Then removed the first-run KK-only filter and the subsequent hard-coded `ayao` / 阿遥 / 阿瑶 deletion. Startup now only marks the legacy migration as handled; it does not discard contacts. A default KK helper is still added if missing, without replacing imported contacts.
- Verified that a later normal communications save still retains every fixture contact and its historical data.
- Final commit `b1f37fb26c10bfaee00f1fa693d57bbe2a5f2251`: Browser CI **48/48**; Architecture CI passed; push and PR workflow logs inspected.
- No real user data was touched. PR #1 remains Draft; `main` remains unchanged.
- Follow-up: continue auditing backup import, schema compatibility, contact/profile referential integrity, and all persistence entry points before declaring P0 data safety complete.


## Current-state correction — 2026-11-30

The earlier checkpoints in this file are historical snapshots and intentionally retain their original wording. The current runtime state is commit `b1f37fb26c10bfaee00f1fa693d57bbe2a5f2251`: the KK-only startup filter and hard-coded `ayao` / 阿遥 / 阿瑶 deletion have been removed. `kkOnlyMigrated` remains only as a compatibility marker; contacts are not filtered by ID, display name, or source. A default KK helper is added only when absent. The unmarked legacy fixture verifies preservation of non-KK contacts, groups, profile associations, messages, unknown fields, and subsequent normal saves. Browser CI passed 48/48 and architecture CI passed. No real user data was accessed or modified.

This correction supersedes earlier next-step notes that described filter removal as unauthorized or pending. The remaining communications P0 work is backup/restore schema validation, source-format compatibility, contact/profile referential integrity, and recovery behavior.


## Storage ownership batch — main text API backup restore (2026-11-30)

- Reconciled the little-phone-api-v1 write seam: app.js is now the sole owner of API configuration persistence and exposes the narrow snowfallApiConfig.restoreRaw() operation for privileged backup restore.
- settings.js delegates both import application and compensating rollback for this key through the owner API. This keeps persisted data, apiConfig, and the visible API form synchronized after a failed multi-domain import.
- Added browser contracts for owner-mediated raw restore and for rollback after a later domain write fails. Fixtures use synthetic credentials only; no network request is made.
- Other backup domains still use generic cross-domain writes. Full per-domain schema validation, historical backup compatibility, and a product decision on corrupt-data recovery remain open.
- Protected boundaries unchanged: communications behavior/data, desktop layout v4 and existing user layouts, backup format/version, and standalone page contracts.
- Verification: the preceding 90e7420 commit passed Architecture checks and Browser smoke tests. The new code/test/doc commits are awaiting their own CI run; do not treat the prior pass as validation of this batch.


## Storage ownership enforcement follow-up (2026-11-30)

- Corrected the dependency inventory's stale row that still described `little-phone-api-v1` backup restore as bypassing its owner. The current path delegates both apply and rollback through `snowfallApiConfig.restoreRaw()`.
- Extended `scripts/check-architecture.mjs` to require the `little-phone-api-v1` key to appear in exactly one runtime JavaScript file (`app.js`) and require the narrow owner restore API. This turns the just-completed ownership boundary into an enforceable CI rule.
- Updated the task pool: this specific owner seam is closed; broader backup restore for other domains remains open until per-domain schema validation and rollback contracts are defined.
- The latest static-check and browser workflows must validate the new commits. The previous browser run had not yet completed when this note was written; no unverified pass is claimed.


## Static owner-check calibration (2026-11-30)

- The first CI attempt correctly exposed that the new owner check was too broad: `settings.js` must reference the API key to delegate privileged restore, so counting every key-name reference incorrectly treated a legitimate consumer as a second owner.
- Narrowed the rule to prohibit literal-key `localStorage.setItem/removeItem` calls in runtime JavaScript while requiring the canonical key declaration and explicit `restoreRaw` owner API in `app.js`. This matches the actual contract: references may exist in consumers; direct persistence writes must not bypass the owner.
- The intermediate static-check failures were checker defects, not runtime behavior regressions. The corrected checker is committed as `44999656cde0d5a9d079552d27b067120900a72e`; its CI result is pending.

## Data-safety checkpoint — communications restore and profile links (2026-11-30)

- Latest prior communications malformed-import guard commit `95162d4b8ecb4ca3b104adab5768e8a4a7799245` passed Architecture checks and Browser smoke. The new regression test verifies an imported communications value with an unsupported contact shape remains byte-for-byte unchanged in localStorage rather than being replaced by startup defaults; the page now surfaces a clear protected-data warning.
- Added a further profile/communications linkage fixture in `profiles-masks-contract.spec.js`: a profile with missing `commId` receives a valid generated ID, the backfill remains stable across reloads, and an already-linked communications contact retains its `profileId`, legacy `commId`, messages and unknown extension fields.
- Latest commit: `8ed7cecc80b92e8836665677c9a03776c46c7b3d`. Architecture check run `46412174253` passed. Browser smoke runs `46412174400` and `46412184921` both completed successfully; inspected job logs confirm **52/52 tests passed**.
- This is additive test coverage; no profile or communications schema, key, or migration was changed. Non-KK contacts and groups remain supported. No real user data was accessed.
- Remaining P0 boundary: backup import still performs generic cross-domain writes for all domains except the main text API; strict per-domain validation and a consistent malformed-data recovery policy remain open. The broader recovery-policy decision is still product-level and must not be silently implemented.
- Protection: formal `main` remains unchanged; PR #1 remains Draft and unmerged.


## Final bounded storage-safety closeout — 2026-11-30

- User-approved recovery policy: malformed, unreadable or unsupported persisted data is preserved in its original serialized form; writes that could overwrite it are blocked; the UI must explain that data is protected and requires manual recovery. Restoring defaults is never automatic and requires an explicit user action.
- Evidence already present on this branch: backup import/export redaction and allowlist contracts; invalid top-level backup rejection; injected multi-key write failure and compensating rollback coverage; explicit rollback-failure warning; profile malformed/unknown-version preservation; wallet unsupported-version preservation; IndexedDB, Tarot, Theater and widget persistence fixtures; communications malformed-import byte-for-byte preservation; profile/contact linkage and idempotent commId backfill. The latest code-test commit reports 52/52 Playwright tests passed.
- Latest documentation head `9584da6864d97354d20b50bb6490af015d8755f9`: Architecture checks run `46412632579` succeeded; Browser smoke run `46412632655` completed successfully (job `141827167856`, including Chromium install and mobile browser smoke/storage contracts).
- Bounded audit conclusion: these fixtures establish useful protection for the covered domains, but they do not constitute a full per-domain backup schema validator or prove every storage domain follows the approved recovery policy. Known follow-up gaps remain explicitly listed in `TASK_POOL.md`; they are deferred rather than expanded into this closeout.
- No further runtime refactor or broad migration is authorized by this closeout. Architecture governance is paused after this record. PR #1 remains Open/Draft and unmerged; formal `main` remains at `1d88947a235a2ab5ea2275f48cde792aefae3322`.
- Timetable HTML adaptation is separate product work: use a new independent branch based on the V4 baseline, first inspect and verify `timetable.v1` data compatibility, and do not include it in PR #1.

- 2026-12-01 通讯美化：内置整套预设改为「旧书钥匙」（用户提供的旧书钥匙照片作聊天背景 snowfall-assets/comm-retro-keys.jpg，低饱和烟褐配色，拱窗头像）；新增 theme-deco.css 与通讯分区可选字段 deco（白名单 medieval：鸢尾花发送键、钥匙资料键、气泡角花、时间分隔线）；新增通讯分区「通讯页背景」(page)；分区 CSS 前缀加 4 个 :not(#id) 压过 ins.css。旧数据无 deco 时行为不变。真机未测。
