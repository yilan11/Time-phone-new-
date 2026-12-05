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
10. `schedule-widget.css` — timetable widget styling.

The stylesheet order is a cascade contract, not an arbitrary list. A selector or token change must be checked against later overrides, especially `desktop.css`, `theme.css` and `ins.css`.

The shell loads 31 external local classic deferred scripts (plus one synchronous inline preview script) at `af0939c` (including `comm-idb.js`, `comm-read-contract.js`, and the timetable record, calendar record and calendar photo store contracts). Their exact order is recorded in `ARCHITECTURE_MAP.md`; it is an implicit runtime contract because these are classic scripts sharing globals.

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

- `desktop.js` is now the sole runtime owner of `snowfall-desktop-layout-v4`, including retired-widget cleanup. `widgets-ins.js` no longer mutates the desktop layout. The adopted checker enforces literal desktop-layout key writes; dynamic paths require tests and review.
- `desktop.css` and `ins.css` both style desktop/widget surfaces; ownership is not yet cleanly partitioned.
- The `#app-calendar` iframe is read by `desktop.js` to update the calendar widget.
- `theme.js` is now the sole owner of `little-phone-beauty-v1`; `theme-parts.js` uses `window.snowfallTheme.getGlobalCSS()` for export and `setGlobalCSS()` for theme-file import. For a file with global CSS, it obtains `captureGlobalCSSRollback()` before the first write and invokes the callback if the import fails.
- `theater.html` reuses the shared `docx-reader.js`; this shared script is not an app-shell-only dependency.
- `calendar.html` and `calendar-snow.html` have overlapping styling/markup but remain separate behavior contracts.

## 6. Remaining work

1. Generate a complete literal selector inventory from all JavaScript, inline scripts, templates and CSS.
2. Trace selectors built with string concatenation and `innerHTML`, not only template literals.
3. Map each iframe's owning app module, navigation route, CSS scope and storage keys.
4. Add architecture checks for broken local HTML/CSS/script references and known protected selectors only after the inventory is validated.
5. Keep CSS consolidation separate from business-state ownership changes.

This document records observed dependencies, not a target design. Re-verify against current code before each migration.


## 7. Standalone photo-widget implementation (historical candidate audit; #61 adopted the shared runtime)

- `widgets/pw.html`, `widgets/pl.html` and `widgets/dc.html` had byte-identical inline JavaScript (2,142 bytes), differing only in the fallback root selector.
- PR #1 proposed extraction into `widgets/photo-widget-runtime.js`, but PR #4 excluded it. At `b26957f2` the three pages still have individual inline scripts and the shared file is absent. Their fail-closed changes from PR #48 must be included in any fresh equivalence audit.
- Preserve each page's artwork, markup, layout, storage keys, standalone URL and iframe contract. The previous candidate was rebaselined before adoption in #61; use the current shared runtime and the later adoption evidence below.
- Other widget pages (`lc`, `wk`, `nt`, `nw`) have distinct behavior and small local persistence helpers; no shared abstraction was justified in this pass.
- `app-templates/html-app-template.html` remains a generic starter template, not a runtime page.

## 8. Read-only communications consumer boundary

- `app.js` remains the owner of communications state and behavior and was not changed.
- `comm-read-contract.js` loads after `app.js` and before `worldbook.js`.
- The bridge exposes frozen contact snapshots (`id`, `name`, `avatar`, `group`), profile snapshots (`name`, `account`, `status`) and per-contact message snapshots (`text`, `mine`, `time`). No mutable source records or write methods are exposed.
- `worldbook.js`, `memory.js` and `wardrobe.js` consume `window.snowfallCommRead`; they no longer read `window.comm`, `comm.contacts` or `comm.profile` directly.
- `memory.js` uses `messageCounts(contactId, since, excludePrefix)` for list and detail counts. It returns frozen `{total, todo}` with zeroes for unavailable histories. Only summarization requests a selected contact’s `messages(contactId)` and the display name from `profile()`; the other consumers request only contact metadata/profile fields.
- The adopted checker enforces the three selected read-only consumers and the registered script order; it does not prove every dynamic call. A Playwright contract verifies contact, message and profile snapshot immutability and separation from source records.

