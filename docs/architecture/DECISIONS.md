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
- Consequence: `worldbook.js` contact access must eventually use a narrow read contract, not communications internals.

## ADR-0003 — Storage ownership is a first-class constraint
- Status: Accepted; 2026-11-30.
- Context: Multiple modules touched desktop layout persistence. In particular, `widgets-ins.js` performed retired-widget cleanup by directly reading and rewriting `snowfall-desktop-layout-v4`, while `desktop.js` parsed, validated, migrated and persisted the same serialized state.
- Decision: `desktop.js` is the sole runtime owner of `snowfall-desktop-layout-v4` and the legacy v3 migration. Consumers may provide widget factories and domain data, but must not mutate the desktop layout serialization. The owner normalizes retired `letter` widget records before strict v4 validation and persists the cleaned layout only after a successful read.
- Consequence: The startup cleanup was moved from `widgets-ins.js` into `desktop.js`. The static architecture checker now enforces the single runtime owner. Browser contracts cover v3-to-v4 migration and v4 retired-widget cleanup while preserving unrelated widget records. Theme persistence remains a separate unresolved ownership issue.
