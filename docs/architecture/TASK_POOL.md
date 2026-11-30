# Architecture governance task pool

A task is complete only after callers migrate, replaced code is removed where safe, and regression checks are added.

## P0 — evidence and guardrails
- [x] Map runtime, entrypoints, script order, global APIs, initial storage keys and protected boundary.
- [x] Expand the first-pass dependency inventory into a responsibility graph, exact 26-script load order, storage ownership matrix, public-global inventory and explicit confidence gaps. Exhaustive generated inventories remain open.
- [x] Add static validation for primary-shell references and JS syntax.
- [x] Add a CI workflow to run static validation on PRs and relevant pushes.
- [x] Add browser smoke/contract tests for shell and standalone pages. Playwright Chromium suite passed in GitHub Actions (52/52 on the latest code-test commit); coverage includes shell/standalone smoke, notes persistence, desktop v3/v4 storage, theme ownership, read-only contact/message/profile snapshots, memory and wardrobe consumer integration, profiles/masks load order, calendar variants, photo widgets, cross-domain storage fixtures, profile migration idempotency and linked-communications preservation, malformed communications restore non-overwrite, wallet unknown-version protection, IndexedDB, Tarot, Theater and additional widget persistence.
- [ ] Complete generated dependency graph: all HTML/inline script/style/iframe/local-asset references, all dynamic selectors/templates and CSS cross-references. Current `DEPENDENCY_INVENTORY.md` is a structured first-pass map, not a generated exhaustive graph.

## P1 — ownership and dependency direction
- [x] Make desktop layout persistence single-owner; `desktop.js` is the only runtime owner, `widgets-ins.js` no longer mutates the key, and CI enforces the boundary. v3 migration and v4 retired-widget preservation browser contracts pass.
- [x] Define narrow read-only communications contract for read-only consumers without changing communications behavior. `worldbook.js`, `memory.js` and `wardrobe.js` use frozen contact/profile/message snapshots; CI enforces the boundary; browser contract verifies immutability. Explicit write integrations in `profiles.js`/`masks.js` remain protected exceptions.
- [x] Verify load-order dependencies, especially `profiles.js` → `masks.js`. `profiles.js` loads first but only calls the mask-owned reference editor on user interaction after all deferred scripts load; a browser contract verifies the editor is available and renders.
- [x] Reconcile `little-phone-beauty-v1` ownership across theme modules; `theme.js` owns persistence and `theme-parts.js` uses the owner API for JSON import/export, covered by browser tests.
- [x] Add repository-wide storage Schema / Migration Inventory covering main shell domains, standalone apps, widget keys, optional `window.rain.storage` adapters, IndexedDB, migration triggers and backup inclusion gaps. See `STORAGE_SCHEMA_INVENTORY.md`; generated read/write-site graph and deeper schema validators remain open.
- [x] Capture main text API save/clear/remember-key behavior with browser contracts (synthetic credentials only; no network calls).
- [x] Harden the `little-phone-api-v1` backup-restore integration: `app.js` exposes `snowfallApiConfig.restoreRaw()` and `settings.js` delegates both apply and compensating rollback through it. Browser contracts cover live form state, remembered-key preservation, and rollback after a later domain write fails.
- [ ] Extend owner-mediated backup restore to the remaining domains only after defining each domain's validation and rollback contract; `settings.js` still performs generic cross-domain writes for those domains.

## P2 — duplicate representations
- [x] Trace/canonicalize identical root/assets images after reference audit. Removed ten unreferenced byte-identical copies after code-reference search; canonical paths remain intact. Current tracked image tree has no duplicate blob SHAs.
- [x] Compare calendar page semantics before deciding to share/delete. Both pages share calendar data keys and the common event/month/reminder core; `calendar.html` additionally owns photo-background controls and storage (`snowfall-calendar-photo-v1`). Keep both entrypoints; do not merge or delete either page. Shared-core extraction remains deferred until its product/UX contract is approved.
- [x] Audit standalone pages/templates for copied implementations without erasing standalone contracts. Extracted the identical 2.1 KB photo-widget runtime shared by `pw.html`, `pl.html`, and `dc.html` into `widgets/photo-widget-runtime.js`; retained each page's unique markup, layout, artwork and data keys. `wk`, `nt`, `nw`, `lc`, standalone apps and the generic template have distinct responsibilities and remain separate.
- [ ] Audit repeated helpers and API/error handling before adding shared abstractions.

## P3 — enforce boundaries
- [ ] Generate complete public-global provider/consumer inventory; add global/import dependency policy after contracts are documented.
- [x] Enforce the single runtime owner for `little-phone-api-v1` and require its narrow restore API in static architecture CI; broader per-domain direct-write checks remain open.
- [x] Add baseline backup import/export contracts for default secret redaction, local-secret preservation on keyless import, allowlist filtering and invalid top-level backup rejection (23/23 browser tests passed).
- [x] Add partial multi-key write failure injection and verify reverse-order rollback restores earlier keys when rollback writes succeed.
- [x] Test the explicit rollback-itself-failed warning path; the UI names the key whose rollback failed and does not claim restoration (28/28 browser tests passed).
- [x] Add first cross-domain storage schema contracts: boot fixture preservation for core data domains, profile commId backfill idempotency, malformed profile/unsupported wallet preservation, both calendar variants, IndexedDB Blob, Tarot, Theater recovery and nt/nw/wk widget keys (41/41 browser tests passed, including calendar reminder adapter dual-write).
- [ ] Add strict per-domain backup-import schema validation and historical backup versions. Current tests are not yet a full validator for every imported domain. The current importer uses compensating rollback, not a database transaction.
- [x] **Product recovery policy decided (2026-11-30):** malformed, unreadable or unsupported persisted data must remain byte-for-byte untouched; block writes that could overwrite it; show a clear user-facing recovery warning. Never silently reset to defaults. Restoring defaults requires an explicit user action. This decision does not imply every storage domain is already compliant: known audit gaps remain in demo/feed, masks, theater, wallet, memory, worldbook, wardrobe, music and MCP. Do not broaden this governance closeout into a repository-wide rewrite; handle any future domain fix as a narrowly scoped, tested task.
- [ ] Add CSS ownership/design-token checks after cascade contracts are understood.
- [ ] Audit MCP proxy dependencies/security and lockfile strategy.

## Completed governance hygiene
- [x] Reconcile current communications migration facts across the storage inventory and P0 audit. Historical checkpoints remain intact but are explicitly marked as historical; current status points to the tested filter-removal commit and remaining backup/restore risks.

## Deferred — product/architecture decision
- [ ] Whether root app should migrate to ES modules.
- [ ] Whether standalone tools remain separate HTML artifacts or become shell modules.
- [ ] Whether a root package/build system is justified.
- [ ] Whether calendar experiences should converge; differences need product review.
