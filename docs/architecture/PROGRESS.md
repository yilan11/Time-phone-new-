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


## Checkpoint — 2026-11-30: approved contact preservation and full backup work

- User decision recorded as ADR-0005: KK is optional; no imported contact or chat history may be filtered by origin, ID, name or migration marker. Complete backup must cover all app-origin localStorage namespaces and all IndexedDB databases/stores/records, including theater, widgets, logs and calendar photo Blobs.
- Created task branch `architecture/full-data-preservation-2026-11-30` and draft PR #2 targeting the prior governance branch. Formal `main` remains untouched.
- Added browser tests before runtime changes for legacy/non-KK/group contacts and complete chat histories, unreadable communications payload preservation, all-localStorage export/import (including unknown namespaces), and IndexedDB Blob export/restore.
- Removed the destructive contact-filter expression from `app.js`; the existing optional KK helper is still added only when absent. Added a communications fail-closed guard: malformed/unsupported persisted contact payloads are left byte-for-byte intact and startup/message writes are blocked rather than replacing them with defaults.
- Implemented backup format v2 in `settings.js`: exports all localStorage entries, redacts credentials by default without excluding their records, enumerates IndexedDB databases when supported, serializes Blobs/binary values, and restores v1/v2 payloads while preserving unrelated local data. Added rollback handling for localStorage and existing/new IndexedDB databases.
- Validation is pending on the final head. Do not treat the v2 backup path as complete until browser CI passes, rollback cases are exercised, and the diff is reviewed. No local browser runtime is available in this execution environment; GitHub Actions is the validation path.

- First full browser CI run after runtime changes passed 45/45 tests; subsequent preflight validation and extra credential-preservation tests have since been added and require a fresh final CI run.

## Final checkpoint — 2026-11-30: contact preservation and complete backup v2

- Final implementation commit validated: `8b5838a4be810f2b0a6625c0327fd3f94a9ea560` on `architecture/full-data-preservation-2026-11-30`.
- Communications: removed KK-only filtering and all legacy-name filtering. KK is added only when absent. Unreadable/unsupported communications data is preserved raw and writes are blocked. Browser tests cover both old migration-marker states, legacy/non-KK/group contacts, complete histories and unreadable payloads.
- Backup: v2 exports every app-origin localStorage key and all enumerated IndexedDB databases/stores/records. It includes theater, widgets, logs and calendar photo Blobs; supports Blob/File/ArrayBuffer/typed-array/Date/Map/Set/BigInt/undefined values and aborts rather than silently dropping unsupported values. Default export redacts recognized credentials, including credentials in diagnostic logs; explicit credential-inclusive export retains them. Import supports v1 and v2, does not delete current data absent from a backup, prevalidates IndexedDB payloads, and rolls back localStorage plus IndexedDB on failures.
- Validation on the final implementation head: Browser CI run #46299842760 passed **48/48** in 1.3 minutes; Architecture CI run #46299842814 passed. JavaScript syntax was also checked for the changed runtime and test files. Local browser execution remains unavailable; CI is the observed browser evidence.
- PR #2 is open, draft and unmerged: https://github.com/yilan11/Time-phone-new-/pull/2. It targets the agent-onboarding governance branch; formal `main` remains untouched. No production deployment was performed.
- Remaining work: strict per-domain schema validation for every localStorage business domain, plus the separate fail-closed policy decision for non-communications domains remains blocked and unchanged.
