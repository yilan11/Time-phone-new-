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


## ADR-0006 — 课程表 as an isolated standalone app

- Context: the user supplied `class_schedule.html` and explicitly asked to adapt it fully into the phone as the native 课程表 App (2026-11-30), without touching main, communications, desktop layout data or other apps' storage.
- Decision: ship it as `schedule.html` + `schedule.js` + `schedule.css`, loaded in `#app-schedule` through the existing `html-app-header` + `html-app-frame` iframe pattern (same as notes/tarot). The module owns one key, `snowfall-app-timetable-v1`, following the `snowfall-app-<name>-v1` convention in `app-templates/README.md`, so the existing backup allow-pattern includes it without changing settings.js.
- Compatibility layer: the original page stored `{courses, settings}` under `timetable.v1` (or via `window.rain.storage`, which does not exist here). The adapter validates that shape, imports it read-only when the new key is empty, and never modifies or deletes the legacy key. Course/settings field names are unchanged; new fields (`version`, `prefs`, `updatedAt`, optional course `start`/`end`) are additive and unknown fields are preserved.
- Behavior kept: add/edit/delete (empty-name clears periods, as in the original, now with confirm), week navigation, weekday/weekend layout, per-day period times, global add/remove period, reset-to-6, row spanning, light/dark theme. Fixes: period settings now edit a draft (cancel discards; original mutated live state), invalid times block saving (original saved anyway), overlap replacement and out-of-range deletions ask first, theme choice persists.
- Non-goals: no parent-window access, no communications or desktop changes, no `window.rain` dependency.
