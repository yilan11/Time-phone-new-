# Architecture map — 2026-11-29 baseline

Base: `fix/first-round-bugfix-2026-11-29` / `b708386`. Evidence only; not target design.

## Runtime
- `index.html` is the main shell: classic deferred scripts + global CSS. No root package/build/test/lint/TS config or module loader.
- Main script order (26 deferred classic scripts): `kk-knowledge`, `settings`, `mcp`, `app`, `comm-read-contract`, `docx-reader`, `worldbook`, `memory`, `wardrobe`, `snowfall`, `wallet`, `vendor/qrcode`, `profiles`, `masks`, `nav`, `chat-tools`, `music`, `desktop-widgets`, `widgets-ins`, `desktop`, `theme`, `theme-parts`, `theme-preview`, `css-presets`, `gomoku`, `image-picker` (all `.js`). Order is an implicit contract. See `DEPENDENCY_INVENTORY.md` for the full dependency and ownership map.
- Standalone pages: `calendar.html`, `calendar-snow.html`, `theater.html`, `tarot.html`, `notes-demo.html`, `schedule.html`, `widgets/*.html`. The two calendar variants share the event/month/reminder data contract; `calendar.html` additionally has photo-background controls and IndexedDB database `snowfall-calendar-photo-v1` (object store `images`, record `background`). Keep their entrypoints distinct.
- `mcp-proxy/` is a separate Node >=18 service.

## Responsibility boundaries
| Area | Files |
|---|---|
| Shell/communications (protected) | `index.html`, `app.js` |
| Settings/API/MCP/logging | `settings.js`, `mcp.js`, `kk-knowledge.js` |
| Shared document parsing | `docx-reader.js` |
| Character/prompt data | `profiles.js`, `masks.js`, `wardrobe.js`, `worldbook.js`, `memory.js` |
| Navigation/chat helpers | `nav.js`, `chat-tools.js` |
| Desktop/widgets/splash | `desktop.js`, `desktop-widgets.js`, `widgets-ins.js`, `snowfall.js` |
| Theme system | `theme.js`, `theme-parts.js`, `theme-preview.js`, `css-presets.js`, CSS |
| Other apps | `music.js`, `wallet.js`, `gomoku.js`, `image-picker.js` |
| Backend | `mcp-proxy/server.js` |

## Observed coupling / ownership risks
- `profiles.js` loads before `masks.js` but consumes `window.snowRefEditor` only when a profile detail is opened. A Playwright browser contract verifies both APIs are available and the mask-owned reference editor renders after all deferred scripts load.
- `wardrobe.js` consumes `snowDocx` and `snowMasks`; theme modules consume document/API/log/navigation globals.
- `desktop.js` invokes factories from `widgets-ins.js`; desktop layout persistence and retired-widget normalization are owned by `desktop.js` only. `widgets-ins.js` owns only its Ins widget data.
- `theme.js` is the sole owner of `little-phone-beauty-v1`; `theme-parts.js` reads/writes the global CSS through `window.snowfallTheme.getGlobalCSS()` / `setGlobalCSS()`.
- `app.js` remains the protected communications state owner. Read-only consumers `worldbook.js`, `memory.js` and `wardrobe.js` use `comm-read-contract.js` (`window.snowfallCommRead`) for frozen contact/profile/message snapshots; none reads mutable `window.comm` state directly.
- `app.js` is the canonical runtime owner of `little-phone-api-v1`; `settings.js` reads its summary and generic backup restore writes the serialized key before a full reload. API-key retention and restore behavior need contract tests; do not describe this as two normal save owners.
- `settings.js` performs generic backup restore writes across domain keys; future hardening must preserve backup compatibility and guarantee no partial data loss.

## Storage key inventory

The key list below is an index only. See [Storage Schema & Migration Inventory](STORAGE_SCHEMA_INVENTORY.md) for per-domain shapes, owners, validation behavior, migration triggers, backup coverage and open risks.
| Key | Access |
|---|---|
| `little-phone-communications-v1`, `little-phone-demo-v1`, `little-phone-encounter-v1` | `app.js` |
| `little-phone-api-v1` | `app.js`, `settings.js` |
| `snowfall-desktop-layout-v4` | `desktop.js` (canonical owner; retired `letter` records normalized on read) |
| `snowfall-desktop-layout-v3` | `desktop.js` migration |
| `snowfall-inswidgets-v1` | `widgets-ins.js` |
| `snowfall-worldbook-v1`, `snowfall-memory-v1`, `snowfall-wardrobe-v1` | respective modules |
| `snowfall-char-profiles-v1`, `snowfall-masks-v1` | `profiles.js`, `masks.js` |
| `snowfall-music-v1`, `snowfall-mcp-v1`, `snowfall-api-presets-v1` | respective modules; secret audit |
| `snowfall-errorlog-v1`, `snowfall-time-v1` | `settings.js` |
| `snowfall-css-presets-v1`, `snowfall-theme-sets-v1` | `css-presets.js`, `theme-parts.js` |
| `little-phone-beauty-v1` | `theme.js` (canonical owner; theme-parts uses the owner API) |
| `snowfall-wallet-v1`, `snowfall-gomoku-v1`, `snowfall-app-notes-demo-v1`, `snowfall-app-timetable-v1` | respective modules |
| `schedule.calendar.v1`, `schedule.calendar.preferences.v1`, `schedule.reminded.date` | `calendar.html`, `calendar-snow.html`; preferences also read by `desktop.js` |
| `snowfall-statusbar-v1` | `theme-preview.js` |
| `snowfall-calendar-photo-v1` | `calendar.html` IndexedDB (`images` / `background`), not localStorage |
| `rain_theater_studio_v1`, `snowfall-theater-char-v1`, `theater_theme` | `theater.html` |
| `tarot_history_v1`, `tarot_daily_v1`, `tarot_flip_v1`, `tarot_spreads_v1`, `tarot_interp_v1` | `tarot.html` |
| `nwText`, `nwColor` | `widgets/nw.html` |
| `ntText` | `widgets/nt.html` |
| `wkTitle`, `wkDone-YYYY-M-D` | `widgets/wk.html` |
| `pwImg1`, `pwImg2`, `pwName1`, `pwName2` | `widgets/pw.html` |
| `plImg1`, `plImg2`, `plTxt` | `widgets/pl.html` |
| `dcImg1`, `dcImg2` | `widgets/dc.html` |

## Duplicate binaries
The first-pass duplicate-image audit found ten byte-identical but unreferenced copies. Removed the root-level duplicates for `accent-marks.png`, four cat sprites, `paw-print.png`, `soft-dot.png`, `sparkle.png`, and `star-outline.png`, plus unused `snowfall-assets/blue-panel-avatar.png`. Canonical `snowfall-assets/` paths remain referenced by `index.html`/`desktop-widgets.js`. The current tracked image tree has no remaining byte-identical duplicate blobs; future binary deduplication still requires a reference audit.

All non-vendor JS passed individual `node --check` at the baseline. The repository now has a Playwright CI suite for shell/standalone smoke tests and selected storage contracts. `STORAGE_SCHEMA_INVENTORY.md` records the current persisted-data contracts and migration register; coverage is expanding domain by domain and is not yet exhaustive. The app still has no root build/bundling system. Do not change communications behavior, persisted schemas, API payloads, backup formats or global contracts without compatibility tests. Do not merge this branch into `main`.
