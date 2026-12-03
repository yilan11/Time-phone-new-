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

## ADR-0005 — 通讯数据（聊天记录）迁移到 IndexedDB
- Status: Proposed; 2026-12-03。等用户确认后才动代码。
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

- 起草说明：代码、测试和本节「未验证 / 部署前批准」初稿由用户的鹊桥 GPT 起草（gpt-6.2-sol / gpt-5.6-sol / gpt-6-astra / gpt-6.2-astra），集成与修改后由 Hark 审核、实际运行测试。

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

## ADR-0006 — 侧滑返回、流式输出开关、服务器端「离开后继续回复」
- Status: Proposed; 2026-12-03。代码在 `feature/swipe-stream-keepalive-2026-12-03`（草稿 PR），未合并、未部署。
- 编号说明：ADR-0004 在 `deploy/snowfall-site`，ADR-0005 在 main，所以这里用 0006。
- 范围：用户明确要求改动通讯聊天的发送路径（ADR-0002 受保护域）。改动限定在 `app.js` 聊天提交的「非 MCP」分支和一个新的窄接口 `window.snowfallCommReply.deliver()`；不改消息字段、联系人结构、`little-phone-communications-v1`、`little-phone-api-v1` 的格式。相遇（剧情）、翻译、记忆整理、MCP 工具调用仍然是非流式，本次不动。

### 1. 侧滑返回（`history-nav.js`，最后一个 defer 脚本）
- 小米等 Android 的边缘侧滑 = 浏览器「返回」。用 History API，不写触摸手势，不和系统手势抢。
- 在桌面以外的界面时保持至少一条本站历史记录（`history.state.snowNav` 记深度）。切换界面（监听 `.screen` 的 `active` 变化）时 `pushState`；在某个 App 里点击但深度为 0 时补一条（覆盖设置这类 App 内子页面）。
- `popstate` 时只做「App 内返回一步」：先关打开的 `<dialog>`，再关通讯「＋」菜单，通讯里不在「通讯」标签时回到「通讯」标签，否则点当前界面顶部可见的返回按钮（复用各 App 自己的返回逻辑，例如设置的子页面、`nav.js` 的「回到通讯」），都没有才 `go('home')`。
- 回到桌面时把多余的本站历史记录退掉（`history.go(-n)`，期间忽略对应的 `popstate`），所以在桌面再侧滑一次就是正常离开网页。
- `?preview=` 模式不启用。
- 风险：Chrome 对「没有用户手势时 push 的历史记录」可能在返回时跳过；本方案主要在用户点击时 push，只有 App 内返回后仍需守卫时才在无手势时补一条。真机（小米浏览器 / Chrome）未验证。

### 2. 流式输出开关（`reply-transport.js`，在 `app.js` 之前加载）
- 新键 `snowfall-reply-mode-v1` = `{"stream": boolean, "keepAlive": boolean}`。默认 `{stream:true, keepAlive:false}`：流式默认开启（用户要求，2026-12-03）；没有保存值的老用户也是流式；关闭即非流式；服务商拒绝流式时仍自动非流式重试一次。
- 设置 → 文字 API 底部「回复方式」两个开关，改动立即保存。存储值无法解析时保留原值、不覆盖、开关禁用（与其他域的 fail-closed 规则一致）。
- 键名以 `snowfall` 开头，会被现有备份自动带上（非密钥，默认的对象校验即可）；不需要改备份代码。
- 流式：`stream:true` + SSE 逐段显示（临时气泡 `.bubble.streaming`，完成后换成正式消息，只在完成时保存一次，避免频繁写存储）。服务商对 `stream:true` 回 400/415/422/501 时自动改用非流式重试一次并提示；返回 JSON 也能直接解析。

