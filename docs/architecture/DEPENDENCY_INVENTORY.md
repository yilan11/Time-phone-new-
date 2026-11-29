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

The shell loads 25 deferred local scripts. Their exact order is recorded in `ARCHITECTURE_MAP.md`; it is an implicit runtime contract because these are classic scripts sharing globals.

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
