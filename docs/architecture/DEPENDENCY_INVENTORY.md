# Dependency inventory — first pass (2026-11-30)

This is a repository-grounded first-pass map of HTML entrypoints, stylesheet attachment points, iframe routes, and high-impact JavaScript selector contracts. It is not a generated exhaustive dependency graph. Dynamic selector construction, selectors inside templates, selectors in inline scripts, and runtime-created DOM still require a deeper audit before any selector renames or CSS ownership changes.

## 1. Main shell

`index.html` is the primary application shell. Its stylesheet order is significant:

1. `style.css` — base phone shell, screens, home grid, chat and common controls.
2. `snowfall.css` — splash animation.
3. `wallet.css` — wallet surface.
4. `profiles.css` — profile views.
5. `desktop.css` — desktop grid, widgets, widget editor and drag/resize controls.
6. `theme.css` — theme editor and desktop theme surfaces.
7. `gomoku.css` — Gomoku app.
8. `html-apps.css` — iframe-backed HTML app containers.
9. `ins.css` — broad shared app/widget visual overrides.

The stylesheet order is a cascade contract, not an arbitrary list. A selector or token change must be checked against later overrides, especially `desktop.css`, `theme.css` and `ins.css`.

The shell loads 26 deferred local scripts. Their exact order is recorded in `ARCHITECTURE_MAP.md`; it is an implicit runtime contract because these are classic scripts sharing globals.

## 2. Shell-hosted independent pages

The main shell embeds these standalone HTML documents:

| Host route | Standalone document | Version query |
|---|---|---|
| Calendar | `calendar.html` | `snow-split-wallpaper-1` |
| Theater | `theater.html` | `4` |
| Tarot | `tarot.html` | `10` |
| Notes demo | `notes-demo.html` | `2` |

The query strings are cache-busting/version identifiers, not separate source files. Preserve them when changing the embedded app contract.

Other standalone documents:

- `calendar-snow.html` — a separate calendar experience. It shares the title and core schedule keys with `calendar.html`, but the pages are not behaviorally identical: `calendar.html` has four additional photo-background controls (`bgFile`, `bgPick`, `bgReset`, `bgStatus`), photo-related CSS, and the `snowfall-calendar-photo-v1` namespace. A browser contract now protects this difference; retain both pages pending a product decision on convergence.
- `widgets/index.html` — preview shell embedding seven widget documents: `pw.html`, `pl.html`, `dc.html`, `lc.html`, `wk.html`, `nt.html` and `nw.html`.
- `app-templates/html-app-template.html` — a template, not a production app route.

Most standalone apps carry their own inline CSS and JavaScript. `notes-demo.html` is the exception in this set: it links `notes-demo.css` and `notes-demo.js`. `theater.html` also reuses `docx-reader.js`.

## 3. CSS footprint and asset references

First-pass selector-block counts from the ten linked stylesheets (a simple brace-based count; not a semantic CSS parser):

| Stylesheet | Approx. blocks | Notable ownership |
|---|---:|---|
| `desktop.css` | 372 | desktop grid, widgets, editor and controls |
| `ins.css` | 345 | broad shared overrides across screens/apps |
| `style.css` | 254 | phone shell, home, chat, common app surfaces |
| `wallet.css` | 70 | wallet |
| `theme.css` | 54 | theme editor and app icon surfaces |
| `profiles.css` | 23 | profiles |
| `notes-demo.css` | 24 | standalone notes |
| `snowfall.css` | 16 | splash |
| `gomoku.css` | 13 | Gomoku |
| `html-apps.css` | 2 | iframe wrappers |

No `@import` rules were found in these ten linked stylesheets in this pass. `style.css` references two local wallpaper assets under `snowfall-assets/`; `desktop.css` and `ins.css` contain inline data-URI SVGs. Other listed stylesheets had no `url()` references in this scan.

This is evidence of cascade concentration: `desktop.css`, `ins.css` and `style.css` account for most selector blocks. Do not split or reorder them until selector ownership and override dependencies are traced.

The binary reference audit removed ten byte-identical orphan copies (root-level duplicates of splash sprites/decor assets and the unused `snowfall-assets/blue-panel-avatar.png`). The referenced `snowfall-assets/` canonical copies and `snowfall-assets/widget-panel-avatar.png` remain. The tracked image tree was rechecked and has no remaining duplicate blob SHAs.

## 4. High-impact selector contracts

### Main shell and navigation
- `app.js` uses `.screen`, `[data-go]`, `[data-comm-tab]`, `[data-comm-action]`, and active screen selectors such as `#home.active` and `#chat.active`.
- `nav.js` resolves the active screen via `.screen.active`.
- `profiles.js` and `theme.js` inspect `.app-grid` and `[data-go]` elements.
- `style.css` and `ins.css` define shared `.screen`, `.phone`, `.app-grid`, `.back` and composer styles.

