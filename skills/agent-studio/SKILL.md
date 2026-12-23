---
name: agent-studio
description: 使用「agent工作室」(http://127.0.0.1:8780/) 作为人机共用可视化工作台与学习区。当需要：展示多套可交互方案供对比选型、用拓扑连线+分区展示架构或进度、在学习区贴带公式/SVG 导图的讲义、或让多 Agent 接手同一项目时触发。涵盖：自启动 8780 服务、MCP 11 工具操作协议、画布排版五步流、勾选流程台（无百分比）、红心批注结论与侧边栏打开。
---

# agent工作室 · Agent 使用与侧边栏协同协议

## 0. 默认展示协议（2026-12-20 用户复盘定 · 优先级最高，冲突时压过下文）

**「看项目」= 只给用户两样：无边白板的图片 + 标注清单。做完就停，等用户批注或确认。**

1. **一条命令出图 + 标注**（约 3 秒，禁止再手拼一串 MCP 调用或另写上传/截图脚本）：
   ```powershell
   cd "<agent-studio>"
   node agent.mjs board <项目id或名称片段> [--room=id|名称] [--zone=分区名片段] [--maxlen=160]
   ```
   它依次：`POST /api/open` 把画面切到该项目房间 → `view.fit`（或 `view.focusZone` 飞到某个分区）→ 本机 Edge 无头截图到 `studio-data/boards/<pid>-<room>.png` → 打印「白板标注清单」Markdown（分区 → 卡片标题/摘要 + 未处理批注）。局部放大加 `--zone=候选`；只要清单加 `--no-shot`。
   画布底色想换成图片或动图（GIF 自动播放）：`node agent.mjs bg <项目> --file=<本地png|jpg|gif|webp> [--fit=cover|contain|tile] [--dim=0.15]`（或 `--url=<https 外链>`；`--clear` 恢复纸色点阵）。
2. **发之前体检**：`node scripts/lint-board.mjs <项目>`（或 `npm run lint:board -- <项目>`）。有失败先修再发：空房间 / 无图 / 卡片不在分区 / 图片资产缺失 / 分区重叠 / 流程台状态非法。
3. **替用户打开侧边栏**：用 CUA（computer-use）在 DSH 窗口里点开右栏「无边面板」tab 并确认它显示的是当前项目（画板已由 `board` 切好屏）。面板默认收起：入口是 GUI 左缘悬停浮现的「无边面板」按钮，或右栏 tab 条。不要乱点别的。CUA 不可用时退一步：`studio_open`（`launchBrowser:false`）+ 一句「已切到 xxx，点右栏无边面板查看」。
4. **回复只发**：白板截图（`![白板](<绝对路径>)`）+ `board` 打印的标注清单（原样贴；长句截到 ≤40 行）。**不写长解释、不附 URL 列表、不跑测试、不读代码、不铺文档台/流程台/学习区**。
5. **批注**：读 `node agent.mjs feedback <项目> --json`（或 `studio_feedback`）→ 每条用 `mark.reply` 回一句处理结论（触发红心 ♥）→ 等用户点「✓ 标记已处理」。只有用户说「开工/继续/按批注做」才动手。
6. 下面第 1–6 节的模板、五步排版、文档台、流程台、学习区只在**建新板 / 用户点名要看**时用；展示已有项目一律走本节。

## 1. 服务自启动检查（每次调用前必做）

1. 先检查 `http://127.0.0.1:8780/api/health`（或直接调用 `studio_projects`）：
   - 返回 `ok: true` → 服务已在线，直接操作；
   - 连接失败 → 在 `<agent-studio>` 目录用后台守护进程启动：
     ```powershell
     node server.mjs
     ```
2. MCP 入口优先级：① DSH 原生挂载的 `mcp__agent-studio__*` 工具（cordis.patch.yml 已配置，直接调用）；② 未挂载时走 `node mcp.mjs` 的 stdio JSON-RPC 或 HTTP `POST /api/projects/<pid>/agent`（同一套协议）。

## 2. MCP 12 工具速查

| 工具 | 作用 |
|---|---|
| `studio_projects` / `studio_templates` / `studio_capabilities` | 查项目列表、6 套模板（`canvas/review/desk/flow/studio/study`）、全部动作参数 |
| `studio_create_project` | 新建项目（默认 `demo: false` 不触发假状态机） |
| `studio_ui` | 读机器可读屏幕清单（工作区/学习区分区、卡片、连线、批注红心状态、可用动作），**不要靠截图猜界面** |
| `studio_invoke` | 以 Agent 身份执行动作（见第 3 节） |
| `studio_feedback` | **核心**：一次拿到人保留/否决了哪张、未处理批注线程及可执行中文行动清单 |
| `studio_brief` | 生成给其他 Agent 快速接手的 Markdown 速览（含工作区产出 + 学习区讲义导图） |
| `studio_open` | 推送导航信号切项目/聚焦卡片（`openView: true` 推全屏独立视图；不乱弹外部浏览器时传 `launchBrowser: false`） |
| `studio_state` / `studio_export` | 读完整状态 / 导出 `SPEC-OUT` Markdown |
| `studio_board` | ★ 同 `agent.mjs board` 一条龙：切屏 + 适应全板 + 白板截图 + 标注清单（参数 `project, room?, zone?, maxlen?, noShot?`） |

## 3. 画布标准五步流（禁止无边乱放坐标）

1. **先建卡**（`item.add` 不必手算 `x, y`）：
   - `kind: "note"`：说明/推理卡
   - `kind: "preview"`：传 `html`（走 CSP 沙箱 `sandbox="allow-scripts"`）或本地 `url`（可交互风格/教学演示）
   - `kind: "svg"`：传 `svg` 源码（高清思维导图/架构图）
   - `kind: "image"`：图片资产
2. **再连线**（`edge.add`）：指定 `from`、`to`、`kind`（`arrow`/`derived`/`about`）及简短中文 `label`。
3. **整体排版**（`canvas.arrange`）：
   - 有连线传 `{ mode: "flow", direction: "LR" }`（按有向拓扑分层，自动算批注高度）；
   - 无连线传 `{ mode: "sections" }`（按原型/导图/便签自动分板块）。
4. **语义分区**（`zone.add`）：传 `{ name, itemIds }` 自动包裹一组卡片，不自己猜矩形坐标。
5. **居中展示**（`view.fit`）：让所有卡片与分区一次居中入画。

## 4. 流程台、学习区与批注礼仪

- **流程台只打勾，不算百分比**：用 `flow.check { stageId, done: true }` 或 `{ status: "running" | "done" | "pending", note }` 汇报，不用估算百分比。
- **学习区独立归属**：`room.create` 传 `section: "learn"`；在 `desk` 贴讲义直接写标准 Markdown、表格、代码块、LaTeX 公式与内嵌 `svg`；在 `canvas` 贴 `kind: "svg"` 导图或交互 HTML。
- **批注不内部聊天，写结论触发红心 ♥**：
  - 读批注用 `studio_feedback`；
  - 处理完后用 `mark.reply` 写一条简明处理结论，前端会自动在粉色批注卡与侧边栏显示脉冲红心 `♥ 有新结论`，等用户点击 `✓ 标记已处理` 关单（`mark.resolve` 为仅人动作，Agent 调返回 `403`）。
- **文档锁定敬畏**：人锁定文档（`doc.setStatus: "locked"`）后写入返回 `423`，不可绕过。

## 5. 侧边栏打开给用户看

1. 先调 `studio_open`（`project`, `roomId`, `launchBrowser: false`）把屏幕切到目标工作区。
2. 再调用内置 `browser` 子代理打开 `http://127.0.0.1:8780/#p=<project-id>&r=<room-id>`，适应全板后停留在界面上让用户在侧边栏直接看图、试用交互原型与写批注。

## 6. 带图展示铁律（聊天里展示功能时必走）

> 本 skill 是功能展示的唯一入口：MCP 工具协议已全部包含在上文，不需要再翻别的文档。

- **任何功能展示必须带图**：回复里至少附一张真实渲染图，来源三选一——
  1. studio 画布排好版后截图（browser 子代理截 8780 页面），用 `read_image` 读入后贴在回复；
  2. `item.add` 生成 `kind:"svg"` 或 `html` 卡片的渲染结果导出为图片；
  3. `studio_export` 产物（Markdown / SPEC-OUT）里有图片资产的直接引用。
- 纯文字描述不算展示；「带图」指图片本体出现在用户的对话流或右栏面板里。
- 展示前先 `studio_open`（`launchBrowser: false`）把他的画面切到位，再发文字+图。
- 用户只想要图不要现场时，生成静态图（SVG→PNG）+ `present` 文件即可，不必强开浏览器。

## 集中评审（优先于旧的逐条批注流程）

先用 studio_feedback 读取 reviews。不要单独执行带 reviewId 的 openMarks。无新提交可用 waitSeconds 20 短等一次，超时后停下，不能宣称已唤醒会话。
只处理用户指定项目与轮次。调用 studio_invoke，动作 review.claim，参数 id 和本会话唯一 session。若已被领取，不要重复执行。领取返回 discussing 时只回复理解，用 review.propose 传 id、session、text，停下等人批准。approved 后用原 session 再 claim。只有返回 executing 才执行本轮，逐条核对后用 review.deliver 传 id、session、text。交付后由用户关单。
写白板前先查现有项目和房间。同一任务修改 HTML 用 item.update 复用原卡，保留历史。进度更新同一张便签，禁止每步新增汇报卡。

## 桌面评审协议

连接桌面版前设置 STUDIO_URL=http://127.0.0.1:8793。先用 studio_projects 核对精确项目 ID，studio_feedback 取 reviews。不要把队列状态称为运行中。
- 用 studio_invoke 传 project、action、args。当前会话自行保存唯一 session，禁止复制其他会话的标识。review.claim 传 id、session。discussing 只发 review.propose，带 id、session、text 后等待。
- 本人批准后原会话再次 review.claim，确认 executing。原型更新用 review.deliver 的 id、session、text、preview:{itemId,html}，仅限本轮批注的本地 HTML 原卡。不要预先 item.update。冲突先复查版本。无 preview 为文字回执。
- 检查反馈中的 artifact 与实际页面，等待本人 review.accept。不要替用户批准或验收。配置详见 DESKTOP.md。
- 桌面 CLI 与 MCP 共享原卡版本校验。CLI 更新需同线程、同一张本地原型且只返回一个完整 HTML 代码块。多卡拆分讨论。冲突先查新版本和实际文件，禁止盲目重试。队列无自动唤醒保证，获批后由原会话再次领取。
