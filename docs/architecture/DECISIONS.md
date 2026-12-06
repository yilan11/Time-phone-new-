# Architecture decision records

独立应用接入规则见 [开发清单](AGENT_GUIDE.md#standalone-app-checklist)。新增页面须核对存储、冒烟测试和最终 ZIP，私有打包清单由发布方验证。

## ADR-0001 — Preserve runtime while establishing a baseline
- Status: Accepted; 2026-11-29.
- Context: Static HTML/CSS app, ordered classic scripts, globals, no root build/test toolchain.
- Decision: Keep runtime and paths stable during inventory. Add dependency-free checks for primary-shell references and JS syntax, then run in CI. Refactor only with bounded behavior baselines and complete caller migration.
- Consequence: No runtime changes yet; script order remains a temporary contract. This does not endorse globals as the final design.

## Standalone app backup policy

备份兼容决策：保持 v1 导入和历史原值。snowfall-app-* 导出共用恢复校验，未分类数据须明确选择包含密钥。导出失败不删键、不生成残缺文件。

## ADR-0002 — Communications is a protected domain
- Status: Accepted; 2026-11-29.
- Context: `app.js` owns core/communications behavior and is a high-impact integration point.
- Decision: Do not change communications/chat/contact behavior as incidental cleanup. Audit consumer dependencies; contract changes require isolated tests and explicit review.
- Consequence: `worldbook.js` contact access must eventually use a narrow read contract, not communications internals.

## ADR-0003 — Storage ownership is a first-class constraint
- Status: Proposed; 2026-11-29.
- Context: Multiple modules touch desktop layout and theme persistence.
- Decision: Map schemas, migrations, backup/import/export, readers and writers before consolidation. A canonical owner should expose domain operations; consumers should not mutate another domain's serialized state directly.
- Consequence: No storage migration until schema tests exist.

## ADR-0004 — 课程表 as an isolated standalone app

- Context: the user supplied `class_schedule.html` and explicitly asked to adapt it fully into the phone as the native 课程表 App (2026-11-30), without touching main, communications, desktop layout data or other apps' storage.
- Decision: ship it as `schedule.html` + `schedule.js` + `schedule.css`, loaded in `#app-schedule` through the existing `html-app-header` + `html-app-frame` iframe pattern (same as notes/tarot). The module owns one key, `snowfall-app-timetable-v1`, following the `snowfall-app-<name>-v1` convention in `app-templates/README.md`, so the existing backup allow-pattern includes it without changing settings.js.
- Compatibility layer: the original page stored `{courses, settings}` under `timetable.v1` (or via `window.rain.storage`, which does not exist here). The adapter validates that shape, imports it read-only when the new key is empty, and never modifies or deletes the legacy key. Course/settings field names are unchanged; new fields (`version`, `prefs`, `updatedAt`, optional course `start`/`end`) are additive and unknown fields are preserved.
- Behavior kept: add/edit/delete (empty-name clears periods, as in the original, now with confirm), week navigation, weekday/weekend layout, per-day period times, global add/remove period, reset-to-6, row spanning, light/dark theme. Fixes: period settings now edit a draft (cancel discards; original mutated live state), invalid times block saving (original saved anyway), overlap replacement and out-of-range deletions ask first, theme choice persists.
- Non-goals: no parent-window access, no communications or desktop changes, no `window.rain` dependency.
- Adoption candidate 2026-12-03: reuse the later deployed implementation at `5f03b3c`, including the desktop read-only widget and whole-page background compatibility. Original no-desktop-change non-goal describes the initial app, not the later deployed widget. Preserve existing paths, keys and backup scope. Candidate only; review and CI required. Existing background cross-store save and backup validation gaps must be tested before release.

## ADR-0005 — 通讯数据（聊天记录）迁移到 IndexedDB
- Status: Implemented on main via PR #52 (`b26957f2`); 2026-12-03. 以下为原始方案及约束，不代表所有细节均已实现；实际行为以代码、测试及 STORAGE_SCHEMA_INVENTORY.md 为准。
- 编号说明：0004 保留给课程表；本候选分支纳入该部署功能，不改变通讯 ADR 编号。

### 背景
- `little-phone-communications-v1` 由 `app.js` 独占，整个 `comm`（所有联系人 + 所有消息 + 头像 data URL）作为一条 JSON 存在 localStorage。
- `commPersist()` 每次都 `JSON.stringify(comm)` 整体重写；调用点很多（发消息、`renderMessages` 包装、切换会话、翻译、设置、资料、面具、档案）。聊天越长，每次写入越慢。
- localStorage 每站约 5MB，同步阻塞主线程，并且和主题、档案、衣橱等其他域共用额度。写满时 `commPersist` 只能弹「保存失败」，新消息会丢。
- 现有安全机制必须保留：读不懂旧数据时暂停写入、不覆盖原始记录（`communications-data-safety.spec.js`、`communications-data-contract.spec.js`）。

### 约束
- ADR-0001：classic script 顺序是临时契约，很多模块用 `DOMContentLoaded` / `readyState`；不能把整页改成异步加载。
- ADR-0002：通讯是受保护域，行为变更必须有独立测试和明确审查。
- ADR-0003：先有 schema 测试，再迁移；消费方不能直接改别人的序列化数据。
- 其他模块同步读取全局 `comm`（`comm-read-contract.js`、`settings.js`、`masks.js`、`profiles.js`、`theme-parts.js` 等）。IndexedDB 是异步的，启动时不能让它们拿到空数据。

### 方案对比
1. **整页等 IndexedDB 再加载脚本**：改动 29 个脚本的加载方式，破坏 `DOMContentLoaded` 时序。否决。
2. **按会话懒加载消息**：打开聊天时才读该联系人的消息。所有读 `c.messages` 的消费方都要改成异步。改动面太大，作为以后可选的第二阶段。
3. **（推荐）同步快照 + IndexedDB 全量**：
   - localStorage 只留「轻量快照」：profile、联系人资料、每个联系人最近 N 条消息（默认 60 条，并设总字节上限，超限时先去掉消息里的大 data URL 再减条数）。启动仍同步读取，界面立刻可用，其他模块行为不变。
   - IndexedDB `snowfall-comm-v1`，store `kv`，key `comm` 存完整对象（结构与现在的 `comm` 完全一致，加 `savedAt`）。
   - 启动后异步读 IndexedDB；拿到后把完整消息**原地**合并回 `comm.contacts[i].messages`（用 splice，保持 `state.messages` 等引用不断），再重绘。
   - 写入：`commPersist()` 签名和同步返回值不变；内部同步写轻量快照，再把全量写入排队（约 300ms 合并一次），`pagehide` / `visibilitychange` 时立即 flush。
   - **全量加载完成前不写 IndexedDB**，避免用轻量快照覆盖完整历史；期间只排队。
   - 首次迁移：IndexedDB 为空且 localStorage 有完整旧数据时，先原样写入 IndexedDB 并读回校验，成功后才把 localStorage 缩成轻量快照。旧原始值另存 `little-phone-communications-v1-legacy-backup`，保留 30 天或直到用户导出后清理（需用户同意再删）。
   - 浏览器不支持或 IndexedDB 打开失败：退回现在的纯 localStorage 行为，并提示一次。

### 备份 / 导入
- 导出：`settings.js` 从 IndexedDB 读完整 `comm` 写入备份（键名仍是 `little-phone-communications-v1`，旧备份文件格式不变，旧版本也能导入）。
- 导入：同时写 IndexedDB 全量和 localStorage 快照；纳入现有补偿回滚。
- 由 `app.js` 暴露 `snowfallCommStore.exportRaw()` / `restoreRaw()`，settings 不直接碰 IndexedDB 细节（与 `snowfallApiConfig.restoreRaw` 同一模式）。

### 测试（先写，再改代码）
- 旧版纯 localStorage 数据 → 首次启动迁移，消息条数、未知字段、群聊、头像全部保留。
- 超过 60 条的会话：重载后完整历史仍在；`state.messages` 引用在合并后仍有效。
- IndexedDB 未加载完成时发消息：不丢消息、不覆盖完整历史。
- 无法解析的旧数据：仍暂停写入，不迁移、不覆盖。
- IndexedDB 不可用：退回 localStorage，现有测试全部通过。
- 备份导出含完整历史；导入旧备份成功；导入失败回滚。
- 已有 41 个浏览器测试和静态检查全部通过。

### 回滚
- 只改 `app.js`（通讯存储部分）和 `settings.js` 备份协调；不改数据结构。
- 回滚版本时：旧代码仍读 localStorage 快照，最近 60 条可见；完整历史在 IndexedDB 和 legacy 备份里，不会被删除，可再次升级恢复。

### 不做
- 不改消息字段、联系人结构、键名。
- 不做按会话懒加载（第二阶段再议）。
- 不碰其他域的存储。

## Standalone app checks

登记表采用主壳内的 JSON，避免独立网络请求及解析业务源码。照片检查验证方法和实参形态，局部变量名可变，运行时行为由浏览器回归覆盖。

检查器读取 settings.js 实际登记表和存储清单。静态检查只覆盖直接字符串和独立页面路径，动态拼接、模板和实际缓存版本递增仍需审查。

## ADR — Incremental static architecture enforcement (adopted #54)
- Status: Adopted on main via #54; later refinements below.
- Reuse `scripts/check-architecture.mjs`; no parallel checker or root build dependency. Integrate current-main image checks with all-page literal references and established owner/bridge constraints from PR #9/#1.
- Keep enforcement narrow and test both valid fixtures and intentional failures. Regex-based literal checks do not establish full dependency or storage data-flow correctness; extend with AST only when actual gaps justify the tooling.

## ADR — New feature placement and main-first adoption
- Status: Accepted by user, 2026-12-03; implementation/adoption tracked separately in TASK_POOL.md.
- Existing owners stay in place. New shell features use modules/<feature>/, independent apps use apps/<app>/, genuinely shared infrastructure uses shared/. Do not create empty scaffolding or move existing modules solely for uniformity.
- AGENT_GUIDE.md is the normative guide; AGENTS.md and Copilot instructions direct agents to it. Existing inventories retain factual ownership and compatibility information.
- Adopt the validated single checker and both all-branch workflows independently of photo-widget tests. Required GitHub status checks are an administrative setting, not established by YAML alone. Preserve photos test checkpoint and follow up in a separate PR. No runtime/data changes in adoption.

## Phase 2 guardrail refinement — executable inline storage writes (adopted #62)
- Decision: use the existing literal-key owner matcher for both external JS and executable inline script bodies detected by the existing parser. Keep the same owner map and exclusions. Do not create another checker or broaden runtime behavior.
- Scope: established thirteen keys only; this is still a source-text rule, not AST or runtime security. Event attributes, aliases, computed keys, dynamic JS and privileged backup coordination require separate evidence and tests.
- Status: adopted via #62; current owner map subsequently expanded via #63/#64. Rollback is revert of checker/fixture/doc commit; no persisted data migration.

## Calendar field compatibility

日历装饰编辑只覆盖表单字段。保留既有清空行为和明确删除操作，沿用两个页面共用的 runtime。

## Calendar common core extraction (adopted #63)
- Decision: extract the two byte-identical inline calendar cores unchanged into one domain runtime. Preserve distinct entrypoints, markup, CSS, photo-storage and photo-contrast behavior; no product convergence.
- Consequence: no storage/schema/global or adapter changes. Enforce canonical runtime reference and three core key literals/owners with fixtures. Test inter-entrypoint event creation/editing and existing photo/storage contracts. Revert candidate to restore previous exact inline scripts if necessary.

## Status-bar preview owner boundary (adopted #64)
- Use existing settings statusShown read semantics via a frozen single-method boolean API. Theme preview does not parse or write the key. Preserve fallback, UI and persisted schema. Enforce literal owner and actual selected shell script order; no broader API redesign. Revert isolated candidate to roll back; no user-data migration.

## Theme section owner encapsulation (adopted #65)
- Keep existing public names and shape; expose immutable definitions and detached persisted JSON snapshots. Serialize/validate once for save, publish the parsed persisted record only after successful storage write. Retain unknown JSON fields with prior precedence. No schema migration or new abstraction layer. Test mutable inputs, snapshot isolation, failed serialization and existing preview/import behavior. Revert isolated candidate to roll back.

## Calendar validation ownership (adopted #66)
- Use existing runtime date/record acceptance as canonical backup preflight; do not impose UI editing/normalization limits on raw restore. In particular accept legacy owner-valid caption strings and years 0001–0099, reject owner-invalid empty ID/createdAt/color before writes. No user data migration, key or backup envelope change; retained raw values and UI behavior. Pure classic-script contract; guard mode/order and fail closed if absent. Roll back via isolated PR revert.

## Calendar photo store ownership (adopted #67)
- One owner for existing database v1, images/background; no migration. Expose normal validated save/clear/readRaw and explicitly privileged restoreRawForRollback; distinguish absent records from stored malformed values including undefined with a presence/value snapshot. Await transaction completion and reject blocked opens. Existing UI protection, Blob encoding, backup preflight/confirmation/compensation remain with callers. Keep snow-only entrypoint independent. Revert isolated PR to roll back.

## Memory message counts

记忆页沿用通讯只读接口，按时间和前缀统计消息。每次读取即时计算，避免引入跨模块缓存失效逻辑。

## Theme section save JSON boundary (adopted #70)
- Keep the existing `theme-parts.js` saveGroup owner, public names, keys and merge precedence. Snapshot plain JSON data through own property descriptors before validation; reject executable/non-JSON input without invoking ordinary getters or toJSON. A null-prototype staging record preserves unknown JSON keys (including __proto__) without prototype mutation. Existing unknown persisted fields still take precedence; commit the same serialized record only after setItem succeeds.
- Scope: public section save and its existing theme-file import staging caller (null-prototype own-key copying); preserve validation, existing unknown precedence and compensation order. Broader file import behavior, preset transactions, theme/backup acceptance discrepancies, arbitrary Proxy or hostile global built-ins and cross-document conflicts are separate. No schema migration or protected communication behavior change. Roll back via isolated PR revert.

## Desktop theme backup validation parity (adopted #71)
- Reuse the existing theme.js persisted-record predicate through snowfallTheme.validRecord(value), a boolean, read-only operation for parsed JSON. Delete validBackupTheme from settings.js. The settings import UI runs after window load, when both existing classic deferred scripts have executed; absent owner fails preflight before confirmation or writes. Keep raw restore bytes, owner acceptance, keys, envelope, UI and other domains unchanged.
- Reuse the existing bounded token call-shape guard with a provider parameter and add negative fixtures; behavior tests cover five observed mismatches, owner-valid raw restore and missing provider. This is not proof of full execution/dataflow. Section/preset parity remains separate. Revert the isolated change to roll back; no persisted migration.


## Theme preset commit boundary (adopted #72)
- Existing theme-parts.js owns preset storage. Keep load/read cache private and use a detached JSON editing draft for create/rename/delete. Only publish successful storeSets writes and refresh the list after success. Failed writes must not become visible or leak into a later unrelated successful write. Keep the existing schema, limits, UI and unknown fields.
- Separate from public section save (#70), desktop theme backup parity and validation of invalid draft values. No cross-tab atomicity claim. Accepted in #72 after independent review and CI.

## Section and preset backup validation parity (adopted #73)
- Reuse validGroupData and validSets through frozen snowThemeParts.validRecord(key,value). Dispatch only the four existing owner keys; unknown key false. Delete parallel settings predicates, preserve the existing owner acceptance, unknown fields, raw restore and backup envelope. Existing empty background draft behavior and other validation tightening remain separate. Fail closed before confirmation if provider missing; retain classic defer/load timing. Extend existing token call-shape guard to verify both actual arguments and each registered literal key (not full dataflow). No migration or new framework.

## Theme preset UI edge contracts (adopted #74)
- A blank communication background is represented by an absent optional `bgImage` property in preset drafts; do not weaken `validGroupData`/`validSets` to accept an empty persisted image. A cleared background also omits the property. Selection placeholder `''` is not numeric index zero: all change/rename/delete paths must reject empty, non-integer, negative and out-of-range indices before reading a preset. Keep schema, existing data, committed cache and storage ownership unchanged. Roll back this bounded UI fix by reverting its isolated PR.

## Global desktop theme rollback during theme-file import

`theme.js` captures the exact stored string (including absence) and its current in-memory theme before the importer writes global CSS. Its synchronous rollback callback restores storage first, then republishes the previous runtime theme and refreshes the desktop and form. A rejected forward save leaves the runtime reference intact and needs no compensating write. The importer restores attempted sections in reverse order, then invokes the callback even if a section failed to restore. It reports each key whose compensation failed.

The callback accepts no raw input. It is scoped to the synchronous write phase of a single import. The existing v1 file format and normal owner setters continue to serve existing callers. Cross-tab coordination and crash recovery are separate concerns.

## 聊天回复调度与虚拟红包

- `app.js` 拥有发送、回复计时、请求及写入。输入非空提交一条消息；输入空白时，只有会话末尾有待回复的用户消息才立即发起请求。自动回复复用同一条请求路径，按会话读取设置，默认关闭，启用后默认等待 5 秒。
- 输入、输入法组合结束及发送都会重置计时。离开会话或页面进入后台时取消尚未开始的计时，回到该会话时重新计算；未发送草稿仅保存在当前页面内。失败的自动请求交由手动重试。
- 可选字段 `contacts[].replySettings` 继续由通讯存储所有者通过现有键和备份路径读写。缺失或无效的已知字段只影响界面默认值，显式保存时保留未知同级字段，失败则还原先前值。
- 重新生成仍走原模型接口。请求省略正在替换的末条角色回复，成功保存后替换原气泡，失败保留原回复。模拟红包使用普通用户消息记录，金额与祝福语只用于角色聊天演绎。
## ADR-0006 — 从 #53 重放四项主壳改动（测试候选）

基线 f1a7068，原型 f107ea8。四项分别提交。desktop-boot 在主壳解析前设置加载提示，DOMContentLoaded 解除；history-nav 通过 History API 及当前可见返回控件导航。两者独立于通讯传输。

modules/reply-stream 独占流式偏好、设置界面和直连请求。普通通讯默认流式，服务商明确拒绝流式时降级一次。MCP 继续走原有发送逻辑。完整回复写入通讯，临时气泡只作显示。settings 的导入预检调用 snowReply.validRecord(value)。app.js 调用 snowReply.complete(options)，成功返回直连文本或已由通讯所有者交付的 null，失败抛错。

modules/reply-stream/wire.js 提供两个传输模块共用的 SSE 解码及响应处理。wire、reply-jobs、reply-stream、app.js 依次使用 classic defer。保活默认关闭。开启后仅普通聊天可向同源 /api/reply-job 发送模型、输入消息和密钥。确认提交前先写本机待取回记录。网络断开且提交状态不明时查询原任务，避免盲目重复请求。页面再次打开或变为可见时取回；snowfallCommReply.deliver(contactId,text,createdAt) 在通讯所有者内执行，返回 saved、missing 或 retry。已保存的相同时间和文字用于重试去重。支持 Web Locks 的同源页面按 jobId 串行处理。

云函数入口与依赖保留 EdgeOne 部署目录。配置运行上限 120 秒，上游截止 110 秒；Blob 强一致读写，进行中按文字变化限频保存。记录按进入码 cookie 摘要绑定；进入码的有效性由部署端私有门禁验证。同一进入码不区分设备。只允许在对整个 API 生效的测试门禁后试用。域名字符串检查不覆盖 DNS 解析层。日志与打包时均不得包含真实密钥。回滚前停止新任务并取回已有回复，再恢复上一份测试 ZIP（含函数路由及配置）；保留设备数据。

### ADR-0006 补充：重新生成的保活交付（#88 候选修复）

重新生成与普通回复走同一传输入口。待取回库由 reply-jobs 所有者记录可选的替换目标，通讯所有者 snowfallCommReply.deliver(contactId,text,createdAt,replace) 校验原末条角色消息的位置、时间和文字，完整成功才替换；已经交付的目标位置和任务时间用于幂等确认；目标变化或不存在时丢弃，不追加。失败/部分回复不覆盖原消息；普通任务保持原路径。旧客户端读取新替换任务时外层 contactId 为 null，宁可丢弃任务也不追加。仅改变临时本机任务元数据；不改聊天持久化格式、备份、服务端 API/Blob 或权限。不保证多个标签页同时写通讯数据的原子性。

### 设置接口检测转发（独立候选）

设置的拉取模型与主文字连接检测复用已验收的同源 /api/reply-job 路由，不增加公开路由、不创建后台任务或 Blob。开启后台保活（已有服务器转发授权）才尝试；服务端环境变量 SNOWFALL_API_DIAGNOSTIC_BASES 默认空，须由运营者配置受信任的精确 HTTPS API base（含路径），不接受任意目标、凭据 URL、查询、端口或跳转。仅固定 models GET 或限 16 token 的固定测试 POST；同源 Origin 与会话存在检查不能代替部署门禁的签名认证。未知/未配置目标或明确旧版路由可退回直连；提交结果不确定时禁止自动重试。云函数不存储 key，不透传上游错误正文，模型列表过滤明显的 key 回显。禁用保活则完全直连。信任已配置供应商的 DNS/域名所有权；上线前须审核门禁及运营配置，实测鹊桥。

### #89 P1-01 补偿与中断恢复

替换统一经通讯 owner（包含直连和演示），等待全量启动完成，保留原末条验证。先串行写全量草稿（IDB 原 wrapper 增加可选 replacement 恢复元数据），再同步发布 light 和内存；IDB abort 时原轻量/内存不变，light 失败补偿 full。若两步之间中断或补偿失败，启动对照精确旧/新 raw 与目标快照；旧 raw 恢复原 full，无法证明已提交则暂停保存。普通追加、键名、聊天/备份格式及旧 wrapper 读取不变。旧版本不会识别此恢复元数据，回滚前须排空替换任务、确认 full/light 一致。不是多标签页原子事务。

### #90 P1-01：诊断转发明确授权

普通聊天保活的现有默认 true 不代表诊断密钥授权。主文字设置增加默认不勾选、仅本次操作使用的明确授权；离开页、编辑 URL/key/供应商后取消，非主文字 API 不走转发；保护状态及关闭保活均拒绝。授权后先无密钥 capability POST 校验精确 base、同源及外部门禁会话；允许才提交 key；提交后不对未识别响应自动直连重试。未启用/拒绝 capability 时保持直连；直连重定向恢复原有行为，错误正文仍不回显。无新增持久化设置/键；真实 EdgeOne 签名门禁仍是启用前置条件。此前 ADR 的保活默认关闭是历史描述，#88 实际默认开启，不在本增量改变。

补充：成功替换仅刷新聊天界面，不再经过带隐式保存的 renderMessages 包装；启动确认已提交的 journal 在刷新轻量快照前清除，失败则走原保护路径。补偿也失败时依靠同事务 journal 恢复原 full。新增两项长会话回归。

补充：一次性授权绑定勾选时的 URL/key/model/供应商表单值；任何真实输入变化或套用预设取消，程序直接赋值即使没有 DOM 事件也不能复用授权；凭据快照仅在当前表单内存中，用后清空。

### #92 P1-02 完整聊天渲染契约

替换成功调用现有 renderMessages({persist:false})；app.js 的保存包装接收该选项，chat-tools.js 装饰包装原样转发。禁止绕过头像、消息行、时间、翻译显示、红包样式和已读装饰；默认无选项仍按原路径渲染及保存。仅替换完成后的刷新跳过重复写 light；存储提交、journal 恢复、普通消息与测试断言不变。

### EdgeOne 实际来源适配与固定 SDK 构建

诊断授权只与项目配置的单一 HTTPS 公开 Origin 比较，不将云函数内部 URL 或客户端可控转发头当作授权来源；签名门禁仍是必需，来源/供应商名单均需显式配置。保留普通回复链、单次同意、无密钥预检及固定上游操作。离线构建显式选择已核验旧 ZIP 内固定 cloud-functions Blob SDK，版本必须匹配源码，保留完整目录和逐项来源，不手工追加 ZIP。仅针对测试站回执中的诊断 403 和构建不一致，不开展其它重构。

### 会话内聊天记录搜索

已有通讯 UI 归 chat-tools.js；搜索只读取当前联系人已加载的聊天消息，等待现有 commStore.ready，不增加索引、存储键、备份字段、消息类型、公开接口或网络请求。界面单独注册为通讯导航页；结果按新到旧分页，点击前检查当前联系人和消息对象仍有效，复用完整消息渲染并跳过不必要的通讯保存。保留 app.js 通讯所有者、原回复和导航行为。

### 会话偏好设置

app.js 负责会话偏好持久化及会话排序、未读提示。chat-tools.js 调用领域写入方法，保存失败回读旧值。置顶只改变通讯消息页排序（组内仍按时间）；免打扰不清除真实未读或消息，只排除当前通讯 UI 未读数和红点；特别关心显示会话标记，现有产品没有操作系统推送，不引入外部提醒。三项默认关闭、独立保存；沿用现有通讯备份、恢复及存储 owner。

### 聊天输入栏展开及表情入口

app.js 继续拥有输入栏展开/关闭状态及发送/回复；加号与表情共用一个互斥展开入口，沿用离开聊天、发送及回复时关闭。面板进入布局流，位于输入栏下方、压缩聊天滚动区而非遮挡消息；靠近底部时跟随底部。chat-tools.js 仅提供表情文本插入，使用现有 input 事件与发送路径，不引入表情库、存储或自动发送。主壳根元素关闭浏览器触屏 tap highlight，保留键盘焦点提示；独立 iframe 页面另行核对。

### 聊天位置和虚拟钱包入口

位置使用普通文本消息（【位置】前缀），不增加消息类型；手动填写或用户主动请求浏览器定位，实际发送前可取消/编辑，提示后续文字 API 可能接收该信息；异步定位回调绑定当前会话及对话框。转账由 wallet.js 的既有模拟交易确认及余额/账单写入路径执行，聊天入口锁定收款角色，成功或返回恢复原会话；不自动双写聊天凭证、不涉及真实支付。拍照/相册尚未实现，需先保护现有全量/轻量图片数据恢复。

### 角色消息操作

chat-tools.js 仅为角色气泡绑定长按、右键及键盘入口，菜单只有收藏、引用。收藏由 app.js 保存独立文本快照，重新生成消息不改变收藏；通讯「我」页现有收藏入口展示本机已保存内容。引用按联系人保存临时草稿，确认发送时添加普通文本前缀，不自动发送，不改变回复协议。未引入图片收藏、额外消息菜单或自定义表情存储。保存沿用现有通讯 owner；不宣称延迟 IDB 写入具备跨存储原子性。

### 聊天照片与本机相册

现有相册占位页接入通讯 owner 的同一相册数据。拍照使用原生 file input capture，手机相册使用普通文件选择，网页不读取未选照片；选择后预览并显式确认。照片压缩为 JPEG，单张及相册总量有上限，超额拒绝新增而不删除旧照。聊天消息保存照片 ID 和普通文本提示，避免图片字节进入聊天上下文、旧版 state 或被轻量消息裁剪剥离；顶层相册随 existing light/full/backup 保存，重用同一照片不重复存储。chat-tools.js 负责界面，app.js 负责校验及保存，复用现有通讯存储。当前版本仅本机照片和文字 API 提示，不宣称视觉模型识图、原始照片无损保存、无限容量或跨存储原子性。
