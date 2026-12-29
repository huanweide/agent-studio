# agent-studio 仓库导航

进入已有项目先跑 `node agent.mjs enter <项目ID>` 或 `studio_brief({project,entryOnly:true})`。项目须知在 `docs/project-guides/<项目ID>.md`，限 4096 字节，写关键路径、协作边界和调用预算。

本地服务：`http://127.0.0.1:8780`（启动：`node server.mjs`；零 npm 依赖，Node ≥ 18）。

| 你要改什么 | 唯一正本 |
|---|---|
| 前端资产清单 & MCP 工具清单 | `lib/manifest.mjs` |
| HTTP 路由、统一总线 `invoke()`、SSE `/stream`、批事务 `/batch` | `server.mjs` |
| 事件总线 / 原子批事务 / 按需投影 | `lib/events-bus.mjs`、`lib/batch.mjs`、`lib/projection.mjs` |
| 原生声明式活报告（11 种区块 + Diff + 拍板） | `lib/reports.mjs`、`public/report-renderer.js` |
| 100 项交接蓝图库（游戏/小说/工程/协作各 25） | `lib/handoff-catalog.mjs`（正本）、`/api/handoff-catalog` |
| 自增长提示词概念图书馆（跨项目 + 离线小效果） | `lib/library.mjs`、`public/library-ui.js` |
| 动作目录与权限边界 | `lib/capabilities.mjs` |
| 模板与工作区/学习区 | `lib/templates.mjs` |
| 视觉系统（方案 C 极简现代白 / 深空暗色）、双语切换、`Ctrl+K` | `public/studio-v2.css`、`public/i18n.js`、`public/cmd-palette.js` |
| 主前端画布（SSE、Undo/Redo、视口剔除） | `public/app.js`、`public/render-md.js` |
| MCP stdio 与 CLI | `mcp.mjs`、`agent.mjs` |

## 规则 ↔ 强制机制表

| 规则 | 强制机制 |
|---|---|
| 前端静态资源与 MCP 工具名零漂移 | `lib/manifest.mjs`（架构唯一正本）+ `scripts/lint.mjs`（自动校验 `index.html` 与 `mcp.mjs`） |
| 模态弹窗不得被右侧助手栏遮挡 | `public/styles.css` 层阶（`.overlay: 80 > #copilot: 62`）+ `scripts/lint.mjs` |
| 测试脚本不得依赖 `process.cwd()` | `scripts/lint.mjs` 扫描 `scripts/*-test.mjs` 与 `verify.mjs` |
| 版本号全局一致、零个人路径/凭据泄漏 | `scripts/lint.mjs` |
| 批事务回滚、SSE 延迟、投影瘦身 | `scripts/perf-protocol-test.mjs`（入 `npm run check`） |
| 活报告 Schema 校验、Diff 与 feedback 闭环 | `scripts/report-test.mjs`（入 `npm run check`） |
| 提示词图书馆去重合并、互动演示 `srcdoc` 与中文标签 | `scripts/library-test.mjs` + `scripts/studio-ui-test.mjs` |
| 批事务真回滚、并发文件锁、XSS/CSRF、REST 别名、100 项交接蓝图 | `scripts/v21-upgrade-test.mjs`（入 `npm run check`） |
| `scripts.check` 全部测试脚本必进发布包 | `scripts/lint.mjs`（自动校验 `scripts/build-release.ps1`） |
| 暗色活报告激活态对比度 ≥4.5:1、`--faint` 合规、100 项蓝图与 Esc | `scripts/lint.mjs` + `scripts/studio-ui-test.mjs` |

改完必跑：`npm run check` 与 `npm run test:studio-ui`。
