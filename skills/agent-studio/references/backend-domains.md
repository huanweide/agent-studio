# Agent Studio 后端 6 大职责域速查表（按需加载）

> 按需加载：接手改造 `agent-studio` 本体时读取。日常使用主项目、不涉及源码改动时不必读。

查复用与阻拦条件，直接运行 `npm run guides:find` 或 [跳到原表中的接口速查](#先看前端意图再选后端动作)。当前覆盖画布、评审、批注和文档常用操作。未命中再查动作目录与处理分支。

## 维护原则

所有 Agent 默认持续维护 `agent-studio` 本体（后端 `server.mjs` + `lib/`、前端 `public/`、MCP/CLI 与本 Skill）；接手任何改造前先读 `agent-studio/AGENTS.md`、`docs/project-guides/agent-fw0n.md` 与本表，按「职责域 → 唯一正本 → 入口 → 落盘 → 回归测试」定位，不盲扫全文件。

## 6 大职责域

| 域 | 唯一正本模块 | 主要入口（HTTP / MCP / CLI） | 状态落盘与约束 | 回归测试 |
|---|---|---|---|---|
| 01 统一总线与项目路由 | `server.mjs`、`lib/runtime.mjs`、`lib/manifest.mjs`、`lib/capabilities.mjs` | `/api/projects`、`/api/projects/:id/action`、`/api/open`、`studio_invoke` | `studio-data/projects/<pid>/{project,state}.json` + `events.jsonl`；资源与工具清单以 `manifest.mjs` 为唯一正本 | `scripts/verify.mjs`、`scripts/lint.mjs` |
| 02 实时流、批事务与按需投影 | `lib/events-bus.mjs`、`lib/batch.mjs`、`lib/projection.mjs`、`lib/tx.mjs`、`lib/store.mjs`、`lib/project-index.mjs` | `/api/projects/:id/stream`、`/batch`、`studio_batch`、`studio_state(?view=summary\|room\|atlas\|reports\|full)`、`studio_feedback(waitSeconds)` | 真原子延迟落盘，失败 100% 回滚，未定义 `$ref` 400 fail-fast | `scripts/perf-protocol-test.mjs`、`scripts/v21-upgrade-test.mjs` |
| 03 协作秩序、工位与架构图谱 | `lib/collab.mjs`、`lib/team.mjs`、`lib/reviews.mjs`、`lib/shared-areas.mjs`、`lib/dock.mjs`、`lib/wake.mjs` | `agent.*`、`atlas.*`、`studio_team`、`node agent.mjs team` | 工作树越界 409 + hint、共享点自动提醒、双工位委托/复核 | `scripts/collab-test.mjs`、`scripts/team-test.mjs` |
| 04 活报告、交接蓝图与概念图书馆 | `lib/reports.mjs`、`lib/handoff-catalog.mjs`、`lib/library.mjs`、`lib/templates.mjs`、`lib/learning.mjs`、`lib/concepts.mjs`、`lib/teaching-style.mjs` | `studio_report`、`studio_library`、`/api/handoff-catalog` | 11 种声明式区块 + 字段 Diff；100 项交接蓝图；图书馆跨进程文件锁 + 别名冲突 409 | `scripts/report-test.mjs`、`scripts/library-test.mjs`、`scripts/v21-upgrade-test.mjs` |
| 05 管家、助手与模型路由 | `lib/housekeeping.mjs`、`lib/assistant.mjs`、`lib/assistant-commands.mjs`、`lib/llm.mjs`、`lib/codex.mjs`、`lib/deepseek.mjs`、`lib/gemini.mjs`、`lib/siliconflow.mjs` | `studio.tidy/cleanup/schedule`、右侧助手口令 | 密钥只读环境变量；定时巡检每 30s 检查 | `scripts/housekeeping-test.mjs`、`scripts/assistant-test.mjs` |
| 06 前端画布、侧栏壳与工具入口 | `public/app.js`、`public/assistant.js`、`public/report-renderer.js`、`public/library-ui.js`、`public/studio-v2.css`、`mcp.mjs`、`agent.mjs`、`sidebar.mjs`、`desktop.mjs`、`review-local.mjs` | 8780 主服务、8793 侧栏（`desktop-data`）、MCP stdio / CLI | 层阶 `.overlay:80 > #copilot:62`；暗色对比度 ≥4.5:1；>40 卡视口剔除 | `scripts/studio-ui-test.mjs` |

## 改动前先定位

- 运行版本由 `npm run check:live` 核验。写入型验证用 `scripts/test-instance.mjs` 或先设置独立临时目录再动态加载工作室模块。

- 退回后的评审保留原批注和旧回执。读 `studio_feedback`，讨论和执行使用本轮 `revisionId`，交付验收使用 `deliveryId`。学习受阻响应的 `practice` 只供定位，不能自动重放原操作。
- 事务中断与新旧评审兼容由 `scripts/continuity-test.mjs` 验证。跨项目同步词库的 `learn.collect` 必须单独调用，批次内明确传 `syncLibrary:false`。

- 普通单步动作从 `invoke` 进入。先 `beginTx`，在 `invokeCore` 分发，成功经 `commitSingleTx` 提交到 `commitTx` 并通过 `publish` 通知，异常走 `rollbackTx`。批量与跳过写入的路径另查 `lib/batch.mjs` 及条件分支。动作名如 `mark.create` 先搜源码。
- 前端从 `public/index.html` 进入。画布、批注、侧栏交互查 `app.js`，样式先查 `styles.css` 再查 `studio-v2.css`，命令面板查 `cmd-palette.js`，图书馆和报告分别查 `library-ui.js` 与 `report-renderer.js`。新增资源同时更新 `lib/manifest.mjs`。
- 前端按 `frontend-mastery` 预检。复核小字放大、动态图片状态、侧栏展开和收起稳定后的真实点击。清单一致不能证明页面可用，仍需 `npm run test:studio-ui`。

<!-- studio:auto:begin -->
### 先看前端意图，再选后端动作

项目内 POST 入口　人用 `/api/projects/:id/action`，Agent 用同前缀的 `/agent`。普通单步共用 `invokeChecked → invoke → invokeCore`，身份和权限分别核对。

| 前端意图 | 复用动作 | 入口行号（app.js → server.mjs） | 何时拆开或被拦 |
|---|---|---|---|
| 保存批注草稿 | `localStorage` | 2651 → 本机 | 仅此浏览器，尚未提交评审 |
| 批注提交评审 | `review.submit` | 2264、2464、2530 → 1198 → reviews.mjs 13 | 已生成批注，勿再另建。同轮同内容去重，改内容 409，Agent 提交 403 |
| 退回交付 | `review.return` | 2613 → 1202 | 本人给出退回原因，重新讨论。旧批准与旧回执不可复用 |
| 流程受阻 | `flow.check` | 3226 → 1707 | 学习受阻返回练习位置，回到流程后由本人重新操作 |
| 直接加项目批注 | `mark.create` | 直接调用 → 1215 | 不建评审轮次。空文字 400，失效卡片 404 |
| 批注关单 | `mark.resolve` | 2271 → 1250 | 人和 Agent 均可，需已有 markId |
| 批注重开 | `mark.reopen` | 2272 → 1259 | 人和 Agent 均可，需已有 markId |
| 新增卡片 | `item.add` | 3665、4388 → 920 | 新建对象，返回新 id |
| 编辑或移动卡片 | `item.update` | 2771、2783、2795、2808、3842、3866、4213 → 1019 | 复用原 id，已删除先恢复 |
| 文档追加段落 | `doc.append` | 3207 → 1594 | 锁定 423，失效 docId 不可回退到另一文档 |
| 切换文档状态 | `doc.setStatus` | 3188、3189 → 1631 | 改变锁定状态，不写正文 |

跨工作区写入　受 `guardRoomWrite` 保护的动作会拒绝越界 Agent（409）。先核对归属。批量 `/batch` 必须把 `library.upsert`、`library.mark`、`studio.schedule` 拆成单步。

### 随源码更新的定位信息 · v2.1.1

首页及直接引用（10 项）　`index.html` → `styles.css` → `studio-v2.css` → `i18n.js` → `render-md.js` → `assistant.js` → `report-renderer.js` → `library-ui.js` → `cmd-palette.js` → `app.js`

服务端单独加载　`preview-gestures.js`

工具入口（17 项）　`studio_team`、`studio_projects`、`studio_templates`、`studio_capabilities`、`studio_create_project`、`studio_upload`、`studio_state`、`studio_ui`、`studio_invoke`、`studio_batch`、`studio_report`、`studio_library`、`studio_feedback`、`studio_brief`、`studio_open`、`studio_export`、`studio_board`

- `server.mjs`　`invoke` L601、`invokeCore` L627、`commitSingleTx` L619
- `lib/tx.mjs`　`beginTx` L10、`commitTx` L44、`rollbackTx` L22
- `public/app.js`　`renderCanvas` L1738
<!-- studio:auto:end -->

## 默认维护四步闭环

1. **查导图再动手**：先跑 `node agent.mjs enter agent-fw0n`（或读 `docs/project-guides/agent-fw0n.md` + `AGENTS.md` + 上表）定位唯一正本；
2. **改动同步索引**：新增/删除核心模块同步 `07-文件索引.md`，增减静态资源或 MCP 工具同步 `lib/manifest.mjs`；
3. **门禁复查**：`npm run guides:refresh` 更新上方自动区，`npm run guides:audit` 用 Graphify 核对普通动作调用，用 Archify 检查循环依赖和复杂度。使用 Git 钩子的机器上，提交前按暂存区更新，推送前对每个目标版本复核。
   **行为验证**：后端/协议改动必跑 `npm run check`，涉及界面/样式加跑 `npm run test:studio-ui`；
4. **白板沉淀**：结构或后端重大变化后，更新 `agent-fw0n` 白板卡/活报告或 `docs/project-guides/agent-fw0n.md`，确保下一会话免重探。

**同范式参考样本（Storyloom 后端）**：`storyloom-dqay` 后端区 `z_5hg8cl`（`it_hmqgm5` 职责导图、`it_n7a2k3` 存档与结算复查）+ `storyloom-ai/07-文件索引.md` + `backend-atlas` 索引清单。