The bridge is intentionally read-only and does not create a new communications API for writes. `profiles.js` and `masks.js` still have explicit write integrations and remain outside this read-only migration. Any future consumer needing mutations must use an explicitly reviewed owner operation rather than extending this snapshot contract.


## 9. Repository-wide module dependency graph (verified first-pass)

The runtime is a set of classic browser scripts, not an ES-module graph. This is a selected responsibility/consumer graph at `af0939c`, not a complete import graph. Shell containment means "loads"; directed arrows below mean consumer → provider, not execution order.

```text
Shell loads: index.html → classic deferred scripts (exact sequence below)
Read-only communications consumers:
  worldbook.js / memory.js / wardrobe.js → comm-read-contract.js → app.js
  app.js → comm-idb.js (full-history persistence)
  settings.js → app.js (privileged API and communications backup owner operations)
  profiles.js → masks.js (deferred reference editor), docx-reader.js
Desktop and theme:
  desktop.js → desktop-widgets.js / widgets-ins.js / schedule-widget.js
  schedule-widget.js → apps/schedule/record.js
  theme-parts.js → theme.js
  theme-preview.js → theme.js / theme-parts.js / settings.js (status-bar read API)
Independent documents:
  calendar.html / calendar-snow.html load apps/calendar/record.js then runtime.js
  apps/calendar/runtime.js → apps/calendar/record.js
  calendar.html photo UI → apps/calendar/photo-store.js
  settings.js → apps/calendar/record.js / apps/calendar/photo-store.js
  schedule.html loads apps/schedule/record.js then schedule.js
  schedule.js / settings.js → apps/schedule/record.js
  theater.html → docx-reader.js
  notes-demo.html loads notes-demo.js + notes-demo.css
  widgets/index.html hosts independent pw/pl/dc/lc/wk/nt/nw.html
  pw/pl/dc pages load widgets/photo-widget-runtime.js
  app-templates/html-app-template.html is a template, not a runtime entrypoint
Separate service:
  mcp-proxy/server.js (Node HTTP → fixed HTTPS host allowlist)
```

This is a responsibility graph, not a complete symbol-level call graph. Dynamic global lookups, callbacks registered by generated markup, and inline script behavior remain under audit.

### Main-shell load-order contract

The verified `index.html` external deferred script sequence at `af0939ccba5adbf7f65bd7cb6aabaaafd33f9bcc` is:

1. `kk-knowledge.js`
2. `apps/schedule/record.js`
3. `apps/calendar/record.js`
4. `apps/calendar/photo-store.js`
5. `settings.js`
6. `mcp.js`
7. `comm-idb.js`
8. `app.js`
9. `comm-read-contract.js`
10. `docx-reader.js`
11. `worldbook.js`
12. `memory.js`
13. `wardrobe.js`
14. `snowfall.js`
15. `wallet.js`
16. `vendor/qrcode.js`
17. `profiles.js`
18. `masks.js`
19. `nav.js`
20. `chat-tools.js`
21. `music.js`
22. `desktop-widgets.js`
23. `widgets-ins.js`
24. `schedule-widget.js`
25. `desktop.js`
26. `theme.js`
27. `theme-parts.js`
28. `theme-preview.js`
29. `css-presets.js`
30. `gomoku.js`
31. `image-picker.js`

The count is 31 external scripts. All are classic deferred scripts; declaration order is preserved at execution. The additional inline preview script executes synchronously during parsing and is not counted in the deferred sequence. A change to this order or execution mode requires compatibility review and browser coverage for affected consumers.

## 10. Persisted-state ownership matrix

"Owner" below means the module that defines the domain's normal read/write behavior. Generic backup/import/export orchestration in `settings.js` is a privileged cross-domain operation and does not make it the domain owner. The list is based on static code/document inspection; exact serialized schemas and every historical migration path are not yet fully documented.

