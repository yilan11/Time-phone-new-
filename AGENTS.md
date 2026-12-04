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
Follow `docs/architecture/TASK_POOL.md` and `PROGRESS.md`; do not invent a parallel backlog. Phase 1 main `7bb1dbde5492898d9ef1bfa07e5c7c327893593e` passed architecture 47138705036 and browser 47138704801 (182/182). PRs #55/#58/#59/#60/#61 are adopted, including canonical timetable record, stale-save protection, widget-fit CSS consolidation and the three-page photo runtime. Do not revive the old photo scripts, CSS overlay or stale alternatives. Production parity is not implied by main adoption. Phases 2 and 3 are adopted (#62–#67). Final phase 3 main `af0939ccba5adbf7f65bd7cb6aabaaafd33f9bcc` passed architecture 47265624760 (15/15 checker fixtures) and browser 47265624662 (201/201), verified from post-merge job logs. Use the canonical calendar runtime, record validator and photo store in `apps/calendar/`; do not restore duplicate implementations. Phase 4: follow the existing TASK_POOL for bounded dependency, duplication, storage safety and CSS audits. No schema rewrite from inventory alone.

## Completion report
For each task, report: branch and commit, files changed, behavior changed, tests actually run and results, tests not run and why, migration/rollback risks, and remaining tasks.
