# 雪落机

面向手机浏览器的本地优先小手机原型。主应用入口是 `index.html`；`mcp-proxy/` 是独立 Node 服务，日历、塔罗、小剧场和小组件预览页是独立 HTML 运行入口。

## 开发入口

- [AI Agent 首要规则](AGENTS.md)：所有 AI 编码代理开始工作前必须读取。
- [AI Agent 开发指南](docs/architecture/AGENT_GUIDE.md)：架构原则、保护边界、改动流程、测试等级和并行协作协议。
- [GitHub Copilot 指引](.github/copilot-instructions.md)：Copilot 仓库级约束。
- [架构地图](docs/architecture/ARCHITECTURE_MAP.md)：入口顺序、模块职责、全局接口、状态存储和已知耦合。
- [依赖关系清单](docs/architecture/DEPENDENCY_INVENTORY.md)：HTML 入口、iframe 路由、CSS 层叠和高影响选择器。
- [存储 Schema / Migration 清单](docs/architecture/STORAGE_SCHEMA_INVENTORY.md)：持久化键、数据结构、所有者、迁移行为、备份覆盖和风险。
- [架构决策记录](docs/architecture/DECISIONS.md)：已确认的边界与迁移决策。
- [治理任务池](docs/architecture/TASK_POOL.md)：按风险和收益排序的待办。
- [治理进度](docs/architecture/PROGRESS.md)：已完成批次、提交和验证记录。

## 本地静态检查

需要 Node.js。运行：

```sh
node scripts/check-architecture.mjs
```

检查主入口脚本/样式表引用是否存在、脚本是否重复、仓库 JavaScript 语法，以及主入口内联脚本语法。该检查由 GitHub Actions 在 PR 和相关分支推送时执行；它不替代浏览器交互回归测试。

## 浏览器冒烟与存储契约测试

使用 Playwright + Chromium，覆盖主手机壳、独立 HTML 入口、备忘录数据保护、桌面布局 v3/v4 迁移、主题所有权、只读通讯/消息/个人资料快照、记忆与衣柜读取接口、profiles/masks 加载顺序、日历变体差异，以及三个照片小组件的图片/文本持久化。新增跨业务域存储契约覆盖主壳数据保留、档案 commId 回填幂等、钱包未知版本保护、日历双版本与 IndexedDB、塔罗、小剧场和便签/竖排文字/周打卡组件。测试在隔离浏览器上下文中运行，不会触碰真实用户浏览器数据。

```sh
npm install --no-save --package-lock=false @playwright/test@1.58.2
npx playwright install chromium
npx playwright test --config=tests/browser/playwright.config.js
```

GitHub Actions 通过 `.github/workflows/browser-smoke.yml` 自动执行。这是第一层基线，不能替代完整通讯、桌面组件或主题交互回归。

## Agent 协作约束

1. 在隔离 worktree 和独立分支工作；不要直接提交到 `main`。
2. 修改业务概念前先追踪所有读写方、持久化键、API/导入导出契约和启动顺序。
3. 每批改动要完成调用方迁移；确认安全后再删除旧实现，禁止长期保留双轨实现。
4. `app.js`、通讯 UI/行为和通讯数据属于受保护边界，不作为顺手重构对象。
5. 持久化结构、备份格式、外部 API 和公开全局接口的变化必须有兼容策略与回归测试。
6. 交互行为变更必须补充浏览器级验证；静态检查通过不代表用户流程通过。
7. 重大架构选择先记录 ADR；不为形式统一而增加无价值抽象或目录搬迁。
