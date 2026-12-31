# 协作细则与版本演进（按需加载）

> 按需加载：处理多 Agent 协作、工作树越界、架构图谱、工位产出、管家助手时读取。日常单 Agent 独立做事只需主文件第 7、8 节。

## 架构图谱：先画骨架，再写细节（v1.6.0）

项目顶栏「图谱」是一张可点的三栏脑图（谁 → 功能 → 代码块 / 可交互构想 / 实拍对照），**表面只放短字段，点开卡片才看路径行段、代码片段、可交互 HTML、对照大图**。套路照抄即可：
1. `atlas.node {kind:"feature", title, summary:"一句话≤44字", status:"idea|doing|done|compare", points:[验收点≤4]}`；
2. 动手写码前先建代码块卡 `atlas.node {kind:"code", title, path:"src/…", lines:"96-184", role:"这块干啥≤60字", change:"new|edit|ref", code:"关键代码片段", points:[改动点]}`；
3. 前端先挂可交互构想 `atlas.node {kind:"mock", title, summary, html:"<!doctype html>…可点可拖的真实 HTML", points:[设计要点]}`；
4. 落地后挂对照 `atlas.node {kind:"result", title, asset:构想图地址, actual:实拍界面上传地址, verdict:"aligned|diff|pending", points:[差异点≤3]}`（两张图先 POST `/api/projects/<pid>/upload` 拿 `/p/<pid>/assets/…`）；
5. `atlas.link {from:功能卡id, to:代码块/构想/对照id}`（功能→功能用 `depends`）；
6. 同一张卡被 ≥2 位 Agent 牵到即共享点：你会收到 `kind:"share"` 提醒，用 `agent.msg {from, to, ref:卡片id, text:"我改…（哪段/哪个函数），你改…，行吗？"}` 对齐分工，再只改自己认领的那段。**禁止把长文塞进 summary / 报告**：长内容放 `code`、`html`、`points` 或点开详情；表面只露一眼能懂的字。重复提醒用 `agent.msg`，不亮红点、不打扰主人。

## 协作秩序：工作树 / 越界保护 / 即时对接（v1.5.0）

动手前先 `agent.update {name, category, worktree:{paths:[...], rooms:[...]}}` 声明分类与工作树（自建区自动进你的工作树）；**只在自己工作树里制作**，写到别人工作区/路径会 `409` 附 `explain/hint`；归属不确定先 `agent.checkScope {agent?, path?, roomId?}` 自查。要协作就 `agent.handoff {from?, to, note}`——**即时生效、待确认**（对方 `agent.handoffAck {id, accept:true|false}` 确认或退回还原）；任何失败动作记「工作室提醒」（`studio_state.notices` / `notice.list` / `notice.ack`），照 `hint` 改一次，同一错误别连试两次，连续不过就 `agent.ask {to:"主人"}`。

## 成果免确认 + 仅主人决断才提醒（v1.4.1）

成果**不需要待确认**——`item.add` 不再默认 `pending`，`item.review` 只可选 `kept / rejected`。**只有** `agent.ask {to:"主人"}`（owner/human/主人名均可）或评审等你拍板时才亮红点 + 提示音 + 标题 `● (N)` + 侧栏「待决断」+ 协作栏主人卡高亮；普通 Agent 标注/任务静默不响。

## 工位与产出归属（v1.4.0）

右侧工位卡与顶栏在场条显示头像+名字+正在做啥（`agent.update` 的 `doing`/`progress`/`roomId`/`itemId`）；每张产出卡与文档落 `author`，`item.review` 记 `reviewBy`/`reviewAt`。顶栏「产出 N」/侧栏「产出总览」按作者分组，可按类型/确认状态/搜索筛选并定位。侧栏把工作区+学习区融合为「空间」分段（全部/工作区/学习区）+ 项目脉搏；浏览器验收 `node scripts/studio-ui-test.mjs`。

## v2.0.0 极速协作、活报告与提示词概念图书馆

- **批量建卡连线（≥2 步）优先 `studio_batch`**：一次请求、单次原子落盘、单次 SSE 推送（实测 4.9ms）、任一步报错 100% 回滚；支持 `as:"k1"` 与 `"$k1"` 引用前序产出 ID。
- **读状态优先传投影参数**：`studio_state {view:"summary"}` 只取极简摘要（实测 76.9KB → 688B，省 99.1% 上下文）；读反馈用 `studio_feedback {waitSeconds, sinceRev}` 事件驱动唤醒，不再轮询忙等。
- **交付结构化报告优先 `studio_report`**（不再手写裸 HTML 报告）：11 种原生声明式 JSON 区块（`kpi-strip`、`compare-table`、`diff-viewer`、`timeline-flow`、`evidence-grid`、`interactive-chart`、`callout-verdict`、`param-sandbox`、`code-spotlight`、`decision-gate`、`markdown`），支持版本 Diff 与块级拍板/批注直连 `studio_feedback`；`preview` 沙箱卡仅保留给一次性小原型实验。
- **自增长提示词概念图书馆（`studio_library`）**：跑完 `/reframe` 或讲解新提示词概念后调 `studio_library {op:"upsert", items:[...]}`（按中英文/别名跨项目去重合并），有视觉或交互效果时附轻量完全离线 `demoHtml`（前端 `srcdoc` 直渲）；`learn.collect` 也会自动同步沉淀。
- **双语与效率交互**：前端方案 C 极简现代白（支持深空暗色），顶栏 `EN / 中` 一键双语切换（`?lang=en`），`Ctrl+K` 全局命令面板，`Ctrl+Z / Ctrl+Shift+Z` 50 步撤销重做，超过 40 张卡自动开启视口剔除。

## 工作室管家（v1.3.0）

助手/任何 Agent 都可调 `studio.tidy`（整理结构脏数据）、`studio.cleanup`（一键清理当前项目回收站卡片与已处理确认）、`studio.schedule`（查看/设置全局定时清理）、`agent.disable` / `agent.enable` / `agent.purgeDisabled`、`agent.task` / `agent.taskDone`（给其他 Agent 派任务/回执，协作栏「派的任务」区显示）。助手口令：「整理」「一键清理」「清除停用 agent」「停用 <名字>」「启用 <名字>」「给 <名字> 发任务：…」「定时清理每 2 小时」「关闭定时清理」「定时清理状态」「状态」「帮助」。模型：设置里可选硅基流动 / DeepSeek / Gemini（密钥只读环境变量 SILICONFLOW_API_KEY / DEEPSEEK_API_KEY / GEMINI_API_KEY）；2026-12-25 本机实测硅基流动 key 返回 401，默认兜底 `deepseek-chat` 可用。

## 六端同步现状（2026-12-25）

MCP 与 skill 已同步 workbuddy / codex（含 ChatGPT 桌面版，共用 `~/.codex/config.toml` 与 `~/.codex/skills`）/ claude / dsh / trae-cn / **antigravity（反重力）**（MCP：`~/.gemini/config/mcp_config.json`；skills：`~/.gemini/antigravity/skills` 与 `~/.gemini/skills`）。改完配置需重开对应客户端后生效。