### Desktop and widget system
- `desktop.js` owns the rendered `.desktop-stage`, `.desktop-grid`, `.desktop-item`, `.desktop-pages`, `.desktop-dock`, `.desktop-widget-control`, `.desktop-target` and `.desktop-edge` surfaces.
- It also moves existing `.app-grid` nodes into desktop grids and moves fixed dock apps into `.desktop-dock`. Tests must assert the rendered desktop DOM, not assume the original `.app-grid` remains populated after initialization.
- `desktop-widgets.js` creates and edits widget UI and contains a dynamic selector pattern `#${view} header .back`.
- `widgets-ins.js` creates the Ins widgets and their own click behavior; its `[data-widget-self]` and `[data-no-picker]` attributes are event-routing contracts.
- `theme.js` scans `.app-grid > button, .desktop-app:not(.desktop-ghost)` and descendant `[id]` fields to construct theme/icon controls.

### Dynamic selectors observed in the first pass
- `settings.js`: `[data-v="${v}"]` and `[data-view="${k}"] .set-txt`.
- `desktop-widgets.js`: `#${view} header .back`.
- `theme-preview.js`: `#beauty .theme-nav [aria-controls="${pane||'themeDesktop'}"]`.
- Other code uses helper-based ID lookup (for example `$('id')`) and dynamically generated HTML. The regex inventory is therefore incomplete by design.

Do not rename IDs, classes, `data-*` attributes or iframe routes without searching both literal and dynamically generated selectors and testing the affected user flow.

## 5. Cross-boundary risks to keep visible

- `desktop.js` is now the sole runtime owner of `snowfall-desktop-layout-v4`, including retired-widget cleanup. `widgets-ins.js` no longer mutates the desktop layout. The static checker enforces this ownership boundary.
- `desktop.css` and `ins.css` both style desktop/widget surfaces; ownership is not yet cleanly partitioned.
- The `#app-calendar` iframe is read by `desktop.js` to update the calendar widget.
- `theme.js` is now the sole owner of `little-phone-beauty-v1`; `theme-parts.js` uses `window.snowfallTheme.getGlobalCSS()` / `setGlobalCSS()` for bundle import/export.
- `theater.html` reuses the shared `docx-reader.js`; this shared script is not an app-shell-only dependency.
- `calendar.html` and `calendar-snow.html` have overlapping styling/markup but remain separate behavior contracts.

## 6. Remaining work

1. Generate a complete literal selector inventory from all JavaScript, inline scripts, templates and CSS.
2. Trace selectors built with string concatenation and `innerHTML`, not only template literals.
3. Map each iframe's owning app module, navigation route, CSS scope and storage keys.
4. Add architecture checks for broken local HTML/CSS/script references and known protected selectors only after the inventory is validated.
5. Keep CSS consolidation separate from business-state ownership changes.

This document records observed dependencies, not a target design. Re-verify against current code before each migration.


## 7. Reused standalone widget implementation

- `widgets/pw.html`, `widgets/pl.html` and `widgets/dc.html` had byte-identical inline JavaScript (2,142 bytes), differing only in the fallback root selector.
- Extracted the behavior into `widgets/photo-widget-runtime.js`, shared by the three pages through a local external script reference. Their markup, artwork, CSS layout and per-field storage keys remain page-owned.
- Added browser coverage for each page's image persistence and editable text persistence where present. All three retain their standalone URLs and the preview iframe contract.
- Other widget pages (`lc`, `wk`, `nt`, `nw`) have distinct behavior and small local persistence helpers; no shared abstraction was justified in this pass.
- `app-templates/html-app-template.html` remains a generic starter template, not a runtime page.

## 8. Read-only communications consumer boundary

- `app.js` remains the owner of communications state and behavior and was not changed.
- `comm-read-contract.js` loads after `app.js` and before `worldbook.js`.
- The bridge exposes frozen contact snapshots (`id`, `name`, `avatar`, `group`), profile snapshots (`name`, `account`, `status`) and per-contact message snapshots (`text`, `mine`, `time`). No mutable source records or write methods are exposed.
- `worldbook.js`, `memory.js` and `wardrobe.js` consume `window.snowfallCommRead`; they no longer read `window.comm`, `comm.contacts` or `comm.profile` directly.
- `memory.js` obtains message snapshots through `messages(contactId)` and profile display names through `profile()`; the other consumers request only contact metadata/profile fields.
- The static checker enforces all three consumers' bridge usage and script order. A Playwright contract verifies contact, message and profile snapshot immutability and separation from source records.

The bridge is intentionally read-only and does not create a new communications API for writes. `profiles.js` and `masks.js` still have explicit write integrations and remain outside this read-only migration. Any future consumer needing mutations must use an explicitly reviewed owner operation rather than extending this snapshot contract.


