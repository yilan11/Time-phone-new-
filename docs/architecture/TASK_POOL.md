# Architecture governance task pool

独立应用接入规则见 [开发清单](AGENT_GUIDE.md#standalone-app-checklist)。新增页面须核对存储、冒烟测试和最终 ZIP，私有打包清单由发布方验证。

A task is complete only after callers migrate, replaced code is removed where safe, and regression checks are added.

## P0 — main adoption first
- [x] Architecture-only PR #54 merged at `7abac40` after latest static/browser CI and separate-context AI review.
- [x] Main protection enabled; branch summary confirms both required GitHub Actions checks enforced for everyone. Detailed administration endpoint remains inaccessible.
- [x] All-branch push and PR workflows verified on post-adoption PR #56; protected main checks passed on `cc030c4`.

## Standalone app backup policy

独立应用备份检查：新增普通键需接入 publicAppRecords，敏感键须独立设计脱敏和本机密钥保留。禁止把凭据存入普通记录。

## P1 — source and release reconciliation
- [x] Replace three photo-widget line-art absolute URLs with relative assets; PR #56 merged at `cc030c4`, candidate #57 tested and reported deployed at `5f03b3c`.
- [x] Fast-forward deployment source branch to exact reported production SHA `5f03b3c`; no production upload in this bookkeeping operation.
- [x] Scan both fixed source trees for literal URLs targeting existing hosting domains (66 distinct runtime text blobs; no matches). Dynamic URLs, vendor code, user settings and external consumers are not covered.
- [x] Reconcile deployment-specific course timetable app/widget: #59 merged at `68f53bb` after canonical record, background compensation, lifecycle and P1 stale-write protection; exact P1 fix passed 157/157 and retargeted candidate passed both checks. Background Blob backup scope remains separately deferred.
- [x] Reconcile widget-fit CSS: #60 merged at `84dd1ec2` after 167/167 browser tests; CSS owner consolidation and retired-overlay guard adopted.
- [ ] Review platform-specific gate adapter and publishing workflow without exposing private deployment configuration; retain exact SHA release artifact verification and rollback safeguards.
- [x] Resolve PR #55 documentation inconsistencies and publish only non-sensitive deployment records; merged at `a6754bab`.
- [ ] Audit external consumers and platform configuration before separately authorized public preview decommissioning.

## P0 — evidence and guardrails
- [x] Map runtime, entrypoints, script order, global APIs, initial storage keys and protected boundary.
- [x] Add static validation for primary-shell references and JS syntax.
- [x] Add a CI workflow to run static validation on PRs and relevant pushes.
- [x] Add browser smoke/contract tests for shell, storage contracts and selected standalone pages (coverage is focused, not exhaustive).
- [x] All-page literal HTML/CSS/inline script checks and regression fixtures adopted via #54; dynamic references and full graph remain open.
- [ ] Complete dependency graph: adopted literal checks from #9; dynamic selectors, generated routes and ownership remain open.

## Standalone app checks

新增普通键同时登记 index.html 的 JSON 键名、settings.js 对应校验和存储清单。审查修复沿用 AGENTS.md 的增量流程。

独立应用门禁已覆盖直接字符串与内联脚本。新增敏感应用记录时必须先设计独立脱敏策略并扩展检查器，不能登记为普通记录。

## P1 — ownership and dependency direction
- [x] Make desktop layout persistence single-owner and protect unrelated V4 widget records with browser regression coverage.
- [x] Add narrow read-only communications snapshot contract and migrate worldbook/memory/wardrobe consumers; preserve communications storage schema.
- [x] Verify and cover deferred profiles/masks load-order contract.
- [x] Route theme global CSS reads/writes through the theme owner API with browser coverage.
- [ ] Continue per-domain schema/version/migration ownership audit; current inventory remains a first-pass contract map.

## P2 — duplicate representations
- [x] Trace/canonicalize identical root/assets images after reference audit (2026-12-02; enforced by static check).
- [x] Calendar core duplicate verified identical at `7bb1dbd`; #63 adopted canonical `apps/calendar/runtime.js`, removed both inline copies and added guards/browser test. Product-level convergence remains deferred.
- [ ] Audit remaining standalone pages/templates for copied implementations without erasing standalone contracts; photo-widget migration is complete via #61, not an open migration.
- [ ] Audit repeated helpers and API/error handling before adding shared abstractions.

## P3 — enforce boundaries
- [ ] Add global/import dependency policy after public contracts are documented; review existing PR #1 before duplicating its guardrails.
- [x] Narrow literal-key ownership/communications order checks adopted via #54.
- [ ] Extend storage-owner enforcement beyond the 17 established literal keys and calendar photo DB literal; #62 covers executable inline scripts, #63/#64/#67 added established owner and load constraints. Aliases, computed keys, event attributes, dynamic scripts and generic backup writes remain open.
- [x] Add focused backup import/export contracts for validation, secrets, localStorage rollback, calendar photo Blob round-trip, and rollback failure reporting.
- [ ] Add CSS ownership/design-token checks after cascade contracts are understood.
- [ ] Audit MCP proxy dependencies/security and lockfile strategy.

## Deferred — product/architecture decision
- [ ] Whether root app should migrate to ES modules.
- [ ] Whether standalone tools remain separate HTML artifacts or become shell modules.
- [ ] Whether a root package/build system is justified.
- [ ] Whether calendar experiences should converge; differences need product review.


## Calendar field compatibility

日历字段兼容验收覆盖跨页面事件编辑、装饰编辑及明确清除。

## Current acceptance gate — 2026-12-03
- [x] PR #4 merged; PR #48 fail-closed sweep, PR #49 image cleanup, PR #50 compression and PR #52 communications IndexedDB merged into main.
- [x] Main `b26957f2` architecture checks and browser smoke CI completed successfully (runs `46931540749` and `46931540741`).
- [ ] Reconcile historical open PRs #1, #2, #7, #8, #9 and storage-domain PRs integrated through #48 before parallel work. Do not close or merge automatically.
- [ ] Android/mobile acceptance: current device behavior not independently verified in this checkpoint.
- [ ] Add protected communications hydration/backup regression fixtures for review candidates in STORAGE_SCHEMA_INVENTORY.md before changing runtime; coordinate with draft PR #53.
- [ ] Review each new branch and obtain explicit merge approval. Architecture adoption is explicitly authorized after the agreed gates; no direct main commit.

### Photo-widget rebaseline checkpoint
- [x] Photo-widget baseline and canonical runtime migration adopted via #61 at `7bb1dbd`; three old inline implementations removed, shared runtime and nine key/variant guardrails adopted; final main 182/182. Retain intentional per-page keys and behavior; do not merge stale #1 implementation.

## Phase 1 final acceptance
- [x] #55/#58/#59/#60/#61 merged; final main `7bb1dbd` static 47138705036 and browser 47138704801 (182/182) passed. No production deployment or physical Android verification.

- [x] Desktop/theme/settings boundary audit: verified factory and preview dependencies; candidate migrates statusbar preview read to settings owner and adds load-order/owner guards. Review follow-up pins existing classic script execution modes (not just tag order) and strengthens statusbar API guard. Adopted #64 at main `5862df8`, final main 187/187. Remaining dynamic dependencies separate.

## Phase 3 — accepted code baseline
- [x] #65 theme section owner encapsulation: frozen definitions/APIs, detached JSON data snapshots and persisted save input; public names, keys and UI unchanged.
- [x] #66 calendar/backup validation parity: characterized date, Unicode, ID, createdAt and color differences; owner predicates shared with backup; owner-valid legacy raw restore accepted, owner-invalid rejected before writes. No schema migration.
- [x] #67 canonical calendar photo IndexedDB owner: both callers migrated, duplicate I/O removed, precise raw compensation, fail-closed malformed export. No DB upgrade or expanded backup scope.
- [x] Final main `af0939ccba5adbf7f65bd7cb6aabaaafd33f9bcc` post-merge static 47265624760 (15/15), browser 47265624662 (201/201), original logs checked. No production or physical device acceptance.

- [x] #68 documentation closure merged at `1c30b1e861c5758e1e448501896b6d301f5b4a3c`; post-merge architecture 47283900585 (15/15), browser 47283900484 (201/201) verified from exact main logs.

## Memory message counts

记忆页计数已覆盖演示消息、整理时间边界和角色隔离。后续性能评估可结合真机长历史数据。

## Phase 4 maintenance

#69–#75 已合入，第四阶段的集中开发交接已完成。[基线与验收证据](PROGRESS.md#phase-4-handoff)记录在进度文件。以下七类事项继续开放。接入新功能时按受影响模块选取；发现可复现的缺陷或数据风险时也可独立处理。

- [ ] Dependency policy: extend verified provider/consumer and load-order checks when needed. Outstanding examples include block-adjacent regex recognition, aliases across automatic semicolon insertion, dynamic database names and inventory drift. Keep the #69 checks and fixtures as the baseline.
- [ ] Theme contracts: preserve the owner validation, preset transaction and rollback behavior accepted in #70–#75. Remaining examples include PNG/DOCX round trips, cross-realm inputs, global replacement, concurrent writes, and retaining the original error in partial rollback diagnostics. Prioritize these when the affected path changes or a defect is reproduced.
- [ ] Calendar record review follow-up: assess local-date validation in historical time-zone skip days (e.g. Pacific/Apia), add cross-zone fixtures before any contract change. Keep invalid legacy backup files intact; do not silently rewrite.
- [ ] Backup/photo safety review follow-up: audit concurrent restore/normal writes, track attempted writes, consider narrowly scoped coordination; test actual transaction abort, blocked open and failed compensation. Clarify damaged-record rescue guidance without claiming incomplete backups succeed. No crash-safe cross-store atomicity claim. Characterize zero-byte/undecodable photo Blobs (MIME/size alone is not decodability) with compatibility fixtures before tightening acceptance. Audit generic backup writes, runtime caches and the calendar rain adapter/localStorage dual-write failure behavior by domain.
- [ ] Audit remaining duplicated validation, persistence, helpers and error handling by domain; migrate all real callers and delete replaced code before closure.
- [ ] CSS: trace actual cascade and selectors before consolidation; maintain mobile appearance and existing intentional scopes.
- [ ] Historical PR audit: compare actual content with current main; retain evidence, do not mass close or resurrect superseded implementations. Audit MCP proxy dependencies/lockfile and GitHub Actions Node.js 20 deprecation separately.

- [ ] 聊天回复与输入栏交互已实现并补充浏览器用例，待主线 PR 审查及测试站验收。
### #53 测试站复验

按候选完整 SHA 打包，带上 modules/、cloud-functions/（含固定 Blob 依赖）和 edgeone.json。先核对测试项目和 API 门禁，再用模拟上游复测关页、超过 30 秒、110 秒截止、Blob 取回；确认一次发送只入库一次。之后用真实服务商、小米真机、国内无代理网络验证。真实密钥仅从测试机设置输入。

## Combined test release
Pending staging verification with secured gate, authenticated job endpoint, real device gestures, streaming and recovery. Regeneration uses direct completion to replace the previous reply without appending a background duplicate.

### #88 集成验收后续

- 重新生成回归：保活传输、完整替换、失败/部分保留、重开恢复、目标过期、旧任务兼容。修复候选待 CI 与独立复审；不得整体合并 #88。
- 门禁安全构建可复现性、设置测试连接/拉取模型跨域兼容单独处理；旧公开部署风险由维护者审查。正式部署需独立授权。

- 设置 API 检测跨域：独立候选使用已保护路由及默认关闭的精确 base 允许名单；正式启用前需审核 EdgeOne 门禁及环境变量配置，并用真实 API 验收。不得裸包部署。

- EdgeOne 离线候选构建：显式文件清单、已验收私有 ZIP 哈希固定、缺门禁/配置冲突拒绝、可复现 ZIP 和独立私有清单；待合成 CI、独立复审、真实旧 ZIP 打包与线上验收。不得以该工具替代实际门禁认证。

- #89 P1-01：IndexedDB 事务失败与全量/轻量两步中断恢复补丁待 CI 和独立复审；回滚前排空任务并验证两存储一致。

- #90 P1-01：诊断转发按次明确授权及无密钥 capability 前置检查；待 CI、独立复审与真实门禁/出站策略验收。

### 实测阻塞（2026-12-06）

- [ ] 诊断来源修复：新 CI、独立增量审查、测试环境明确公开 origin 后真实拉取模型及连接检测；拒绝错误来源、伪造会话、未授权供应商。保留可用 SDK 并由工具生成完整可复现 ZIP，实际目录与清单待维护者核验。
- [ ] 真实小米返回手势；重新生成中途关闭后后台完成语义需要实测，不以未重复作为完整恢复通过证据。正式发布须另行确认。

### 聊天体验增量

- [ ] 当前会话独立聊天搜索：入口仅在聊天设置，完整历史、分页、角色隔离、定位及返回浏览器回归，待最新 CI、独立审查和真机验收。
- [ ] 其他已确认的聊天设置、输入栏及消息操作另行接入；不在搜索补丁中改动消息写入、保活或安全门禁。

- [ ] 会话偏好：按会话保存三项设置；待 CI、独立审查及最终发布验收。拍照、位置、表情、引用与收藏仍是独立功能。

- [ ] 输入栏及基础表情入口：待 CI/真机验证；自定义表情库、独立 iframe 的触屏高亮和其他加号功能后续接入。

- [ ] 位置与聊天转账入口：待 CI、独立审查；真实设备定位和权限行为待验证。钱包成功交易目前只进入账单，不自动附加聊天卡片。图片消息及相册仍待安全接入。

- [ ] 角色消息收藏与引用：待 CI、独立审查及真机触摸长按验证；不自动增加其他消息操作。

- [ ] 拍照与相册：验证 CI、实际手机相机/系统选图、备份恢复及容量错误；首版有本机容量上限、不接视觉模型。全部聊天增量通过后再统一发布。
