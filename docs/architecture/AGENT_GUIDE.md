# AI Agent development guide

This document is the operational architecture contract for humans and AI agents contributing to this repository.


## 新增功能的强制归属规范（v1）

适用于所有人类开发者及 AI Agent。下列新增目录是经用户批准的目标约定，不是要求移动现有文件；只有真正有代码时才创建目录。已有功能仍由原模块维护。以实际代码与测试描述现状，以本指南及已接受的 ADR 约束新增开发；发生冲突时记录差异，不得自行解除约束。

| 路径 | 职责 |
|---|---|
| `index.html` | 主壳、导航容器、资源加载；只放必要集成 |
| `modules/<feature>/` | 新增主壳业务模块；通常以 index.js、styles.css 为入口 |
| `apps/<app>/` | 新增可独立运行的 HTML 应用及其私有资源 |
| `shared/` | 已有多个真实调用方、职责稳定的公共基础设施 |
| `widgets/` | 独立小组件页面、预览和共享组件运行时 |
| `snowfall-assets/` | 公共静态素材；模块私有素材留在模块内部 |
| `app-templates/` | 应用开发模板 |
| `vendor/` | 第三方代码，不混入业务实现 |
| `mcp-proxy/` | 独立后端代理 |
| `tests/browser/` | 行为、存储、兼容性回归测试 |
| `tests/architecture/` | 架构检查器的正反例测试 |
| `scripts/` | 开发工具与唯一架构检查入口 |
| `docs/architecture/` | 本规范、现状清单、ADR、任务池与进度 |
| `.github/workflows/` | CI |

现有功能归属见 [ARCHITECTURE_MAP.md](ARCHITECTURE_MAP.md)；存储键完整清单及既有例外见 [STORAGE_SCHEMA_INVENTORY.md](STORAGE_SCHEMA_INVENTORY.md)。例如新增天气独立 App 应在 apps/weather/ 实现，主壳只接入口；已有记忆功能应在 memory.js 修改，不能另建 memory-v2。避免提前建立空目录、通用基类或无调用方接口。

### 依赖方向与公开契约

主壳通过业务公开接口使用模块；模块内部可使用基础设施；基础设施不得反向依赖具体业务 UI。UI 调用领域操作，而非修改其他模块内部对象。跨域调用应单向、有明确所有者，不新增未经批准的循环依赖或共享可变全局状态。现有 classic script 加载顺序是兼容契约；不得随意改为 ES modules 或异步加载。独立应用保留独立 URL、嵌入契约及用户行为。

新增经典脚本使用闭包封装，只有真实跨模块调用方才暴露窄接口，优先返回隔离快照并冻结接口对象，业务操作由所有者校验和执行；禁止暴露可变内部状态。不要为形式统一包装已有稳定接口。新增公开接口记录所有者、调用者、参数/返回值、错误语义和加载顺序。现有权威接口包括 snowfallCommRead（只读）、snowfallCommStore（备份）、snowfallApiConfig（配置恢复及回滚）和 snowfallTheme（主题所有者）。通讯行为、状态、持久化均是受保护边界。

示例（仅示意，不是现有接口）：

```js
(() => {
  'use strict';
  let count = 0;
  function getSnapshot() { return Object.freeze({ count }); }
  function increment() { count += 1; return getSnapshot(); }
  window.snowfallExample = Object.freeze({ getSnapshot, increment });
})();
```

### 持久化与样式

每个新键必须在存储清单登记：所有者、精确键名/动态模式、值结构、正常读写方、迁移、异常保护、备份覆盖。不得直接改写其他域的序列化状态；settings.js 是现有特权备份协调者，保留预检和补偿回滚，不能借此新增未经验证的跨域写入。损坏数据不得用默认值覆盖；重命名、删除、格式变化需兼容计划和测试。历史日历双入口等例外不能被默认为新增功能的模板。

新增 CSS 限定在模块根类名或命名空间；不得用宽泛全局选择器影响其他功能。先复用已有设计规范和主题变量；公共 CSS 改动需验证受影响页面和响应式尺寸。具体视口契约见 RESPONSIVE_DESIGN.md。禁止仅为目录整齐而搬动历史 CSS。

### 新功能交付 checklist

