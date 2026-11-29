# Architecture decision records

## ADR-0001 — Preserve runtime while establishing a baseline
- Status: Accepted; 2026-11-29.
- Context: Static HTML/CSS app, ordered classic scripts, globals, no root build/test toolchain.
- Decision: Keep runtime and paths stable during inventory. Add dependency-free checks for primary-shell references and JS syntax, then run in CI. Refactor only with bounded behavior baselines and complete caller migration.
- Consequence: No runtime changes yet; script order remains a temporary contract. This does not endorse globals as the final design.

## ADR-0002 — Communications is a protected domain
- Status: Accepted; 2026-11-29.
- Context: `app.js` owns core/communications behavior and is a high-impact integration point.
- Decision: Do not change communications/chat/contact behavior as incidental cleanup. Audit consumer dependencies; contract changes require isolated tests and explicit review.
- Consequence: Added `comm-read-contract.js` after `app.js` and before `worldbook.js`. It exposes only frozen contact/profile snapshots. `worldbook.js` consumes this read-only API; `app.js` and communications behavior remain unchanged. CI enforces the dependency and script order, and a browser test verifies snapshots cannot mutate source records.

## ADR-0003 — Storage ownership is a first-class constraint
- Status: Accepted; 2026-11-30.
- Context: Multiple modules touched desktop layout and theme persistence. `widgets-ins.js` directly rewrote `snowfall-desktop-layout-v4`; `theme-parts.js` directly read and rewrote the `css` field inside `little-phone-beauty-v1`, while `theme.js` already owned validation, state and persistence for the complete theme record.
- Decision: `desktop.js` is the sole runtime owner of `snowfall-desktop-layout-v4` and legacy v3 migration. `theme.js` is the sole runtime owner of `little-phone-beauty-v1`; consumers use narrow operations on `window.snowfallTheme` instead of reading or mutating the serialized record. Owners validate inputs and preserve unrelated fields.
- Consequence: Retired desktop widget cleanup moved from `widgets-ins.js` into `desktop.js`. Theme bundle import/export now uses `getGlobalCSS()` and `setGlobalCSS()` on the theme owner API. The static architecture checker enforces both single-owner boundaries. Browser contracts cover v3-to-v4 migration, v4 retired-widget cleanup, theme CSS updates, and theme-parts JSON import/export.


## ADR-0004 — Preserve distinct calendar entrypoints until convergence is a product decision
- Status: Accepted; 2026-11-30.
- Context: `calendar.html` and `calendar-snow.html` share the schedule event, month navigation and reminder core and use the same schedule storage namespaces. They are not identical: `calendar.html` includes photo-background controls, related styles and the separate `snowfall-calendar-photo-v1` namespace.
- Decision: Keep both standalone entrypoints and their existing routes. Do not delete either file or perform a blind merge. Any shared-core extraction must preserve the photo-background capability and both pages' presentation contracts, and should follow a product decision about their intended long-term relationship.
- Consequence: Added a browser contract for their shared core and distinct photo-background feature. The implementation remains duplicated for now; consolidation is deferred rather than assumed.


## ADR-0005 — Preserve every communications contact and provide complete backups
- Status: Accepted; 2026-11-30. Full decision and validation gates: [ADR-0005](ADR-0005-COMMUNICATIONS-AND-COMPLETE-BACKUP.md).
- Communications: KK is optional, not an eligibility filter. Startup must preserve all valid imported contacts and full message histories, including legacy identifiers and records created by non-KK integrations. The old `kkOnlyMigrated` marker must never trigger filtering.
- Backup: export all app-origin localStorage entries and all app-owned IndexedDB databases, object stores and records. Include theater, widgets, logs and binary photo data. Default export redacts secrets without dropping records; credential-inclusive export preserves them. Import remains compatible with v1 backups and restores v2 data without deleting unrelated local data absent from an older backup.
- Consequence: backups can be large. Restore must validate before writing, snapshot destinations and roll back failed writes. Browser contracts and GitHub Actions are required before completion.
