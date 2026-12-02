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
- 新键 `snowfall-reply-mode-v1` = `{"stream": boolean, "keepAlive": boolean}`。现有代码是非流式，所以默认 `{stream:false, keepAlive:false}`，不改变老用户的行为。
- 设置 → 文字 API 底部「回复方式」两个开关，改动立即保存。存储值无法解析时保留原值、不覆盖、开关禁用（与其他域的 fail-closed 规则一致）。
- 键名以 `snowfall` 开头，会被现有备份自动带上（非密钥，默认的对象校验即可）；不需要改备份代码。
- 流式：`stream:true` + SSE 逐段显示（临时气泡 `.bubble.streaming`，完成后换成正式消息，只在完成时保存一次，避免频繁写存储）。服务商对 `stream:true` 回 400/415/422/501 时自动改用非流式重试一次并提示；返回 JSON 也能直接解析。

### 3. 服务器端「离开后继续回复」（opt-in，每个用户自己开）
- 流程：浏览器生成 jobId（12 位十六进制时间戳 + 20 位随机），在 IndexedDB `snowfall-reply-jobs-v1` 记下「待取回」→ `POST /api/reply-job`（同源，带进入码 cookie）→ 云函数用**流式**请求上游（避免网关超时），一边把增量用 SSE 转给浏览器，一边每约 2 秒把已生成文字写入存储 → 完成后写最终记录。
- 浏览器在线：直接收到 SSE，显示并保存，然后 `DELETE` 记录。浏览器断开（切走、锁屏、关页）：云函数只把「客户端已断开」记下来，继续读上游、继续写存储。用户回来（启动、`visibilitychange`、`pageshow`）时，浏览器按待取回列表 `GET /api/reply-job?id=`，取到 `done` 就把回复插回对应联系人的聊天（不在当前聊天则标未读），再删除服务器记录。
- 回退：开关关闭、服务器 404/405/501/503、返回的不是本函数（没有 `X-Snow-Reply-Job: 1`，例如进入码拦截页或静态站）、存储不可用时，自动改为现在的浏览器直连，并在本次页面内记住「服务器不可用」。
- 隐私：key、接口地址、模型名、聊天内容只在这次请求中使用，不写存储、不写日志；存储里只有 `status / text / createdAt / updatedAt / error / upstreamStatus`。记录 24 小时后清理（随机触发的清理 + 取回后立即删除）。jobId 128 位里 80 位随机，用作取回凭证；`/api` 仍在进入码中间件之后。
- 防滥用：只接受 https、路径以 `/chat/completions` 结尾、非 localhost / 内网 IPv4 / IPv6 字面量地址，`redirect:'error'`，请求体 ≤ 2 MB，消息 ≤ 400 条；jobId 时间戳与服务器时间相差超过 10 分钟拒绝。不做 DNS 级别的内网防护（DNS rebinding 未覆盖）。

#### 存储选择（据官方文档，2026-12-03 查阅）
- KV：**只能在 Edge Functions 用**，并且要在控制台开通、建命名空间、绑定项目（本账号之前显示「未开通」）。https://pages.edgeone.ai/document/storage-overview
- Blob：Edge Functions / Cloud Functions 都能用，`getStore('name')` 首次调用自动创建命名空间，**不需要控制台开通**；目前只有 Node SDK `@edgeone/pages-blob`；默认最终一致（约 60 秒内），本方案读写都用 `consistency:'strong'`。免费版 1 GB。https://pages.edgeone.ai/document/blob-storage
- Edge Functions 有 `context.waitUntil`，但 CPU 200 ms 且没有 Blob 以外的 Node SDK；Cloud Functions（Node 20）默认最长 30 秒，`edgeone.json` 的 `cloudFunctions.maxDuration` 可设 10–120 秒。https://pages.edgeone.ai/document/limits-and-quotas
- 结论：用 **Cloud Function + Blob**。函数内上游超时 110 秒；超过平台上限被杀时，存储里已有每 2 秒一次的部分文字，取回时标「（后台回复中断）」。

#### 未验证 / 需要用户确认
1. **断开后函数是否继续运行**：Cloud Functions 文档没有 `waitUntil`，也没写客户端断开后的行为。代码让工作在独立的 Promise 里跑、不依赖响应流，并在存在时调用 `context.waitUntil`，但平台可能在客户端断开或返回响应后冻结 / 结束实例。必须上线到预览环境实测。
2. **直接上传（zip）部署能否用这个函数**：文档说直接上传支持 `cloud-functions` 目录，但「不执行 npm install」，并且 `edgeone.json` 只支持 redirects / rewrites / headers——所以 `maxDuration` 在直接上传下可能无效（默认 30 秒），`@edgeone/pages-blob` 也可能无法解析。SDK 运行时凭证来自构建时替换的占位符 `{{PAGES_BLOB_DEPLOY_CREDENTIAL}}` 或环境变量 `PAGES_BLOB_DEPLOY_CREDENTIAL`，手动带上的 SDK 拿不拿得到凭证未知。可能需要改用 Git 连接的项目（直接上传项目不能切换成 Git，需新建项目）或 EdgeOne CLI 部署。https://pages.edgeone.ai/document/direct-upload
3. 进入码中间件是否也作用于 Cloud Functions 路由（预期是；被拦时浏览器会看到非本函数响应并回退直连）。
4. Cloud Functions 是否把 `ReadableStream` 响应逐段推给浏览器（若被缓冲，浏览器只是等到最后一次性收到，功能仍可用）。
5. 免费额度：Cloud Functions 每月 100 万次执行、50 万 GB-s；每次回复 1 次 POST + 若干 GET 轮询（每 2.5 秒）+ 1 次 DELETE，自用和少量朋友远低于额度。不需要付费套餐；如果以后要 Pro（例如改函数地域），另行确认。

### 测试
- `tests/unit/reply-job-core.test.mjs`（`node --test`，CI 的 Architecture checks 里运行）：校验、存储不可用、流式转发与落盘、断开后仍完成、上游错误、非流式降级、超时部分保存、GET/DELETE、重复 jobId、写入节流、记录里不含 key。
- `tests/browser/swipe-back.spec.js`、`tests/browser/reply-mode.spec.js`（Playwright，`page.goBack()` 触发 `popstate`；AI 接口和 `/api/reply-job` 用 `page.route` 模拟）。

### 回滚
- 删掉 `index.html` 里的两个脚本引用并还原 `app.js` 的发送分支即可；`snowfall-reply-mode-v1` 和 `snowfall-reply-jobs-v1` 是新增的独立数据，旧代码不读，不影响任何已有数据。
