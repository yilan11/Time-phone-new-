# Repository instructions for AI agents

This file is the repository-wide entry point for AI coding agents. Read it before inspecting or changing code.

## Required context
1. Read `README.md`.
2. Read `docs/architecture/AGENT_GUIDE.md`.
3. Read `docs/architecture/ARCHITECTURE_MAP.md`, `DEPENDENCY_INVENTORY.md`, `STORAGE_SCHEMA_INVENTORY.md`, `DECISIONS.md`, `TASK_POOL.md` and `PROGRESS.md`.
4. Check the current branch, working tree and latest commits before editing. Never assume an old handoff is still current.

## Protected boundaries
- Do not commit directly to `main`; use an isolated worktree and a task-specific branch.
- Communications is a protected domain: do not casually modify `app.js`, communications UI, message/contact behavior, communication data structures or their persisted formats.
- Do not change user-persisted schemas, storage keys, API request formats, backup/import/export contracts or public global interfaces without an explicit compatibility plan and regression tests.
- Never silently replace malformed or unsupported persisted data with defaults. First preserve the original raw value and establish a tested recovery policy; destructive reset/migration requires explicit product approval.
- Do not deploy production or merge into `main` as an incidental part of a task.
- Do not claim a test, build, browser run or deployment succeeded unless it was actually executed and its result observed.

## Mandatory placement and merge policy
- Follow the new-feature directory, module interface, storage registration and CSS rules in `docs/architecture/AGENT_GUIDE.md` before writing code; existing functionality remains with its canonical owner in `ARCHITECTURE_MAP.md`.
- Do not bypass static-architecture-check or browser-smoke. Both checks must pass for the latest PR head before authorized merge. GitHub required-check protection is a separate repository setting; never claim it is enabled without evidence.
- Dynamic storage/backup writes and dependency/selector gaps still require tests and review.

## Architecture principles
- Establish one authoritative owner for each business rule, persisted state and configuration.
- Prefer canonical implementations and narrow domain APIs over duplicated logic and cross-domain mutation.
- Keep modules cohesive, dependencies directional, and changes local to the owning domain.
- Complete caller migration and verify behavior before deleting replaced implementations.
- Avoid speculative abstractions, cosmetic directory moves and compatibility layers without a concrete need.
- Preserve intentional differences between standalone applications unless product behavior is explicitly approved to converge.

## Required workflow
1. Inspect callers, readers/writers, storage keys, migrations, load order, CSS selectors, HTML entrypoints and external contracts before changing a module.
2. State the task boundary and expected behavior; record material architecture decisions in `docs/architecture/DECISIONS.md`.
3. Work in an isolated worktree and task-specific branch.
4. Make one bounded change set. Add or update tests that cover the behavior and migration risks.
5. Run the available static checks and relevant tests. Report unavailable checks explicitly; do not substitute assumptions.
6. Review the diff for accidental protected-scope changes, dead code, duplicate implementations and unrelated formatting.
7. Update `TASK_POOL.md` and `PROGRESS.md` with evidence, commit the work, and leave `main` untouched unless explicitly requested.

## Current high-priority work
Follow `docs/architecture/TASK_POOL.md` and `PROGRESS.md`; do not invent a parallel backlog. On main at `cc030c4`, the desktop-layout and theme storage ownership migrations, read-only communications consumer boundary, profiles/masks deferred load order, duplicate image cleanup, memory/wardrobe read migrations and API-config backup apply/rollback owner integration are adopted. PR #48 adopted the fail-closed storage sweep and PR #52 adopted communications IndexedDB. The photo-widget runtime extraction is not adopted; do not assume PR #1 is main. Consult the current task pool before creating competing changes; PR #54 adopted the relevant PR #9/#1 guardrail candidates and required CI is enforced on main; do not merge stale alternatives. PR #56 adopted local artwork references, not shared photo-widget runtime extraction. Reconcile the deployed timetable and widget-fit features with main before further feature divergence; deployment source at `5f03b3c` is not a substitute for main. See the task pool and release checkpoint. Read `DEPENDENCY_INVENTORY.md` and `STORAGE_SCHEMA_INVENTORY.md` before selecting a task. The storage inventory records current data shapes, owners, startup migrations, backup inclusion gaps and high-risk seams; do not change a persisted contract from the inventory alone.

## Completion report
For each task, report: branch and commit, files changed, behavior changed, tests actually run and results, tests not run and why, migration/rollback risks, and remaining tasks.
