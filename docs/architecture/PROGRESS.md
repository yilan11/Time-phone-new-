# Architecture governance progress

独立应用接入规则见 [开发清单](AGENT_GUIDE.md#standalone-app-checklist)。新增页面须核对存储、冒烟测试和最终 ZIP，私有打包清单由发布方验证。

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


## Standalone app backup policy

应用备份补强：tests/browser/app-backup.spec.js 覆盖标量拒绝、失败零写入、未知敏感记录和真实下载恢复。通讯存储及历史导入规则不变。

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

## Protected main and first controlled release — 2026-12-03

- Main protection summary confirmed enabled, required `browser-smoke` and `static-architecture-check`, enforcement everyone. Full settings endpoint 403. User supplied separate-context independent AI review (not formal human approval), PASS for #54/#56 and source PASS / production HOLD for #57. Architecture #54 merged `7abac40fff17c0372ee1cec10b44032f16077181`; asset #56 merged `cc030c49a20290f6b045308c94afc72b6190aa40` after exact reviewed four-file delta retained on updated head `ffe5e90` and fresh CI (static 47061659623, browser 47061659703, 123/123). Main post-merge runs 47062274114 and 47062274177 succeeded. No shared photo runtime migration completed.
- Candidate #57 `5f03b3c0c5c3c32c487ee93d6f0f9ec81e127e50` based on actual deployment source `cf0188c` passed static 47054060155 and browser 47054060170 (135/135). Maintainer supplied Hark's report: old production artifact archived privately with checksum and recovery instructions; identical candidate artifact tested then uploaded to production at 16:16 CST; core shell, photos, communications and schedule acceptance reported successful. Individual data backup waived by user for this release. See PR #57 release evidence comment 7372141587; no independent EdgeOne console/ZIP-byte verification by this agent.
- Deployment branch advanced non-force with expected old SHA to exact deployed `5f03b3c`; verified resulting branch. No new EdgeOne deployment or shutdown performed by this agent. Existing public preview integrations may react to GitHub pushes. Production rollback target is the preceding archived artifact, not a downgrade that removes communications IndexedDB migration.
- Literal hosting URL audit: fixed main `cc030c4` and deploy `5f03b3c`, 56/63 application text paths, 66 distinct blobs individually retrieved, no known hosting-domain URL matches. See dependency inventory for exclusions. External consumers, generated private deployment artifacts and dynamic/user-defined URLs are not covered. No old host shutdown authorized.
- Next: integrate the deployed timetable application/widget in isolation after reviewing persistence and backup gaps; widget-fit separately. Continue shared-photo runtime only after baseline tests pass. Protected communications code untouched. This checkpoint PR changes documentation only, no local worktree/full local tests; CI for the new documentation head is pending. Rollback: revert the documentation PR if needed.

## Standalone app checks

应用登记表由页面与 CI 共读。塔罗校验共用，备份按收集、预检与恢复拆分。世界书和衣柜沿用只读接口的异常处理。

增加独立应用键登记、iframe 版本及冒烟页面检查。静态检查通过，架构自测 28/28。

## Timetable adoption baseline candidate — 2026-12-03

- Stacked on documentation checkpoint `5f2f2f4`; deployed source `5f03b3c`. Reused the deployed timetable files, default JPG and existing schedule/shell tests by exact Git blobs. Shell integration verified equals deployed index minus widget-fit CSS link. No deployment middleware, widget-fit overrides, communications runtime, backup coordinator or data format changes. Existing root paths are established deployment contracts, not new-feature placement exceptions.
- Known gaps: generic backup validation, excluded background Blob, cross-store save failure and duplicate widget read/lifecycle logic. Baseline must pass CI; targeted compatibility tests and safe fixes follow before new release. No local worktree or local browser run. Draft only; no production deployment. Rollback is revert of this bounded adoption if eventually merged.

## Timetable record ownership batch — 2026-12-03

- Exact deployed integration baseline `c0fe62e` passed static 47067816566 and browser 47067816625. User reaffirmed /goal and routine autonomy; retained draft and production boundaries.
- Extracted deployed validation into domain-owned pure `apps/schedule/record.js`; migrated owner, widget and Settings backup preflight, deleted duplicate validators, and bumped script/cache references. No storage key, backup format, protected communications or background write changes. Widget and import now reject owner-invalid data. Added compatibility/fail-closed browser regression test and deterministic clock for existing widget test. Fresh CI pending. Existing background compensation and redraw lifecycle still open; candidate stays draft. No local full-repo execution or independent review.

## Timetable background consistency batch — 2026-12-03

- On record-contract candidate `0da42a8`, static 47069197334 passed; browser 47069197248 still running when checked. Fixed previously identified ordering risk by retaining the image transaction until preference save succeeds; abort/compensate on failure, preserve exact prior raw state where possible, prevent repeated modal saves and late picker completion. Three focused fault-injection cases added, including IDB abort after preference write. No keys, schema, background backup scope or communications change. Cross-tab races and crash recovery are not fully solved. Candidate pending fresh CI and review; no merge/deploy. Local full-repo browser run unavailable.

### Record-contract CI correction

Previous head `0da42a8` browser PR run 47069197248 finished with 135 passed / 1 failed: new multi-scenario test timed out because the startup splash intercepted Settings clicks. Split the scenarios into isolated tests, use supported reduced-motion path plus actual Settings navigation, and assert preservation of a seeded unrelated record and no confirmation before invalid backup rejection. Valid import now starts from an absent timetable key. No production runtime change in this test correction, no weakened contract assertions. Fresh CI required.

## Timetable lifecycle and enforceability batch — 2026-12-03

- Verified `ab40c5c` PR and push static/browser CI all green; PR browser 47070081687 logged 144 passed. This includes canonical record preflight and background failure tests. Main untouched.
- Audited desktop factory, render/remove/failed-persist paths and editor preview replacement. Replaced strong draw callback Set with WeakMap association plus connected-node refresh. Hidden desktop pages remain connected; discarded previews and unregistered clones do not refresh; reattachment remains supported. Added regression test for storage event/explicit refresh and no writes. No desktop layout or communications runtime change.
- Extended the existing single checker (not a second checker): timetable literal-key owner, canonical record interface references, both entrypoint load orders, negative fixture. Existing owner and communication guards remain. Fresh CI pending. Background backup coverage and crash/cross-tab limits remain separate. No local worktree/full browser run or independent review; #59 remains draft, no deploy.

## Timetable time-type contract follow-up — 2026-12-03

- Fixed base `108e98264c5a3cefe4f2a9f815d3c58ace87099f` passed PR static 47070909354 and browser 47070909436. Audit found inherited RegExp coercion: a JSON array such as ["08:00"] passed the deployed time predicate, but widget string operations could throw. Reproduced with Node v22.16.0 using the exact predicate and widget split operation (TypeError).
- Canonical record predicate now requires a string before testing HH:MM. Required non-string period times fail closed in owner/widget/backup preflight, preserving raw JSON; optional non-string course overrides use the existing period fallback without rewriting stored values. Legacy key is never changed. No new keys/schema version, no backup scope or protected communications changes. Bumped both entrypoint references.
- Added browser contracts for non-string required start/end and optional fallback. Full local worktree/browser execution unavailable; fresh CI required. No independent review. #59 remains draft; #60 is stacked on its earlier head and must be reconciled before adoption. No main write or release.

## Deployed widget-fit baseline — 2026-12-03

- Verified schedule `108e982` static PR 47070909354 and browser PR 47070909436 both passed; browser log 145/145. Both push checks also passed. Schedule candidate still awaiting independent review and main adoption.
- Staged exact deployed `widget-fit.css` blob c8fe791632d8fd43f9bab63775ea56f9f1f14e35 and original shell load position after ins/schedule CSS on isolated stacked branch. This temporary overlay is baseline evidence only, not a proposed permanent implementation. Added viewport-matrix computed-style tests using the existing widget factories: large/small typography, memo line spacing, photo/polaroid/music image fit, circular avatar/record label, custom background and user inline precedence. Preserve deployed behavior, do not alter communication UI, storage or layout. Next: after baseline CI, merge effective declarations into desktop.css and ins.css, preserve selector specificity/cascade, delete overlay and shell link, add a no-legacy-layer guard. CI pending; no local worktree/full browser execution. No merge/deploy; rollback by reverting candidate.

Widget-fit baseline correction: `e631912` browser run 47072240275 had 150 passed / 5 failed, all same memo background-spacing assumption. Text uses the card content-box container, but cqmin in the card's own background declaration resolves against an ancestor (or small viewport fallback). Preserve deployed behavior rather than redesign: assert the background interval against an independently computed sibling probe in the same ancestor context; retain the text-size and line-height assertions. No production CSS change. Exact baseline still required before folding the overlay.

## Widget-fit consolidation — 2026-12-03

- Baseline `c7ee48a`: static 47073132243, browser 47073132323 (155/155), both push checks green. Scanned all tracked non-vendor CSS for affected selectors; no matches outside desktop/ins/overlay. Folded effective deployed responsive values into owner declarations, retained scoped versus fallback typography and existing container rules, removed temporary overlay and shell link, bumped owner cache versions. Split shared vinyl styling so standalone music app remains cover and widget artwork uses contain. Preserved layout, user look inline styles, panel circular crop and shared timetable header. No communications CSS, storage, or JS runtime modifications.
- Added retired-overlay checker guard and negative fixture to same static checker. Kept exact responsive baseline tests unchanged, fresh CI pending. Remote isolated branch only; local worktree and physical-device tests unavailable. No merge/deploy. Revert this consolidation commit to restore baseline if necessary.

### Widget-fit cascade correction

Consolidated `85ca2b7` passed static but browser 47075260198 had 150 passed / 5 failed. All failures: computed custom photo background-size `auto` instead of `contain`, caused by later equal-specificity `.desktop-item.snow-photo` background shorthand. Restored deployed precedence by placing the three custom image-fit longhands after the owner stylesheet's card rules, keeping color/border behavior and inline user overrides; removed redundant initial sizing. Existing responsive assertions unchanged. Fresh CI required. No runtime JS or production change.

## Widget-fit / timetable integration checkpoint — 2026-12-03

- Both prior exact PR heads `7d3fa49` (47080970381 / 47080970361) and `7ca7a4b` (47076875406 / 47076875343) passed static/browser CI. Reconciled only six changed timetable paths onto existing widget-fit candidate; kept CSS owners, overlay deletion, guardrail and responsive tests unchanged. Preserved both progress histories, merged task status, retained both record and CSS cache revisions. Fresh combined CI required. No local worktree, independent approval, main merge or deployment. Rollback: revert this branch-only integration, preserving both parent commits.

## Timetable bounded editor follow-up — 2026-12-03

- `7d3fa49` static 47080970381 and browser 47080970361 succeeded. Focused review found legacy `periodEnd` is allowed beyond day settings; constructing an array of its full span can throw RangeError or allocate excessive memory when editing. Select only actual day period controls (max 20), as the renderer already clamps the visual span; preserve accepted legacy records, keys, unknown fields, and raw data until an explicit save. Added browser regression with MAX_SAFE_INTEGER span, edit/cancel and exact raw retention; bumped page cache reference. No changes to validator acceptance or backup scope. Local full browser execution unavailable; fresh CI and independent review required. Draft retained; no production or main change.

- Widget-fit candidate synced to this exact timetable follow-up; previous combined head `966793c` static 47122808260 / browser 47122808254 succeeded. Fresh combined CI required. No CSS changes or main write.

## P1 timetable stale-write protection — 2026-12-03

- User explicitly requested pre-save conflict detection. Prior `3be9767` passed static/browser (149/149). Store exact raw snapshot at load, including null for absent current key; compare latest raw synchronously immediately before every canonical save. On mismatch fail closed, preserve latest external raw (including deletion), keep editor data and show reload guidance. Update snapshot only after successful writes and successful background compensation. Theme rollback matches other save callers. Custom image transaction aborts if stale preference write rejected. Eight focused regressions cover two-document edit/delete/settings/theme/background, external creation/deletion and own writes after compensated abort. Bumped standalone and shell iframe cache versions. No keys, record schema, communications, backup scope changes. This is optimistic conflict detection, not atomic cross-tab compare-and-swap; simultaneous read/write interleavings and independent Blob-only writes remain limitations. Fresh CI and review required. No deployment.

- Widget-fit candidate synchronized after #59 adoption at `68f53bb`. P1 fix `961f02ce` passed 157/157; retargeted #59 `dd629ad4` passed both checks and merged. Retain CSS owner consolidation, all timetable guardrails and tests. Fresh integrated CI required.

## Calendar field compatibility

两个入口共用的装饰保存逻辑已保留额外字段。calendar-variants.spec.js 在本地 Chromium 通过 3/3。

## Photo-widget equivalence rebaseline — 2026-12-03

- Based on protected main `cc030c4` after local artwork URL repair. Reused saved equivalence tests `28330f4` (previous run 47036345273: 124 passed / 2 failed, exact Chinese reset strings decoded incorrectly). All three current widget fragments lacked a charset declaration; added leading UTF-8 meta only, retaining root/style/script adjacency and all business code. Added direct/iframe charset and three quota failure cases, preserving exact existing assertions. No storage format/key, artwork, CSS or reset semantics changed.
- Re-read stale PR #1 `6f8a77e` runtime: silently swallows storage failures and updates image UI before saving, incompatible with adopted fail-closed behavior. Do not merge or revive it. Extract only current main implementations after this baseline passes; preserve per-page reset order/defaults, warning class/copy/attribute, thresholds and existing text behavior. Large compression and additional fault cases remain candidates. No full local worktree/browser run, fresh CI pending; no main/production modification. Rollback: revert charset and test commit if necessary.

## Photo-widget canonical runtime migration — 2026-12-03

- `18b784e` baseline browser PR 47072503637 passed 135/135 and static 47072503160 passed. Compared the three current inline implementations: shared read/save/edit/image compression tails equivalent ignoring blank lines, variant-specific reset/warnings preserved. Extracted current code, not stale PR #1; all three callers migrated in one commit, original inline scripts removed. Relative artwork and UTF-8 preserved, no globals, no data changes. Settings stricter existing backup validator unchanged. Added canonical page script/variant and nine literal-key rules to existing checker with positive/negative fixtures; direct/iframe raw/restore/failure tests retained. Fresh CI pending; separate compression, partial reset and async race tests may be needed before related changes. No local full worktree/browser run; draft only, no main or production change.

## Photo-widget upload lifecycle follow-up — 2026-12-03

- Prior exact migration head `a13c9a0` passed static 47073427794 and browser 47073427677. Author-side incremental audit found that an older async file read/decode could overwrite a later selection or repopulate storage after an accepted reset. Added per-field selection generation and per-runtime invalidation epoch, preserving existing image threshold, compression quality, keys, warning strings, reset semantics and page-local state. All three callers bump runtime cache version. Tests cover out-of-order reads, accepted reset after write failure and a real >1 MiB PNG compressed to 1200x600 JPEG then reloaded. No unrelated code, backup or communications changes. Remaining inherited partial reset on failed removal and cross-tab concurrency are not redesigned; explicit reset already reports failure. Fresh CI required, no local full worktree/browser run or independent approval. No merge or production change.

- Static CI 47124565214 on `b6916dd` rejected five synthetic in-memory upload filenames as missing local image paths. Follow existing fixture naming convention: construct upload filenames at runtime, not literal resource references. No change to checker, assertions, fixtures or runtime. Fresh checks required.

## Final candidate integration — 2026-12-03

- #60 merged at `84dd1ec2`, integrated browser CI 47132687285 passed 167/167. #61 prior head `e596dc3` passed 138/138. Reconcile photo candidate against exact current main: preserve timetable ownership/order, retired overlay prohibition and photo canonical script/variant/nine-key rules and every negative fixture. Latest combined CI required; no deployment.

## Phase 1 closure / Phase 2 opening — 2026-12-03

- Final main `7bb1dbde5492898d9ef1bfa07e5c7c327893593e` includes #55, #58, #59, #60 and #61; actual push static 47138705036 success, browser 47138704801 job 144367910365 passed 182/182 (3.1m). No deployment or physical-device verification. P1 raw-snapshot comparison is optimistic, not atomic cross-tab CAS.
- Phase 2 first bounded guardrail: existing literal ownership matcher only scanned external JS, bypassable by executable inline scripts. Inspected 15 known HTML entrypoints at the exact main SHA; no conflicting literal writes to existing thirteen owned keys. Move matcher to a single function and call from existing inline-script parser and external JS loop; preserve all owner entries, exceptions, old assertions. Add negative classic/module inline fixtures and positive read/inert-script/owner-write fixture. No runtime change, no keys or backup contracts changed; dynamic/alias/event-handler paths not claimed covered. Fresh CI and review required. Work on isolated branch, no main write or deployment.

## Phase 2 calendar common core candidate

- Compared complete inline script bodies at `7bb1dbd`: first scripts exactly identical, remaining two scripts only in `calendar.html` for photo and contrast. Move exact body to `apps/calendar/runtime.js`, replace both original script tags with synchronous external references at the original locations. No CSS, markup, business logic, schema, adapter, backup or protected communications changes. Add canonical runtime / three literal key guards and cross-entrypoint edit test; keep existing variant, storage and photo tests. Stacked on #62 to preserve inline checks and avoid competing checker/doc edits. Fresh CI and independent review pending, no local full worktree/browser execution, no main write or deployment.

## Phase 2 desktop/theme/settings boundary candidate

- Audited nine first-stage main sources and searched named globals/keys. Existing statusbar setting owner is settings.js, theme-preview.js duplicates persisted read/parse. Route through frozen read-only owner method; delete duplicate parser, keep statusShown validation and default. Bump only affected script cache versions. Add selected factory/preview script-order guard, literal key owner and consumer check, negative fixture plus four live preview/read-only storage cases. No new data/schema, no protected communication or CSS edits. Existing exposed mutable theme-parts references and dynamic dependency graph remain further audit tasks. Stack on #63 to avoid concurrent checker/docs changes. Fresh CI and independent review pending; no main write or deployment.

### Phase 2 batch 3 review follow-up
- Separate scheduled review returned preliminary HOLD (incomplete context isolation/diff coverage). Valid P1 finding: document position alone does not establish execution order. Verified exact existing index/schedule scripts use classic defer, calendar/photo runtime uses classic synchronous tags. Extend existing parser with first-attribute semantics and execution-mode metadata; pin these existing modes for all established dependency edges and canonical runtimes, preserve ordering and previous guards. Add negative async (including boolean async=false), missing defer, module, nomodule, inert duplicate type, standalone modes, and actual statusbar method/frozen declaration fixtures. No HTML/runtime edits in this follow-up; fresh CI and independent review still required. Source checks are not a complete HTML parser/data-flow analysis.

## Phase 2 final acceptance

- #62 merged `ddaaff4cf8945e3630d4faaf2b7d2947b91e7739`; #63 merged `fd9ae809ed686a9c98fb20bc15972b834dfe9013`; #64 merged `5862df8bbc8818cd83264f98940d2a60c7d7e2c8`. Independent SHA-bound reviews recorded on all three PRs. #63/#64 rebaseline retained reviewed content; fresh candidate CI green. Final main push 47175054517 architecture success, 47175054277 browser 187/187 (3.3m), job logs checked at exact main. Real devices and production not verified/deployed.

## Phase 3 batch 1 — theme section owner encapsulation candidate

- Freeze existing fixed registry and public API surfaces; replace live mutable data accessor with detached JSON snapshot. Save publishes detached validated persisted representation, avoids caller aliases and invalid serialization; retains legacy API names, unknown JSON values and keys. No feature, CSS, backup or communications changes. Add two encapsulation/failure browser tests and three statusbar malformed-schema cases. Cache bump for affected script. Fresh CI and independent review pending.

## Phase 3 batch 2 — calendar/backup validation candidate

- Reproduce date 1–99 Date.UTC mismatch, Unicode caption mismatch, owner-invalid id/createdAt/coercible color accepted by restore. Extract existing runtime pure predicates and date helpers unchanged; share with settings preflight, retain existing reminder check. Adopt owner acceptance (including legacy caption strings; UI normalization unchanged), no stored data/format migration or restore scope expansion. Add preflight rejection tests and early date/Unicode/unknown field restore-to-both-entrypoints test. Document canonical owner and mode/order; preserve #65 changes in stacked candidate. Fresh CI and review pending.

## Phase 3 batch 3 — calendar photo store candidate

- Verified duplicate IndexedDB access in calendar.html/settings.js; consolidate database name, schema, transaction completion, blocked-open handling, Blob validation and raw compensation into one owner. Remove both old DB implementations, migrate photo UI and backup coordinator; keep photo processing/appearance, explicit reset and backup v1 unchanged. Fix prior falsy damaged record being mistaken for absence during export/rollback. Add three browser regressions and one architecture fixture, retain original invalid-storage and backup-failure tests. Stacked on #66 for shared index/docs/checker. Fresh CI and independent review pending.
- Follow-up author audit: IDB get alone conflates missing keys with stored undefined. Read count and value in the same transaction, migrate all consumers to a presence/value snapshot, add export/compensation cases for stored undefined. No DB schema change. Fresh CI required.

## Memory message counts

记忆页按需读取消息。列表和详情只取计数，整理时才为目标角色生成消息快照。静态检查和通讯只读回归 4/4 通过。

## Phase 3 final code acceptance — 2026-12-04

- #65 merged `7d78961c922c2e3c0d5f5b0e74396f4825b5bf12`; #66 merged `7be8a3f2bf6b035380a974cb54769c3dfa1400e7`; #67 merged `af0939ccba5adbf7f65bd7cb6aabaaafd33f9bcc`. Independent separate-context GitHub reviews bound to original heads `fdebcab1815068ebc56477488506279c5cb21490`, `1ec1d107496ea710d2feedcfb2ea89a69ebcb08c`, `4aec0e1e980d34a00633a9a0d13842be8456ec8d` found no incremental blockers. Reviews are COMMENTED, not GitHub APPROVED; required checks were enforced. Retargeted #66/#67 retained exact reviewed trees, had zero file changes, and passed fresh full CI (197/197 and 201/201).
- Final **post-merge** main push architecture [47265624760](https://github.com/yilan11/Time-phone-new-/actions/runs/47265624760), job 144815404176: static checks and all 15 checker fixtures passed. Browser [47265624662](https://github.com/yilan11/Time-phone-new-/actions/runs/47265624662), job 144815404066: 201/201 passed (4.2m). Both original logs explicitly checked out `af0939ccba5adbf7f65bd7cb6aabaaafd33f9bcc`. Main branch protection summary required browser-smoke and static-architecture-check for everyone. No local rerun, physical Android verification or production deployment.
- Canonical theme snapshots, calendar record validation and photo I/O boundaries are adopted. Existing compatibility and backup scope remain; remaining non-blocking review findings are in TASK_POOL.md. The separate documentation reconciliation brings current owner tables and guidance up to date; no runtime changes or new architecture policy. No user data migration or cross-store atomicity claim.

### Phase 3 documentation review correction
- Independent #68 review on `e954ab225547c3b777e289352279e916adf505a0` (review 6184507762) returned HOLD for four documentation inconsistencies: external script sequence/count, ownership matrix/API graph, backup coverage/raw rollback contract, and outdated #59 draft instruction. Re-read main `af0939ccba5adbf7f65bd7cb6aabaaafd33f9bcc` index, settings, calendar record/store and named owners; reconcile the affected sections and register review follow-ups in the existing task pool. Docs only; no checker/runtime/backup behavior changes. Fresh CI and independent incremental review required before merge.

### Phase 3 documentation final acceptance
- #68 independently re-reviewed at `170d11049f3866140f7b78c97b89b1d49e2ecb3f` (COMMENTED review 6184628202, four prior P1 resolved; no new blockers); fresh PR static 47282911832 and browser 47282911802 passed 15/15 and 201/201 on merge test `99dee14330705c7f4836fc562f689059aed6a84f`. Merged at `1c30b1e861c5758e1e448501896b6d301f5b4a3c`, exact head content retained. Post-merge main architecture 47283900585/job144875812077 (15/15) and browser 47283900484/job144875810686 (201/201, 4.1m); both original logs checked exact main. Phase 3 complete, no production/physical Android acceptance.

## Phase 4 batch 1 — calendar call-boundary guard candidate
- Read current runtime/record/photo store, settings, both calendar entrypoints and current checker/fixtures; reviewed historical #1 patch (does not contain this later calendar contract; do not revive old checker). Current checker required name mentions, not actual call shapes. Extend the same checker to require established validator binding and readData/reminder sites; key-specific backup preflight delegation; normal photo calls in UI and backup; restricted literal calendar API references and store entrypoints; raw rollback not referenced by photo UI. Fixtures cover name-only, swapped delegates, unauthorized callers/entrypoints and unrelated rollback/inert data. Existing runtime, storage schema, backups, CI workflows and user data untouched. Text-only checks are not a parser or security boundary and do not prove call execution, arbitrary aliases or computed database names. No new framework. No local Node/browser run available in this connector session; fresh CI and independent review pending.
- Independent #69 review 6184978821 at `62805e6f0f4d63e3eda8b23e0250fea862acad71` returned HOLD: false positives on comments/strings/unrelated rollback and false negatives on fixed validation arguments/comment-only calls/wrong receiver/single reminder path. Corrected within the existing checker with bounded lexical tokens, direct global/simple const alias receiver checks, current argument shapes, both reminder paths; retained all prior literal storage/DB rules. Added separate positive and negative fixtures and complete provider stubs. Executed extracted helper logic against exact current source and reviewer-style examples (not the full Node checker/browser). Fresh CI and independent incremental review pending; arbitrary computed properties, scope and dataflow remain open.

## Phase 4 batch 2 — theme section save JSON boundary candidate
- #69 merged at `8f036e3fa556665cda911d458b014a530967c2fd` after incremental PASS (review 6189070984), latest pre-merge architecture 24/24 and browser 201/201, identical merged/tested tree; post-merge static run 47337016947 success and browser run 47337016861 pending at candidate preparation. Required checks retained. Remaining P2 lexical edge cases tracked in TASK_POOL.
- Reproduced directly using extracted saveGroup/validGroupData with stubbed storage and CSS validation: valid toJSON can discard persisted unknown fields, nested toJSON can transform new unknown fields, a throwing getter escapes the save boundary, and __proto__ unknown field can be lost. Candidate snapshots plain JSON own data descriptors without calling ordinary accessors/hooks, safely merges old unknown fields into null-prototype record, and keeps existing storage-before-publish ordering. Three browser regressions cover rejection, unknown-key precedence and quota failure/retry. Existing import staging and preset paths are separate. No full local Node/Playwright run available through connector; fresh CI and independent review required. No deployment.

- Independent #70 HOLD at `a7ef608f4cbf503a7cc526e0af3c8f1bf87549aa` (review 6189527364): public save protections passed, but importFile assigned unknown __proto__ into an ordinary object before saveGroup, producing a non-plain prototype and rejecting legal JSON. Fix only that existing caller's staging allocation (null prototype); retain all prior validation, known/unknown precedence, global CSS and compensation ordering. Add real file-input import, JSON export, and reimport into empty section storage covering object/null __proto__, old-value conflicts, nested fields, all three groups and global CSS. Cache bump to v5. Previous CI 24/24 + 204/204; new CI and independent incremental review required. No schema change or deployment.

## Phase 4 batch 3 — desktop theme backup validation parity candidate
- #70 at `a7ef608f4cbf503a7cc526e0af3c8f1bf87549aa` static 24/24 and browser 204/204 from raw PR CI logs, independent review pending. #69 main post-merge 201/201 confirmed. This dependent candidate is based on #70 head; do not merge or retarget until #70 is accepted and main reconciliation/fresh CI completed.
- Exact extracted owner/backup predicates reproduced five desktop theme mismatches (global CSS, SVG wallpaper, invalid app ID, empty custom shape, oversized icon); six additional section/preset mismatches remain separate. Reuse the existing owner predicate via a read-only validRecord method, delete the duplicate settings validator, keep raw restore bytes and existing load timing. Extend existing bounded backup call-shape guard and fixtures; add seven behavior tests. No protected communications or schema/workflow change; fresh CI and independent review required. No deployment.

- Desktop theme backup parity branch reconciled with #70 P1 correction `be473369929a2285f1c3d2a8e39415708f7ed5a2` without changing either runtime patch. Prior candidate CI 47338976539 (25/25) and 47338976631 (211/211) verified; fresh integration CI required. Preset candidate `aa46e11` old-main CI 47339985893 (24/24) and 47339985873 (204/204) verified; keep separate. #70 independent incremental review still pending; no PR merge or deployment.

- #70 accepted by independent incremental PASS review 6189713721 on `be473369929a2285f1c3d2a8e39415708f7ed5a2`; PR raw logs 47341428941 (24/24) and 47341428917 (205/205), tested merge 59f91a8. Merged main `1dcf6b098573906ad87d7f1e005e03f87fe26b25` with identical tested tree and both required checks retained. Post-merge runs 47342981804/47342981555 pending at reconciliation. Desktop parity integration `ae9332c3e4869fa214f6fd61ffc7c427358f0590` raw logs 47342021575 (25/25) and 47342021617 (212/212) passed. Reconcile candidate to merged main; fresh PR CI and independent review required.


## Phase 4 — independent preset transaction candidate
- Base `8f036e3fa556665cda911d458b014a530967c2fd`. Executed exact loadSets/storeSets functions with simulated localStorage quota failure: all three actual UI mutation shapes (create, rename, delete) alter the cached record despite false return; a subsequent unrelated successful write persists the failed modification. Candidate migrates all three mutation callers to detached JSON edit drafts and refreshes dropdown only after success. Three browser regressions verify raw data, dropdown, selection and unrelated retry, including unknown fields. No key/schema/protected communications/workflow change. Full local Node/browser not available; independent branch CI/review required. #70 and desktop theme parity remain separate; reconcile before opening PR.

- Reconciled preset candidate on #71 head `85383f12d2cf8bfa47baef643def7cff2ba8eef4`, preserving #70 import fix and #71 desktop validation parity. Old preset CI 47339985893 (24/24) and 47339985873 (204/204) passed; fresh integration CI required. Do not open a new main PR until #71 accepted. No deployment.

- #70 main `1dcf6b098573906ad87d7f1e005e03f87fe26b25` post-merge static 47342981804 (24/24) and browser 47342981555 (205/205), exact main checkout verified; sealed. #71 independently accepted by PASS review 6189908130 at `85383f12d2cf8bfa47baef643def7cff2ba8eef4`; latest PR raw logs 47343120170 (25/25) and 47343120166 (212/212), tested merge f9a93b6. Merged main `59ff1bd24b7d92f6c5142d2f63d905cbaa762374` with identical tested tree and required checks retained. Post-merge 47345394712/47345394581 pending. Preset integration `4fc217cfd172f4a3bbd0ff177ab608437bd5ec73` raw CI 47343685817 (25/25) and 47343685876 (215/215) passed; reconcile to accepted main and run fresh PR checks and independent review. No deployment.

## Phase 4 — theme parts and sets backup parity candidate
- Based on #72 head `82d31547b05ce822a64540d49a3283b24728ebf8`; remove two parallel settings checks for four owner keys and delegate to existing validGroupData/validSets via frozen read-only key-dispatched validRecord. Four owner-reject/backup-accept and two owner-accept/backup-reject examples; real file negative fixtures, raw no-secrets export/restore, missing provider and bounded call-shape fixtures. Cache versions incremented. No schema/owner predicate/protected communications changes. Reconcile after #72 acceptance, fresh CI and independent review required; no deployment.

- #71 post-merge main 59ff1bd: static 47345394712 (25/25), browser 47345394581 (212/212), exact checkout verified; sealed. #72 independent PASS recorded in PR comment 7413622529 at head `82d31547b05ce822a64540d49a3283b24728ebf8`; latest PR raw CI 47345523124 (25/25), 47345522798 (215/215), tested merge e840359. Merged main `fe527308a5b78723209917c308087264f4231d93` with identical tested tree and protection retained. Post-merge CI pending. Section/preset parity candidate `b59e8f5efe913e44934e9736cd34de332492436a` raw CI 47345944306 (26/26) and 47345944408 (221/221) passed; reconcile onto accepted main, fresh PR checks and independent review required. Separate existing issues: empty comm background preset draft, no-selection index coercion, and global CSS rollback rewriting raw partial/absent desktop record (comment 7413496108). No deployment.

## Phase 4 — theme preset UI edge guards
- Main after #73 merge `2aae960a9547bcc4047391c1e5fa27a03d996da0`: architecture run 47359336639 passed 26/26; browser run 47359336712 was still running at checkpoint. #73 independently passed review 6191056167 (COMMENTED) at head `a403cb817afc64bfff54850a03a2d98b0b8d5970`, PR CI 47349628438 (26/26), 47349628500 (221/221); merged `2aae960a9547bcc4047391c1e5fa27a03d996da0`, identical tested tree, branch protection retained. Next bounded candidate: omit invalid/empty comm bgImage from preset draft; reject placeholder selection before index coercion in switch/rename/delete; add two browser regressions and docs. Exact raw global theme rollback remains a separate owner-scoped compensation task. No deployment.

- PR #74 first browser run 47360764772: 222/223. Both new scenarios otherwise executed; failure was the test querying `.tp-status` inside `.tp-sets` although the status paragraph is a sibling in `.tp-box`. Corrected only the test locator to the actual owner DOM structure; app logic unchanged. Fresh PR CI required.

- PR #74 second browser run 47362344073: 222/223. The test still used an incorrect DOM path: `#tp-comm` is the `.tp-box` itself, not a parent containing `.tp-box`. App behavior remained correct up to the status assertion; the next attempted locator was `#tp-comm > .tp-status`. This is the second test-only locator correction; fresh CI required. No application assertion weakened.

- PR #74 browser run 47363863232 at `120e9f9`: 222/223. Both direct status paragraphs matched. In `build(g)`, preset handlers write the paragraph immediately following `.tp-io`; section-save handlers write a separate paragraph after `.tp-actions`. Scope the assertion to the preset result. Keep the dialog, edited CSS and byte-for-byte stored preset assertions.

## Theme-file import and raw desktop theme recovery

- #74 merged at `e8e9bb5ad836c33536de9b68febb1a437123df43`. Independent review 6191895177 passed at `7ca55469f0b6e03f83ad1a417604cdb9d23e4ac8`. PR runs 47366611214 and 47366611144 passed 26 architecture fixtures and 223 browser tests. The merge and tested checkout share tree `48d13cc56064590ad73970833328c06f34ddd0bd`.
- Separate follow-up from that merge replaces CSS-only compensation with an owner-captured callback. Real file-input fixtures cover a missing key, partial JSON with unknown fields, late section failure, exact raw and live state, retry, failed compensation and missing owner support. No data migration. Reverting this isolated change restores the former import behavior.

## Phase 4 handoff

第四阶段集中治理的开发交接基线为 `8a20ff3de8f4b3e3a701fb46bed840704cffb7ac`（#75 合入后的 `main`）。#69 收紧了日历存储接口的调用检查；#70–#73 统一了主题保存、预设编辑和备份校验的相关契约；#74 修复无背景图预设及空选择误操作；#75 让主题文件导入失败后能恢复原始桌面主题记录，包括原本缺失的键和含未知字段的历史 JSON。

该基线合并后，架构自测 26/26、浏览器回归 228/228。验收范围是仓库代码与 CI。EdgeOne 发布另行安排。[架构日志](https://github.com/yilan11/Time-phone-new-/actions/runs/47369949072/job/145169825029) · [浏览器日志](https://github.com/yilan11/Time-phone-new-/actions/runs/47369948903/job/145169824349) · [独立审查](https://github.com/yilan11/Time-phone-new-/pull/75#pullrequestreview-6192099351)

新功能从仓库根目录的 [AGENTS.md](../../AGENTS.md) 接手。七类后续事项保留在[维护任务池](TASK_POOL.md#phase-4-maintenance)，随功能开发或已确认的风险推进。

## 聊天回复与输入栏交互

- 开发基线为 `main` 的 `f1a7068`。`feature/chat-reply-controls` 提供主线改动。
- Playwright 新增 4 项，覆盖手动批量触发、5 秒和 10 秒计时、草稿隔离、设置重载和通讯导出、红包、重新生成失败保留和成功替换。
- 发布验收仍需 EdgeOne 测试站、真实文字 API 和手机输入法。候选需保留上一个已验证的正式包用于回滚。
### #53 保活测试候选

从 f1a706877222853463dabb4f44dfb5284b95ac62 重放 f107ea8 的启动、导航、流式、保活。保留旧草稿用于对照。候选增加关页重开取回、偏好未知字段保留和本机待取回库不可写时的直连回归。维护者报告旧测试包已在模拟上游下验证关页继续、跨 30 秒、110 秒截止和 Blob 读写；测试站随后已换包。此次代码的 CI 与新包的站点验收分别记录。测试环境和生产环境由维护者发布。

## Combined chat and keepalive test candidate
Local static check passed, architecture and job tests 53/53, focused browser tests 16/16, full browser suite 259/259 (Chromium 158). Deployment must supply the secured server gate and route policy separately. No credentials or legacy middleware included.

### #88 重新生成保活修复候选

基于 50036723c1e194409ca0f4e489adcc38c02710d4，恢复统一传输入口，待取回记录携带替换目标；通讯所有者校验、去重与失败保护，恢复中的部分回复不替换。旧任务兼容；回滚旧客户端丢弃待替换任务而非误追加。补充模拟真实同源任务接口的浏览器回归；本次未在本地执行完整 CI/真机，须等待最新分支 CI、独立复审及后续真实服务商验收。未合并或部署，门禁构建与旧版设置跨域另行处理。

### 设置 API 检测跨域独立候选

基于 #89 head，复用已有受保护路由，服务端允许名单默认空，固定两项操作，无 Blob/备份/配置格式变化；失败不自动重试，脱敏错误。新增单元测试与浏览器回归待 CI。Hark 所述 c090d1c 的仓库内容是 Cloudflare functions/_middleware.js，非实际 EdgeOne middleware.js，待取得无密钥的真实构建输入后整合。未部署或启用服务端允许名单。

### EdgeOne 可复现构建候选

基于设置检测候选，新增离线构建器、显式运行时清单及六项合成 ZIP/Git 仓库测试，接入现有架构 CI。安全门禁仅从已验收且哈希匹配的私有 ZIP 复用，配置冲突拒绝打包，最终 ZIP 和逐文件清单分离；不提交实际门禁、不修改云端配置。真实私有 ZIP 尚不可用，线上安全和正式发布未验证。待 CI 与独立复审。

### #89 P1-01 独立审查修复

基于 #91 集成树单独补丁：替换 IDB-first，失败保留旧快照与内存，light 失败补偿，IDB wrapper journal 处理两步间中断；直连替换复用 owner。新增长会话真实事务 abort+重载+重试、quota、启动中断恢复回归。CI/独立增量复审待完成；不部署。

### #90 P1-01 独立审查修复

仅主文字检测按次主动勾选；默认/保护状态/非主文字不发送 key 到本站。无密钥 capability 在实际转发前确认精确允许名单，未知提交结果不重试。恢复原直连 redirect 策略；补充真实设置 UI、无密钥预检及其他 API 类型回归。待新 CI 和独立复审；不启用配置、不部署。

- #92 开发者自查补充：避免成功替换二次隐式保存；启动确认后清除 journal，新增已提交 journal 重载两次及 light 失败+补偿 abort 恢复测试，待最新 CI。
- #93 开发者自查补充：程序化设置赋值/预设可能绕过 input 事件，授权按勾选时准确表单值绑定，增加程序改 key 不转发用例；同步 #92 最新恢复补丁。

- #92 独立复审：原 P1-01 数据保护专项通过，新增 P1-02（跳过完整渲染链，4 个浏览器失败）。修复只贯穿 renderMessages({persist:false}) 选项，保留装饰链及所有原断言；长历史成功替换测试加强 DOM 行/头像/正文/时间与 journal 原值断言。#93 同步 #92 最新修复，密钥授权增量不变；最新 CI/独立复审待完成。

### 2026-12-06 测试站实测与有限修复候选

- Hark 回执：main 128c2f34c，测试部署 dpbgtjogfyfp，105 文件 ZIP SHA256 3e296d0900357b9925a117083421f52b942b7a07da5dfaf58d2a126afcfd353c。门禁、实际聊天、流式、重新生成保护和保活通过；设置诊断 capability 403。重新生成中途刷新未重复但后台完成语义仍未证实。SDK 四文件由维护者另行补入；修复候选增加可复现保留方式。正式站未变更（回执）。
- 本候选仅修改来源检查、离线构建及对应测试/文档；新的 CI、独立增量审查和真实 EdgeOne 测试待执行，不把内部 URL 不一致推测当作已证实事实。

### 聊天体验增量：会话内搜索候选

基于 main 20474c702f5db3891751cfe07522fe73a730b6fa，仅已有聊天 UI、导航、样式、资源缓存版本、测试与文档。新增独立搜索页及完整历史分页、角色隔离、定位、文本安全渲染和返回回归；没有新持久化数据或外部请求。远端独立分支开发，本环境未执行本地浏览器或真机测试，待 CI、独立审查与发布验收。

### 聊天体验增量：会话偏好候选

在会话搜索候选 ae3d78f9 上叠加消息免打扰、置顶、特别关心。仅新增可选联系人字段，不修改消息、回复请求、备份 envelope 或保活模块。补充隔离、排序、未读、后台交付、重载、未知字段与同步保存失败的浏览器回归。远端分支开发，待最新 CI 和独立审查。

### 聊天体验增量：输入栏与展开面板

叠加会话偏好候选 9e7c0993。浅蓝灰加号/发送键，表情入口与基础 Unicode 表情，面板进入正常布局流，主壳触屏高亮透明。更新原红包/重新生成测试的布局断言以匹配新要求，新增窄屏、面板互斥、草稿、发送和离开回归。无新存储或请求，远端分支提交待 CI；真实移动端及独立页面高亮未验证。

### 聊天体验增量：位置和钱包转账入口

叠加 7d8d40a9 候选，新增位置编辑/定位/确认及原钱包的定向转账入口。保持存储键、备份格式和文字 API 消息结构，无新角色、无真实支付。补定位确认、取消、角色隔离、钱包确认/余额/收款角色及返回浏览器用例，未本地运行，待 CI。图片消息因现有轻量快照可能剥离图像而独立处理。

### 输入栏颜色回归修复

#99/#100 原始浏览器 CI 分别 275/276、277/278；唯一失败为通用主题按钮选择器覆盖聊天浅蓝灰。通用主题规则排除聊天 composer（不改变其他按钮选择器权重），聊天已有专用规则继续拥有颜色/圆角，保留原断言及所有测试。等待新 Head CI，未部署。

### 聊天体验增量：角色消息长按

叠加 #100 颜色修复候选 e22dd963，角色消息仅收藏/引用，收藏入口复用通讯「我」，引用草稿会话隔离，发送沿用原文字消息流程。新增长按、菜单、重复收藏、角色隔离、重载、同步存储失败回归。远端分支开发，未本地运行，待 CI/独立审查；图片消息另行处理。

### 聊天体验增量：拍照和相册

叠加 #101 绿色候选 a98f3d7。实现拍照、设备相册、本机相册页、发送前预览、照片引用及同步失败保护；补浏览器模拟文件选择、取消、重载、备份恢复及重复引用测试。远端分支提交，无本地浏览器或真实移动端相机测试，等待 CI 与独立审查；暂未部署。

### P1-01 发送失败保护（最终独立审查）

#100/#101 共用根因：message 原先忽略 commPersist 返回值。现在权威通讯同步快照失败即回退本次追加并返回 false，不提前写旧演示快照或渲染，不安排该次发送的自动回复；成功后复用完整渲染并避免重复通讯保存。位置确认与引用/文字发送原有条件分支保留输入，失败后可重试。新增配额注入、自动回复不触发、草稿/弹窗保留、单次重试及重载测试；不改照片、钱包、存储结构及备份协议。待最新 Head CI 与 P1 独立复审。