## 9. Repository-wide module dependency graph (verified first-pass)

The runtime is a set of classic browser scripts, not an ES-module graph. The following graph describes observed responsibility and dependency direction; arrows mean "consumes/calls", not necessarily a static import.

```text
index.html (shell, DOM, CSS cascade, deferred script order)
  ├─ app.js (protected communications state + shell interactions)
  │    ├─ comm-read-contract.js (read-only snapshots over app.js state)
  │    │    ├─ worldbook.js
  │    │    ├─ memory.js
  │    │    └─ wardrobe.js
  │    ├─ profiles.js ──> masks.js API (deferred user-action dependency)
  │    └─ settings.js APIs (time, API configuration, logs, backup/import)
  ├─ settings.js ──> shared settings/time/log/export facilities
  ├─ mcp.js ──> configured remote MCP endpoints / optional proxy
  ├─ profiles.js ──> docx-reader.js, masks.js (reference editor)
  ├─ desktop.js ──> desktop-widgets.js, widgets-ins.js, calendar iframe
  ├─ theme.js ──> theme-parts.js / theme-preview.js / css-presets.js owner APIs
  ├─ wallet.js
  ├─ music.js
  ├─ gomoku.js
  ├─ chat-tools.js
  ├─ nav.js
  ├─ snowfall.js
  └─ image-picker.js

Independent document roots:
  calendar.html / calendar-snow.html
  theater.html ──> docx-reader.js
  tarot.html
  notes-demo.html ──> notes-demo.js + notes-demo.css
  widgets/index.html ──> pw/pl/dc/lc/wk/nt/nw.html
  app-templates/html-app-template.html (template only)

Separate service:
  mcp-proxy/server.js (Node HTTP → fixed HTTPS host allowlist)
```

This is a responsibility graph, not a complete symbol-level call graph. Dynamic global lookups, callbacks registered by generated markup, and inline script behavior remain under audit.

### Main-shell load-order contract

The verified `index.html` deferred script sequence is:

1. `kk-knowledge.js`
2. `settings.js`
3. `mcp.js`
4. `app.js`
5. `comm-read-contract.js`
6. `docx-reader.js`
7. `worldbook.js`
8. `memory.js`
9. `wardrobe.js`
10. `snowfall.js`
11. `wallet.js`
12. `vendor/qrcode.js`
13. `profiles.js`
14. `masks.js`
15. `nav.js`
16. `chat-tools.js`
17. `music.js`
18. `desktop-widgets.js`
19. `widgets-ins.js`
20. `desktop.js`
21. `theme.js`
22. `theme-parts.js`
23. `theme-preview.js`
24. `css-presets.js`
25. `gomoku.js`
26. `image-picker.js`

The count is 26 scripts (the earlier "25" count was stale). All are classic deferred scripts; declaration order is preserved at execution. A change to this order requires a browser contract for every affected consumer.

## 10. Persisted-state ownership matrix

"Owner" below means the module that defines the domain's normal read/write behavior. Generic backup/import/export orchestration in `settings.js` is a privileged cross-domain operation and does not make it the domain owner. The list is based on static code/document inspection; exact serialized schemas and every historical migration path are not yet fully documented.

