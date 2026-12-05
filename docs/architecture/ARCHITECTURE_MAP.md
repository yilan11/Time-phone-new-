# Architecture map — 2026-11-29 baseline

Original baseline: `fix/first-round-bugfix-2026-11-29` / `b708386`. Reconciled main snapshot for phase 3 owners and shell script order: `af0939ccba5adbf7f65bd7cb6aabaaafd33f9bcc` (2026-12-04); other inventory rows retain their earlier audit scope. Evidence only; not target design.

## Runtime
- `index.html` is the main shell: classic deferred scripts + global CSS. No root package/build/test/lint/TS config or module loader.
- Main script order: `kk-knowledge`, `apps/schedule/record`, `apps/calendar/record`, `apps/calendar/photo-store`, `apps/tarot/record`, `settings`, `mcp`, `comm-idb`, `app`, `comm-read-contract`, `docx-reader`, `worldbook`, `memory`, `wardrobe`, `snowfall`, `wallet`, `vendor/qrcode`, `profiles`, `masks`, `nav`, `chat-tools`, `music`, `desktop-widgets`, `widgets-ins`, `schedule-widget`, `desktop`, `theme`, `theme-parts`, `theme-preview`, `css-presets`, `gomoku`, `image-picker` (all `.js`). Order is an implicit contract.
- Standalone pages: `calendar.html`, `calendar-snow.html`, `theater.html`, `tarot.html`, `notes-demo.html`, `schedule.html`, `widgets/*.html`.
- `mcp-proxy/` is a separate Node >=18 service.

## Responsibility boundaries

New-feature placement is defined in [AGENT_GUIDE.md](AGENT_GUIDE.md); this table maps existing owners, not proposed file moves.
| Area | Files |
|---|---|
| Shell/communications (protected) | `index.html`, `app.js`, `comm-idb.js`, `comm-read-contract.js` |
| Main API configuration | `app.js` (owner), `settings.js` (UI/restore coordination) |
| Settings/backup/logging | `settings.js` |
| MCP/knowledge | `mcp.js`, `kk-knowledge.js` |
| Standalone calendar | `apps/calendar/runtime.js` shared core; `apps/calendar/record.js` canonical pure record contract; `apps/calendar/photo-store.js` photo IndexedDB owner; `calendar.html`, `calendar-snow.html` distinct entrypoints; photo UI/contrast stays in `calendar.html` |
| Standalone tarot/theater/notes | `tarot.html` and shared `apps/tarot/record.js`, `theater.html`, `notes-demo.*` |
| Standalone timetable | `schedule.html`, `schedule.js`, `schedule.css`, `apps/schedule/record.js` (shared record contract); `schedule-widget.js` is a read-only desktop consumer |
| Standalone widgets | `widgets/*.html` and `widgets/index.html` preview; `widgets/photo-widget-runtime.js` owns shared pw/pl/dc behavior |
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
- `desktop.js` owns desktop layout persistence; `widgets-ins.js` supplies widget factories.
- `theme.js` owns global CSS persistence; `theme-parts.js` owns section records and complete-theme sets; `css-presets.js` owns CSS presets. `theme-parts.js` uses the global CSS owner API, exposes frozen definitions/APIs and detached JSON data snapshots. `theme-preview.js` reads statusbar visibility through the settings-owned API.
- `worldbook.js`, `memory.js` and `wardrobe.js` use `snowfallCommRead` instead of direct communications state.
- `app.js` coordinates communications startup/persistence and backup; `comm-idb.js` implements full-history IndexedDB I/O and snapshot helpers. The read bridge does not own writes.

## Storage key inventory (static; schemas not yet audited)
| Key | Access |
|---|---|
| `little-phone-communications-v1`, `little-phone-communications-v1-legacy-backup`, `little-phone-demo-v1`, `little-phone-encounter-v1` | `app.js` | 
| IndexedDB `snowfall-comm-v1` / `kv` / `comm` | `comm-idb.js` I/O, `app.js` lifecycle |
| `little-phone-api-v1` | `app.js`; settings uses owner apply/rollback methods |
| `snowfall-desktop-layout-v4` | `desktop.js` |
| `snowfall-desktop-layout-v3` | `desktop.js` migration |
| `snowfall-inswidgets-v1` | `widgets-ins.js` |
| `snowfall-worldbook-v1`, `snowfall-memory-v1`, `snowfall-wardrobe-v1` | respective modules |
| `snowfall-char-profiles-v1`, `snowfall-masks-v1` | `profiles.js`, `masks.js` |
| `snowfall-music-v1`, `snowfall-mcp-v1`, `snowfall-api-presets-v1` | respective modules; secret audit |
| `snowfall-errorlog-v1`, `snowfall-time-v1` | `settings.js` |
| `snowfall-css-presets-v1` | `css-presets.js` |
| `snowfall-theme-sets-v1` | `theme-parts.js` |
| `little-phone-beauty-v1` | `theme.js`; theme-parts uses owner API |
| `snowfall-wallet-v1`, `snowfall-gomoku-v1`, `snowfall-app-notes-demo-v1` | respective modules |
| `snowfall-app-timetable-v1`, legacy `timetable.v1` | `schedule.js` writes new key only; schedule widget reads new key |
| IndexedDB `snowfall-schedule-bg-v1` / `images` | `schedule.js`; legacy `grid` and current `background` records |
| `schedule.calendar.v1`, `schedule.calendar.preferences.v1`, `schedule.reminded.date` | `apps/calendar/runtime.js` (both pages); record acceptance shared with backup via `apps/calendar/record.js`; preferences also read by `desktop.js` |
| IndexedDB `snowfall-calendar-photo-v1` / `images` / `background` | `apps/calendar/photo-store.js`; photo UI and privileged settings restore/rollback use owner API |
| `snowfall-statusbar-v1` | `settings.js` owns normal writes and reads; `theme-preview.js` uses read-only `snowStatusBar.isShown()` |
| `rain_theater_studio_v1`, `snowfall-theater-char-v1` | `theater.html` |
| `tarot_history_v1`, `tarot_daily_v1`, `tarot_flip_v1`, `tarot_spreads_v1`, `tarot_interp_v1` | `tarot.html` |
| `nwText`, `nwColor` | `widgets/nw.html` |

## Duplicate binaries
Resolved 2026-12-02 (branch `cleanup/duplicate-images-2026-12-02`): the nine unreferenced root-level copies and the unused `snowfall-assets/blue-panel-avatar.png` were deleted; all code references already pointed at `snowfall-assets/`. `scripts/check-architecture.mjs` now fails on byte-identical images and on missing local image references.

The original baseline passed individual JS syntax checks. Current main has Playwright browser tests and two CI workflows; there is still no root package/build/lint configuration. See PROGRESS.md for commit-specific CI evidence. Do not change communications behavior, persisted schemas, API payloads, backup formats or global contracts without compatibility tests. Architecture-only changes may enter main through an explicitly authorized and validated PR.

### #53 测试候选模块

主壳的慢网启动归 modules/desktop-boot，浏览器返回归 modules/history-nav，流式偏好与直连归 modules/reply-stream，待取回列表和断线恢复归 modules/reply-jobs。app.js 继续拥有通讯写入。cloud-functions/api/reply-job.js 把 EdgeOne Blob 接到同目录树内的任务核心。公开接口、依赖顺序和回滚见 ADR-0006。
