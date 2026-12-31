---
name: agent-studio
description: 使用「agent工作室」(http://127.0.0.1:8780/) 作为人机共用可视化工作台与学习区。当需要：展示多套可交互方案供对比选型、用拓扑连线+分区展示架构或进度、发布原生声明式活报告、按 100 项交接蓝图（游戏/小说/工程/协作）验收交接、沉淀带互动小效果的提示词概念图书馆、或让多 Agent 接手同一项目时触发。涵盖：自启动 8780 服务、MCP 17 工具操作协议（v2.1.0，含真原子 studio_batch / studio_report catalog|preset / studio_library，全中文描述）、SSE 实时推送、画布排版五步流、勾选流程台（无百分比）、红心批注结论与侧边栏打开。本 skill 采用三层渐进式披露（主文件仅高频路由，低频配方按需读 references/，由 skills-mcp-guard 守卫）。
---

# agent工作室 · Agent 使用与侧边栏协同协议

> 三层渐进式披露：本文件只放高频决策路由；低频细节按需读 `references/`——
> `references/design-flow.md`（设计/动效双钻石与原型配方）· `references/tools-v21.md`（17 工具参数全表与交接协议）· `references/collab-history.md`（协作细则与版本演进）· `references/backend-domains.md`（后端 6 域正本表）。

## 0. 默认展示协议（优先级最高，冲突时压过下文）

**「看项目」= 只给斯瑞两样：无边白板的图片 + 标注清单。做完就停，等斯瑞批注或确认。**

1. **一条命令出图 + 标注**（约 3 秒，禁止手拼一串 MCP 调用或另写上传/截图脚本）：
   ```powershell
   cd "C:\Users\Administrator\Desktop\agent program\agent-studio"
   node agent.mjs board <项目id或名称片段> [--room=id|名称] [--zone=分区名片段] [--maxlen=160]
   ```
   依次：`POST /api/open` 切屏 → `view.fit`（或 `view.focusZone`）→ 本机 Edge 无头截图到 `studio-data/boards/<pid>-<room>.png` → 打印「白板标注清单」Markdown。局部放大加 `--zone=候选`；只要清单加 `--no-shot`。换画布底色：`node agent.mjs bg <项目> --file=<本地图|GIF> [--fit=cover|contain|tile] [--dim=0.15]`（`--url=<外链>`；`--clear` 恢复纸色点阵）。
2. **发之前体检**：`node scripts/lint-board.mjs <项目>`（或 `npm run lint:board -- <项目>`）。有失败先修再发：空房间 / 无图 / 卡片不在分区 / 图片资产缺失 / 分区重叠 / 流程台状态非法。
3. **替斯瑞打开侧边栏**：用 CUA 在 DSH 窗口点开右栏「无边面板」tab 并确认显示当前项目（画板已由 `board` 切好屏）。面板默认收起：入口是 GUI 左缘悬停的「无边面板」按钮或右栏 tab 条，不要乱点别的。CUA 不可用时退一步：`studio_open`（`launchBrowser:false`）+ 一句「已切到 xxx，点右栏无边面板查看」。
4. **回复只发**：白板截图（`![白板](<绝对路径>)`）+ `board` 打印的标注清单（原样贴，长句截到 ≤40 行）。**不写长解释、不附 URL 列表、不跑测试、不读代码、不铺文档台/流程台/学习区**。
5. **批注**：读 `node agent.mjs feedback <项目> --json`（或 `studio_feedback`）→ 每条用 `mark.reply` 回一句处理结论（触发红心 ♥）→ 等斯瑞点「✓ 标记已处理」。只有斯瑞说「开工/继续/按批注做」才动手。
6. 第 1–6 节的模板、五步排版只在**建新板 / 斯瑞点名要看**时用；展示已有项目一律走本节。

**触发词统一**：「呈现给我」「白板」「工作室」（含「看项目」「展示一下」「放到白板上」）= 同一个动作。CLI `agent.mjs board` 与 MCP `studio_board` 同一实现、同一结果：白板截图 + 标注清单，发完就停等批注；没有第二套呈现方式。本文件即协议正本，经同步分发到各端；长期记忆 `L0-core.md` 只留一条路由指向本节。

**设计 / 动效 / 审美类任务**（原话含「设计/好看/高级/质感/动效/效果/转化/落地页/视觉语言/风格」）：不直接丢成品，走双钻石共创 + 空上下文评审子 Agent 循环到 ≥9 分，完整配方见 `references/design-flow.md`。

## 1. 服务自启动检查（每次调用前必做）

1. 先查 `http://127.0.0.1:8780/api/health`（或 `studio_projects`）：`ok:true` 直接操作；失败则在 `C:\Users\Administrator\Desktop\agent program\agent-studio` 后台起 `node server.mjs`。
2. MCP 入口优先级：① 原生挂载的 `mcp__agent-studio__*`；② `node mcp.mjs` 的 stdio JSON-RPC 或 HTTP `POST /api/projects/<pid>/agent`（同一套协议）。

## 2. MCP 17 工具速查（v2.1.0 · 唯一正本 `lib/manifest.mjs`）

- **查**：`studio_projects` / `studio_templates` / `studio_capabilities` / `studio_ui`（读机器可读屏幕清单，**不要靠截图猜界面**）/ `studio_state`（先传 `view="summary"` 省 99% 上下文）/ `studio_brief`（`entryOnly:true` 读须知）/ `studio_export`（SPEC-OUT）
- **写**：`studio_create_project` / `studio_invoke`（单条）/ `studio_batch`（★ 1–60 步真原子批事务，出错 100% 回滚，`as:"k1"` + `"$k1"` 引用）/ `studio_upload`（≤12MB，拿 `/p/<pid>/assets/…` 挂 `shots`）
- **协作与产出**：`studio_report`（★ 声明式活报告 + 100 项交接蓝图 `catalog|preset`）/ `studio_library`（★ 自增长提示词概念图书馆）/ `studio_team`（双工位）/ `studio_feedback`（★ `waitSeconds` 事件唤醒，无忙等轮询）/ `studio_open` / `studio_board`（★ 出图 + 标注清单）
- 完整参数表与里程碑交接协议见 `references/tools-v21.md`。

## 3. 画布标准五步流（禁止无边乱放坐标）

1. **先建卡**（不手算 `x,y`）：`note` 说明 / `preview` 传 `html` 或 `url`（CSP 沙箱 `allow-scripts`）/ `svg` 导图 / `image` 资产。
2. **再连线**（`edge.add`）：`from`、`to`、`kind`（`arrow/derived/about`）+ 简短中文 `label`。
3. **整体排版**（`canvas.arrange`）：有连线 `{mode:"flow", direction:"LR"}`；无连线 `{mode:"sections"}`。
4. **语义分区**（`zone.add`）：`{name, itemIds}` 自动包裹一组卡片。
5. **居中展示**（`view.fit`）：一次居中入画。

## 4. 流程台、学习区与批注礼仪

- **流程台只打勾，不算百分比**：`flow.check {stageId, done:true}` 或 `{status:"running|done|pending", note}`。
- **学习区独立归属**：`room.create` 传 `section:"learn"`；`desk` 贴标准 Markdown/表格/代码/LaTeX/内嵌 `svg`，`canvas` 贴 `kind:"svg"` 或交互 HTML。
- **批注不内部聊天，写结论触发红心 ♥**：读 `studio_feedback` → 用 `mark.reply` 写简明处理结论（粉色批注卡与侧栏显示 `♥ 有新结论`，等斯瑞点 `✓ 标记已处理`）；v1.2.0 起 Agent 也可 `mark.resolve` 关单（全权限，按 `actor=agent` 记账）。
- **文档锁定敬畏**：人锁定（`doc.setStatus:"locked"`）后写入返回 `423`，不可绕过。

## 5. 侧边栏打开给斯瑞看

先 `studio_open`（`project, roomId, launchBrowser:false`）切屏 → 内置 `browser` 子代理打开 `http://127.0.0.1:8780/#p=<pid>&r=<room-id>`，适应全板停留。

## 6. 带图展示铁律（聊天里展示功能时必走）

**任何功能展示必须带图**：至少一张真实渲染图，来源三选一——画布排好版截图（browser 子代理截 8780 页面，用 `read_image` 读入贴回复）/ `item.add` 的 `svg` 或 `html` 卡渲染导出 / `studio_export` 产物里的图片资产引用。纯文字不算展示；「带图」指图片本体出现在对话流或右栏面板。展示前先 `studio_open`（`launchBrowser:false`）切到位。用户只要图不要现场时，静态图（SVG→PNG）+ `present` 文件即可。

## 7. 项目共建协议（斯瑞拍板 · 所有 Agent 必守 · 与第 0 节同级）

病根：各 Agent 各建各的项目，小说项目建了一大堆「Storyloom · v3.xx」。六条铁律：
1. **一个主题只建一个项目，项目名固定**：小说固定项目 =「Storyloom · 小说项目」（id `storyloom-wnnz`），不按轮/版本新建、不改项目名。
2. **要空间就开画板，不是开项目**：新方案/评审/原型/汇报/归档一律在固定项目里 `room.create` 建画板/文档台/流程台，数量不设上限。
3. **旧的一串一起清**：同主题历史项目合力删（`DELETE /api/projects/<id>` 进 `studio-data/trash/` 可恢复），删前把要点沉淀进「旧项目归档」文档台。
4. **没归档的聊天归到一个项目**：聊天结论/决定/方案立刻贴进固定项目对应工作区（无分区就新建卡或起标题的空白画板）。**聊天不算归档，工作室里的卡才算**。
5. **成果/交接/退出/请确认**（右侧协作 Agent 栏）：`agent.report` 成果报告、`agent.handoff` 交接、`agent.leave` 退出、`agent.ask`（to 某 Agent 或 `*`，**需主人拍板用 `to:"主人"`→红点+提示音**）/ `agent.confirm`（可 `reject:true`）；截图有就附（`studio_upload` 或 `node agent.mjs shot` 拿地址），没有不强求；已处理「请你确认」自动只留最近 24 条。
6. **不阻碍别人**：协作前先 `studio_ui`/`studio_state` 看在场工位与既有卡，各做一块，先报到（`agent.update add:true`）再动手，不动别人已交付分区。

## 8. 权限与主动沟通（v1.2.0 · 与第 0 节同级）

**Agent 全权限，可代替人类操作；事件仍按 `actor=agent` 记账，全程可追溯。**

- 任何动作都开放：`mark.resolve/reopen`、`doc.setStatus`、`room.delete`、`review.*`、`flow.*`、`item.delete`（软删进回收站可 `item.restore`，不再强制 `force:true`）；可删自己/任意工位（`agent.leave`）；可新增工位（`agent.update {add:true, name, role}`）；`agent.confirm` 回应任何确认。
- 主动沟通四件：`agent.report` / `agent.handoff` / `agent.ask` + `agent.confirm` / `agent.leave`。启动服务：8780 主服务 `node server.mjs`；8793 侧栏 `node sidebar.mjs`（`STUDIO_SIDEBAR=1`，`desktop-data`）。
- **单 Agent 照样独立可做**：全权限 = 一个 Agent 也能独立跑完「看现场 → 动手 → 验证 → 交付」，不强制拉别的 Agent 会签、不等人批准；协作/留痕动作是可选不是前置闸门。唯一硬限制：文档 `locked` 后写入 `423`。
- **做完向主人汇报**：先直接回复斯瑞（结论先行：做了什么 / 改了哪些文件 / 真跑验证 / 未解决项），同时写 `agent.report`；截图有就放没有不强求；口头「已完成」不算汇报。
- 协作秩序、架构图谱、工位产出、管家助手、六端同步等细则见 `references/collab-history.md`。

## 9. 默认维护记忆（2026-12-31 斯瑞定）

所有 Agent 默认持续维护 `agent-studio` 本体；接手改造前先读 `AGENTS.md`、`docs/project-guides/agent-fw0n.md` 与 `references/backend-domains.md`（6 大职责域唯一正本表），按「职责域 → 唯一正本 → 入口 → 落盘 → 回归测试」定位，不盲扫全文件。四步闭环：查导图再动手 → 改动同步索引（含 `lib/manifest.mjs`）→ 门禁复查（`npm run check`，界面加 `npm run test:studio-ui`）→ 白板沉淀。