| Namespace / key | Canonical runtime owner | Readers / integrations | Status |
|---|---|---|---|
| `little-phone-demo-v1` (plus legacy communication keys recorded in map) | `app.js` | shell UI; protected communications domain | Protected; schema audit deferred |
| `little-phone-api-v1` | `app.js` (normal API config state/save/clear owner; exposes `snowfallApiConfig.restoreRaw()` for backup apply/rollback) | chat and story request paths; `settings.js` delegates privileged restore through owner API | Canonical runtime owner is `app.js`; backup apply and rollback delegate through `snowfallApiConfig.restoreRaw()` |
| `snowfall-desktop-layout-v4` | `desktop.js` | desktop renderer; widget factories | Single-owner migration complete; v3 migration retained |
| `snowfall-inswidgets-v1` | `widgets-ins.js` | Ins widget factories | Module-local owner |
| `little-phone-beauty-v1` | `theme.js` | `theme-parts.js` through `window.snowfallTheme` | Single-owner migration complete |
| `snowfall-css-presets-v1`, `snowfall-theme-sets-v1` | `theme-parts.js` | theme editor/import-export UI | Module-local owner; schemas need tests |
| `snowfall-char-profiles-v1` | `profiles.js` | profile UI; explicit communication profile linkage | Cross-domain write integration; protected |
| `snowfall-masks-v1` | `masks.js` | prompt injection; profile reference editor | Module-local owner; public API consumed by profiles |
| `snowfall-worldbook-v1` | `worldbook.js` | prompt injection; communication read snapshots | Module-local owner |
| `snowfall-memory-v1` | `memory.js` | prompt injection; communication message snapshots | Module-local owner |
| `snowfall-wardrobe-v1` | `wardrobe.js` | prompt injection; communication read snapshots | Module-local owner |
| `snowfall-mcp-v1` | `mcp.js` | MCP transport and chat routing | Module-local owner; endpoint/auth contract audit pending |
| `snowfall-api-presets-v1` | `settings.js` | API settings UI | Module-local owner; secret handling audit pending |
| `snowfall-errorlog-v1`, `snowfall-time-v1` | `settings.js` | diagnostics and clock consumers | Shared utility owner |
| `snowfall-music-v1` | `music.js` | music UI / remote music API | Module-local owner |
| `snowfall-wallet-v1` | `wallet.js` | wallet UI | Module-local owner; money-like values require schema validation |
| `snowfall-gomoku-v1` | `gomoku.js` | Gomoku UI | Module-local owner |
| `snowfall-app-notes-demo-v1` | `notes-demo.js` | notes demo page | Module-local owner; browser persistence contract exists |
| `schedule.calendar.v1`, `schedule.calendar.preferences.v1`, `schedule.reminded.date` | Calendar pages | `desktop.js` reads manual date preference for its calendar widget | Shared cross-document contract; both variants must remain compatible |
| `snowfall-calendar-photo-v1` | `calendar.html` | calendar photo-background controls | Page-specific capability |
| `rain_theater_studio_v1`, `snowfall-theater-char-v1` | `theater.html` | theater UI | Independent document owner |
| `tarot_history_v1`, `tarot_daily_v1`, `tarot_flip_v1`, `tarot_spreads_v1`, `tarot_interp_v1` | `tarot.html` | tarot UI | Independent document owner |
| `nwText`, `nwColor` | `widgets/nw.html` | widget preview shell | Page-local owner; no shared schema established |

### Ownership exceptions and high-risk seams

- `settings.js` backup import coordinates multi-domain writes. The `little-phone-api-v1` key now uses `app.js` owner API for both apply and rollback; other application-owned keys still use generic cross-domain writes. Before broadening owner-mediated restore, define per-domain validation and rollback behavior.
- `little-phone-api-v1` normal writes are owned by `app.js`; `settings.js` backup restore delegates through `snowfallApiConfig.restoreRaw()`. API-key retention and owner rollback are covered by browser contracts.
- `profiles.js` has explicit communication linkage writes. The read-only bridge is for read consumers only; it must not be expanded into an unreviewed write API.
- `desktop.js` reads `schedule.calendar.preferences.v1` from the calendar domain. Treat this as a narrow cross-document read contract.
- Standalone widget HTML pages own their local storage; shared photo runtime owns behavior only and must not silently unify per-page keys.

## 11. Public global interface inventory (observed)

| Provider | Public global(s) observed | Main consumers / notes |
|---|---|---|
| `settings.js` | `snowTime`, `snowSubApi`, `snowLog` | app clock, API configuration and diagnostics |
| `mcp.js` | `snowMcp` | app chat and MCP transport |
| `app.js` | communication globals and owner operations | protected shell and read bridge |
| `comm-read-contract.js` | `snowfallCommRead` | worldbook, memory, wardrobe read-only snapshots |
| `docx-reader.js` | `snowDocx` | profiles, wardrobe, theater |
| `profiles.js` | `snowfallProfiles`, `snowfallProfileFace` | profile consumers and explicit linkage |
| `masks.js` | `snowRefEditor`, `snowMasks` | profiles and prompt injection |
| `worldbook.js` | `snowWorld` | app prompt construction |
| `memory.js` | `snowMemory` | app prompt construction and memory UI |
| `wardrobe.js` | `snowWardrobe` | app prompt construction |
| `desktop.js` | `snowfallDesktop` | desktop layout read surface |
| `desktop-widgets.js` | `snowfallWidgetUI` | desktop widget editor/runtime |
| `widgets-ins.js` | `snowInsWidgets` | desktop Ins widget factories |
| `theme.js` | `snowfallTheme`, `snowfallThemePreview` | theme-parts and theme-preview |
| `theme-parts.js` | `snowThemeParts`, `snowDesktopParts` | theme editing/export surfaces |
| `music.js` | `snowfallMusic` | music UI |
| `nav.js` | `snowNavBack` | navigation |
| `chat-tools.js` | `snowTranslate`, `snowChatSettings` | chat UI |
| `snowfall.js` | `snowfallSplash` | splash lifecycle |
| `wallet.js` | `walletOpen` | wallet navigation |
| `gomoku.js` | app-local handlers | shell DOM integration |
| `image-picker.js` | app-local event integration | shared image picker behavior |

