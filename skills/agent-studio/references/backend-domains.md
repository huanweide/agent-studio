# Agent Studio 后端 6 大职责域速查表（按需加载）

> 按需加载：接手改造 `agent-studio` 本体时读取。日常使用主项目、不涉及源码改动时不必读。

## 维护原则

所有 Agent 默认持续维护 `agent-studio` 本体（后端 `server.mjs` + `lib/`、前端 `public/`、MCP/CLI 与本 Skill）；接手任何改造前先读 `agent-studio/AGENTS.md`、`docs/project-guides/agent-fw0n.md` 与本表，按「职责域 → 唯一正本 → 入口 → 落盘 → 回归测试」定位，不盲扫全文件。

## 6 大职责域

| 域 | 唯一正本模块 | 主要入口（HTTP / MCP / CLI） | 状态落盘与约束 | 回归测试 |
|---|---|---|---|---|
| 01 统一总线与项目路由 | `server.mjs`、`lib/manifest.mjs`、`lib/capabilities.mjs` | `/api/projects`、`/api/invoke`、`/api/open`、`studio_invoke` | `studio-data/projects/<pid>/{project,state}.json` + `events.jsonl`；资源与工具清单以 `manifest.mjs` 为唯一正本 | `scripts/verify.mjs`、`scripts/lint.mjs` |
| 02 实时流、批事务与按需投影 | `lib/events-bus.mjs`、`lib/batch.mjs`、`lib/projection.mjs` | `/api/projects/:id/stream`、`/batch`、`studio_batch`、`studio_state(?view=summary\|room\|atlas\|reports\|full)`、`studio_feedback(waitSeconds)` | 真原子延迟落盘，失败 100% 回滚，未定义 `$ref` 400 fail-fast | `scripts/perf-protocol-test.mjs`、`scripts/v21-upgrade-test.mjs` |
| 03 协作秩序、工位与架构图谱 | `lib/collab.mjs`、`lib/team.mjs` | `agent.*`、`atlas.*`、`studio_team`、`node agent.mjs team` | 工作树越界 409 + hint、共享点自动提醒、双工位委托/复核 | `scripts/collab-test.mjs`、`scripts/team-test.mjs` |
| 04 活报告、交接蓝图与概念图书馆 | `lib/reports.mjs`、`lib/handoff-catalog.mjs`、`lib/library.mjs` | `studio_report`、`studio_library`、`/api/handoff-catalog` | 11 种声明式区块 + 字段 Diff；100 项交接蓝图；图书馆跨进程文件锁 + 别名冲突 409 | `scripts/report-test.mjs`、`scripts/library-test.mjs`、`scripts/v21-upgrade-test.mjs` |
| 05 管家、助手与模型路由 | `lib/housekeeping.mjs`、`lib/assistant.mjs`、`lib/assistant-commands.mjs`、`lib/llm.mjs` | `studio.tidy/cleanup/schedule`、右侧助手口令 | 密钥只读环境变量；定时巡检每 30s 检查 | `scripts/housekeeping-test.mjs`、`scripts/assistant-test.mjs` |
| 06 前端画布、侧栏壳与工具入口 | `public/app.js`、`public/report-renderer.js`、`public/library-ui.js`、`public/studio-v2.css`、`mcp.mjs`、`agent.mjs`、`sidebar.mjs`、`desktop.mjs` | 8780 主服务、8793 侧栏（`desktop-data`）、MCP stdio / CLI | 层阶 `.overlay:80 > #copilot:62`；暗色对比度 ≥4.5:1；>40 卡视口剔除 | `scripts/studio-ui-test.mjs` |

## 默认维护四步闭环

1. **查导图再动手**：先跑 `node agent.mjs enter agent-fw0n`（或读 `docs/project-guides/agent-fw0n.md` + `AGENTS.md` + 上表）定位唯一正本；
2. **改动同步索引**：新增/删除核心模块同步 `07-文件索引.md`，增减静态资源或 MCP 工具同步 `lib/manifest.mjs`；
3. **门禁复查**：后端/协议改动必跑 `npm run check`，涉及界面/样式加跑 `npm run test:studio-ui`；
4. **白板沉淀**：结构或后端重大变化后，更新 `agent-fw0n` 白板卡/活报告或 `docs/project-guides/agent-fw0n.md`，确保下一会话免重探。

**同范式参考样本（Storyloom 后端）**：`storyloom-dqay` 后端区 `z_5hg8cl`（`it_hmqgm5` 职责导图、`it_n7a2k3` 存档与结算复查）+ `storyloom-ai/07-文件索引.md` + `backend-atlas` 索引清单。
