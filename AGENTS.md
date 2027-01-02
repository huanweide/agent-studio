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
| 写入测试先设临时目录，不能复用主库或固定端口 | `lib/store.mjs`、`scripts/test-instance.mjs`、`scripts/isolation-test.mjs` |
| 项目索引与目录一致，过期写入被拒绝 | `lib/project-index.mjs`、`updateProjects`、`scripts/isolation-test.mjs` |
| 常驻主服务与源码一致，核验不得触发存档恢复 | `npm run check:live`、`scripts/runtime-test.mjs` |
| 页面自动刷新和交付后助手保持可见 | `npm run test:studio-ui` |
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

## 原导图与前端指引的自动维护

- 开工先用 `npm run guides:find -- 批注` 按意图查接口，不传关键词查看常见复用与阻拦条件。再读 `node agent.mjs enter agent-fw0n` 与仓库内 [六域导图](skills/agent-studio/references/backend-domains.md)。第 06 域管前端。新增根入口或 lib 模块要在原表第二列明确归属，资源和工具以 `lib/manifest.mjs` 为准。发布包内也保留此入口。
- `npm run guides:refresh` 只更新原表下的自动区。提交前按暂存区刷新并暂存该区。若该文件还有未暂存修改且需刷新，先停下核对，避免混入手改。手写的业务理由、权限和测试说明由维护者复核。
- `npm run check` 和远端 CI 运行零额外依赖的一致性检查、失败用例与原测试。`npm run guides:audit` 在本机加跑 Graphify 调用与 Archify 架构诊断，检查当前工作目录；推送前则检查实际待发版本，去重相同目标并跳过删除。只在临时目录做静态分析，不执行待推送源码，不另出图。
- 版本不一致、未登记、调用缺失、解析失败、循环依赖或错误级诊断会暂停推送。先查源码，再更新过期规则或修复问题，运行刷新与复核后再提交。复杂度和集中度只提示。界面改动仍须执行 `npm run test:studio-ui`。
- 本机需 Graphify 0.9.139（uv 的 graphifyy 环境，或指定 `STUDIO_GRAPHIFY_PYTHON`）和 Archify 3.5.0（`~/.local/share/studio-tools/archify/bin/archify.mjs` 或指定 `STUDIO_ARCHIFY_CLI`）。本仓库使用 Git 2.54 的本地 hook 配置，保留全局 commit-msg。其他克隆需先检查脚本和工具，再在对应仓库配置。只在本机生效，推送前不改提交、不自动推送。

```sh
git config --local hook.studio-guide-commit.command "node scripts/maintain-guides.mjs pre-commit"
git config --local hook.studio-guide-commit.event pre-commit
git config --local hook.studio-guide-push.command "node scripts/maintain-guides.mjs pre-push"
git config --local hook.studio-guide-push.event pre-push
```

停用本仓库的自动入口可分别执行 `git config --local --remove-section hook.studio-guide-commit` 与 `git config --local --remove-section hook.studio-guide-push`，手动命令和 CI 检查保留。
