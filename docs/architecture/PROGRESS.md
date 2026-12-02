# Architecture governance progress

## Checkpoint — 2026-11-29

- Repository: `yilan11/Time-phone-new-` (trailing hyphen is significant).
- Base: `fix/first-round-bugfix-2026-11-29` at `b70838662e7d27bf67f68801b08d2e45e351a634`.
- Work branch: `architecture/governance-baseline-2026-11-29`.
- Original isolated worktree: `/home/ubuntu/phone-architecture-worktree`.

### Completed

1. Created clean isolated worktree from first-round fix branch.
2. Enumerated tracked files and runtime entrypoints.
3. Confirmed no root package/build/test/lint configuration.
4. `node --check` passed for all non-vendor root/nested JS files.
5. Recorded script order, global APIs, cross-module references, storage namespaces, duplicate binary groups and protected scope.
6. Added architecture map, ADRs, task pool, static checker and CI workflow.
7. Extended the storage map to include calendar, theater, tarot and widget preview namespaces.
8. Added a README development entrypoint and explicit Agent collaboration constraints.

### Initial findings

- Desktop layout and theme persistence initially had multiple writers; these were subsequently consolidated behind owner APIs.
- Global APIs and script order are implicit because the application uses classic scripts.
- Calendar variants share storage namespaces but have distinct UI contracts.
- Browser regression automation was not initially configured; focused Playwright coverage was later added.

## Selective adoption checkpoint — 2026-11-30

- Integration branch: `integration/safe-adoptions-2026-11-30`.
- Original base: `main` at `1d88947a235a2ab5ea2275f48cde792aefae3322`.
- Final PR head: `87bec3254212a9b28ae7e16a43dcfb44620bceb7`.
- PR: [#4](https://github.com/yilan11/Time-phone-new-/pull/4).

### Selective changes and protection

- Adopted desktop layout storage-owner cleanup and theme global-CSS owner API with browser contracts.
- Added a read-only communications consumer bridge; removed destructive KK-only filtering while preserving imported contacts, groups, history, profile links and unknown fields.
- Malformed communications storage now blocks both communications persistence and the coupled legacy app-snapshot write; raw values remain untouched pending recovery.
- Adopted transactional backup import/export for matched standalone widget/theater localStorage keys and calendar photo IndexedDB Blob, including secret redaction/preservation and compensating rollback. This is a best-effort compensating transaction across localStorage and IndexedDB, not an atomic cross-store database transaction; rollback failures are surfaced with exact affected keys.
- Added regression coverage for communications protection, backup rollback, photo bytes, API owner restore, desktop layout, theme storage and responsive shell geometry.
- Fixed fresh-install communications seeding without filtering imported roles.
- Removed orphaned default Ayao feed posts/notices when the corresponding contact is absent, while preserving unrelated user-created feed data.

### Validation evidence

- Architecture checks run `46470267106`: completed / success.
- Browser smoke run `46470267112`: completed / success; the browser job reported 72 passed, 0 failed.
- Vercel preview deployment `dpl_4itceRnZdpTHB2vUCHS1pCuPkyDi`: `READY`, built from the exact final PR head SHA above.
- User verified the preview behavior available in the current product: communications/contact behavior, role creation and message persistence, music, wardrobe, theme, and backup import/export.
- Feed publication itself was not user-tested because that product feature does not yet exist. Automated regression coverage simulates preservation of an existing user post; real publication acceptance is deferred until the feature is implemented.

## Post-merge checkpoint — 2026-12-01

- PR #4 was marked Ready and squash-merged after the user explicitly authorized merge.
- Merge commit: `edde87e61661f0ff50c83076c500010619d8025c`.
- GitHub confirmed PR #4 is closed with `merged=true`.
- A direct compare confirmed `main` is identical to the merge commit at the time of this checkpoint.
- PR #1 remains frozen and untouched.
- Production deployment was not triggered or claimed; the verified Vercel deployment was the PR preview only.

### Governance correction

The original task pool and progress record still described PR #4 as Draft/unmerged. This checkpoint updates those stale statements. The task pool now records the merge as complete and preserves the remaining work as open tasks rather than treating unavailable product features as blockers.

### Next bounded work

Continue with the P0 dependency graph completion: inventory dynamic selectors, inline-script references, CSS URLs/imports and HTML-app routes. Keep this as a read-only audit first; do not rename selectors, consolidate CSS, alter iframe routes or change persisted schemas as part of inventory generation. Follow with focused high-risk migration-preservation tests from the P1 task pool.


## Fail-closed storage sweep checkpoint — 2026-12-01

- Approved policy applied to isolated domain candidates: malformed or unsupported data is retained byte-for-byte, automatic writes are blocked, and destructive recovery requires an explicit user action. No cross-database atomicity is claimed; backup import uses compensation rollback where supported.
- Candidate coverage is split by storage owner: masks/theater (#10), worldbook (#11), memory (#12), wardrobe (#13), MCP (#14), standalone widgets (#24 and #34–#39), settings/API (#26 and #28), desktop (#27), music (#29), CSS presets (#30), Gomoku (#31), wallet (#32), profiles (#33), home widgets (#40), tarot (#41), calendar (#42), calendar photo IndexedDB (#43), calendar-snow (#44), theme (#45), notes (#46), and theme parts (#47).
- Architecture checks and Browser smoke tests passed on the current heads of the active domain candidates listed above. This is per-branch evidence, not an integrated release test.
- Superseded same-owner candidates were reviewed, commented, and closed without merging: #15, #16, #17, #18, #19, #20, #21, #22, #23, and #25. The selected replacements are documented on the respective PR conversations.
- Integration dependencies: #26 consumes the API owner rollback interface from #28; #43 adds IndexedDB photo protection in the same calendar page touched by #42; #24 malformed-format checks are complemented by #34–#39 read-failure/reset coverage; #40 owns the separate home-widget store.
- Main remains at edde87e61661f0ff50c83076c500010619d8025c. No domain candidate was merged and no production deployment was triggered.
- Vercel preview creation for the latest #47 head was rejected with build-rate-limit; this is a preview-capacity limitation, not a failed application test. No integrated preview is available yet, so Android acceptance remains pending until a single reviewed integration preview exists.

### Closeout gate

1. Finish the remaining candidate checks and review the shared-file integration order.
2. Prepare one non-production integration preview without merging to main.
3. Run the agreed Android acceptance checks once against that integrated preview.
4. Only after explicit user approval consider any merge or production action.
