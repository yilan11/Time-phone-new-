# AI Agent development guide

This document is the operational architecture contract for humans and AI agents contributing to this repository.

## 1. Product and runtime shape

雪落机 is a mobile-first, local-first phone-style web application. The primary shell is `index.html`, which loads classic scripts in a meaningful order and exposes a number of global interfaces. Several tools are intentionally independent HTML applications. `mcp-proxy/` is a separate Node service.

This is not currently a conventional bundled ES-module application. Do not assume a package manager, bundler, test runner or module graph exists at the repository root; inspect the actual files and workflows first.

## 2. Source-of-truth hierarchy

When sources disagree, use this order and resolve the discrepancy in a documented change:
1. Current executable code and tests for actual runtime behavior.
2. Accepted decisions in `DECISIONS.md`.
3. The architecture inventory in `ARCHITECTURE_MAP.md`.
4. Current priorities and verified state in `TASK_POOL.md` and `PROGRESS.md`.
5. README and agent instructions as navigation/working policy.

The architecture map is an evidence-based snapshot, not an aspirational design. Re-verify its observations before relying on them.

## 3. Core architecture objectives

- **Single Source of Truth:** one authoritative owner for each business rule, configuration and persisted state.
- **Canonical Implementation:** avoid parallel implementations and unnecessary compatibility wrappers.
- **Deep Modules:** expose small, stable domain interfaces and hide internal complexity.
- **High Cohesion / Low Coupling:** keep responsibilities clear and dependency direction explicit.
- **Locality of Change:** a domain change should normally be contained within its owning module and contract.
- **Deletion over Accumulation:** once migration is proven, remove obsolete paths rather than keeping permanent dual systems.
- **Enforceable Architecture:** encode stable boundaries in CI, static checks and contract tests.

These objectives do not justify speculative abstractions, broad rewrites or directory moves without demonstrated value.

## 4. Protected domain and compatibility contracts

Communications is a protected domain. Treat `app.js`, communications UI, message/contact behavior, communication state and its persistence as high-risk. Do not change them as collateral cleanup.

The following are compatibility contracts until explicitly audited and covered by tests:
- localStorage keys, serialized schemas and migration behavior;
- backup/export/import formats;
- API request/response payloads and authentication behavior;
- public globals consumed by other scripts;
- classic script loading order and DOM selectors used by runtime code;
- standalone HTML entrypoints and their distinct user-facing behavior.

A proposed change to any of these requires a reader/writer/caller inventory, a migration or rollback plan, and regression coverage. A code cleanup is not permission to silently change user data.

## 5. Dependency and state ownership rules

Before changing a module, identify:
- all static and dynamic callers;
- global variables/functions read or written;
- script load-order assumptions;
- DOM IDs/classes and dynamically constructed selectors;
- storage keys, schemas, migrations and every reader/writer;
- API, backup and import/export boundaries;
- standalone pages or integrations that reuse the implementation.

A module must not directly mutate another domain's serialized state. Consumers should call a narrow owner-provided operation. Do not consolidate storage until historical data and migration behavior are covered by tests.

Known risks from the current baseline include:
`desktop.js` is the sole owner of `snowfall-desktop-layout-v4`; `widgets-ins.js` owns only `snowfall-inswidgets-v1`.
- `theme.js` is the sole owner of `little-phone-beauty-v1`; `theme-parts.js` uses its owner API for global CSS import/export.
- `worldbook.js`, `memory.js` and `wardrobe.js` consume frozen read-only snapshots from `comm-read-contract.js`; `app.js` remains the protected communications owner.
- `profiles.js`/`masks.js` deferred-script timing is covered by a browser contract. Explicit profile-to-communications write integration remains a protected seam.
- `app.js` owns `little-phone-api-v1` and exposes `snowfallApiConfig.restoreRaw()` for privileged restore. `settings.js` delegates import through `restoreRaw()` and compensating rollback through `restoreRawForRollback()`; browser contracts protect key retention and live in-memory state. Other backup domains still use generic cross-domain writes.
- `settings.js` performs generic multi-domain backup import/export and can write application-owned keys; this requires versioned validation/rollback contracts.
- `calendar.html` and `calendar-snow.html` have meaningful differences and must not be merged by filename similarity alone.