- [ ] 读 AGENTS.md、此指南、相关现状清单、ADR；核对 main 和现有 PR。
- [ ] 查找同语义实现，明确功能归属、允许改动路径、非目标与依赖方向。
- [ ] 隔离 worktree + 任务分支；若环境无法建立 worktree，报告限制、使用隔离远端分支，避免高风险修改。
- [ ] 明确公开接口、数据/状态所有者；新增键登记并验证备份与旧数据兼容性。
- [ ] 实现最小完整变更；不碰其他业务域，不增加无调用方抽象。
- [ ] 新功能补测试；重构先建立行为基线，迁移全部调用方并删除被替代实现。
- [ ] 执行静态检查、检查器测试与相关浏览器测试；审查差异、动态引用、跨域写入与回滚。
- [ ] 更新相关架构文档和进度，提交独立可回滚 commit。
- [ ] 合并前确认最新 head 的静态及浏览器 CI 全绿、审查通过、无重大未处理风险；不得禁用检查或降低标准绕过门禁。只按明确授权通过 PR 合并。

### 机器化约束与未覆盖范围

统一命令：node scripts/check-architecture.mjs；检查器自测：node --test tests/architecture/check-architecture.test.mjs。两个工作流覆盖所有分支 push、PR 和手动执行。合并门禁使用作业名 static-architecture-check 与 browser-smoke，必须在 GitHub main 分支保护或 ruleset 中设置为必需检查；工作流自动运行本身不等于强制阻止合并。管理员需配置并核验设置。

截至已验收 main `af0939ccba5adbf7f65bd7cb6aabaaafd33f9bcc`，检查器拒绝：缺失的字面本地 HTML 资源、CSS url()/@import、重复本地脚本引用、JS/内联脚本语法错误、字节相同图片及已覆盖的缺失图片引用；非所有者对已登记的十七个键（桌面 v4、主题、主 API、课程表、状态栏、三个日历核心键及九个照片组件键）的字面 localStorage setItem/removeItem 写入；三个只读通讯消费者绕过指定接口；通讯加载顺序错误及已检查的 API 恢复/回滚约定。#62 已将同一字面检查扩展至可执行内联 script。

#59、#60、#61 已纳入 main：课程表共享记录契约与加载顺序、禁止恢复 widget-fit.css 覆盖层、pw/pl/dc 唯一运行时与 variant 及九个存储键所有权均是正式门禁。课程表正常写入归 schedule.js；页面、只读桌面组件与 settings.js 备份预检使用 `apps/schedule/record.js` 的权威校验，备份协调者保留特权恢复接口。

#63、#66：两个独立日历入口共用 `apps/calendar/runtime.js`；`apps/calendar/record.js`（冻结的 snowfallCalendarRecord）在两入口以 classic 同步方式先于 runtime 加载，在主壳以 classic defer 先于 settings 加载。记录接受条件以领域契约为准；UI 编辑限制不是备份原值的校验规则。禁止恢复重复内联核心或独立的备份日期/记录校验。

#64、#65：settings.js 是状态栏正常读写所有者；主题预览使用冻结的只读 `snowStatusBar.isShown()`。主题分区固定定义与现有公开 API 冻结，data() 返回独立 JSON 快照，保存后才发布脱离调用方引用的持久化记录。消费者不得依赖可变内部引用。整套主题预设创建、改名、删除使用独立 JSON 草稿；持久化成功前不改变已提交缓存，失败时不刷新选择列表为未提交状态。空背景图片不写入预设草稿；选择框空值不是索引 0，切换、改名、删除必须先验证有效的非负整数索引。分区保存入口只接受普通 JSON 数据（普通对象、密集数组、有限数值及 JSON 标量），读取自有数据属性快照后校验，不执行调用方 getter 或 toJSON；保留原有未知字段优先级，持久化成功后才发布状态。该契约不是对任意 Proxy 或已被修改的全局内建对象的安全沙箱。检查器约束已登记依赖的加载顺序和 classic 执行模式，拒绝不兼容的 async、module、nomodule 或非执行 type 等变更；不声称静态证明所有公开接口均不可替换。