This table is an observed high-impact interface list, not a complete enumeration of every assigned `window` property. A future static extractor should generate the complete assignment/read graph and detect undeclared cross-module globals.

## 12. Audit confidence and next closure gates

**Verified in this pass:** Git tree (136 total entries including directories; 123 blob files, not truncated); main-shell script/style/iframe references; key runtime storage reads/writes in the shell modules; current ownership of desktop layout and theme state; read-only communications consumers; independent HTML roots; current CI checks attached to the branch HEAD.

**Partially verified:** storage namespaces from architecture docs plus targeted source reads; global APIs from direct assignments; dynamic selector examples; CSS ownership; iframe-to-module relationships.

**Not yet exhaustive:** all inline scripts in every standalone page; every storage key in every HTML/widget; all template-generated selectors; all literal and dynamic CSS selector references; all public globals and their readers; schema versions, malformed-data handling and rollback for each key; all API and backup import/export contracts.

The next safe closure sequence is:
1. Build a generated inventory for every HTML script/style/iframe/local asset reference and fail CI on broken local references.
2. Generate storage read/write sites for every JavaScript and inline HTML script; resolve the API-config seam and backup import/export behavior.
3. Generate a public-global provider/consumer inventory and enforce an allowlist for cross-module references.
4. Complete selector/template/CSS cross-reference inventory before any CSS ownership refactor.
5. Add domain-specific storage schema and migration tests, then consolidate only proven ownership seams.


## 13. Standalone storage adapters and non-localStorage persistence

A targeted second pass over the standalone documents and widget HTML found additional persistence contracts not represented by a localStorage-only inventory:

- `calendar.html` and `calendar-snow.html` use the same three localStorage keys for events, preferences and last-reminded date. Their read/write helpers optionally prefer `window.rain.storage` and fall back to localStorage when the adapter is absent or fails. The reminder-date path explicitly attempts adapter and localStorage writes separately; treat this as an intentional-or-legacy dual-write seam until its runtime host contract is understood.
- `calendar.html` additionally uses IndexedDB database `snowfall-calendar-photo-v1`, object store `images`, record key `background`. It stores the processed photo Blob separately from schedule JSON. Do not classify this database as a localStorage key or move it into JSON backup without a quota and migration plan.
- `theater.html` owns `rain_theater_studio_v1`, `snowfall-theater-char-v1` and `theater_theme`. It exposes a page-local `window.rain.storage` adapter backed by that document's localStorage, plus host-facing role/AI/context callbacks.
- `tarot.html` uses a `RAIN` adapter when present and falls back to localStorage. Its known keys are `tarot_history_v1`, `tarot_daily_v1`, `tarot_flip_v1`, `tarot_spreads_v1` and `tarot_interp_v1`.
- `widgets/pw.html`, `widgets/pl.html` and `widgets/dc.html` each retain their own inline persistence/event script and page-specific keys. No `widgets/photo-widget-runtime.js` file exists in the audited `main` tree. Do not describe these pages as using a shared runtime or merge their keys.
- `widgets/nt.html` stores `ntText`; `widgets/wk.html` stores `wkTitle` and a dynamically generated `wkDone-YYYY-M-D` week key; `widgets/nw.html` stores `nwText` and `nwColor`. `widgets/lc.html` has no direct localStorage access in its current HTML.

This pass did not inspect every data transformation or validate every standalone schema. It establishes where storage exists and which page/module owns the write path, not a normalized schema definition.



## 14. P0 dependency audit addendum (2026-12-01, preliminary)

This addendum supersedes conflicting first-pass statements above where noted. It is based on a fresh read of the `main` tree at `edde87e61661f0ff50c83076c500010619d8025c` and targeted source inspection. It remains a partial audit, not an exhaustive generated graph.

### Corrections to the first-pass inventory

1. **Repository tree count:** the current recursive Git tree contains 136 entries. The earlier 120-entry statement in §12 is stale.
2. **Photo widget runtime:** the current tree does not contain `widgets/photo-widget-runtime.js`. `pw.html`, `pl.html` and `dc.html` each still contain their own inline persistence/event script. The claim in §7 that a shared runtime was extracted is not true of the audited `main` tree and must not be treated as completed work.
3. **Photo widget storage ownership:** the page-local keys are distinct and must remain distinct:
   - `pw.html`: `pwImg1`, `pwImg2`, `pwName1`, `pwName2`
   - `pl.html`: `plImg1`, `plImg2`, `plTxt`
   - `dc.html`: `dcImg1`, `dcImg2`
4. **Widget storage matrix gaps:** targeted source reads confirm `wk.html` uses `wkTitle` plus a dynamically generated `wkDone-YYYY-M-D` key; `nt.html` uses `ntText`; `nw.html` uses `nwText` and `nwColor`. `lc.html` has no direct localStorage call in the inspected source. Add these page-owned keys to the ownership matrix before any storage migration.