The current dependency inventory records verified ownership and unresolved seams. PR #52 adopted `comm-idb.js` before `app.js`; `app.js` owns communications lifecycle and exposes `snowfallCommStore` for backup, while consumers retain the read-only bridge. Do not modify this protected migration as incidental cleanup. Re-read it before assigning a migration; do not treat completed items as open work. `STORAGE_SCHEMA_INVENTORY.md` is the required companion reference for persisted keys, serialized shapes, IndexedDB stores, startup normalization/migrations and backup coverage. Do not rename keys, add schema versions, expand backup scope or run destructive migrations based only on an inventory entry.

## 6. Change protocol

For each bounded task:
1. Confirm the repository, current branch, base commit and clean/dirty worktree.
2. Create an isolated worktree and task-specific branch. Never develop on `main`.
3. Read the relevant code in full enough to understand its call graph and data contracts.
4. Write down the intended invariant and the behavior that must remain unchanged.
5. Add a focused test or baseline before changing high-risk behavior.
6. Implement the smallest complete migration. Update all callers and remove the replaced implementation only after verification.
7. Run static checks, unit/contract tests and browser tests relevant to the change.
8. Inspect the final diff for protected files, accidental behavior changes, dead code and unrelated churn.
9. Update the architecture map/ADRs/task pool/progress when their facts or status change.
10. Commit the batch and report exact evidence.

If the environment cannot run a required test, do not fake a pass. Record the limitation and avoid risky changes whose correctness depends on that test.

## 7. Verification levels

Keep these separate in reports:
- **Static validation:** syntax, references, duplicate declarations/references, formatting or architecture rules.
- **Unit/contract validation:** deterministic domain logic, storage schemas, migrations and API contracts.
- **Browser smoke/e2e:** real page loading, DOM behavior, navigation, interaction and persisted user flows.
- **Deployment validation:** the deployed artifact and its runtime behavior.

Passing one level does not imply passing another. In particular, the existing architecture checker does not prove browser interaction correctness. Initial Playwright tests live in `tests/browser/`; run them with `npm install --no-save --package-lock=false @playwright/test@1.58.2`, `npx playwright install chromium`, then `npx playwright test --config=tests/browser/playwright.config.js`. The workflow is `.github/workflows/browser-smoke.yml`. It currently covers mobile-sized page loading for the main shell and standalone tools; notes persistence and malformed-record preservation; desktop v3-to-v4 migration and retired-widget cleanup; theme owner updates and theme JSON import/export; immutable communications read snapshots; profiles/masks deferred load order; calendar variant distinctions; photo-widget image/text persistence, cross-domain boot fixture preservation, profile commId backfill idempotency, malformed profile and unsupported wallet preservation, calendar event/preferences and IndexedDB retention, Tarot, Theater recovery, and nt/nw/wk widget persistence (41 browser tests passed, including the calendar reminder adapter dual-write contract). Expand coverage by domain only after documenting behavior and fixtures.

## 8. Parallel agent coordination

Parallelize only work with clear file and ownership boundaries. Before delegating, provide each agent:
- one bounded task and explicit non-goals;
- files it may edit and protected files it must not touch;
- the relevant contracts and required tests;
- the branch/worktree and expected commit/report format.

Do not allow multiple agents to independently change the same storage owner, public interface, shared CSS contract or architecture decision. Integrate by reviewing commits and tests, not by concatenating competing implementations.

## 9. Current execution order

Use `TASK_POOL.md` as the authoritative backlog. The current safe sequence is:
1. Complete generated inventories for HTML script/style/iframe/local-asset references, storage read/write sites, global providers/consumers, and selectors/templates/CSS. `DEPENDENCY_INVENTORY.md` is a verified first-pass map, not yet exhaustive.
2. Establish schema, migration, malformed-data, API-config and backup import/export contract tests before changing persisted-state boundaries.
3. Resolve remaining generic backup restore seams (the main API owner apply/rollback integration is already adopted) through owner APIs and explicit compatibility tests.
4. Continue duplicate implementation audits only where evidence shows identical behavior; preserve standalone contracts and delete replaced code only after caller migration.
5. Add enforceable reference, storage-owner, global-interface and selector rules to CI only after their inventories are validated.

Do not skip ahead to a storage rewrite because the duplication looks obvious.

## 10. Required handoff format

Every completed batch must record:
- repository and branch;
- base and resulting commit SHA;
- exact files changed;
- architecture invariant established;
- tests run, commands and observed results;
- tests not run and concrete reason;
- data migration, compatibility and rollback risks;
- remaining work and next bounded task.

Keep this repository documentation current so a new AI agent can resume without relying on private chat history.
