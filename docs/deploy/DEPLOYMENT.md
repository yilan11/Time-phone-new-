# 部署规范（雪落机）

> 状态：2026-12-03 记录的现状 + 约定的流程。本文件只描述部署，不改变任何运行时代码。
> 不含任何进入码、密钥或令牌；这些只在维护者本地保存。

## 1. 环境一览

| 环境 | 地址 | 托管 | 来源 | 进入码门 | 用途 |
|---|---|---|---|---|---|
| 生产 | https://snowfall-phone-101.top | EdgeOne Makers 项目 `snowfall-phone`，Production | 手动上传 ZIP（**未关联 Git**） | 有 | 用户使用 |
| 测试 | https://test.snowfall-phone-101.top | 同一 EdgeOne 项目的测试/预览环境 | 手动上传 ZIP（可含测试附加物） | 有 | 上线前验收 |
| EdgeOne 默认域名 | `snowfall-phone.edgeone.dev` 及各部署预览域名 | EdgeOne | 随部署 | 有 | 不对外使用 |
| 旧 Cloudflare Pages | https://snowfall-phone.pages.dev | Cloudflare Pages | 旧版手动部署（deb88ca） | 有 | 已退役，待下线 |
| GitHub Pages | https://yilan11.github.io/Time-phone-new-/ | GitHub Pages | 每次 push `main` 自动发布 | **无** | 未计划的公开副本，见 SECURITY-EXPOSURE.md |
| Vercel | https://snowfall-phone-pr4-preview.vercel.app 及分支预览 | Vercel 项目 `snowfall-phone-pr4-preview` | 每个提交/分支自动部署 | **无** | 未计划的公开副本，见 SECURITY-EXPOSURE.md |
| MCP 中转 | https://xueluo-mcp.onrender.com | Render（Free，新加坡） | GitHub 分支 `preview` 的 `mcp-proxy/`，Auto-Deploy On Commit | 无鉴权 | 前端瑞幸 MCP 跨域转发 |

要点：**合并到 `main` 不会改变生产**（生产只接受手动上传），但会立刻更新 GitHub Pages 和 Vercel。

## 2. DNS 与 HTTPS
- DNS 托管在 Cloudflare（仅 DNS，不代理）：根域 CNAME → EdgeOne（`*.pages.dnsoe8.com`），`test` CNAME → EdgeOne（`*.pages.dnsoe9.com`），另有 EdgeOne 归属验证 TXT。没有 `www` 记录。
- 证书：EdgeOne 免费 DV 证书（TrustAsia），2026-12-02 至 2027-03-01；预期自动续期，到期前一个月人工确认一次。
- 强制 HTTPS：测试站与生产站均已开启（http → https 302）。生产于 2026-12-03 开启，14:21 CST 验证通过。
- HSTS：未开启。开启前确认所有子域都已 HTTPS，可先用短 max-age。
- 进入码门的 cookie 带 `Secure; HttpOnly; SameSite=Lax`，所以必须走 https 才能登录（这也是生产必须强制 HTTPS 的原因）。

## 3. 缓存
- 静态文件：`Cache-Control: public,max-age=0,must-revalidate`，ETag = 文件 md5；浏览器每次重新验证，发布后不会卡旧版本。
- 进入码页：401 + `no-store` + `X-Robots-Tag: noindex`。
- 无 service worker。`index.html` 中的资源用手写 `?v=` 查询串做版本；改动被引用的 js/css 时同步改 `?v=`。

## 4. 构建 / 打包（按提交 SHA）
仓库根目录即站点，无构建命令。生产包由维护者本地脚本生成（脚本不进仓库，因为它会把门禁配置烘焙进产物）：

