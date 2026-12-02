# Architecture map — 2026-11-29 baseline

Base: `fix/first-round-bugfix-2026-11-29` / `b708386`. Evidence only; not target design.

## Runtime
- `index.html` is the main shell: classic deferred scripts + global CSS. No root package/build/test/lint/TS config or module loader.
- Main script order: `kk-knowledge`, `settings`, `mcp`, `app`, `docx-reader`, `worldbook`, `memory`, `wardrobe`, `snowfall`, `wallet`, `vendor/qrcode`, `profiles`, `masks`, `nav`, `chat-tools`, `music`, `desktop-widgets`, `widgets-ins`, `schedule-widget`, `desktop`, `theme`, `theme-parts`, `theme-preview`, `css-presets`, `gomoku`, `image-picker` (all `.js`). Order is an implicit contract.
- Standalone pages: `calendar.html`, `calendar-snow.html`, `theater.html`, `tarot.html`, `notes-demo.html`, `schedule.html`, `widgets/*.html`.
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
- `profiles.js` consumes `snowRefEditor` from `masks.js`, but profiles loads first; verify call timing.
- `wardrobe.js` consumes `snowDocx` and `snowMasks`; theme modules consume document/API/log/navigation globals.
- `desktop.js` invokes factories from `widgets-ins.js`; both modules read/write `snowfall-desktop-layout-v4`.
- `theme.js` and `theme-parts.js` both touch `little-phone-beauty-v1`.
- `worldbook.js` reads `window.comm`, crossing into protected communications.

## Storage key inventory (static; schemas not yet audited)
| Key | Access |
|---|---|
| `little-phone-communications-v1`, `little-phone-demo-v1`, `little-phone-encounter-v1` | `app.js` |
| `little-phone-api-v1` | `app.js`, `settings.js` |
| `snowfall-desktop-layout-v4` | `desktop.js`, `widgets-ins.js` |
| `snowfall-desktop-layout-v3` | `desktop.js` migration |
| `snowfall-inswidgets-v1` | `widgets-ins.js` |
| `snowfall-worldbook-v1`, `snowfall-memory-v1`, `snowfall-wardrobe-v1` | respective modules |
| `snowfall-char-profiles-v1`, `snowfall-masks-v1` | `profiles.js`, `masks.js` |
| `snowfall-music-v1`, `snowfall-mcp-v1`, `snowfall-api-presets-v1` | respective modules; secret audit |
| `snowfall-errorlog-v1`, `snowfall-time-v1` | `settings.js` |
| `snowfall-css-presets-v1`, `snowfall-theme-sets-v1` | `css-presets.js`, `theme-parts.js` |
| `little-phone-beauty-v1` | `theme.js`, `theme-parts.js` |
| `snowfall-wallet-v1`, `snowfall-gomoku-v1`, `snowfall-app-notes-demo-v1`, `snowfall-app-timetable-v1` | respective modules (`schedule-widget.js` reads the timetable key read-only) |
| `schedule.calendar.v1`, `schedule.calendar.preferences.v1`, `schedule.reminded.date` | `calendar.html`, `calendar-snow.html`; preferences also read by `desktop.js` |
| `snowfall-statusbar-v1` | `theme-preview.js` |
| `rain_theater_studio_v1`, `snowfall-theater-char-v1` | `theater.html` |
| `tarot_history_v1`, `tarot_daily_v1`, `tarot_flip_v1`, `tarot_spreads_v1`, `tarot_interp_v1` | `tarot.html` |
| `nwText`, `nwColor` | `widgets/nw.html` |

## Duplicate binaries
Resolved 2026-12-02 (branch `cleanup/duplicate-images-2026-12-02`): the nine unreferenced root-level copies and the unused `snowfall-assets/blue-panel-avatar.png` were deleted; all code references already pointed at `snowfall-assets/`. `scripts/check-architecture.mjs` now fails on byte-identical images and on missing local image references.

All non-vendor JS passed individual `node --check`. Root browser automation/build/test/lint tooling is absent. Do not change communications behavior, persisted schemas, API payloads, backup formats or global contracts without compatibility tests. Do not merge this branch into `main`.