### 3. 服务器端「离开后继续回复」（opt-in，每个用户自己开）
- 流程：浏览器生成 jobId（12 位十六进制时间戳 + 20 位随机），在 IndexedDB `snowfall-reply-jobs-v1` 记下「待取回」→ `POST /api/reply-job`（同源，带进入码 cookie）→ 云函数用**流式**请求上游（避免网关超时），一边把增量用 SSE 转给浏览器，一边每约 2 秒把已生成文字写入存储 → 完成后写最终记录。
- 浏览器在线：直接收到 SSE，显示并保存，然后 `DELETE` 记录。浏览器断开（切走、锁屏、关页）：云函数只把「客户端已断开」记下来，继续读上游、继续写存储。用户回来（启动、`visibilitychange`、`pageshow`）时，浏览器按待取回列表 `GET /api/reply-job?id=`，取到 `done` 就把回复插回对应联系人的聊天（不在当前聊天则标未读），再删除服务器记录。
- 回退：开关关闭、服务器 404/405/501/503、返回的不是本函数（没有 `X-Snow-Reply-Job: 1`，例如进入码拦截页或静态站）、存储不可用时，自动改为现在的浏览器直连，并在本次页面内记住「服务器不可用」。
- 隐私：key、接口地址、模型名、聊天内容只在这次请求中使用，不写存储、不写日志；存储里只有 `status / text / createdAt / updatedAt / error / upstreamStatus`。记录 24 小时后清理（随机触发的清理 + 取回后立即删除）。jobId 128 位里 80 位随机；记录另存进入码 cookie 的 SHA-256（不存 cookie 本身），取回 / 删除时必须匹配；GET 只返回状态、文字、时间和错误字段；`/api` 仍在进入码中间件之后。
- 防滥用：只接受 https、路径以 `/chat/completions` 结尾、非 localhost / 内网 IPv4 / IPv6 字面量地址，`redirect:'error'`，请求体 ≤ 2 MB，消息 ≤ 400 条，单条 SSE 行 ≤ 100 万字符，回复 ≤ 20 万字（超出截断并标 `too-long`）；jobId 时间戳与服务器时间相差超过 10 分钟拒绝。不做 DNS 级别的内网防护（DNS rebinding 未覆盖）。

#### 存储选择（据官方文档，2026-12-03 查阅）
- KV：**只能在 Edge Functions 用**，并且要在控制台开通、建命名空间、绑定项目（本账号之前显示「未开通」）。https://pages.edgeone.ai/document/storage-overview
- Blob：Edge Functions / Cloud Functions 都能用，`getStore('name')` 首次调用自动创建命名空间，**不需要控制台开通**；目前只有 Node SDK `@edgeone/pages-blob`；默认最终一致（约 60 秒内），本方案读写都用 `consistency:'strong'`。免费版 1 GB。https://pages.edgeone.ai/document/blob-storage
- Edge Functions 有 `context.waitUntil`，但 CPU 200 ms 且没有 Blob 以外的 Node SDK；Cloud Functions（Node 20）默认最长 30 秒，`edgeone.json` 的 `cloudFunctions.maxDuration` 可设 10–120 秒。https://pages.edgeone.ai/document/limits-and-quotas
- 结论：用 **Cloud Function + Blob**。函数内上游超时 110 秒；超过平台上限被杀时，存储里已有每 2 秒一次的部分文字，取回时标「（后台回复中断）」。

#### 未验证 / 需要用户确认

