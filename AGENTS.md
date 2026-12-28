# agent-studio 仓库导航

进入已有项目先跑 `node agent.mjs enter <项目ID>` 或 `studio_brief({project,entryOnly:true})`。项目须知在 `docs/project-guides/<项目ID>.md`，限 4096 字节，写关键路径、协作边界和调用预算。
共享项目先查在做的事项，按目标复用 topic，向 room.create 传 area、topic、part、need、agreement，收工调用 room.finish。只浏览传 area。新 Agent 卡默认随事项回收，定稿传 temporary:false。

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

## 交接与方案画板

交接画板优先用思维导图。每张只讲一件事，标题和正文合计最多 60 个可见字，超限拆图。每图 3–5 个分支，避免编号长列。正文至少 18px，标题至少 24px，适应画板后核对可读性。证据、代码和完整步骤放详情。

多张图按主题分组。试算一次只展示一个状态。保留原卡和批注的关联，更新后检查桌面与窄屏。
