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
- Before adding a standalone app, follow [app integration and backup checks](docs/architecture/AGENT_GUIDE.md#standalone-app-checklist), including cache versions and release ZIP verification.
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

## Incremental review fixes

- Track each finding by ID, severity, status and evidence. Update only changed findings on follow-up.
- Fix failed requirements and proven regressions with the smallest patch. Reopen passed items only when affected by the fix and explain the dependency.
- Data loss, secret exposure, broken behavior and failed required checks block acceptance. Track optional style changes and unconfirmed risks separately.
- Run focused tests during iteration. Batch the complete patch for final CI and verify both required checks on the latest head.

## Required workflow
1. Inspect callers, readers/writers, storage keys, migrations, load order, CSS selectors, HTML entrypoints and external contracts before changing a module.
2. State the task boundary and expected behavior; record material architecture decisions in `docs/architecture/DECISIONS.md`.
3. Work in an isolated worktree and task-specific branch.
4. Make one bounded change set. Add or update tests that cover the behavior and migration risks.
5. Run the available static checks and relevant tests. Report unavailable checks explicitly; do not substitute assumptions.
6. Review the diff for accidental protected-scope changes, dead code, duplicate implementations and unrelated formatting.
7. Update `TASK_POOL.md` and `PROGRESS.md` with evidence, commit the work, and leave `main` untouched unless explicitly requested.

## 当前基线与新功能入口

第四阶段集中治理已收尾。功能开发从当前 `main` 建分支；本轮验收版本及 CI 证据见[交接记录](docs/architecture/PROGRESS.md#phase-4-handoff)。

1. 修改已有功能，先从[模块地图](docs/architecture/ARCHITECTURE_MAP.md)找到所有者，查清调用方和存储键。
2. 新增功能，按[开发指南](docs/architecture/AGENT_GUIDE.md)确定目录、公开接口、样式范围与测试。新增独立网页 App 可从[制作说明与可复制指令](app-templates/README.md)和[空白 HTML](app-templates/html-app-template.html)起步。
3. 具体需求、缺陷或兼容性风险涉及历史模块时，从[维护任务池](docs/architecture/TASK_POOL.md#phase-4-maintenance)选取有关事项，沿用独立审查与 CI 门禁。

## Completion report
For each task, report: branch and commit, files changed, behavior changed, tests actually run and results, tests not run and why, migration/rollback risks, and remaining tasks.
