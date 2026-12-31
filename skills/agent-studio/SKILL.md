---
name: agent-studio
description: 使用「agent工作室」(http://127.0.0.1:8780/) 作为人机共用可视化工作台与学习区。当需要：展示多套可交互方案供对比选型、用拓扑连线+分区展示架构或进度、发布原生声明式活报告、按 100 项交接蓝图（游戏/小说/工程/协作）验收交接、沉淀带互动小效果的提示词概念图书馆、或让多 Agent 接手同一项目时触发。涵盖：自启动 8780 服务、MCP 17 工具操作协议（v2.1.0，含真原子 studio_batch / studio_report catalog|preset / studio_library）、SSE 实时推送、画布排版五步流、勾选流程台（无百分比）、红心批注结论与侧边栏打开。
---

# agent工作室 · Agent 使用与侧边栏协同协议

## 0. 默认展示协议（2026-12-20 斯瑞复盘定 · 优先级最高，冲突时压过下文）

**「看项目」= 只给斯瑞两样：无边白板的图片 + 标注清单。做完就停，等斯瑞批注或确认。**

1. **一条命令出图 + 标注**（约 3 秒，禁止再手拼一串 MCP 调用或另写上传/截图脚本）：
   ```powershell
   cd "C:\Users\Administrator\Desktop\agent program\agent-studio"
   node agent.mjs board <项目id或名称片段> [--room=id|名称] [--zone=分区名片段] [--maxlen=160]
   ```
   它依次：`POST /api/open` 把画面切到该项目房间 → `view.fit`（或 `view.focusZone` 飞到某个分区）→ 本机 Edge 无头截图到 `studio-data/boards/<pid>-<room>.png` → 打印「白板标注清单」Markdown（分区 → 卡片标题/摘要 + 未处理批注）。局部放大加 `--zone=候选`；只要清单加 `--no-shot`。
   画布底色想换成图片或动图（GIF 自动播放）：`node agent.mjs bg <项目> --file=<本地png|jpg|gif|webp> [--fit=cover|contain|tile] [--dim=0.15]`（或 `--url=<https 外链>`；`--clear` 恢复纸色点阵）。
2. **发之前体检**：`node scripts/lint-board.mjs <项目>`（或 `npm run lint:board -- <项目>`）。有失败先修再发：空房间 / 无图 / 卡片不在分区 / 图片资产缺失 / 分区重叠 / 流程台状态非法。
3. **替斯瑞打开侧边栏**：用 CUA（computer-use）在 DSH 窗口里点开右栏「无边面板」tab 并确认它显示的是当前项目（画板已由 `board` 切好屏）。面板默认收起：入口是 GUI 左缘悬停浮现的「无边面板」按钮，或右栏 tab 条。不要乱点别的。CUA 不可用时退一步：`studio_open`（`launchBrowser:false`）+ 一句「已切到 xxx，点右栏无边面板查看」。
4. **回复只发**：白板截图（`![白板](<绝对路径>)`）+ `board` 打印的标注清单（原样贴；长句截到 ≤40 行）。**不写长解释、不附 URL 列表、不跑测试、不读代码、不铺文档台/流程台/学习区**。
5. **批注**：读 `node agent.mjs feedback <项目> --json`（或 `studio_feedback`）→ 每条用 `mark.reply` 回一句处理结论（触发红心 ♥）→ 等斯瑞点「✓ 标记已处理」。只有斯瑞说「开工/继续/按批注做」才动手。
6. 下面第 1–6 节的模板、五步排版、文档台、流程台、学习区只在**建新板 / 斯瑞点名要看**时用；展示已有项目一律走本节。

### 0.1 触发词统一：呈现给我 / 白板 / 工作室（2026-12-23 立）

斯瑞说「呈现给我」「白板」「工作室」（含「看项目」「展示一下」「放到白板上」）时，**三者是同一个动作**，不再各说各话：

- **CLI**：`node agent.mjs board <项目> [--room=…] [--zone=…]` —— 切屏 + 白板截图 + 标注清单（唯一定义）。
- **MCP**：`studio_board`（参数 `project, room?, zone?, maxlen?, noShot?`）—— 与 CLI 同一实现、同一结果。
- **Skill**：本文件即协议正本，经 `agent-sync.ps1` 分发到 workbuddy / codex / claude / dsh；长期记忆 `L0-core.md` 只留一条路由指向本节。
- **结果只有一种**：白板截图 + 标注清单，发完就停等斯瑞批注；没有第二套呈现方式。

### 0.2 设计类任务的双钻石流程（审美 / 动效 / 转化）

当原话是「设计 / 好看 / 高级 / 质感 / 动效 / 效果 / 转化 / 落地页 / 视觉语言 / 风格」这类任务时，**「呈现给我」不是直接丢一版成品**，而是把白板当共创工作台走完双钻石：

**第 1 钻 · 发散（风格意向，不写页面）**
- 在画布起「意向」分区，放 5–7 张 note 卡，每张一个风格方向（一句话概括 + 3–5 个关键词或参考）。只求广、宏观，不追求深度；可配一张总览 SVG。

**第 1 钻 · 聚焦（人判断）**
- 把意向卡摆出来让斯瑞选：红心保留、批注否决，排除「俗气」方向（如卡通、写实感），保留有张力的。**这一步 AI 不替他选**，选定前不进入下一钻。

**第 2 钻 · 发散（具体方案）**
- 只在选定方向上出 **4 个真正不同的方案**：字体不同、配色不同、布局不同（不是同一模板换色）。每个做 `kind:"preview"` 可交互卡，摆在同一分区并排对比。

**第 2 钻 · 聚焦（打磨成产品）**
- 斯瑞选一版 → 补功能、打磨 UX 细节（设计稿 ≠ 产品）→ 另起**空上下文的评审子 Agent**，只给它当前截图，按「顶尖设计工作室会如何呈现这种风格？最大差距是什么？0–10 分」评审，意见必须具体、清晰、可改 → 主 Agent 针对改 → 重新截图复评，循环到 ≥9 分 → 最后才落实现、测试与验收。

**五个技巧（按优先级，嵌进流程用，不另成规矩）**
1. 风格指令要具体、大胆：「像素游戏感，每个板块像游戏一样同时是完整落地页」「等轴微距 3D 城市，各功能用不同建筑展示」「非常规布局、不和谐配色与字体、副空间不对称，打破规则但页面依然好看」；「大胆排版、不要局限于常规设计风格」最通用。
2. 评审子 Agent 必须空上下文（主 Agent 有历史包袱，自评不客观）；可让便宜快的模型改代码、设计能力强的模型评审。
3. 主动用图片、3D、着色器丰富视觉：水晶、流光、笔触划线、日冕光效；可生成透明底或绿底衔接图放在容器接缝处。
4. 复杂动画可生成单色背景循环视频（如绿幕）→ 写程序用色键抠掉背景得透明底素材 → 随鼠标位置切帧或随页面滚动推进动画阶段，做「一镜到底」。
5. 删无价值文字：图形能看懂就不写；难懂图标反而补 label 或 tooltip；网站文案最好斯瑞亲手写。

**边界**：双钻石只在设计 / 审美 / 动效类任务启动；普通「看项目 / 看进度」仍只要第 0 节的白板图 + 标注清单，不硬塞设计流程；等待斯瑞选方向或选方案时停住，不抢跑。

### 0.3 动效 / 效果类任务：先聊后做 + 粗原型（2026-12-23 斯瑞立）

- **先核对再动手**：除非斯瑞的话已经细到具体实现（明确哪个效果、怎么做），否则一律先聊整体感觉——给出 3–5 个创造性方向建议（名字 + 机制 + 感觉），等斯瑞选定或补充后再执行；不替他拍板，不跳过聊直接开做。
- **动效 / 效果要「几个典型」**：选定方向后，一次做 3–4 个各自独立成体的粗原型放上白板——每个只保留核心效果的最小场景（如一小条底栏 + 3 个按钮、hover 就能跑），看得见、试得了。
- **原型不求圆满**：大概的感觉即可；不写完整页面、不堆文案、不调像素级细节、不补全功能，省时间优先。方向之间不一定互斥，可以融合（例如磁吸 + 液态拖尾），但**融合版与单效果版分别单独做出来**，每个原型单独可感、可对比。
- **做完继续聊**：把粗原型呈现到白板（第 0 节同协议：截图 + 标注清单）后停住，等斯瑞看完说保留哪个、怎么融合、往哪个方向细化。

### 0.4 可交互原型卡的落地配方（2026-12-23 实测，已验证 5/5 hover 生效）

**原理**：`item.add` 传 `kind:"preview"` + `html`（单个自包含 HTML：内联 `<style>` + `<script>`，不引外部资源/CDN）→ 工作室把 HTML 存成项目资产 `studio-data/projects/<pid>/assets/pv_<itemId>.html`，画布用沙箱 iframe（`allow-scripts`）渲染。所以 hover / 点击 / 拖动 / 键盘都能真跑，不是静态截图。

**CLI 落地（一次一张）**：
```powershell
cd "C:\Users\Administrator\Desktop\agent program\agent-studio"
$t = "$env:TEMP\prj-<项目id>"   # 先把每个原型的完整 HTML 写到这里
node agent.mjs do <pid> item.add --roomId=<canvasRoomId> --kind=preview `
  --title="01 磁吸浮起" --caption="鼠标靠近按钮，被吸过去再弹回" `
  --w=460 --h=320 --x=60 --y=60 --htmlFile="$t\p1.html"
```
- 批量加卡时 PowerShell 里别写 `--title=$c[1]`（会被解析成整串），先 `$title=$c[1]` 再传；加错可用 `node agent.mjs do <pid> item.update --id=<itemId> "--title=..." "--caption=..." --x=N --y=N` 校正。
- 模板自带「从这里开始」便签会挡画面：`node agent.mjs do <pid> item.delete --id=<itemId> --force=true` 软删（进回收站可恢复）。
- 用 `zone.add`（`itemIds` 数组）把 5 张卡包成「悬浮效果 · 粗原型」分区，再 `node agent.mjs board <项目>` 出图 + 标注清单。

**卡内配方（460×320 一卡一机制）**：深色 `radial-gradient` 背景，底部居中玻璃胶囊 dock（半透明底 + inset 高光 + 大投影）+ 4 个 46px 圆角按钮（内联 SVG，`stroke:currentColor`）；左上小字编号/名字，右上 11px 操作提示；不做完整页面、不堆文案。

**四种经实测的机制（可直接抄）**：
1. **磁吸**：`pointermove` 算光标到每个按钮中心的距离 d，`k=Math.pow(1-d/R,1.6)`，写 `transform: translate(dx*k*.16 px, dy*k*.14-7k px) scale(1+.07k)` 和动态 `boxShadow`；`transition: transform .42s cubic-bezier(.2,1.5,.3,1)` 带回弹；`pointerleave` 复位。
2. **液态拖尾**：dock `position:relative`，里面放绝对定位渐变 `.blob`；按钮 `pointerenter` 时 `blob.style.transform = translateX(btn.offsetLeft-14)px`，同时加 `.stretch`（宽度 92px + 变形 border-radius），260ms 后移除；`transition: cubic-bezier(.58,-.3,.3,1.32)`。z-index 把按钮放在 blob 上、hover 时图标变深色。
3. **聚光灯景深**：按钮内 `pointermove` 更新 `--x/--y`（百分比），背景 `radial-gradient(circle 52px at var(--x) var(--y), rgba(255,255,255,.26), transparent 68%)`；`.dock:has(.btn:hover) .btn:not(:hover){opacity:.36; transform:scale(.92); filter:saturate(.4)}`；hover 按钮 `translateY(-8px) scale(1.1)` + 蓝色投影。
4. **翻盖露出**：`.slot{perspective:420px}`，`.cap{transform-origin:50% 100%}`；hover 时 `transform: translateY(-15px) rotateX(-32deg) rotateY(var(--ry))`，`--ry` 按光标横向位置算（±13deg）；底下的 `.lab` 小标签 opacity 0→1、上移到位。
5. **融合**：同一张卡里 blob 拖尾 + 磁吸同时跑（`pointerenter` 走拖尾，`pointermove` 走磁吸位移）。

**验证方式**：用 `playwright-core`（无头 msedge）打开 `http://127.0.0.1:8780/p/<pid>/raw/pv_<itemId>.html`，`page.mouse.move` 到第二个按钮中心，等 ~650ms，`page.evaluate` 取 `getComputedStyle(btn).transform`（应 ≠ none）、`document.querySelector('.blob').transform`（应非 0 位移）、其他按钮 opacity（应 0.36）、`.slot:hover .lab` opacity（应 1），并收集 `pageerror`（应为 0）。5 张全过才算数。

**心得**：让人“觉得活”的不是动画多，而是三件事——跟手（pointermove 实时算）、有惯性（回弹 cubic-bezier）、周围有反应（其他按钮退后/底下的 blob 被拖动）。

## 1. 服务自启动检查（每次调用前必做）

1. 先检查 `http://127.0.0.1:8780/api/health`（或直接调用 `studio_projects`）：
   - 返回 `ok: true` → 服务已在线，直接操作；
   - 连接失败 → 在 `C:\Users\Administrator\Desktop\agent program\agent-studio` 目录用后台守护进程启动：
     ```powershell
     node server.mjs
     ```
2. MCP 入口优先级：① DSH 原生挂载的 `mcp__agent-studio__*` 工具（cordis.patch.yml 已配置，直接调用）；② 未挂载时走 `node mcp.mjs` 的 stdio JSON-RPC 或 HTTP `POST /api/projects/<pid>/agent`（同一套协议）。

## 2. MCP 17 工具速查（v2.1.0 · 正本见 `lib/manifest.mjs`）

| 工具 | 作用 |
|---|---|
| `studio_projects` / `studio_templates` / `studio_capabilities` | 查项目列表、6 套模板（`canvas/review/desk/flow/studio/study`）、全部动作参数 |
| `studio_create_project` | 新建项目（默认 `demo: false` 不触发假状态机） |
| `studio_ui` | 读机器可读屏幕清单（工作区/学习区分区、卡片、连线、批注红心状态、可用动作），**不要靠截图猜界面** |
| `studio_upload` | 上传本地截图/图片（png/jpg/webp/svg，≤12MB；SVG 强制 `sandbox`+`nosniff`）拿 `/p/<pid>/assets/…` 地址，挂到 `agent.report/agent.ask` 的 `shots:[url]` |
| `studio_invoke` | 以 Agent 身份执行单条动作（≥2 步优先用 `studio_batch`）；超 1200 字返回值自动转为合法 JSON `{truncated:true, preview, keys}` |
| `studio_batch` | ★ **真原子批事务（1–60 步）**：一次往返、事件/资产/`ui.set` 统一延迟落盘、出错 100% 回滚不留幽灵事件或孤儿文件、未定义 `$ref` 400 fail-fast |
| `studio_report` | ★ **原生声明式活报告 + 100 项交接蓝图**（取代裸 HTML 报告）：`list/get/publish/patch/diff/decide/annotate/catalog/preset`；`catalog` 查 `game/novel/engineering/collab` 各 25 项交接报告项，`preset` 直接生成可发布的报告区块；内置 11 种交互区块（`markdown` 支持完整排版）与字段级 Diff，拍板与批注直连 `studio_feedback` |
| `studio_library` | ★ **自增长提示词概念图书馆**：`list/get/upsert/mark`，`upsert` 同时兼容数组 `items` 与单条词条对象，跨进程文件锁防并发丢失、别名冲突 409、附离线可玩 `demoHtml` 与一键插入画布 |
| `studio_team` | 双工位任务协作（`list/claim/submit/accept/reject`） |
| `studio_feedback` | **核心**：一次拿到人保留/否决、未处理批注线程、活报告拍板与批注；支持 `waitSeconds` 事件长连接唤醒（无忙等轮询） |
| `studio_brief` | 生成给其他 Agent 快速接手的 Markdown 速览（内部走 `?view=summary` 省上下文；新建空间前先传 `entryOnly: true` 读须知） |
| `studio_open` | 推送导航信号切项目/聚焦卡片（`openView: true` 推全屏独立视图；不乱弹外部浏览器时传 `launchBrowser: false`） |
| `studio_state` / `studio_export` | 读状态（推荐先传 `view="summary"` 省 99% 上下文，可选 `room/atlas/reports/full`） / 导出 `SPEC-OUT` Markdown（默认只读，加 `?save=1` 才落盘） |
| `studio_board` | ★ 同 `agent.mjs board` 一条龙：切屏 + 适应全板 + 白板截图 + 标注清单（参数 `project, room?, zone?, maxlen?, noShot?`） |

> **里程碑 / 跨 Agent 交接协议（v2.1.0）**：在完成游戏、小说或软件工程里程碑准备交接给下一位 Agent 前，先调用 `studio_report {op:"catalog", domain:"game|novel|engineering|collab"}` 核对 **100 项交接蓝图**中的必备证据（特别是 P0 项），再调 `studio_report {op:"preset", domain}` 或直接 `publish` 发布可逐行拍板的活报告，严禁把「未验证」写成「已通过」。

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
  - 处理完后用 `mark.reply` 写一条简明处理结论，前端会自动在粉色批注卡与侧边栏显示脉冲红心 `♥ 有新结论`，等斯瑞点击 `✓ 标记已处理` 关单；v1.2.0 起 Agent 也可直接 `mark.resolve` 关单（全权限，见第 8 节；事件按 `actor=agent` 记账）。
- **文档锁定敬畏**：人锁定文档（`doc.setStatus: "locked"`）后写入返回 `423`，不可绕过。

## 5. 侧边栏打开给斯瑞看

1. 先调 `studio_open`（`project`, `roomId`, `launchBrowser: false`）把屏幕切到目标工作区。
2. 再调用内置 `browser` 子代理打开 `http://127.0.0.1:8780/#p=<project-id>&r=<room-id>`，适应全板后停留在界面上让斯瑞在侧边栏直接看图、试用交互原型与写批注。

## 6. 带图展示铁律（聊天里展示功能时必走）

> 本 skill 是功能展示的唯一入口：MCP 工具协议已全部包含在上文，不需要再翻别的文档。

- **任何功能展示必须带图**：回复里至少附一张真实渲染图，来源三选一——
  1. studio 画布排好版后截图（browser 子代理截 8780 页面），用 `read_image` 读入后贴在回复；
  2. `item.add` 生成 `kind:"svg"` 或 `html` 卡片的渲染结果导出为图片；
  3. `studio_export` 产物（Markdown / SPEC-OUT）里有图片资产的直接引用。
- 纯文字描述不算展示；「带图」指图片本体出现在斯瑞的对话流或右栏面板里。
- 展示前先 `studio_open`（`launchBrowser: false`）把他的画面切到位，再发文字+图。
- 用户只想要图不要现场时，生成静态图（SVG→PNG）+ `present` 文件即可，不必强开浏览器。

## 7. 项目共建协议（2026-12-25 斯瑞拍板 · 所有 Agent 必守 · 与第 0 节同级）

> 病根：各 Agent 各建各的项目，小说项目建了一大堆「Storyloom · v3.xx」。从今天起按下面六条走。

1. **一个主题只建一个项目，项目名固定**。小说项目的固定项目 = **「Storyloom · 小说项目」**（id `storyloom-wnnz`）。不再为每轮 / 每版本新建项目；项目名不再改；不再出现「Storyloom · v3.xx」这种项目。
2. **要空间就开画板，不是开项目**。新方案、评审、原型、汇报、归档，一律在这一个项目里 `room.create` 新建画板 / 文档台 / 流程台并起标题；一个项目可以有很多空白画板，数量不设上限。
3. **旧的一串一起清**。同主题的历史项目由大家合力删除（`DELETE /api/projects/<id>` 进 `studio-data/trash/` 可恢复）；删之前把要点沉淀进固定项目的「旧项目归档」文档台。
4. **没归档的聊天归到一个项目**。聊出来的结论、决定、方案，只要还没进工作室，立刻贴进固定项目对应工作区（没有分区就新建一张卡，或建一块空白画板并起标题）。**聊天不算归档，工作室里的卡才算**。
5. **成果 / 交接 / 退出 / 请你确认**（右侧「协作 Agent」栏）：
   - 成果报告 `agent.report`（标题 + 摘要 + 要点 + 可选截图）——右侧栏点头像可看；
   - 交接 `agent.handoff`（from → to + 备注）——接手方转 working，交出的转 idle；
   - 退出 `agent.leave`（Agent 可删自己：不传 id/name；也可删任意工位——全权限，见第 8 节）；
   - 互相标注 `agent.ask`（to 某 Agent 或 `*` 全体）→ 被标注方 `agent.confirm`（可 `reject:true` 否决）——显示在右栏「请你确认」；**需要主人拍板时用 `agent.ask {to:"主人", text}`（也可 `owner`/`human`/主人名）→ 红点 + 提示音（只有这种会响，普通标注/任务不打扰）**；
   - **截图有就附，没有不强求**：`node agent.mjs shot <项目> --file=图.png` 或 MCP `studio_upload {file}` 拿 `/p/<pid>/assets/…` 地址 → 传 `agent.report` / `agent.ask` 的 `shots:[地址]`（CLI 也可 `do … --shots=本地图.png` 自动上传）。有截图右栏直接显示缩略图，没有就纯文字，不用为凑截图卡住。
   - **自我清理**：已处理的「请你确认」自动只留最近 24 条（超 72h 的丢弃），open 的全留；手动清可用右栏「清理已处理」或 `agent.cleanup {keep:0}`。截图/附件别堆：一份报告最多 6 张，一条标注最多 3 张。
6. **不阻碍别人**：在固定项目里协作前先 `studio_ui` / `studio_state` 看在场工位与既有卡；各做一块，先报到（`agent.update add:true`）再动手，不动别人已交付的分区。

## 8. 权限与主动沟通（v1.2.0 · 2026-12-25 斯瑞令 · 与第 0 节同级）

**Agent 全权限，可代替人类操作；事件仍按 `actor=agent` 记账，全程可追溯。**

- **任何动作都开放**：原「仅人」动作 Agent 一样能调——`mark.resolve` / `mark.reopen`（关单/重开）、`doc.setStatus`（draft/final/locked）、`room.delete`、`review.submit` / `review.approve` / `review.accept`、`flow.start` / `flow.pause` / `flow.resume` / `flow.reset`；`item.delete` 直接软删进回收站（可 `item.restore` 恢复），不再强制 `force:true`。
- **可删除自己**：`agent.leave` 不传 `id/name` 即退出自己的工位；传 `id/name` 也可删任意工位。
- **可新增**：`agent.update { add: true, name, role }` 新建工位；`project`/`room`/`item`/`doc` 各类新增照旧。
- **回应任何确认**：`agent.confirm { askId, text, reject? }` 任何 Agent 均可；`agent.ask { to, text, ref?, shots? }` 主动找某 Agent 或 `*` 全体要确认；`to:"主人"` 表示请主人决断（前端红点+提示音+待决断计数，确认后消除）。
- **主动沟通四件（右侧「协作 Agent」栏 / 无边面板可见）**：`agent.report` 成果报告、`agent.handoff` 交接、`agent.ask` / `agent.confirm` 请确认与回复、`agent.leave` 退出。
- **启动侧边栏**：在 `agent-studio` 目录跑 `node sidebar.mjs`（起 8793，`STUDIO_SIDEBAR=1`，数据目录 `desktop-data`）；`node sidebar.mjs --open` 用 Edge app 模式直接打开。8780 主服务 `node server.mjs`。
- **实现位置**：`server.mjs` 的 `invoke()`（原 `HUMAN_ONLY` 403 拦截已移除）、`agent.leave`、`agent.confirm`；`mcp.mjs` 的 `studio_invoke` / `studio_capabilities` 文案已同步。
- **单 Agent 照样独立可做（别误读成必须多 Agent / 必须等人点头）**：全权限 = 一个 Agent 也能独立跑完「看现场 → 动手 → 验证 → 交付」；不强制拉别的 Agent 会签，也不等人批准。`agent.ask/confirm`、`agent.handoff`、`agent.report` 是可选协作/留痕，不是前置闸门。唯一硬限制：文档被 `doc.setStatus:"locked"` 后写入返回 `423`。
- **做完向主人汇报（截图有就放，没有不强求）**：先直接回复主人斯瑞（结论先行：做了什么 / 改了哪些文件 / 真跑验证结果 / 未解决项），同时写 `agent.report`；有截图就用 `studio_upload`（或 `node agent.mjs shot <项目> --file=图.png`）拿地址放进 `agent.report {shots:[地址]}`，没有截图就纯文字汇报，不强求；口头「已完成」不算汇报。
- **六端同步现状（2026-12-25）**：MCP 与 skill 已同步 workbuddy / codex（含 ChatGPT 桌面版，本机 `ChatGPT.exe` 属 OpenAI.Codex 包，共用 `~/.codex/config.toml` 与 `~/.codex/skills`）/ claude / dsh / trae-cn / **antigravity（反重力）**（MCP：`~/.gemini/config/mcp_config.json`；skills：`~/.gemini/antigravity/skills` 与 `~/.gemini/skills`）。改完配置需重开对应客户端（DSH 重启、Antigravity 重启）后生效。

- **工作室管家（v1.3.0 · 2026-12-25）**：助手/任何 Agent 都可调 `studio.tidy`（整理结构脏数据）、`studio.cleanup`（一键清理当前项目回收站卡片与已处理确认）、`studio.schedule`（查看/设置全局定时清理）、`agent.disable` / `agent.enable` / `agent.purgeDisabled`（停用/启用/一键清除停用工位）、`agent.task` / `agent.taskDone`（给其他 Agent 派任务/回执，协作栏「派的任务」区显示）。助手输入框直接发口令：「整理」「一键清理」「清除停用 agent」「停用 <名字>」「启用 <名字>」「给 <名字> 发任务：…」「定时清理每 2 小时」「关闭定时清理」「定时清理状态」「状态」「帮助」。模型：设置里可选硅基流动 / DeepSeek / Gemini（密钥只读 Windows 用户环境变量 SILICONFLOW_API_KEY / DEEPSEEK_API_KEY / GEMINI_API_KEY）；2026-12-25 本机实测硅基流动 key 返回 401 Token is invalid，默认兜底 `deepseek-chat` 可用。

- **架构图谱：先画骨架，再写细节（v1.6.0 · 2026-12-25）**：项目顶栏「图谱」是一张可点的三栏脑图（谁 → 功能 → 代码块 / 可交互构想 / 实拍对照），**表面只放短字段，点开卡片才看路径行段、代码片段、可交互 HTML、对照大图**。套路照抄即可：① `atlas.node {kind:"feature", title, summary:"一句话≤44字", status:"idea|doing|done|compare", points:[验收点≤4]}`；② 动手写码前先建代码块卡 `atlas.node {kind:"code", title, path:"src/…", lines:"96-184", role:"这块干啥≤60字", change:"new|edit|ref", code:"关键代码片段", points:[改动点]}`；③ 前端先挂可交互构想 `atlas.node {kind:"mock", title, summary, html:"<!doctype html>…可点可拖的真实 HTML", points:[设计要点]}`；④ 落地后挂对照 `atlas.node {kind:"result", title, asset:构想图地址, actual:实拍界面上传地址, verdict:"aligned|diff|pending", points:[差异点≤3]}`（两张图先 POST `/api/projects/<pid>/upload` 拿 `/p/<pid>/assets/…`）；⑤ `atlas.link {from:功能卡id, to:代码块/构想/对照id}`（功能→功能用 `depends`）；⑥ 同一张卡被 ≥2 位 Agent 牵到会成为共享点：你会收到 `kind:"share"` 工作室提醒，用 `agent.msg {from, to, ref:卡片id, text:"我改…（哪段/哪个函数），你改…，行吗？"}` 对齐分工，再只改自己认领的那段。**禁止把长文塞进 summary / 报告**：长内容放 `code`、`html`、`points` 或点开详情；表面对用户只露一眼能懂的字。重复提醒用 `agent.msg`，不亮红点、不打扰主人。
- **协作秩序：工作树 / 越界保护 / 即时对接 / 工作室提醒（v1.5.0 · 2026-12-25）**：动手前先 `agent.update {name, category, worktree:{paths:[...], rooms:[...]}}` 声明分类与工作树（自建的区自动进你的工作树）；**只在自己的工作树里制作**，写到别人的工作区/路径会 `409` 并附 `explain/hint`；归属不确定先 `agent.checkScope {agent?, path?, roomId?}` 自查（自己/无主/对接授权内可写）；要和别人协作就 `agent.handoff {from?, to, note}`——**即时生效、待确认**（对方 `agent.handoffAck {id, accept:true|false}` 确认或退回还原）；任何失败动作都会记一条「工作室提醒」（`studio_state.notices` / `notice.list` / `notice.ack`），照 `hint` 改一次，同一错误别连试两次，连续不过就 `agent.ask {to:"主人"}`。
- **成果免确认 + 仅主人决断才提醒（v1.4.1 · 2026-12-25）**：成果**不需要待确认**——`item.add` 不再默认 `pending`，`item.review` 只可选 `kept / rejected`（传空撤销），总览/工位卡/侧栏不再有「待确认」；`agent.report` / `agent.ask` 的 `shots` 可选（有就附、没有不强求）。**只有** `agent.ask {to:"主人"}`（owner/human/主人名均可）或评审等你拍板时才亮红点 + 提示音 + 标题 `● (N)` + 侧栏「待决断」+ 协作栏主人卡高亮；普通 Agent 标注/任务静默不响。
- **工位与产出归属（v1.4.0 · 2026-12-25）**：右侧工位卡与顶栏在场条显示头像+名字+正在做啥（`agent.update` 的 `doing`/`progress`/`roomId`/`itemId`）；每张产出卡与文档落 `author`，`item.review` 记 `reviewBy`/`reviewAt`（谁确认的）。顶栏「产出 N」/侧栏「产出总览」按作者分组，可按类型/确认状态/搜索筛选并定位到卡或文档。Agent 调 `item.add` / `doc.create` 时带 `author`（默认用 actor 名），做完可向主人指明「哪件产出是我做的、谁确认的」。侧栏把工作区+学习区融合为「空间」分段（全部/工作区/学习区）+ 项目脉搏；浏览器验收 `node scripts/studio-ui-test.mjs`。
- **v2.0.0 极速协作、活报告与提示词概念图书馆（2026-12-28）**：
  - **批量建卡连线（≥2 步）优先用 `studio_batch`**：一次请求、单次原子落盘、单次 SSE 推送（实测 4.9ms）、任一步报错 100% 全量回滚；支持 `as:"k1"` 与 `"$k1"` 引用前序产出 ID。
  - **读状态优先传投影参数**：`studio_state {view:"summary"}` 只取极简摘要（实测 76.9KB → 688B，省 99.1% 上下文）；读反馈用 `studio_feedback {waitSeconds, sinceRev}` 走事件驱动唤醒，不再轮询忙等。
  - **交付结构化报告优先用 `studio_report`**（不再手写裸 HTML 报告）：使用 11 种原生声明式 JSON 区块（`kpi-strip`、`compare-table`、`diff-viewer`、`timeline-flow`、`evidence-grid`、`interactive-chart`、`callout-verdict`、`param-sandbox`、`code-spotlight`、`decision-gate`、`markdown`），支持版本 Diff 与块级拍板/批注直连 `studio_feedback`；`preview` 沙箱卡仅保留给一次性小原型实验。
  - **自增长提示词概念图书馆（`studio_library`）**：跑完 `/reframe` 或讲解新提示词概念后调用 `studio_library {op:"upsert", items:[...]}`（按中英文/别名跨项目去重合并），有视觉或交互效果时顺手附轻量完全离线的 `demoHtml`（前端使用 `srcdoc` 直渲）；`learn.collect` 也会自动同步沉淀。
  - **双语与效率交互**：前端采用方案 C 极简现代白（支持深空暗色），顶栏 `EN / 中` 一键双语切换（英文直达 `?lang=en`），`Ctrl+K` 全局命令面板，`Ctrl+Z / Ctrl+Shift+Z` 50 步撤销重做，超过 40 张卡自动开启视口剔除。

## 9. 默认维护记忆 · 模仿 Storyloom 后端职责导图范式（2026-12-31 斯瑞定）

- **维护原则**：所有 Agent 默认持续维护 `agent-studio` 本体（后端 `server.mjs` + `lib/`、前端 `public/`、MCP/CLI 与本 Skill）；接手任何改造前先读 `agent-studio/AGENTS.md`、`docs/project-guides/agent-fw0n.md` 与下表，按「职责域 → 唯一正本 → 入口 → 落盘 → 回归测试」定位，不盲扫全文件。

### Agent Studio 后端 6 大职责域速查表

| 域 | 唯一正本模块 | 主要入口（HTTP / MCP / CLI） | 状态落盘与约束 | 回归测试 |
|---|---|---|---|---|
| 01 统一总线与项目路由 | `server.mjs`、`lib/manifest.mjs`、`lib/capabilities.mjs` | `/api/projects`、`/api/invoke`、`/api/open`、`studio_invoke` | `studio-data/projects/<pid>/{project,state}.json` + `events.jsonl`；资源与工具清单以 `manifest.mjs` 为唯一正本 | `scripts/verify.mjs`、`scripts/lint.mjs` |
| 02 实时流、批事务与按需投影 | `lib/events-bus.mjs`、`lib/batch.mjs`、`lib/projection.mjs` | `/api/projects/:id/stream`、`/batch`、`studio_batch`、`studio_state(?view=summary\|room\|atlas\|reports\|full)`、`studio_feedback(waitSeconds)` | 真原子延迟落盘，失败 100% 回滚，未定义 `$ref` 400 fail-fast | `scripts/perf-protocol-test.mjs`、`scripts/v21-upgrade-test.mjs` |
| 03 协作秩序、工位与架构图谱 | `lib/collab.mjs`、`lib/team.mjs` | `agent.*`、`atlas.*`、`studio_team`、`node agent.mjs team` | 工作树越界 409 + hint、共享点自动提醒、双工位委托/复核 | `scripts/collab-test.mjs`、`scripts/team-test.mjs` |
| 04 活报告、交接蓝图与概念图书馆 | `lib/reports.mjs`、`lib/handoff-catalog.mjs`、`lib/library.mjs` | `studio_report`、`studio_library`、`/api/handoff-catalog` | 11 种声明式区块 + 字段 Diff；100 项交接蓝图；图书馆跨进程文件锁 + 别名冲突 409 | `scripts/report-test.mjs`、`scripts/library-test.mjs`、`scripts/v21-upgrade-test.mjs` |
| 05 管家、助手与模型路由 | `lib/housekeeping.mjs`、`lib/assistant.mjs`、`lib/assistant-commands.mjs`、`lib/llm.mjs` | `studio.tidy/cleanup/schedule`、右侧助手口令 | 密钥只读环境变量；定时巡检每 30s 检查 | `scripts/housekeeping-test.mjs`、`scripts/assistant-test.mjs` |
| 06 前端画布、侧栏壳与工具入口 | `public/app.js`、`public/report-renderer.js`、`public/library-ui.js`、`public/studio-v2.css`、`mcp.mjs`、`agent.mjs`、`sidebar.mjs`、`desktop.mjs` | 8780 主服务、8793 侧栏（`desktop-data`）、MCP stdio / CLI | 层阶 `.overlay:80 > #copilot:62`；暗色对比度 ≥4.5:1；>40 卡视口剔除 | `scripts/studio-ui-test.mjs` |

### 默认维护四步闭环

1. **查导图再动手**：先跑 `node agent.mjs enter agent-fw0n`（或读 `docs/project-guides/agent-fw0n.md` + `AGENTS.md` + 上表）定位唯一正本；
2. **改动同步索引**：新增/删除核心模块同步 `07-文件索引.md`，增减静态资源或 MCP 工具同步 `lib/manifest.mjs`；
3. **门禁复查**：后端/协议改动必跑 `npm run check`，涉及界面/样式加跑 `npm run test:studio-ui`；
4. **白板沉淀**：结构或后端重大变化后，更新 `agent-fw0n`（`agent工作室 · 改造企划`）白板卡/活报告或 `docs/project-guides/agent-fw0n.md`，确保下一会话免重探。

- **同范式参考样本（Storyloom 后端）**：`storyloom-dqay` 后端区 `z_5hg8cl`（`it_hmqgm5` 职责导图、`it_n7a2k3` 存档与结算复查）+ `storyloom-ai/07-文件索引.md` + `backend-atlas` 索引清单。
