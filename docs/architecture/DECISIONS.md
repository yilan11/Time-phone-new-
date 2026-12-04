# Architecture decision records

## ADR-0001 — Preserve runtime while establishing a baseline
- Status: Accepted; 2026-11-29.
- Context: Static HTML/CSS app, ordered classic scripts, globals, no root build/test toolchain.
- Decision: Keep runtime and paths stable during inventory. Add dependency-free checks for primary-shell references and JS syntax, then run in CI. Refactor only with bounded behavior baselines and complete caller migration.
- Consequence: No runtime changes yet; script order remains a temporary contract. This does not endorse globals as the final design.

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

## 2026-12-02 · 进入码门（Cloudflare Pages）
- 决定：公开前用 `functions/_middleware.js` 给 Cloudflare Pages 站点加进入码门，一人一码（`ACCESS_CODES`，每行 `名字:码`，可加 `:不绑定`），签名密钥 `GATE_SECRET`，可选 KV 绑定 `GATE_KV` 实现一码一机（键 `bind:<名字>`）。
- 原因：不开源、只给指定的人用；被二传时删掉或改掉那个人的码即可收回，不影响别人。
- 边界：只在 Cloudflare Pages 生效，GitHub Pages 忽略 `functions/`。不触碰前端代码、通讯域或任何 localStorage 结构。
- 测试：`node tests/gate/middleware.test.mjs`（14 项）。
- 回滚：删除 `functions/_middleware.js` 或清空 `ACCESS_CODES`（清空后站点返回 503，不会裸奔）。
## ADR-0004 — 课程表 as an isolated standalone app

- Context: the user supplied `class_schedule.html` and explicitly asked to adapt it fully into the phone as the native 课程表 App (2026-11-30), without touching main, communications, desktop layout data or other apps' storage.
- Decision: ship it as `schedule.html` + `schedule.js` + `schedule.css`, loaded in `#app-schedule` through the existing `html-app-header` + `html-app-frame` iframe pattern (same as notes/tarot). The module owns one key, `snowfall-app-timetable-v1`, following the `snowfall-app-<name>-v1` convention in `app-templates/README.md`, so the existing backup allow-pattern includes it without changing settings.js.
- Compatibility layer: the original page stored `{courses, settings}` under `timetable.v1` (or via `window.rain.storage`, which does not exist here). The adapter validates that shape, imports it read-only when the new key is empty, and never modifies or deletes the legacy key. Course/settings field names are unchanged; new fields (`version`, `prefs`, `updatedAt`, optional course `start`/`end`) are additive and unknown fields are preserved.
- Behavior kept: add/edit/delete (empty-name clears periods, as in the original, now with confirm), week navigation, weekday/weekend layout, per-day period times, global add/remove period, reset-to-6, row spanning, light/dark theme. Fixes: period settings now edit a draft (cancel discards; original mutated live state), invalid times block saving (original saved anyway), overlap replacement and out-of-range deletions ask first, theme choice persists.
- Non-goals: no parent-window access, no communications or desktop changes, no `window.rain` dependency.

## ADR-0005 — 通讯数据（聊天记录）迁移到 IndexedDB
- Status: Accepted; 2026-12-03 用户同意实现并上线（PR #52）。
- 编号说明：ADR-0004（课程表）在 `deploy/snowfall-site` 分支，尚未进 main，所以这里用 0005。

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

## 聊天回复调度与虚拟红包

- `app.js` 拥有发送、回复计时、请求及写入。输入非空提交一条消息；输入空白时，只有会话末尾有待回复的用户消息才立即发起请求。自动回复复用同一条请求路径，按会话读取设置，默认关闭，启用后默认等待 5 秒。
- 输入、输入法组合结束及发送都会重置计时。离开会话或页面进入后台时取消尚未开始的计时，回到该会话时重新计算；未发送草稿仅保存在当前页面内。失败的自动请求交由手动重试。
- 可选字段 `contacts[].replySettings` 继续由通讯存储所有者通过现有键和备份路径读写。缺失或无效的已知字段只影响界面默认值，显式保存时保留未知同级字段，失败则还原先前值。
- 重新生成仍走原模型接口。请求省略正在替换的末条角色回复，成功保存后替换原气泡，失败保留原回复。模拟红包使用普通用户消息记录，金额与祝福语只用于角色聊天演绎。
