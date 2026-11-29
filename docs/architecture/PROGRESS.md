# Architecture governance progress

## Checkpoint — 2026-11-29

- Repository: `yilan11/Time-phone-new-` (trailing hyphen is significant).
- Base: `fix/first-round-bugfix-2026-11-29` at `b70838662e7d27bf67f68801b08d2e45e351a634`.
- Governance branch: `architecture/governance-baseline-2026-11-29`.
- `main` untouched; communications behavior protected and unchanged.

### Completed

1. Enumerated tracked files and runtime entrypoints.
2. Confirmed no root package/build/test/lint configuration.
3. `node --check` passed for all non-vendor root/nested JS files.
4. Recorded script order, global APIs, cross-module references, storage namespaces, duplicate binary groups and protected scope.
5. Added architecture map, ADRs, task pool, static checker and CI workflow.
6. Extended the storage map to include calendar, theater, tarot and widget preview namespaces.
7. Added README development entrypoint and initial Agent collaboration constraints.

### Findings

- `desktop.js` and `widgets-ins.js` both write desktop layout state.
- Theme persistence spans `theme.js` and `theme-parts.js`.
- `worldbook.js` reads contacts through `window.comm`.
- Global APIs and script order are implicit.
- Identical images exist at multiple paths; calendar variants may differ.
- Browser regression automation is not configured.

### Validation status

The recorded baseline validation passed: `node scripts/check-architecture.mjs` checked 25 main-entry script references, 9 stylesheets, 27 JavaScript files and 1 inline shell script; `git diff --check` passed. Browser/e2e was not run. The static checker is not a substitute for browser behavior tests. No app runtime, persisted schema, or communications code changed in this checkpoint.

## Checkpoint — 2026-11-30: AI agent discoverability

- New branch: `architecture/agent-onboarding-2026-11-30`, based on governance commit `52387862d5fa48feaf748b25ca24a5d9cec26c7a`.
- Added root `AGENTS.md` as the repository-wide instruction entrypoint.
- Added `.github/copilot-instructions.md` for GitHub Copilot.
- Added `docs/architecture/AGENT_GUIDE.md` as the detailed architecture and contribution contract.
- Updated this README to link the agent entrypoints and architecture documents.
- Documentation-only change: no application runtime, communication behavior, persisted data, or production deployment changed.
- Validation limitation: files were committed through the GitHub API because a local checkout/worktree and browser runtime are not available in this execution environment. The new documentation has not yet received a local diff check or browser test. Existing architecture CI must be observed on this branch/PR before treating CI validation as complete.

### Next bounded tasks

1. Restore an executable isolated checkout and browser test environment.
2. Add browser smoke and persisted-data contract tests.
3. Complete CSS/dynamic selector/HTML route dependency inventory.
4. Only then consolidate desktop layout persistence, preserving v4 layout and legacy cleanup behavior.