1. **只接受提交 SHA**（7–40 位十六进制）。不接受分支名、标签名或空参数——分支会移动，本地分支可能落后远端。
2. `git fetch origin` 后 `git rev-parse --verify <sha>^{commit}`，确认解析结果以输入为前缀。
3. `git archive <sha>` 到以 SHA 命名的新目录。
4. 删除不上线的内容：`mcp-proxy/ tests/ docs/ scripts/ AGENTS.md README.md .github/ .gitignore node_modules package*.json`。
5. 把 `functions/_middleware.js`（Cloudflare 写法）转换为根目录 `middleware.js`（EdgeOne 写法），并烘焙门禁配置；删除 `functions/`。
6. 生成确定性 ZIP（文件排序、时间戳 = 提交时间）、`MANIFEST.txt`（每个文件：路径、字节数、sha256）、`SHA256SUMS`，并打印 SHA。
7. 生产包**绝不包含**测试附加物：`eo-diag`、`eo-mock`、`?diag` 诊断框、门禁绕过。脚本检测到即失败。
8. 测试包用单独脚本生成，同样要求 SHA，输出目录与 ZIP 名都带 `TEST-ONLY`，根目录放 `TEST-ONLY.txt`。**TEST-ONLY 包不得上传生产。**

产物里含门禁配置，只能保存在维护者本地私有位置，不得提交到仓库或上传到公开位置。

## 5. 发布流程（先测试，后生产）
1. 选定要上线的提交 SHA（通常是 `deploy/snowfall-site` 的某个提交），记下来。
2. 用 SHA 打包；保留 ZIP + MANIFEST + sha256。
3. EdgeOne 控制台 → `snowfall-phone` → 构建部署 → 新建部署 → 直接上传 → **测试环境**。
4. 在测试站按第 6 节验收，全部通过。
5. **同一个 ZIP**（sha256 一致）上传到 **生产**。
6. 生产再跑一遍第 6 节的快速验收。
7. 在 RELEASES.md 记一行：日期时间（CST）、SHA、部署 ID、ZIP sha256、验收结果、回滚目标。
8. 本地归档该版本（ZIP + MANIFEST + 恢复说明）。

## 6. 验收清单
- [ ] `http://` 打开 → 302 到 `https://`。
- [ ] 未登录访问首页、任一静态文件（如 `/app.js`）、`/middleware.js`、`/api/*` → 都是 401 进入码页。
- [ ] 输入正确进入码 → 303 → 设置 `xl_gate`（Secure、HttpOnly）→ 首页 200，`desktop.js` 200。
- [ ] 抽查若干静态文件：下载后 sha256 与 MANIFEST 一致（或 ETag = md5 一致）。
- [ ] 手机竖屏：首页、通讯、聊天收发、设置能打开；数据还在（不丢聊天、不丢主题）。
- [ ] **桌面端（电脑浏览器）首页必须能左右滑动翻页**（鼠标拖拽/触控板）。
- [ ] 小组件尺寸正常；课程表等新 App 能打开。
- [ ] 控制台无报错（至少无新增报错）。
- [ ] 测试站专用的 `?diag`、`/api/eo-mock` 在生产不存在（未登录应为 401，登录后应 404）。

## 7. 回滚
1. **控制台版本回滚**：构建部署 → 选择旧的生产部署 → 更多 → 版本回滚。只对 EdgeOne 仍保留的部署有效。
2. **重新上传归档 ZIP**：用本地归档的旧版本 ZIP（先 `sha256sum -c`），新建部署 → 直接上传 → 生产。
3. **按 SHA 重打包**：用脚本在旧 SHA 打包，MANIFEST 与归档逐行比对（除非门禁配置已更换，否则必须完全一致），再上传。
- 注意数据兼容：从 cf0188c 回滚到 deb88ca 会去掉通讯 IndexedDB 迁移代码（ADR-0005）；已迁移到 IndexedDB 的聊天在旧版可能只能读到 localStorage 里的快照（推断，未实测）。回滚前先评估。

## 8. 不要做
- 不要用分支名打包，不要用落后的本地分支。
- 不要把 TEST-ONLY 包上传生产。
- 不要把进入码、GATE_SECRET、部署令牌写进仓库、PR、issue 或文档。
- 不要把「合并 main」当作发布；生产发布只有第 5 节这一条路。