| Namespace / key | Canonical runtime owner | Readers / integrations | Status |
|---|---|---|---|
| `little-phone-demo-v1` (plus legacy communication keys recorded in map) | `app.js` | shell UI; protected communications domain | Protected; schema audit deferred |
| `little-phone-api-v1` | `app.js` (normal API config state/save/clear owner; exposes `snowfallApiConfig.restoreRaw()` for backup apply; `restoreRawForRollback()` for rollback) | chat and story request paths; `settings.js` delegates privileged restore through owner API | Canonical runtime owner is `app.js`; backup apply uses `restoreRaw()` and rollback uses `restoreRawForRollback()` |
| `snowfall-desktop-layout-v4` | `desktop.js` | desktop renderer; widget factories | Single-owner migration complete; v3 migration retained |
| `snowfall-inswidgets-v1` | `widgets-ins.js` | Ins widget factories | Module-local owner |
| `little-phone-beauty-v1` | `theme.js` | `theme-parts.js` through `window.snowfallTheme` | Single-owner migration complete |
| `snowfall-css-presets-v1` | `css-presets.js` | CSS preset UI | Module-local owner |
| `snowfall-theme-sets-v1` | `theme-parts.js` | theme set import/export UI | Module-local owner |
| `snowfall-statusbar-v1` | `settings.js` | `theme-preview.js` via `snowStatusBar.isShown()` | Adopted owner/read contract |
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
| `snowfall-app-timetable-v1` | `schedule.js` | `schedule-widget.js` (read-only), settings preflight uses `apps/schedule/record.js` | Canonical validation; legacy input retained |
| `schedule.calendar.v1`, `schedule.calendar.preferences.v1`, `schedule.reminded.date` | `apps/calendar/runtime.js` | both calendar variants; `desktop.js` preference read; settings preflight uses `apps/calendar/record.js` | Shared record contract; both variants must remain compatible |
| IndexedDB `snowfall-calendar-photo-v1` / `images` / `background` | `apps/calendar/photo-store.js` | photo calendar UI; settings export/restore/compensation | One I/O owner; snow-only page does not load it |
| `pwImg1`, `pwImg2`, `pwName1`, `pwName2`, `plImg1`, `plImg2`, `plTxt`, `dcImg1`, `dcImg2` | `widgets/photo-widget-runtime.js` | distinct pw/pl/dc variants | Nine literal keys; per-page behavior retained |
| `rain_theater_studio_v1`, `snowfall-theater-char-v1` | `theater.html` | theater UI | Independent document owner |
| `tarot_history_v1`, `tarot_daily_v1`, `tarot_flip_v1`, `tarot_spreads_v1`, `tarot_interp_v1` | `tarot.html` | tarot UI | Independent document owner |
| `nwText`, `nwColor` | `widgets/nw.html` | widget preview shell | Page-local owner; no shared schema established |

### Ownership exceptions and high-risk seams

- `settings.js` backup import coordinates multi-domain writes. The `little-phone-api-v1` key now uses `app.js` owner API for both apply and rollback; communications delegates through its owner API, calendar photo through its store; other application-owned localStorage keys still use generic cross-domain writes. Before broadening owner-mediated restore, define per-domain validation and rollback behavior.
- `little-phone-api-v1` normal writes are owned by `app.js`; `settings.js` backup restore delegates through `snowfallApiConfig.restoreRaw()` and rollback through `restoreRawForRollback()`. API-key retention and owner rollback are covered by browser contracts.
- `profiles.js` has explicit communication linkage writes. The read-only bridge is for read consumers only; it must not be expanded into an unreviewed write API.
- `desktop.js` reads `schedule.calendar.preferences.v1` from the calendar domain. Treat this as a narrow cross-document read contract.
- The shared photo runtime adopted in #61 owns the nine photo keys; other standalone widgets retain their page-local owners. Keep intentional per-page keys and distinct behavior.

## 11. Public global interface inventory (observed)

