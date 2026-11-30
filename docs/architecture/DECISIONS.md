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

## ADR-0005 — Avatar app as an additive communications consumer
- Status: Accepted by the product owner's explicit request (2026-11-29/30: "除了API生成头像其他都加上去", plus a per-role switch for self-changing avatar/nickname/bio).
- Context: The avatar app touches the protected communications domain (contact avatars, chat rendering, the chat submit path).
- Decision: `avatar.js` owns `snowfall-avatars-v1` (history, frames, shapes, couple pairs, pat suffix, user status). Communications changes are additive only: optional contact fields `nick`, `bio`, `auto{avatar,name,bio}`, `status`, `patSuffix`, `pendingCouple`, and optional message field `sys`. No existing field, key or request format changes. `app.js` gains two narrow seams: `window.snowChatHooks` (extra system-prompt text) and `window.__snowPat` (one-shot pat submit). `masks.js` exposes `snowMasks.setAvatar` / `syncFromProfile`.
- Consequence: Covered by `tests/browser/avatar-app-contract.spec.js` (unknown contact fields survive; tags only apply when the role's switch is on; double-tap pat). Old data without the new fields behaves as before.
