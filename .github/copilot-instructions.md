# Copilot repository instructions

Follow the repository-wide `/AGENTS.md` first. Before editing, read:
- `docs/architecture/AGENT_GUIDE.md`
- `docs/architecture/ARCHITECTURE_MAP.md`
- `docs/architecture/DEPENDENCY_INVENTORY.md`
- `docs/architecture/STORAGE_SCHEMA_INVENTORY.md`
- `docs/architecture/DECISIONS.md`
- `docs/architecture/TASK_POOL.md`
- `docs/architecture/PROGRESS.md`

Critical constraints:
- Never work directly on `main`; use an isolated worktree and task branch.
- Communications code and behavior are protected. Do not modify `app.js`, communications UI/data or message/contact behavior as incidental cleanup.
- Do not change persisted schemas, storage keys, API payloads, backup/import/export formats or public globals without compatibility tests and a migration plan.
- Trace all callers and state readers/writers before changing ownership.
- Migrate all callers, verify behavior, then remove obsolete code; avoid long-lived dual implementations.
- Do not claim tests were run unless they were executed. Static checks are not browser regression tests.
- Update architecture decisions, task pool and progress records when the architecture or task status changes.
- Do not merge or deploy unless explicitly requested.