### Cross-document and public-global seams

- `theater.html` creates its own page-local `window.rain` adapter. That adapter reaches parent-window `snowApi`, `snowWorld`, `snowMemory`, `snowWardrobe` and `snowLog` where available; it also reads contacts/profile data through a parent-window lookup with a same-origin localStorage fallback.
- In `app.js`, `comm` is declared as a top-level lexical `let`, not assigned as `window.comm`. Therefore `theater.html`'s `host.comm` lookup is not a reliable way to access that binding; its current behavior depends on the localStorage fallback for communications data. Do not convert this to a public mutable global without a separately reviewed API contract.
- `calendar.html`, `calendar-snow.html` and `tarot.html` optionally consume `window.rain` adapters and fall back to their own same-origin localStorage behavior. The inspected main-shell bundle does not itself define a general `window.rain` provider; the adapter is page/host-dependent, not a guaranteed shell service.
- The calendar reminder-date path attempts adapter and localStorage writes separately. This is a dual-write seam and should be preserved until its intended host behavior and migration semantics are explicitly decided.
- `calendar.html` additionally opens IndexedDB `snowfall-calendar-photo-v1`, store `images`, record `background`; this is separate from its JSON/localStorage schedule state.

### Dynamic DOM and selector risk confirmed

Targeted scans of the principal shell modules confirm runtime-created DOM and selector dependencies in `app.js`, `settings.js`, `desktop.js`, `desktop-widgets.js`, `theme.js`, `theme-parts.js`, `theme-preview.js` and `widgets-ins.js`. Examples include template-built settings views, desktop/widget nodes, theme preview iframes, dynamic selectors, and template-based SVG fragments. Literal selector extraction alone will not close this graph.

### Current confidence and remaining P0 work

**Confirmed in this addendum:** current tree count; absence of the claimed photo runtime; page-specific photo-widget keys; targeted keys for `wk`, `nt`, `nw`; page-local `window.rain` ownership; the theater parent-window/localStorage fallback seam; the calendar IndexedDB namespace.

**Still incomplete:** exhaustive scan of every inline script and JS/CSS selector; complete global provider/consumer mapping; complete storage-key and IndexedDB enumeration; iframe message/event contracts; validation of every local asset reference across all HTML/CSS/JS-generated URLs; browser tests for standalone pages under both embedded and direct-open modes.

**Safe next gate:** generate repository-wide inventories from the actual tree (HTML resource/iframe references, storage read/write sites, public-global assignments and reads, CSS selector definitions/usages), then validate the generated findings against browser behavior. No selector rename, CSS reordering, shared-runtime extraction, storage-key consolidation or iframe-route change should occur before that gate.


### P0 dependency audit addendum (2026-12-01, global API and storage pass)

This pass extends the preliminary audit; it is still a targeted static inspection, not a generated exhaustive dependency graph.

- The main shell loads 26 deferred classic scripts in this order: `kk-knowledge.js`, `settings.js`, `mcp.js`, `app.js`, `comm-read-contract.js`, `docx-reader.js`, `worldbook.js`, `memory.js`, `wardrobe.js`, `snowfall.js`, `wallet.js`, `vendor/qrcode.js`, `profiles.js`, `masks.js`, `nav.js`, `chat-tools.js`, `music.js`, `desktop-widgets.js`, `widgets-ins.js`, `desktop.js`, `theme.js`, `theme-parts.js`, `theme-preview.js`, `css-presets.js`, `gomoku.js`, and `image-picker.js`. Preserve this execution order until provider/consumer dependencies and side effects are verified.
- Confirmed global providers from direct assignment scans include: `app.js` (`commPersist`, `snowApi`, `snowClock`, `snowfallApiConfig`); `settings.js` (`snowLog`, `snowSubApi`, `snowTime`); `mcp.js` (`snowMcp`); `kk-knowledge.js` (`snowKKKnowledge`); `docx-reader.js` (`snowDocx`); `worldbook.js` (`snowWorld`); `memory.js` (`snowMemory`); `wardrobe.js` (`snowWardrobe`); `profiles.js` (`snowfallProfiles`, `snowfallProfileFace`); `masks.js` (`snowMasks`, `snowRefEditor`); `music.js` (`snowfallMusic`); `desktop-widgets.js` (`snowfallWidgetUI`); `widgets-ins.js` (`snowInsWidgets`); `desktop.js` (`snowfallDesktop`); `theme.js` (`snowfallTheme`, `snowfallThemePreview`); `theme-parts.js` (`snowDesktopParts`, `snowThemeParts`); `theme-preview.js` (`snowOpenTheme`, `snowThemeReturn`); `wallet.js` (`walletOpen`); `chat-tools.js` (`snowTranslate`, `snowChatSettings`); `nav.js` (`snowNavBack`); `snowfall.js` (`snowfallSplash`). These are confirmed providers, not a complete consumer graph.
- Cross-frame API boundaries remain materially different from main-shell globals: `theater.html` constructs a page-local `window.rain` adapter and conditionally reaches into `parent`; calendar and tarot pages consume `rain` optionally and retain fallback paths. Do not treat `rain` as a guaranteed shell-provided service.
- A first-pass scan of the 25 main-shell JavaScript files found storage access predominantly routed through key constants or computed keys rather than literal arguments at the callsite (e.g. `KEY`, `CFG_KEY[kind]`, `LEGACY_KEY`, `API_CONFIG_KEY`, `COMM_KEY`, `STORY_KEY`). Literal-only extraction therefore undercounts actual storage contracts. Existing widget and calendar/theater/tarot key inventories above remain authoritative only for the specifically verified keys; a full key-constant resolution pass is still required.
- The scan did not yet close selector/template dependencies, computed global property access, all storage constant definitions, or every generated asset URL. Keep the audit status partial and preserve current selectors, storage keys, script order, iframe routes, and page-local fallbacks.


