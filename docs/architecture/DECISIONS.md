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
- Status: Proposed; 2026-11-29.
- Context: Multiple modules touch desktop layout and theme persistence.
- Decision: Map schemas, migrations, backup/import/export, readers and writers before consolidation. A canonical owner should expose domain operations; consumers should not mutate another domain's serialized state directly.
- Consequence: No storage migration until schema tests exist.

## 2026-12-02 · 进入码门（Cloudflare Pages）
- 决定：公开前用 `functions/_middleware.js` 给 Cloudflare Pages 站点加进入码门，一人一码（`ACCESS_CODES`，每行 `名字:码`，可加 `:不绑定`），签名密钥 `GATE_SECRET`，可选 KV 绑定 `GATE_KV` 实现一码一机（键 `bind:<名字>`）。
- 原因：不开源、只给指定的人用；被二传时删掉或改掉那个人的码即可收回，不影响别人。
- 边界：只在 Cloudflare Pages 生效，GitHub Pages 忽略 `functions/`。不触碰前端代码、通讯域或任何 localStorage 结构。
- 测试：`node tests/gate/middleware.test.mjs`（14 项）。
- 回滚：删除 `functions/_middleware.js` 或清空 `ACCESS_CODES`（清空后站点返回 503，不会裸奔）。
## ADR-0004 — 课程表 as an isolated standalone app

- Context: the user supplied `class_schedule.html` and explicitly asked to adapt it fully into the phone as the native 课程表 App (2026-11-30), without touching main, communications, desktop layout data or other apps' storage.
- Decision: ship it as `schedule.html` + `schedule.js` + `schedule.css`, loaded in `#app-schedule` through the existing `html-app-header` + `html-app-frame` iframe pattern (same as notes/tarot). The module owns one key, `snowfall-app-timetable-v1`, following the `snowfall-app-<name>-v1` convention in `app-templates/README.md`, so the existing backup allow-pattern includes it without changing settings.js.
- Compatibility layer: the original page stored `{courses, settings}` under `timetable.v1` (or via `window.rain.storage`, which does not exist here). The adapter validates that shape, imports it read-only when the new key is empty, and never modifies or deletes the legacy key. Course/settings field names are unchanged; new fields (`version`, `prefs`, `updatedAt`, optional course `start`/`end`) are additive and unknown fields are preserved.
- Behavior kept: add/edit/delete (empty-name clears periods, as in the original, now with confirm), week navigation, weekday/weekend layout, per-day period times, global add/remove period, reset-to-6, row spanning, light/dark theme. Fixes: period settings now edit a draft (cancel discards; original mutated live state), invalid times block saving (original saved anyway), overlap replacement and out-of-range deletions ask first, theme choice persists.
- Non-goals: no parent-window access, no communications or desktop changes, no `window.rain` dependency.
