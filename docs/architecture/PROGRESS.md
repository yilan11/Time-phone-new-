# Architecture governance progress

## Checkpoint — 2026-11-29
- Repository: `yilan11/Time-phone-new-` (trailing hyphen is significant).
- Base: `fix/first-round-bugfix-2026-11-29` at `b70838662e7d27bf67f68801b08d2e45e351a634`.
- Work branch: `architecture/governance-baseline-2026-11-29`.
- Isolated worktree: `/home/ubuntu/phone-architecture-worktree`.
- `main` untouched; communications behavior protected and unchanged.

### Completed
1. Created clean isolated worktree from first-round fix branch.
2. Enumerated tracked files and runtime entrypoints.
3. Confirmed no root package/build/test/lint configuration.
4. `node --check` passed for all non-vendor root/nested JS files.
5. Recorded script order, global APIs, cross-module references, storage namespaces, duplicate binary groups and protected scope.
6. Added architecture map, ADRs, task pool, static checker and CI workflow.
7. Extended the storage map to include calendar, theater, tarot and widget preview namespaces.
8. Added a README development entrypoint and explicit Agent collaboration constraints.

### Findings
- `desktop.js` and `widgets-ins.js` both write desktop layout state.
- Theme persistence spans `theme.js` and `theme-parts.js`.
- `worldbook.js` reads contacts through `window.comm`.
- Global APIs and script order are implicit.
- Identical images exist at multiple paths; calendar variants may differ.
- Browser regression automation is not configured.

### Validation status
`node scripts/check-architecture.mjs` passed: 25 local scripts, 9 stylesheets, 27 JavaScript files and 1 inline shell script checked. `git diff --check` passed. The GitHub Actions workflow is committed, but no workflow run is visible yet. Browser/e2e not run; Playwright/Puppeteer/jsdom and a browser binary are absent in the sandbox. No app runtime, persisted schema, or communications code changed in this checkpoint.

### Commits in this governance branch
- `1c7e9c0` — establish architecture baseline and static checks.
- `956d8d4` — extend standalone page storage inventory.
- `ce065b2` — record the standalone inventory checkpoint.
- `c5632d3` — add README development entrypoint and Agent rules.

### Next bounded candidate
Make desktop layout storage single-owner by moving retired-widget cleanup into `desktop.js` and removing the direct write from `widgets-ins.js`. This is deferred until a browser-level migration regression test can verify existing v4 layouts and legacy `letter` widget cleanup.


## Selective adoption checkpoint — 2026-11-30

- Repository: `yilan11/Time-phone-new-`.
- Integration branch: `integration/safe-adoptions-2026-11-30`, based directly on `main` at `1d88947a235a2ab5ea2275f48cde792aefae3322`.
- Current head at this checkpoint: `3721f5fb46ff7e7b8b18382b4f07e5e3dd44991a`.
- PR #4 remains Draft/open and unmerged. Formal `main` has not been modified.

### Selective changes and protection
- Adopted desktop layout storage-owner cleanup and theme global-CSS owner API with browser contracts.
- Added read-only communications consumer bridge; removed destructive KK-only filtering while preserving imported contacts, groups, history, profile links and unknown fields.
- Malformed communications storage now blocks both communications persistence and the coupled legacy app-snapshot write; raw values remain untouched pending recovery.
- Adopted transactional backup import/export for matched standalone widget/theater localStorage keys and calendar photo IndexedDB Blob, including secret redaction/preservation and compensating rollback. This is a best-effort compensating transaction across localStorage and IndexedDB, not an atomic cross-store database transaction; rollback failures are surfaced with exact affected keys.
- Added regression coverage for communications protection, backup rollback, photo bytes, API owner restore, desktop layout, theme storage and responsive shell geometry.

### Latest observed CI evidence
- Browser smoke run `46439915200`: completed / success (68+ tests; exact run summary is authoritative).
- Architecture checks run `46439915139`: completed / success.
- The earlier browser run for `127bf3f` failed only because a new test used a nonexistent `[data-go="feed"]` selector; the test was corrected to reload and assert the original raw snapshot, then both workflows passed on `3721f5f`.

### Remaining acceptance boundary
- Automated GitHub checks are green, but actual Android/mobile behavior has not yet been verified by the user.
- Keep PR #4 Draft and do not merge until user completes mobile acceptance and explicitly approves the merge.
- Deferred: theater dual-write behavior changes, photo widget runtime extraction, duplicate asset deletion, course timetable migration, and communications schema redesign.


## Duplicate image cleanup — 2026-12-02

