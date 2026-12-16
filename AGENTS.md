# agent-studio 仓库导航

本地服务：`http://127.0.0.1:8780`（启动：`node server.mjs`；全零依赖 Node >= 18）。

| 你要改什么 | 直接看这里 |
|---|---|
| HTTP 路由、统一总线 `invoke()`、拓扑排版、`/api/metrics` | `server.mjs` |
| 44 个动作目录与人/Agent 权限边界（`actor: 'human'`） | `lib/capabilities.mjs` |
| 6 个项目模板与工作区/学习区（`section: 'work' \| 'learn'`） | `lib/templates.mjs` |
| 前端画布、增量 DOM 复用、离线公式/SVG 渲染 | `public/app.js`、`public/render-md.js` |
| MCP stdio 11 工具 & CLI 17 命令 | `mcp.mjs`、`agent.mjs` |
| 验证标准、体检与释放打包 | `.agents/skills/verify-agent-studio/SKILL.md` |

改完必跑门禁：`npm run check`（`lint` + 隔离端口 CI 验收）；改界面/文档另跑 `npm run verify` 与 `npm run doctor`。
