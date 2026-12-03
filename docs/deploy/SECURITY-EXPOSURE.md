# 暴露面报告（2026-12-03）

> 只读检查结果，未做任何修改。全部用 curl 在 2026-12-03 13:20–14:30 CST 验证（MCP 中转共约 9 次请求，无压测）。
> 本仓库是公开的：本文件刻意不写进入码、密钥、令牌，也不写可直接利用的细节。

## 总表

| # | 暴露面 | 现在暴露了什么（已验证） | 风险 | 建议 | 会影响什么 |
|---|---|---|---|---|---|
| 1 | GitHub Pages `yilan11.github.io/Time-phone-new-/` | 每次 push `main` 自动发布；首页 200、**无进入码**；整个仓库文件都能直接下载（如 `AGENTS.md`、`mcp-proxy/server.js` 均 200）。内容 = `main`。 | 高（等于绕过门禁的完整公开副本） | 关闭 GitHub Pages，或改为只发布一个空页/跳转页。**先**把下面「依赖」迁走 | `widgets/dc.html`、`pl.html`、`pw.html` 的线稿图片是从 GitHub Pages 地址加载的（生产也一样）。直接关闭会让这 3 个小组件在生产里缺图。需先改成相对路径并发布到生产 |
| 2 | Vercel `snowfall-phone-pr4-preview.vercel.app` 及分支预览 | 生产域名 200、**无门**，内容 = `main`；`…-git-main-…vercel.app` 也 200。commit status 显示 `main`、`deploy/snowfall-site`、各 feature/architecture 分支每次推送都会部署（含当前生产代码 cf0188c）。`functions/_middleware.js` 是 Cloudflare 写法，Vercel 不执行，所以 Vercel 上没有门。仓库 homepage 字段指向它。 | 高 | 在 Vercel 断开 Git 集成或删除项目；至少开启 Deployment Protection（预览+生产）。改掉仓库 homepage | 没有发现应用代码或 CI 依赖 Vercel 地址（`browser-smoke` 在本地起服务）。会失去 PR 的 Vercel 预览链接 |
| 3 | 公开仓库 | 全部源码、历史、所有分支公开（含门禁实现、MCP 中转实现、部署相关讨论）。 | 中–高 | 改为 private（需同时处理 #1，私有仓库的 Pages 需要付费计划）；或继续公开但确保门禁不依赖“代码不可见” | 私有后 GitHub Pages（免费计划）会停；Render/EdgeOne 用 GitHub 授权拉取，需确认授权仍在 |
| 4 | 进入码门（生产/测试/edgeone.dev/pages.dev） | 生产：未登录访问首页、静态文件（`/app.js`、`/icon-192.png`、`/manifest.webmanifest`）、`/middleware.js`、`/api/reply-job` 均 401；http → https 302。只有**一个共用进入码，长度很短，不绑定设备**（EdgeOne 上没有 KV 绑定）；配置在构建时烘焙进 `middleware.js`。连续 6 次错误码都只返回 401，**没有限流/锁定**。cookie `xl_gate`：`Secure; HttpOnly; SameSite=Lax; Max-Age=1 年`，签名含进入码，换码即全部失效。 | 高 | **立刻轮换进入码**（应视为已泄露，原因见维护者私下报告），改用更长的码；每人一码；加错误次数限制（EdgeOne 规则或 KV 计数）；cookie 有效期缩短 | 换码后所有人要重新输码；需重新打包并发布生产（走测试→生产流程） |
| 5 | 测试站 `test.snowfall-phone-101.top` | 门禁正常，但 TEST-ONLY 包对 `/api/eo-mock/` 放行：未登录 GET 405、POST 返回 mock 错误 JSON。`?diag`、`/api/eo-diag` 未登录 401。 | 低 | 测试结束后换回不含附加物的包；绕过只能出现在测试包 | 无 |
| 6 | EdgeOne 默认域名 `*.edgeone.dev` | `snowfall-phone.edgeone.dev` 401（有门）。 | 低 | 保持；若可关闭默认域名访问则关闭 | 无 |
| 7 | 旧 Cloudflare Pages `snowfall-phone.pages.dev` | 仍在线，401 有门，版本 deb88ca（旧）。 | 低–中（旧代码 + 同一套进入码，轮换后会不一致） | 删除该 Pages 项目或下线 | 无（DNS 已不指向它） |
| 8 | MCP 中转 `xueluo-mcp.onrender.com` | 见下节。无鉴权、`CORS *`、无限流；白名单生效。 | 中 | 见下节 | — |
| 9 | Render 自动部署 | `xueluo-mcp` 跟随分支 `preview` 的 `mcp-proxy/`，Auto-Deploy On Commit，无 Build Filter。 | 中 | 关闭 Auto-Deploy 或改跟一个受保护的专用分支，并设 Included Paths = `mcp-proxy/**` | 关闭后改中转需手动部署 |

## MCP 中转详情（`mcp-proxy/server.js`，部署提交 6aeb2af，与 main 相同）

已验证（curl）：
- `/health` 200，响应头无任何限流头（无 `x-ratelimit-*`、`retry-after`）；前面是 Cloudflare（`server: cloudflare`）+ Render。
- CORS：任意 Origin 的预检都返回 204 + `Access-Control-Allow-Origin: *`，允许 `Authorization` 头。
- 鉴权：无。从任意来源 POST 到 `/mcp?target=https://mcp.amap.com/mcp` 能直接打到高德（返回高德自己的 `INVALID_USER_KEY`）。
- 白名单：`https://example.com/`、`http://mcp.amap.com`（非 https）、`mcp.amap.com.evil.example`、`user@169.254.169.254` 均 403。

读代码得出（推断，未逐一实测）：
- 白名单是 `URL.hostname` 精确匹配 + 仅 https，所以不能借它访问内网/云元数据（无通用 SSRF）。
- 但白名单主机上的**任意路径、任意端口**都能转发（如 `https://mcp.amap.com:<port>/...`）。
- 不跟随上游重定向，且不回传 `Location` 头 → 无开放重定向。
- 会把调用方的 `Authorization`、`Mcp-Session-Id` 原样转发给上游；中转本身不记录请求头。
- 主要风险是**公开免费代理**：任何网站都能用它（用各自的密钥）调用瑞幸/高德，流量算在这个 Render 免费实例上（免费额度、被上游按 IP 限制/封禁的风险）；没有用户数据泄露。
- Render 免费实例闲置会休眠，首个请求可能延迟约 50 秒。

建议：
1. 收紧 CORS：只允许生产/测试域名作为 Origin（会让自建前端或本地文件打开时不能用默认中转——可接受，用户可在设置里换中转地址）。
2. 加最简限流（按 IP 每分钟 N 次）或共享令牌。
3. 把 Render 改成不随 `preview` 分支自动部署（见 #9）。

## 推荐处理顺序
1. 轮换进入码（#4）并发布到生产。
2. 关闭 Vercel 自动部署 / 开保护（#2）。
3. 把 3 个小组件的图片改成相对路径并上线，然后关闭 GitHub Pages（#1）。
4. 下线旧 Cloudflare Pages（#7）。
5. MCP 中转收紧 CORS + 关自动部署（#8、#9）。
6. 评估仓库转私有（#3）。