#67：`apps/calendar/photo-store.js`（冻结的 snowfallCalendarPhotoStore）独占现有日历图片数据库 I/O；仅照片日历与 settings 使用，snow-only 入口不加载。普通写入走 save/clear，readRaw 返回 presence/value 快照；restoreRawForRollback 仅用于备份协调者原始数据补偿。检查器约束字面数据库名、已登记依赖加载顺序/模式及接口引用；不证明动态数据库名或特权方法的全部调用方。数据库版本、记录键及备份 v1 envelope 不变。补偿不等于跨标签页或跨存储原子事务。

已在 #69 合入的日历门禁：在现有检查器中约束可识别的 window/globalThis 日历 API 引用（点号/简单未转义字符串下标）、照片 store 入口及当前 const alias 调用形态。有限词法扫描区分注释、普通字符串、模板文本和常见正则文本；模板插值仍作为代码检查。照片 UI 禁止所识别的照片 store 接收者引用 raw rollback，无关对象的同名方法不受限制。校验当前 runtime 的解构、事件/偏好 readData 参数、adapter 与 localStorage 两条 reminder 校验参数，以及 settings 三个 key 的实际 v/v/raw 委托；照片正常/特权方法检查已登记接收者与参数形态。不是完整 JS 解析器或作用域/数据流分析：斜杠语义识别有限，不证明任意别名、计算属性、转义标识符、死代码或运行时调用路径。原有字面存储所有权门禁保持不变。改变调用形态需同步检查器与正反例，不新增并行检查器。

这些是有限的文本规则，不是完整 AST 或数据流分析。动态 URL/srcset、DOM 选择器、计算键、别名、备份通用写入、完整依赖图/循环、目录归属、CSS 作用域仍需契约测试与审查。所有新增功能必须遵守这些人工规范，不能因 CI 未覆盖就绕开。逐步将已验证的规则机器化，必须保留正反例测试，不降低已有检查。

## 1. Product and runtime shape

雪落机 is a mobile-first, local-first phone-style web application. The primary shell is `index.html`, which loads classic scripts in a meaningful order and exposes a number of global interfaces. Several tools are intentionally independent HTML applications. `mcp-proxy/` is a separate Node service.

This is not currently a conventional bundled ES-module application. Do not assume a package manager, bundler, test runner or module graph exists at the repository root; inspect the actual files and workflows first.

## 2. Source-of-truth hierarchy

When sources disagree, use this order and resolve the discrepancy in a documented change:
1. Current executable code and tests for actual runtime behavior.
2. Accepted decisions in `DECISIONS.md`.
3. The architecture inventory in `ARCHITECTURE_MAP.md`.
4. Current priorities and verified state in `TASK_POOL.md` and `PROGRESS.md`.
5. README and AGENTS.md as navigation; this guide is the normative development policy, not a description of historical runtime.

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

### /goal — 主线统一与自治边界（2026-12-03 用户确认）

整个代码库的系统性架构降熵服务于统一 main 和长期安全扩展：新增功能要有明确归属、唯一权威实现和窄接口，避免影响无关功能。每批必须完成现状审计、行为基线、调用方迁移、已替代实现删除（兼容仍需要的入口不得误删）、回归约束、规范与可复现记录。单独新建抽象、文档或 CI 通过不等于完成。未合并候选与 main 已采用的成果必须区分。

日常代码、测试、模块、文档、CI、PR 创建/退出草稿、审计和进度记录自主执行，不逐项请示。分阶段汇总风险。重大产品功能/交互、破坏性迁移、正式站发布/回滚/生产变更、权限和安全配置、公开预览开关、重要 Hark 生产操作或额度消耗、重大跨主线合并策略变化需要用户决定。日常推进授权不取消独立审查、最新 CI 和既有合并授权约束，不直接写 main。main 保护已启用；今后如需重要配置变化，仅提出一次简短授权请求。历史指令：#59 草稿须先完成风险验收；已按既定门禁合并（`68f53bbec380266ac873f9485977517144cb3fb1`），不再作为待办。正式部署仍需单独授权。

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
- `desktop.js` is the sole owner of `snowfall-desktop-layout-v4`; `widgets-ins.js` owns only `snowfall-inswidgets-v1`.
- `theme.js` is the sole owner of `little-phone-beauty-v1`; `theme-parts.js` uses its owner API for global CSS import/export. Before writing an imported global CSS value, capture the owner’s rollback callback. Use it on failure so an absent key stays absent and a historical record keeps its exact text. Settings backup preflight delegates desktop theme acceptance to `snowfallTheme.validRecord(value)` after classic deferred shell initialization; do not duplicate the owner predicate or normalize raw restored records. The four theme-parts/sets keys delegate to the frozen `snowThemeParts.validRecord(key,value)` after shell initialization; the owner resolves registered keys and reuses the original section and set predicates, preserving unknown data and rejecting unknown keys.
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