- **验证范围**：草稿未合并、未部署。单测使用模拟存储，浏览器测试模拟接口；`page.goBack()` 不等于真机侧滑。小米浏览器 / Android Chrome 能否在 App 内只退一步、回桌面后再退才离站，未验证。
- **断开与超时**：独立 Promise 和可选的 `context.waitUntil` 不保证实例存活；锁屏、关页后能否继续写入 Blob，未验证。仅在文字有变化时限频写入，并非每 2 秒必有快照。平台强杀不会自动写入 `partial`；取回端把超过 150 秒未更新的 `running` 当作中断（服务端上游超时为 110 秒），慢首字或非流式重试也可能被误判。
- **部署与流式响应**：zip 不执行 `npm install`；`@edgeone/pages-blob@0.0.20` 能否加载、运行时能否取得凭证、`maxDuration` 是否生效，均未验证。110 秒是代码的上游超时，不是平台承诺。向上游请求流式不保证避开网关超时；函数响应是否逐段到达浏览器，须在预览环境实测。
- **鉴权与外连**：须验证无进入码 cookie 时 `POST / GET / DELETE` 均被拦截；前端因缺少标记头而回退，不是鉴权证明。记录按进入码 cookie（`xl_gate`）的 SHA-256 绑定：别的进入码即使拿到 jobId 也只会看到「不存在」；同一进入码的多台设备共享。上游地址校验不覆盖 DNS 解析到内网；规格未列出按用户限流。
- **隐私与保留**：应用不把 key、接口地址、模型名或输入消息作为字段落盘；Blob 会保存生成中的文字、最终回复及错误信息，回复可能复述输入。平台日志是否采集请求内容或含 jobId 的 URL，未验证。取回后会请求删除；超过 24 小时由请求概率触发清理，不是到点必删。
- **回退与取回**：POST 未收到响应时先 GET 探测；探测未确认任务不代表服务端未执行，改走直连可能重复请求、产生两次上游用量。IndexedDB 不可用时仅在内存记待取回项，关页后无法据此恢复。多个标签页同时取回是否重复入聊，未验证。
- **额度**：每次任务除 POST 外，还可能有探测、可见期间每 2.5 秒一次的恢复轮询、DELETE，以及 Blob 分段写入和清理。当前账号额度、实际用量及超额处理未验证，不能据此断言无需付费。

#### 部署前需要用户批准 / 开通的事项

- **先批预览，不直接上线**：请批准在受进入码保护的预览环境部署，使用测试 key 和非敏感消息，实测三种方法的门禁、逐段输出、断开后取回及超时处理。门禁未验证前不开放转发接口。
- **计算与存储**：请批准使用 Node 20 Cloud Function、固定版本 Blob SDK 和 `snowfall-reply-jobs` 命名空间，并核对账号权限、凭证和额度。本方案不用 KV，无需为此开通 KV；Blob 在当前项目能否自动建库未验证。
- **部署方式变更另批**：先验证现有 zip 路径的依赖、凭证和执行时限。若不满足要求，改用 CLI、另建 Git 项目或切换生产入口，须另行批准；不默认迁移或升级套餐。
- **正式上线另批**：请确认可接受服务端经手 key 和输入消息、暂存回复、按 jobId 取回、概率清理及外连风险；两个开关保持默认关闭，由用户自行开启。付费、扩额或变更地域另行确认。
- **回滚范围**：还原前端不能下线已部署的函数，也不会清空 Blob。上线前请确认停止新任务、处理待取回回复、撤下路由及清理残留记录的顺序；不默认删除尚未取回的回复。

### 测试
- `tests/unit/reply-job-core.test.mjs`、`reply-job-core.owner.test.mjs`（`node --test`，CI 的 Architecture checks 里运行）：进入码绑定、回复长度上限、校验、存储不可用、流式转发与落盘、断开后仍完成、上游错误、非流式降级、超时部分保存、GET/DELETE、重复 jobId、写入节流、记录里不含 key。
- `tests/browser/swipe-back.spec.js`（含前进不触发返回、App 内刷新后回到桌面）、`tests/browser/reply-mode.spec.js`（Playwright，`page.goBack()` 触发 `popstate`；AI 接口和 `/api/reply-job` 用 `page.route` 模拟）。

### 回滚
- 删掉 `index.html` 里的两个脚本引用并还原 `app.js` 的发送分支即可；`snowfall-reply-mode-v1` 和 `snowfall-reply-jobs-v1` 是新增的独立数据，旧代码不读，不影响任何已有数据。