| Provider | Public global(s) observed | Main consumers / notes |
|---|---|---|
| `settings.js` | `snowTime`, `snowSubApi`, `snowLog`, frozen `snowStatusBar.isShown()` | app clock, API configuration, diagnostics and theme-preview status-bar read |
| `apps/schedule/record.js` | frozen `snowfallTimetableRecord` | schedule page, schedule widget, settings validation |
| `apps/calendar/record.js` | frozen `snowfallCalendarRecord` | calendar runtime and settings validation |
| `apps/calendar/photo-store.js` | frozen `snowfallCalendarPhotoStore` | photo calendar and privileged settings restore/rollback |
| `comm-idb.js` | `snowfallCommIDB` | app full-history I/O |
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
| `schedule-widget.js` | `snowScheduleWidget` | desktop timetable factory |
| `theme.js` | `snowfallTheme` (including read-only `validRecord(value)`), `snowfallThemePreview` | theme-parts, theme-preview; settings backup preflight after shell load |
| `theme-parts.js` | frozen `snowThemeParts` (including read-only `validRecord(key,value)`), `snowDesktopParts` | theme editing/export surfaces; data() returns detached JSON snapshot; settings raw-record preflight after shell load |
| `music.js` | `snowfallMusic` | music UI |
| `nav.js` | `snowNavBack` | navigation |
| `chat-tools.js` | `snowTranslate`, `snowChatSettings` | chat UI |
| `snowfall.js` | `snowfallSplash` | splash lifecycle |
| `wallet.js` | `walletOpen` | wallet navigation |
| `gomoku.js` | app-local handlers | shell DOM integration |
| `image-picker.js` | app-local event integration | shared image picker behavior |

This table is an observed high-impact interface list, not a complete enumeration of every assigned `window` property. A future static extractor should generate the complete assignment/read graph and detect undeclared cross-module globals.

## 12. Audit confidence and next closure gates

**Verified in this pass:** Git tree (120 entries, not truncated); main-shell script/style/iframe references; key runtime storage reads/writes in the shell modules; current ownership of desktop layout and theme state; read-only communications consumers; independent HTML roots; current CI checks attached to the branch HEAD.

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
- `calendar.html` uses the canonical photo store for IndexedDB `snowfall-calendar-photo-v1`, object store `images`, record key `background`. It stores the Blob separately from schedule JSON; settings already includes it as the v1 backup's top-level `calendarPhoto` typed data URL (or null). Do not classify it as localStorage or expand the backup format without review.
- `theater.html` owns `rain_theater_studio_v1`, `snowfall-theater-char-v1` and `theater_theme`. It exposes a page-local `window.rain.storage` adapter backed by that document's localStorage, plus host-facing role/AI/context callbacks.
- `tarot.html` uses a `RAIN` adapter when present and falls back to localStorage. Its known keys are `tarot_history_v1`, `tarot_daily_v1`, `tarot_flip_v1`, `tarot_spreads_v1` and `tarot_interp_v1`.
- At current main, `pw.html`, `pl.html` and `dc.html` each own their inline persistence implementation and `data-k` keys; no shared runtime is present. The keys are listed in the ownership matrix and must not be collapsed across pages.
- `widgets/nt.html` stores `ntText`; `widgets/wk.html` stores `wkTitle` and a dynamically generated `wkDone-YYYY-M-D` week key; `widgets/nw.html` stores `nwText` and `nwColor`. `widgets/lc.html` has no direct localStorage access in its current HTML.

This pass did not inspect every data transformation or validate every standalone schema. It establishes where storage exists and which page/module owns the write path, not a normalized schema definition.

## Main reconciliation — 2026-12-03

- `comm-idb.js` loads before `app.js`; `comm-read-contract.js` loads after it. Settings backup delegates to `snowfallCommStore.exportRaw()` / `restoreRaw()`. See the storage inventory for the two-tier representation.
- PR #9 already proposes all-page HTML/CSS references and inline script validation. Review/rebase it on the current image checks instead of creating a parallel checker. Dynamic references and selector ownership remain open.

### All-page guardrail candidate — 2026-12-03

This branch integrates the applicable PR #9 reference/inline syntax checks and PR #1 selected owner/bridge checks into the existing checker, retaining main's image checks. The checker resolves literal resource attributes and CSS references relative to their containing file, ignores external/dynamic URLs, and checks every HTML page's inline JS. It checks literal localStorage writes for three established keys, not general data flow. Generic backup writes, aliases, computed keys, srcset and dynamic selectors remain outside its proof. CI also runs negative/positive fixture tests. Adoption and test results are pending review; no runtime behavior changes.

## Main adoption boundary

Normative new-code placement and dependency direction are in AGENT_GUIDE.md; this inventory remains evidence, not an alternate policy. PR #54 includes the all-page literal reference and narrow owner/consumer guardrails; photo-widget migration and complete AST/global/selector dependency analysis remain separate. Verify current main and the actual checker before relying on any rule.

## Hosting dependency checkpoint — 2026-12-03