### P0 audit correction (2026-12-01, backup allow-pattern and widget contracts)

- The current Settings backup allow-pattern is `/^(little-phone|snowfall|snow-|calendar|gomoku|tarot|wallet|music|profiles|notes|pw|pl|dc|ntText$|nw|wk|rain_theater_studio_v1$|theater_theme$)/i`; `snowfall-errorlog-v1` is explicitly skipped. This includes the widget key namespaces documented in the storage inventory, including `dcImg*`, `ntText`, `nwText`/`nwColor`, and dynamic `wkDone-*` keys.
- A current browser backup test seeds `nwContent`, while the actual `widgets/nw.html` component reads/writes `nwText` and `nwColor`. That fixture does not prove the real vertical-text widget's persistence contract. Treat this as a test-coverage gap; add a test using the exact runtime keys and verify edit/reload/export/import behavior before claiming full widget round-trip coverage.
- The photo widgets `pw.html`, `pl.html`, and `dc.html` each still contain an inline persistence/event script. The repository tree has no `widgets/photo-widget-runtime.js`; any inventory claim of a shared photo runtime is stale and corrected above.
- The widget backup allow-pattern includes the currently identified page-local widget keys. Preserve the exact key spellings and per-page ownership; do not introduce a key migration as part of this audit.


### P0 audit addendum (2026-12-01, static reference validation and test corrections)

- PR #8 (`test/fix-widget-backup-contracts-2026-12-01`, head `88c81633d280e0a6974fd2c86880a350326d64cd`) corrects the backup fixture to use the actual `nwText` and `nwColor` keys, uses the runtime Monday-derived `wkDone-*` key with its seven-character representation, and asserts those values survive export/import. Architecture checks and Browser smoke tests both passed; PR remains open and unmerged.
- PR #9 (`test/check-all-html-css-dependencies-2026-12-01`, head `b2704febd4dc2dd94b85f3894cb4c40ba0cd17d0`) extends the dependency-free architecture checker to every repository HTML document, literal local HTML references, CSS `url()`/`@import` references, inline style URLs, and inline JavaScript syntax in standalone pages/widgets. Architecture checks and Browser smoke tests both passed; PR remains open and unmerged.
- This closes the literal static resource-reference and inline-script syntax gate for the current repository tree. It does not resolve template-generated URLs, runtime selector construction, or all cross-module selector contracts; those remain a separate dynamic dependency audit.
- The storage contract test matrix was corrected against the actual test tree. In particular, `storage-domain-contract.spec.js` already covers valid main-shell envelopes, calendar variants, tarot keys, theater interrupted-run recovery, and note/vertical-text/weekly widget persistence. Valid-envelope boot preservation must not be described as malformed-data preservation.
- A remaining high-risk storage-policy seam is malformed JSON or unsupported shapes in several main-shell domains (including masks, worldbook, memory, wardrobe, music, MCP, CSS presets, and some widget state). Some owners currently fall back to in-memory defaults and can later overwrite the raw value after a user save. Existing tests cover several valid-envelope/no-eager-rewrite cases, but do not yet establish a uniform fail-closed write guard for every domain. No bulk recovery behavior has been changed in this audit; preserve raw values and add domain-specific tests before any migration or reset behavior.


### P0 audit addendum (2026-12-01, runtime-generated selector hotspots)

Static local-reference validation is now covered by the proposed PR #9 checker, but runtime-generated selector relationships remain a separate seam. Targeted source inspection identifies these high-impact generation/consumption zones:

| Owner | Runtime-generated structure / selector patterns | Coupled styles / risk |
|---|---|---|
| `settings.js` | `build()` creates the settings view with `wrap.innerHTML`; API forms and data-view sections are generated from templates; selectors include `[data-v="${v}"]`, `.set-view`, `.set-api`, `.set-models` | `style.css` / settings styles; dynamic form IDs and navigation state must remain aligned |
| `desktop.js` | Creates `.desktop-stage`, `.desktop-track`, `.desktop-grid`, `.desktop-pages`, `.desktop-dock`, `.widget-sheet`, `.widget-quick`, `.desktop-target`, and `.desktop-edge`; clones widget sources and rewrites descendant IDs | `desktop.css`, `html-apps.css`; grid geometry, drag state, clone IDs and widget factory contracts are coupled |
| `desktop-widgets.js` / `widgets-ins.js` | Widget factories construct and replace DOM trees, then attach event handlers to generated controls | `desktop.css`, `ins.css`, `html-apps.css`; selector changes can break editing and rendering even when HTML resource paths remain valid |
| `theme.js` / `theme-parts.js` / `theme-preview.js` | Operate on `.app-grid > button`, `.desktop-app:not(.desktop-ghost)`, `:scope` child selectors, generated previews and dynamic theme forms | `theme.css`, `style.css`, `desktop.css`; theme editor and live preview depend on the same structural selectors |
| `masks.js`, `worldbook.js`, `memory.js`, `wardrobe.js`, `profiles.js`, `wallet.js`, `mcp.js`, `music.js`, `gomoku.js` | Build app screens with `innerHTML` and/or `createElement`, then query generated IDs/classes to bind controls | Per-app styles in `style.css`, `profiles.css`, `wallet.css`, `gomoku.css`; static HTML-only selector scans cannot close these contracts |
| `calendar.html` / `tarot.html` / `theater.html` | Standalone apps render calendar cells, card spreads, history rows, modals, story readers and avatar markup from runtime data/templates | Inline page styles and scripts; generated markup and escaping rules must be reviewed together |
| `widgets/*.html` | Each widget owns local markup and inline persistence/event bindings; weekly check-in creates `.day` nodes at runtime | Widget-local CSS and the desktop iframe/widget preview contract |

The above is a hotspot inventory, not a mechanically exhaustive selector graph. A complete graph would need to parse template literals and HTML strings, resolve runtime branches, include CSS selectors/pseudo-classes and account for selectors generated from data. Do not rename classes/IDs, rewrite templates, consolidate CSS or extract widget runtimes until those generated structures have dedicated browser contracts.


## Runtime boundary audit checkpoint (2026-12-01)

### Verified iframe and host-bridge edges

- theme-preview.js owns the live-preview iframe lifecycle. Parent and child exchange snow-theme-preview and snow-theme-preview-ready messages; both listeners validate event.origin === location.origin. The parent sends only the preview payload to contentWindow; the child reports readiness to its parent.
- theater.html is the only confirmed standalone host bridge using window.parent. It reads a narrow set of host globals (snowApi, comm, snowWorld, snowMemory, snowWardrobe, snowLog) and falls back to its own documented local storage keys. It does not access parent.document or navigate the parent window.
- app-templates/html-app-template.html and its README explicitly prohibit parent.document, top.location, and history.back(); outer-shell navigation remains the shell responsibility.

### Dynamic DOM and lifecycle hotspots

- desktop.js: observes app/widget insertion and source-bin changes; collects generated desktop entries and refreshes layout state.
- theme.js: observes app-grid mutations and decorates newly registered app entries.
- theme-preview.js: observes theme pane input/change and wallpaper image src changes to refresh the iframe preview.
- css-presets.js: scans known theme controls and observes later DOM insertions; its scan is bounded to registered control selectors.
- image-picker.js: observes the file input disabled attribute to keep its trigger synchronized.
- memory.js: observes app-screen lifecycle changes so dynamically mounted memory UI is refreshed.
- calendar.html: observes the calendar month subtree and background image source to refresh derived presentation state.

### Runtime-generated markup and selector coupling

- Settings, desktop, chat tools, MCP, worldbook, memory, music, tarot, theater and widget modules generate parts of their UI with innerHTML or createElement, then bind handlers using IDs/classes from those templates.
- These are owner-local contracts, not evidence that the selector graph is mechanically complete. Keep user data escaped or inserted through textContent; do not rename selectors, consolidate CSS, or extract shared runtimes as part of this audit.
- The verified inventory is a bounded hotspot map. It does not parse every template literal, computed selector, generated CSS selector, or runtime branch. A full selector graph is deferred until a concrete refactor requires it; current CI covers literal resource references and inline-script syntax, not every runtime selector relationship.
