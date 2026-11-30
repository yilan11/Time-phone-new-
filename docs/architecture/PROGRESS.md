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