Scanned fixed main `cc030c4` and deployed source `5f03b3c` for literal URLs targeting the known hosting domains. Enumerated 56 and 63 tracked application text paths respectively (HTML, JS, CSS, JSON, webmanifest, SVG; deduplicated by Git blob to 66 reads). No matching literal host URLs found after PR #56. Excluded vendor, tests, scripts, docs, CI and package lockfiles. This is a bounded textual source audit, not proof of no external dependency: constructed URLs, private generated artifacts, user-configured URLs, third-party/vendor behavior and external consumers of old sites remain unverified. No platform shutdown authorized. Schedule/widget-fit remain unique to deployment source; retain a single integration backlog rather than independent feature branches.

## Timetable integration — adopted #59 (historical audit, 2026-12-03)

Source: deployed `5f03b3c`; main integration based on the protected post-release checkpoint. `index.html` embeds `schedule.html`, which owns `schedule.js` and `schedule.css`. `schedule-widget.js` loads before `desktop.js` and exposes `snowScheduleWidget.create()` / `refresh()`; desktop uses the widget factory, while the widget reads `snowfall-app-timetable-v1` without writing it. The timetable page exposes a cloned test/debug snapshot via `__snowTimetable.get()`. Background asset `snowfall-assets/schedule-bg.jpg` is local. The separate widget-fit CSS override is not included. Existing independent validators and redraw callback lifecycle are follow-up audit targets; no public contract or data format change in this candidate.

### Timetable record boundary — adopted #59

`apps/schedule/record.js` owns the pure deployed-v1 record validation, time syntax and key/version constants; no storage or UI access. Loaded before `settings.js` and `schedule-widget.js` in the shell and before `schedule.js` in the standalone page. The page, read-only widget and privileged backup preflight use the frozen `snowfallTimetableRecord` contract. Deleted original page validator definitions and widget's partial record predicate. The page remains sole normal writer; backup coordinator remains privileged. No background persistence or backup format change in this batch. Adopted by #59; see PROGRESS.md for CI.

### Timetable widget lifecycle and guardrail — adopted #59

Desktop `items` owns mounted instances including hidden pages; `desktop-widgets.js` owns the temporary live previews and removes/replaces their containers. The schedule widget now associates nodes with draw callbacks using a WeakMap and refreshes only connected original nodes; removed/abandoned previews and drag clones are not scheduled, and reattached instances remain eligible. No separate strong instance registry. Direct draw API remains unchanged. Existing checker adds timetable literal-write ownership and canonical consumer/order checks for both entrypoints; generic backup writes, aliases and dynamic keys are not statically proven. Positive/negative fixtures and browser lifecycle coverage added; adopted by #59.

### Deployed widget-fit cascade audit (baseline candidate)

The deployed overlay loads after desktop.css, theme.css, ins.css and schedule-widget.css. Its scopes cover mini-calendar, generic desktop card type, memo lined background, large text/panel, home art/time/quote, music and Ins widget typography/image fit. Most declarations modify existing desktop.css or ins.css owners. Preserve scoped #home/.widget-live precedence (notably over narrow container rules), circular panel avatar and vinyl label, and user inline background override. Shared Ins header also serves schedule widget. Do not move or edit communications rules in ins.css. Staged overlay only to establish a tested baseline; planned deletion on the same branch before review.

### Widget-fit owner consolidation — adopted #60

Verified baseline `c7ee48a` 155/155. Responsive rules now reside in existing desktop.css card/appearance owners and ins.css list/polaroid/vinyl owners; removed widget-fit.css and shell link. Retained scoped typography specificity for home and live previews versus fallback rules for other contexts; retained deployed ancestor-relative memo background sizing, inline look precedence, and app vinyl versus widget vinyl fit. Shared Ins headers remain used by timetable. No communications CSS edits. Existing checker rejects resurrection of the retired root overlay; this is not a complete cascade analysis. Adopted by #60 after CI and review.

### Photo runtime migration — adopted #61

