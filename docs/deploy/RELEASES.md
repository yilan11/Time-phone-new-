# 版本记录（生产 / 测试）

时间均为 CST（UTC+08:00）。ZIP sha256 指上传到 EdgeOne 的那个文件。

## 生产（https://snowfall-phone-101.top，EdgeOne `snowfall-phone`）

| 部署时间 | 提交 | EdgeOne 部署 ID | 内容 | 状态 |
|---|---|---|---|---|
| 2026-12-03 01:15:38 | `cf0188c`（`deploy/snowfall-site`，合并 PR #52 通讯 IndexedDB） | `dp0z8qkfs9cm` | deb88ca + comm IndexedDB（ADR-0005）。ZIP sha256 `388d6d4ac32592ad45a0067e54bb2666a50319aeb2ee35a0f4e9f2af312cad56`（88 个文件 = `git archive cf0188c` 的 87 个 + 生成的 `middleware.js`，已逐字节核对） | **当前生产** |
| 2026-12-02 22:12 | `deb88ca` | `dph6whsx8doh` | 进入码门、课程表、小组件自适应等；无 comm-idb | 上一版，可在控制台「版本回滚」 |

### 生产配置变更
| 时间 | 变更 | 验证 |
|---|---|---|
| 2026-12-03（14:21 验证） | 生产开启强制 HTTPS（http → https 302）。修复了 http 打开时 Secure cookie 无法写入、输对码也进不去的问题。HSTS 仍未开启。 | http 302 → https；https 下 POST 进入码 303 → `xl_gate`（Secure、HttpOnly）→ 首页 200、`desktop.js` 200 |

## 测试（https://test.snowfall-phone-101.top）

| 部署时间 | 提交 | EdgeOne 部署 ID | 内容 |
|---|---|---|---|
| 2026-12-03 11:59 | `278ddbf`（本地 `test/preview-pr53`，含 PR #53 的 edgeone.json / cloud-functions）+ TEST-ONLY 附加物 | `dp21ep550hu0` | 测试包：含 eo-diag、eo-mock、门禁对 `/api/eo-mock/` 的绕过、`?diag` 诊断框。**不得用于生产** |
| 2026-12-03 11:40 | — | — | 测试站开启强制 HTTPS |

## 记录格式（新增一行时）
`部署时间 | 完整/短 SHA | 部署 ID | 内容摘要 + ZIP sha256 | 验收结果 | 回滚目标`
