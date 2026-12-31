# agent-studio · 本体与后端维护须知

定位：`agent-studio/` 是 1.x/v2.1 唯一正本（8780 主服务 `node server.mjs`，8793 侧栏 `node sidebar.mjs`，数据目录各自独立）。
入口顺序：先读 `AGENTS.md`（规则↔强制机制）→ `07-文件索引.md` → `lib/manifest.mjs`（前端资源与 MCP 工具唯一正本），再查下表，不盲扫全文件。

## 后端 6 大职责域（模仿 Storyloom 后端导图范式）
1. 统一总线与项目路由：`server.mjs`、`lib/manifest.mjs`、`lib/capabilities.mjs` → `/api/projects`、`/api/invoke`、`/api/open`、`studio_invoke`；落盘 `studio-data/projects/<pid>/{project,state}.json` + `events.jsonl`。
2. 实时流、批事务与按需投影：`lib/events-bus.mjs`、`lib/batch.mjs`、`lib/projection.mjs` → `/stream`、`/batch`、`studio_batch`、`studio_state(view=summary|room|atlas|reports|full)`、`studio_feedback(waitSeconds)`；失败 100% 回滚。
3. 协作秩序、工位与架构图谱：`lib/collab.mjs`、`lib/team.mjs` → `agent.*`、`atlas.*`、`studio_team`；工作树越界 409 + hint，共享点自动提醒。
4. 活报告、交接蓝图与概念图书馆：`lib/reports.mjs`、`lib/handoff-catalog.mjs`、`lib/library.mjs` → `studio_report`、`studio_library`、`/api/handoff-catalog`；图书馆跨进程文件锁 + 别名冲突 409。
5. 管家、助手与模型路由：`lib/housekeeping.mjs`、`lib/assistant.mjs`、`lib/assistant-commands.mjs`、`lib/llm.mjs` → `studio.tidy/cleanup/schedule`；密钥只读环境变量。
6. 前端画布、侧栏壳与工具入口：`public/app.js`、`public/report-renderer.js`、`public/library-ui.js`、`public/studio-v2.css`、`mcp.mjs`、`agent.mjs`、`sidebar.mjs`、`desktop.mjs`；层阶 `.overlay:80 > #copilot:62`，暗色对比度 ≥4.5:1。

## 默认维护四步闭环
1. 查导图定位唯一正本：`node agent.mjs enter agent-fw0n` + 上表 + `agent-studio` skill §9。
2. 改动同步索引：增删模块改 `07-文件索引.md`，增删资源或 MCP 工具改 `lib/manifest.mjs`。
3. 门禁复查：后端/协议必跑 `npm run check`，界面/样式加跑 `npm run test:studio-ui`。
4. 白板沉淀：重大变动回写 `agent-fw0n` 白板卡/活报告或本须知，免下一会话重探。

## 边界
- 不随意改动 `studio-data/` 内其他项目的业务数据；不泄露个人路径或密钥。
- 改动 `skills/agent-studio/SKILL.md` 后同步全部 8 处副本并核对 MD5 一致。