On rebaseline `18b784e`, exact current-main implementations passed all 135 browser tests, including raw key backup round-trip, reset, charset, direct/iframe and failed image writes. The three entrypoints now load the same local `widgets/photo-widget-runtime.js` using explicit `data-photo-widget` variants. Shared runtime owns persistence, text input/paste/blur, compression, validation and failure controls; original inline scripts deleted. Per-page root, key/reset order, default text, warning copy/classes/attribute, artwork and CSS remain unchanged. No new globals or data format. Settings retains its existing stricter generic backup image predicate (different accepted shapes; not broadened in this equivalence batch). Added narrow checker rules for exactly one executable runtime script and variant, nine literal-key owners; dynamic writes and backup coordinator still require tests. Adopted by #61 after CI and review.

## Calendar common runtime — adopted #63

At exact first-stage main `7bb1dbd`, the first executable inline script in both calendar documents is identical (19,057 JS string code units). Extract that script unchanged to `apps/calendar/runtime.js`, load synchronously at the original bottom-of-document position in both pages; no new globals or module loader. Keep the additional photo-storage and contrast scripts in `calendar.html` intact. Both pages continue sharing the three original keys, rain adapter behavior, reminders and localStorage fallback; desktop preference read and settings backup are unchanged. CI guard requires each entrypoint to reference the same runtime once and rejects inline use of the three core key literals or unauthorized literal writes. This is not a complete data-flow or event-handler audit. Both URLs, DOM, CSS, photo feature distinction remain separate. Adopted by #63; subsequent #66 and #67 change the validator and photo I/O boundaries, not the two-entrypoint distinction.

## Desktop/theme/settings boundary audit — adopted #64

Read exact first-stage main `7bb1dbd` sources desktop, desktop-widgets, widgets-ins, theme, theme-parts, theme-preview, css-presets, settings and shell. Verified desktop consumes widget factory APIs and time/quote APIs; theme-parts consumes theme global CSS API; preview consumes theme preview and section-draft APIs. Desktop captures snowfallWidgetUI during initialization; other factories must remain available before desktop. Settings owns the statusbar record but preview duplicated raw parsing; candidate migrates preview to frozen read-only `snowStatusBar.isShown()` from settings, which uses existing statusShown/jget behavior, no new persistence. Default true on absent/invalid data; no rewrite. Enforce selected shell order and statusbar literal-write ownership/preview consumer rule. The audit found mutable references in `snowThemeParts.data()` and GROUPS; #65 subsequently encapsulated them after consumer review. No protected communications or CSS changes. Search results and selected files are bounded evidence, not complete dynamic dependency graph.

## Phase 3 theme section encapsulation — adopted #65

At main `5862df8`, searched named globals; production caller `theme-preview.js` uses `snowThemeParts.apply/draft`; browser tests use `save`. No repository consumer of legacy `snowDesktopParts` or direct `data()/GROUPS/PARTS` mutation found in the indexed search. Retain all public names and shapes for compatibility; recursively freeze the fixed definition registry, freeze both API objects, `data()` returns a detached JSON snapshot. `saveGroup` validates existing candidate, serializes once, validates parsed snapshot, persists exact serialized value, publishes only detached persisted record. Unknown JSON fields preserved under existing merge precedence. No changes to selectors, UI, storage keys/schema, imports/rollback choreography or communications behavior. Browser tests enforce snapshots, definitions, nested input alias isolation and failed serialization; add reviewed statusbar schema cases. Static rules remain narrow; dynamic/external consumers not exhaustively proven.

## Phase 3 calendar record contract — adopted #66

Pure frozen `snowfallCalendarRecord` (`apps/calendar/record.js`) precedes runtime in both calendar pages (classic sync), and settings in shell (classic defer). Contains existing runtime date and record validation, no DOM, storage or adapter calls. Backup preflight delegates three calendar keys; missing owner fails closed. Remove duplicate settings date/preferences/event predicates, keep runtime UI normalization and exact write paths. Pin selected dependency and modes with fixtures.

## Calendar photo store boundary — adopted #67

`apps/calendar/photo-store.js` provides frozen `snowfallCalendarPhotoStore` to the photo calendar (sync before its inline consumer) and settings (defer before settings). Snow-only calendar does not load it. The owner holds the existing database/store/key, awaits transaction completion and rejects blocked opens. Normal save validates the same image types/20 MB cap; privileged backup rollback preserves exact raw record including malformed falsy values, with a separate presence flag distinguishing missing from stored undefined. UI protection/reset and backup envelope/compensating sequence stay with existing callers. Narrow literal DB and selected dependency checks, not complete dataflow.
