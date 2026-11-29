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
7. Extended the storage map to include the calendar, theater, tarot and widget preview data namespaces.

### Findings
- `desktop.js` and `widgets-ins.js` both write desktop layout state.
- Theme persistence spans `theme.js` and `theme-parts.js`.
- `worldbook.js` reads contacts through `window.comm`.
- Global APIs and script order are implicit.
- Identical images exist at multiple paths; calendar variants may differ.
- Browser regression automation is not configured.

### Validation status
`node scripts/check-architecture.mjs` passed: 25 local scripts, 9 stylesheets, 27 JavaScript files and 1 inline shell script checked. `git diff --check` passed. Browser/e2e not run; Playwright/Puppeteer/jsdom and a browser binary are absent in the sandbox. No app runtime, persisted schema, or communications code changed in this checkpoint.