- Branch: `cleanup/duplicate-images-2026-12-02`, based on `main` at `3b625bb`.
- Finding: `DEPENDENCY_INVENTORY.md` and `AGENTS.md` already described this cleanup as done, but `main` still contained ten byte-identical copies. The docs now match the tree.
- Deleted (all unreferenced; every source reference uses `snowfall-assets/`): root `accent-marks.png`, `cat-crouch.png`, `cat-front.png`, `cat-leap.png`, `cat-pat-reference.png`, `paw-print.png`, `soft-dot.png`, `sparkle.png`, `star-outline.png`, and `snowfall-assets/blue-panel-avatar.png` (identical to the referenced `widget-panel-avatar.png`).
- Reference audit: searched all `.js`, `.html`, `.css` and `.webmanifest` files on `main` and on open branches `feature/widget-fit-2026-12-02` and `feature/schedule-app-2026-12-02`; none reference the deleted paths.
- Guardrail: `scripts/check-architecture.mjs` now fails on byte-identical images and on local image references that point to a missing file. Verified the check fails when a duplicate is re-added and when a reference is broken, and passes on this branch.
- No runtime code, storage key, schema or communications behavior changed.
- Not run locally: Playwright browser suite (relies on CI).

## Image compression — 2026-12-02

- Branch: `cleanup/image-compression-2026-12-02`, stacked on `cleanup/duplicate-images-2026-12-02` (PR #49).
- Converted seven referenced PNGs to WebP (quality 95, method 6, alpha kept, same pixel dimensions): `home-wallpaper-snowline` 1012→57 KB, `home-wallpaper-snowline-white` 465→47 KB, `cat-front` 174→21 KB, `cat-pat-reference` 210→23 KB, `cat-leap` 69→10 KB, `cat-crouch` 44→7 KB, `paw-print` 35→3 KB. Total about 2.0 MB → 172 KB.
- References updated in `index.html` (splash sprites), `style.css` (home wallpaper variables) and `desktop-widgets.js` (`photoDefault`). Cache-bust versions bumped: `style.css?v=world-2`, `desktop-widgets.js?v=tap-2`.
- Persistence check: `photoDefault` is never persisted (`photoValid` accepts only JPEG data URLs); custom wallpapers are user data and unaffected.
- Intentionally unchanged: `widget-panel-avatar.png` (its path is compared against saved panel records), the tiny decor sprites, `line-art/*` (referenced by absolute GitHub Pages URLs from standalone widgets), icons, and base64 images inside `calendar*.html`.
- Deleted with owner approval (2026-12-02): unreferenced `snowfall-assets/default-wallpaper.png` (1.1 MB, replaced 2026-11-25), `snowfall-assets/home-wallpaper-6199253837.png` (1.5 MB, replaced 2026-11-26) and `icon-source.png` (1.1 MB, icon source art). All remain recoverable from git history.
- Tests: `node scripts/check-architecture.mjs` passed locally. Browser run relies on CI; Android device check pending.

## Main baseline reconciliation — 2026-12-03

- Base: `main` / `b26957f2edc690cc2555c5fe8d3ac422f3233cfd`; branch: `architecture/reconcile-main-baseline-2026-12-03`.
- PRs #4, #48, #49, #50 and #52 are merged. Main architecture CI run `46931540749` and browser smoke run `46931540741` both completed successfully; these are baseline results, not validation of this commit.
- Confirmed 27 script references in index.html; `comm-idb.js` precedes `app.js`, and `comm-read-contract.js` follows it. Three standalone photo widget pages still contain inline scripts; the shared file is absent. Main checker covers main shell script/style references, JS syntax and image checks, not owner or global reference restrictions.
- Corrected stale current-state claims, API apply/rollback ownership, communications storage inventory, ADR status and acceptance gate. Historical checkpoints are retained. Reuse PR #9 for all-page reference checks and review PR #1 guardrails; do not introduce competing implementations. Documented three protected communications hydration/backup test candidates, not confirmed defects.
- Scope: documentation only (AGENTS.md and seven existing architecture documents). No runtime, schema, workflows, assets or main modification. Revert this documentation commit to roll back.
- Environment: GitHub connector permits isolated remote branch commits; local git clone failed DNS resolution, so a real local worktree and local static/browser runs were unavailable. New CI results must be checked separately. Independent human/Agent review and Android acceptance not performed.

## Static architecture guardrail candidate — 2026-12-03

- Base: prior reconciliation commit `4536992` on the same isolated remote branch. Reused PR #9/#1 concepts, preserving existing binary image rules. All-page HTML/CSS/inline JS checks, selected literal storage writes, read-only communications consumers and script order are now checked in one entrypoint. Added fixture tests and CI step; no runtime code or schemas changed.
- Prior reconciliation architecture workflow `47034681282` passed; browser smoke was still running when inspected. New candidate CI must be verified separately. Local clone/worktree unavailable (DNS failure), no local full-repo execution or independent review. Roll back by reverting this commit if needed.

### Static verification evidence
- Final checker source: `ad220d5`; first candidate `362d9d7` had a source-generation quoting defect and failed CI, corrected in `ad220d5` without changing runtime code.
- Architecture workflow `47035437537` succeeded; checked 15 HTML documents / 67 resource attributes, 10 CSS files / 6 CSS references, 46 JS files / 16 inline scripts, 23 images / 18 literal image references, and the selected ownership/order rules. All 4 checker regression fixtures passed, 0 failed. The preceding documentation-only commit `4536992` also passed browser smoke (`47034681218`).
- Browser smoke for `ad220d5` was not yet confirmed successful at this checkpoint.
- Next: review this candidate before adoption; avoid a second checker or wholesale merge of stale PR #1/#9. Then re-audit three standalone photo widgets against current fail-closed behavior and separately establish protected hydration/backup fixtures. No local worktree, independent reviewer or Android verification.

## Photo-widget equivalence baseline — 2026-12-03

- Previous head `67d45fe`: architecture CI `47035566107` and browser CI `47035566101` both succeeded. PR #54 remains Draft.
- Before extraction, add 8 browser cases covering all 9 legacy keys, both image controls on all three pages, editable text, reload, cancelled/accepted reset isolation, preview iframes and exact backup round-trip. Existing fail-closed and malformed backup tests remain. No runtime files changed in this baseline batch.
- Keep per-page warning copy, warning classes/attribute, reset key order/defaults, markup, CSS, file size/compression thresholds and dynamic data-k behavior. Existing backup generic prefix match, rollback limits, concurrent cross-tab writes and partial reset on failed removal are not redesigned. Large-image compression and storage exception paths still need targeted tests or explicit risk review before claiming exhaustive equivalence.
- Gate: do not extract runtime until the baseline commit's full CI succeeds. Remote branch only; no local Git worktree.

## Main-first architecture adoption — 2026-12-03

- User approved architecture guide and all-branch CI ahead of photo refactor. Preserved photo baseline commit `28330f4` on `test/photo-widget-baseline-2026-12-03`; static run `47036345301` passed, browser runs `47036345273` and `47036351376` failed. Failure diagnosis and tests deferred to independent photo PR. Removed only that new test file from PR #54, not from saved branch/history. No production runtime changes.
- Prior architecture-only checkpoint `67d45fe` passed static `47035566107` and browser `47035566101`. New adoption candidate adds approved normative directory placement, interface/ownership rules, checklist and all-branch triggers. Latest CI must pass separately.
- main reported unprotected; detailed protection endpoint returned 403. Repository administrator must enable required checks and verify protection before agreed final merge gate. Local worktree unavailable; no independent reviewer or Android verification. Rollback: revert architecture-only adoption via PR.

## Photo-widget equivalence rebaseline — 2026-12-03

- Based on protected main `cc030c4` after local artwork URL repair. Reused saved equivalence tests `28330f4` (previous run 47036345273: 124 passed / 2 failed, exact Chinese reset strings decoded incorrectly). All three current widget fragments lacked a charset declaration; added leading UTF-8 meta only, retaining root/style/script adjacency and all business code. Added direct/iframe charset and three quota failure cases, preserving exact existing assertions. No storage format/key, artwork, CSS or reset semantics changed.
- Re-read stale PR #1 `6f8a77e` runtime: silently swallows storage failures and updates image UI before saving, incompatible with adopted fail-closed behavior. Do not merge or revive it. Extract only current main implementations after this baseline passes; preserve per-page reset order/defaults, warning class/copy/attribute, thresholds and existing text behavior. Large compression and additional fault cases remain candidates. No full local worktree/browser run, fresh CI pending; no main/production modification. Rollback: revert charset and test commit if necessary.

## Photo-widget canonical runtime migration — 2026-12-03

- `18b784e` baseline browser PR 47072503637 passed 135/135 and static 47072503160 passed. Compared the three current inline implementations: shared read/save/edit/image compression tails equivalent ignoring blank lines, variant-specific reset/warnings preserved. Extracted current code, not stale PR #1; all three callers migrated in one commit, original inline scripts removed. Relative artwork and UTF-8 preserved, no globals, no data changes. Settings stricter existing backup validator unchanged. Added canonical page script/variant and nine literal-key rules to existing checker with positive/negative fixtures; direct/iframe raw/restore/failure tests retained. Fresh CI pending; separate compression, partial reset and async race tests may be needed before related changes. No local full worktree/browser run; draft only, no main or production change.

## Photo-widget upload lifecycle follow-up — 2026-12-03

- Prior exact migration head `a13c9a0` passed static 47073427794 and browser 47073427677. Author-side incremental audit found that an older async file read/decode could overwrite a later selection or repopulate storage after an accepted reset. Added per-field selection generation and per-runtime invalidation epoch, preserving existing image threshold, compression quality, keys, warning strings, reset semantics and page-local state. All three callers bump runtime cache version. Tests cover out-of-order reads, accepted reset after write failure and a real >1 MiB PNG compressed to 1200x600 JPEG then reloaded. No unrelated code, backup or communications changes. Remaining inherited partial reset on failed removal and cross-tab concurrency are not redesigned; explicit reset already reports failure. Fresh CI required, no local full worktree/browser run or independent approval. No merge or production change.

- Static CI 47124565214 on `b6916dd` rejected five synthetic in-memory upload filenames as missing local image paths. Follow existing fixture naming convention: construct upload filenames at runtime, not literal resource references. No change to checker, assertions, fixtures or runtime. Fresh checks required.