Passing one level does not imply passing another. In particular, the existing architecture checker does not prove browser interaction correctness. Initial Playwright tests live in `tests/browser/`; run them with `npm install --no-save --package-lock=false @playwright/test@1.58.2`, `npx playwright install chromium`, then `npx playwright test --config=tests/browser/playwright.config.js`. The workflow is `.github/workflows/browser-smoke.yml`. It currently covers mobile-sized page loading for the main shell and standalone tools; notes persistence and malformed-record preservation; desktop v3-to-v4 migration and retired-widget cleanup; theme owner updates and theme JSON import/export; immutable communications read snapshots; profiles/masks deferred load order; calendar variant distinctions; photo-widget image/text persistence, cross-domain boot fixture preservation, profile commId backfill idempotency, malformed profile and unsupported wallet preservation, calendar event/preferences and IndexedDB retention, Tarot, Theater recovery, and nt/nw/wk widget persistence (historical coverage description; use PROGRESS.md and current CI for exact test results). Expand coverage by domain only after documenting behavior and fixtures.

## 8. Parallel agent coordination

Parallelize only work with clear file and ownership boundaries. Before delegating, provide each agent:
- one bounded task and explicit non-goals;
- files it may edit and protected files it must not touch;
- the relevant contracts and required tests;
- the branch/worktree and expected commit/report format.

Do not allow multiple agents to independently change the same storage owner, public interface, shared CSS contract or architecture decision. Integrate by reviewing commits and tests, not by concatenating competing implementations.

## 9. Feature work after the phase 4 handoff

Use the placement table and delivery checklist above for each new feature. For changes to existing behavior, start with the owning module and its actual callers. The [maintenance backlog](TASK_POOL.md#phase-4-maintenance) tracks open work on dependency inventories, storage safety, duplicated implementations and CSS boundaries. Scope any related maintenance to the change or verified risk. Before changing a storage boundary, establish compatibility tests. Before tightening a static rule, verify its callers and add positive and negative fixtures.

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

## Standalone app checklist

1. 独立页面放在 `apps/<slug>/index.html`，私有资源用相对路径。先找已有的 `.app-grid` 按钮和同名 `.screen`，缺失才新增。保留 `data-go` 与屏幕 id，它们决定已保存的图标位置。沿用课程表的 `header.html-app-header` 和 `iframe.html-app-frame`，例如 `src="apps/countdown/index.html?v=1"`。复用现有返回和桌面自动排布逻辑。
2. 需要持久化时，默认一个 `snowfall-app-<slug>-v1` 键，存 JSON 对象，新字段可选，编辑保留未知字段。先在 STORAGE_SCHEMA_INVENTORY 登记所有者、读写方、校验、敏感性、导入与回滚，再接入 settings 的校验与导出策略。现有键和数据形状保持不变。
3. `settings.js` 的 OURS 按前缀收录 localStorage，包括 snowfall-*，日志除外。未匹配的键不导出。未单独处理的导入值只接受 JSON 对象或数组，一个无效项会阻止整份导入。IndexedDB 需要专门接入（如日历背景）。普通记录禁止保存凭据。敏感记录需独立登记脱敏、恢复时保留本机密钥及损坏处理，不能靠后缀推断安全。用真实下载文件测两种导出模式、回读及失败零写入。
4. 更新 iframe 和变更资源的 ?v=，在 tests/browser/shell-smoke.spec.js 的 standalonePages 登记路径、标题和根元素，补手机窄屏及业务测试。发布时核对最终 ZIP 内页面、脚本、样式及图片，用解压包验证入口、子目录路径和返回。仓库根目录的 CI 无法证明私有打包白名单已收录这些文件。
5. 日历变更需同时核对 calendar.html 与 calendar-snow.html 的共享控件，照片控件仅在前者。保留桌面读取的 #monthLabel aria-label 格式和 manualDate。同步检查 apps/calendar/record.js、runtime.js 及两页交叉编辑测试。
