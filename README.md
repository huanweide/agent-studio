<div align="center">

简体中文 | [English](README.en.md)

# agent工作室 (agent-studio)

**让人和 Agent 共用一块自由画布：零截图、零构建、直连操控。**

[![Release](https://img.shields.io/badge/Release-v1.6.0-1D9E75?style=flat-square)](https://github.com/huanweide/agent-studio/releases/tag/v1.6.0)
[![Node](https://img.shields.io/badge/Node-18%2B-3B372E?style=flat-square)](#-30-秒启动)
[![Dependencies](https://img.shields.io/badge/Dependencies-0-5B4BD6?style=flat-square)](#-可验证能力与边界)
[![M8ven Score](https://m8ven.ai/badge/mcp/huanweide-agent-studio-vxe4vq?v=bab39f043bfbfefac633176b16c0491a)](https://m8ven.ai/mcp/huanweide-agent-studio-vxe4vq?s=readme)
[![MCP](https://img.shields.io/badge/MCP-13_Tools-2F6FEB?style=flat-square)](#-安装-agent-skill-与-mcp)
[![Skill](https://img.shields.io/badge/Skill-Ready-C2501F?style=flat-square)](skills/agent-studio/SKILL.md)
[![License](https://img.shields.io/badge/License-MIT-6E6A5E?style=flat-square)](LICENSE)

<br>

![agent工作室演示：自由画布带标拓扑连线与可交互风格卡、无百分比勾选流程台、离线数学公式与代码讲义、学习区 SVG 导图](docs/screenshots/hero-demo.gif)

[下载 Release](https://github.com/huanweide/agent-studio/releases/latest) · [安装 Skill](#-安装-agent-skill-与-mcp) · [实机效果](#-实机效果) · [30 秒启动](#-30-秒启动) · [能力与边界](#-可验证能力与边界) · [工程校验与 CLI](#-工程校验与-cli)

</div>

---

它不是另一个聊天窗口。`agent-studio` 把每个项目存成本地明文目录，让**人的浏览器点击和 Agent 的 MCP / CLI 调用走同一条 `invoke()` 总线**——人直接在画布上比较、勾选、贴批注，Agent 读 `studio_ui` 和 `studio_feedback` 就能精准干活，不用截图也不靠复制粘贴传话。**多 Agent 并行时各守自己的工作树**：分类、路径/工作区声明、越界拦下并说明原因、对接即时生效待确认，协作不再互相踩。**架构图谱让分工先于文字**：功能卡牵到代码块（短路径 + 干啥一句话）、可交互 HTML 构想与「构想 vs 实拍」对照卡，卡片表面只露短字段，点开才看路径行段、代码片段、大图与差异；同一代码块被两位 Agent 牵到，自动提醒双方用 `agent.msg` 对齐各自改哪一段。

## 按你的场景直接进

| 你是谁 / 想解决什么 | 先做什么 | 你会看到什么 |
|---|---|---|
| **想直观挑前端风格、别让 AI 瞎改工程** | 建 `review` 或 `studio` 项目 | Agent 在画布并排摆出可点击的沙箱 HTML 原型，你点 `✓ 保留` / `✕ 不行` 并写批注 |
| **要做多 Agent 接手与架构梳理** | 建卡 → `edge.add` → `canvas.arrange` | 自动按拓扑分层排版、挂中文箭头标签、圈分区框，并一键导出 `studio_brief` |
| **想顺便在项目里学习、看公式和思维导图** | 切到左侧蓝色「**学习区**」或 `study` 模板 | 完全离线渲染 Markdown 表格/代码块/公式 + 可缩放 SVG 导图 + 全屏独立查看页 |
| **想一眼看懂谁在做啥、要改哪块代码、前端构想 vs 实际效果** | 顶栏「**图谱**」→ Agent 用 `atlas.node` 建卡、`atlas.link` 连线 | 三栏脑图：谁 → 功能 → 代码块 / 可交互构想 / 实拍对照；表面只露短字段，点开才看 `路径:行段`、代码片段、可交互 HTML、对照大图与差异；共享代码块自动提醒双方 `agent.msg` 对齐 |
| **只想看 Agent 做到哪、不想估百分比** | 切到「**流程台**」 | Agent 自己调 `flow.check` 打勾（`✓`）推进的阶段清单，进度按完成项数真实展示 |
| **多个 Agent 同时干活、怕互相覆盖** | 各工位用 `agent.update {category, worktree}` 声明分类与工作树 | 各自只写自己的路径与工作区；写到别人区域被 `409` 拦下并附解释与下一步建议；`agent.handoff` 即时生效·待确认；出错落「工作室提醒」 |

---

## 实机效果

### 架构图谱：谁 → 功能 → 代码块 / 可交互构想 / 实拍对照（v1.6.0）

<table>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/atlas-main.png" alt="架构图谱三栏脑图：左列工位、中列功能卡、右列代码块/可交互构想/实拍对照卡，连线汇聚到共享代码块；右侧详情显示路径行段、代码片段、共享提醒与双方对齐通讯" />
      <p><b>图谱主屏（点开才看细节）</b>：三栏「谁 → 要干的功能 → 怎么落地」；表面每张卡只留<b>标题 / 一句话 / 短路径 / 缩略图 / 负责人</b>与分类色，连线交代归属。当前选中 <code>public/styles.css</code> 共享代码块：右边才展开<b>完整 <code>路径:行段</code>、代码片段、改动点</b>，以及「共享 2 人（千惠 ⇄ 青砖）」提醒与卡片下的三条对齐通讯（谁改哪一段）。顶部统计条实时汇总：功能 / 代码块（新建·修改）/ 构想 / 对照（对齐·差异）/ 共享点 / 通讯。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/atlas-mock.png" alt="选中前端构想卡：右侧详情在沙箱 iframe 里直接运行可交互 HTML 构想，附设计要点与服务功能" />
      <p><b>可交互前端构想</b>：<code>mock</code> 卡存的是真 HTML——表面只露缩略预览，点开在沙箱 iframe 里直接点/切/改；右侧同时列设计要点、服务哪个功能、卡片下通讯。</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/atlas-compare.png" alt="选中实拍对照卡：右侧并排展示构想设计稿与实际产品实拍截图，并列出差异点" />
      <p><b>实拍对照（构想 vs 实际产品）</b>：<code>result</code> 卡并排两张图（构想稿 ｜ 实际产品实拍），标 <code>已对齐 / 有差异</code>，点开看大图与差异点——设计口径和落地效果不再靠一段字解释。</p>
    </td>
  </tr>
</table>

### 多 Agent 协作秩序与产出归属（v1.5.0）

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/collab-rail.png" alt="协作栏：工作室提醒（越界 409 说明 + 即时对接通知）与对接单·待确认，顶栏在场条显示每个 Agent 正在做什么" />
      <p><b>工作室提醒 + 即时对接</b>：写到别人的工作区会被 <code>409</code> 拦下并记一条提醒，直接给出 <code>explain</code> / <code>hint</code>（先 <code>agent.checkScope</code> 看归属、再 <code>agent.handoff</code> 对接）；<code>agent.handoff</code> 即时生效、状态「待确认」，接手方可一键 <b>确认接手</b> 或 <b>退回</b>（退回自动还原双方状态）。</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/collab-stations.png" alt="右侧工位卡：分类标签（美术/前端/后端）、正在做什么、进度条、工作树路径与工作区、产出数与对接单" />
      <p><b>工位卡：分类 · 工作树 · 即时状态</b>：每个 Agent 有明确分类（统筹 / 前端 / 后端 / 策划 / 美术 / 测试 / 通用）与工作树（<code>paths</code> 路径 + <code>rooms</code> 工作区，自建区自动归入）；卡片显示进度、守卡位置、产出数、已保留、对接状态（<code>接手自「千漓」</code> / <code>已对接给「青砖」</code>）。</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/collab-outputs.png" alt="产出总览面板：按作者分组，卡片与文档带署名与确认人，可按类型、状态筛选与搜索并定位到卡片" />
      <p><b>产出总览（按作者分组）</b>：每张卡与文档都署名 <code>author</code>，保留/不行标记记录确认人；按作者分组、可按类型（便签 / 交互原型 / 文档 / 图片 / SVG）与标记状态筛选、搜索并一键定位到卡片或文档；成果无需待确认，只有 <code>agent.ask {to:"主人"}</code> 或等你拍板才亮红点 + 提示音。</p>
    </td>
  </tr>
</table>

### 画布、流程台与学习区

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/hero-canvas.png" alt="自由模式主画布：带箭头中文标签连线、自动包裹分区、两套可交互 HTML 风格卡与脉冲红心批注" />
      <p><b>自由模式画布（常开不切模式）</b>：滚轮直接缩放、左键拖空白平移、双击贴便签；<code>edge.add</code> 连带箭头中文标签，<code>canvas.arrange</code> 自动拓扑分层，有新结论时红心 <code>♥</code> 脉冲提示。</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/flow-checklist.png" alt="勾选式流程台：去掉百分比，Agent 自己调用 flow.check 打勾完成" />
      <p><b>Agent 勾选流程清单</b>：不写伪百分比。Agent 每完成一步自己调用 <code>flow.check</code> 打勾（<code>✓</code>），你随时也能点击左侧圆圈修改状态。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/learn-desk-math.png" alt="学习区讲义台：零外网离线渲染 Markdown 表格、可复制代码块与数学公式" />
      <p><b>学习区讲义台（离线渲染）</b>：不依赖外网 CDN。支持 Markdown 表格、可复制代码块、LaTeX 公式与内嵌 SVG；文档锁定后拒绝 Agent 写入（<code>423</code>）。</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/learn-mindmap.png" alt="学习区架构与 SVG 思维导图：支持卡片内缩放及独立全屏视图打开" />
      <p><b>学习区架构与 SVG 导图</b>：Agent 用 <code>kind: "svg"</code> 贴入结构化架构图或解题导图，支持画布内直接缩放，或点右上角「全屏 ↗」打开独立缩放页。</p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="250" align="center" valign="middle">
      <img src="docs/screenshots/narrow-sidebar.png" width="220" alt="420x820 窄侧边栏适配：自动收起左栏改成抽屉、隐藏小地图、零横向溢出" />
    </td>
    <td valign="middle">
      <h3>IDE 窄侧边栏适配（≤ 720px）</h3>
      <p>放进 Antigravity / VS Code / Cursor 等 IDE 侧边栏浏览器时，自动切换为单栏紧凑模式：</p>
      <ul>
        <li><b>左侧导航自动收起成抽屉</b>：需要切项目或学习区时点击左上角按钮呼出</li>
        <li><b>自动隐藏小地图并收紧顶栏</b>：把有限像素让给卡片预览、批注与连线</li>
        <li><b>真机零横向溢出</b>：自动化实测 <code>420×820</code> 下 <code>scrollWidth &lt;= innerWidth</code></li>
      </ul>
    </td>
  </tr>
</table>

---

## 可验证能力与边界

| 能力项 | 实测规格 | 说明 |
|---|---|---|
| **运行时依赖** | `0` 个 npm 第三方包 | 纯 Node.js 18+ 原生 HTTP + 原生浏览器 JS/CSS（含离线公式与 Markdown 渲染器） |
| **统一动作总线** | `73` 个标准动作 | 覆盖画布卡片（`note`/`image`/`preview`/`svg`）、带标连线、自动分区、拓扑排版、文档与勾选清单、画布背景图/动图（`project.background`） |
| **MCP 与 CLI** | `14` 个 MCP 工具 · CLI 含 team 命令 | 含 `studio_ui`/`studio_feedback`/`studio_brief`/`studio_open`/`studio_board`，CLI 自带 `doctor` 与 `metrics`、`board`（一键白板截图+标注清单）、`bg`（画布背景） |
| **权限与隔离** | **Agent 全权限（v1.2.0）** + `423` 锁文档硬门禁 + CSP 沙箱 | 原先「仅人」的动作对 Agent 全面开放（`mark.resolve`/`mark.reopen`、`doc.setStatus`、`room.delete`、`review.*`、`flow.start/pause/resume/reset`、`item.delete` 直接软删）；Agent 可删自己（`agent.leave` 不传 id）、可新增（`agent.update add:true`）、可代替人类操作（事件按 `actor=agent` 记账）；锁定的文档写入仍 `423`；`preview` 走 `sandbox allow-scripts` |
| **工位与产出归属（v1.4.1）** | 顶栏头像即名字+正在做啥 · 右侧工位卡显示进度/所在卡/产出数 · 产出总览面板（按作者分组、类型/标记/搜索筛选、定位） | 每张卡与文档都带作者署名（`author`），保留/不行可选标记并记录 `reviewBy`；**成果不需要待确认**（无 pending），截图有就附、没有不强求；**只有 `agent.ask {to:"主人"}` 请主人决断时才亮红点+提示音**（标题 ●、侧栏「待决断」计数、协作栏高亮卡），普通标注/任务不打扰；侧栏「空间」分段筛选 + 项目脉搏（产出/待决断/批注/开工） |
| **架构图谱（v1.6.0）** | 顶栏「图谱」三栏脑图 + 点开详情 | 四类内置卡片：`feature` 功能 / `code` 代码块（`path:lines` + 代码片段）/ `mock` 可交互 HTML 构想 / `result` 实拍对照（构想图 vs 实际产品截图）；表面只露短字段与缩略图，点开才看细节；`atlas.link` 连线，同卡被 ≥2 人牵到 → 自动共享点提醒 + `agent.msg` 对齐各自改哪段 |
| **协作秩序（v1.5.0）** | 分类（统筹/前端/后端/策划/美术/测试/通用）+ 工作树 `worktree {paths, rooms}` + 越界 `409` | Agent 用 `agent.update` 声明自己负责的路径与工作区（自建区自动归入工作树）；写到别人的工作树 → `409` 带 `explain`/`hint` 并记一条工作室提醒；`agent.checkScope` 自查归属（自己/无主可写，别人/交接授权内可写）；对接 `agent.handoff` **即时生效、待确认**（`agent.handoffAck accept:true/false` 确认或退回还原）；任何失败动作都落「工作室提醒」（`studio_state.notices` / `notice.list` / `notice.ack`），协作栏显示提醒与对接单 |
| **运行遥测与 CI** | `/api/metrics` + GitHub Actions | 内存实时统计 p50/p95 延迟与人机动作比，4xx/慢请求落盘；PR 自动跑 `lint` + `verify:ci` |
| **内置大模型权重** | ❌ 不内置 | 作为工作空间与协议底座，接入你现有的 Antigravity / Claude Code / Codex / Cursor 等 Agent |
| **云端同步 / 多人协同** | ❌ 不支持 | 单人 + 多 Agent 本机优先，所有数据落盘在 `studio-data/projects/<id>/` |

### 与常见形态的差异（克制对比）

> 空间交互借鉴了 Figma / Miro 的无限画布与 Claude Artifacts 的沙箱预览，差异在于把控制权直接接到本机文件系统和 Agent MCP 协议。

| 对比项 | 纯聊天框 + Artifacts | 通用白板（Figma / Miro） | **agent工作室** |
|---|---|---|---|
| **多方案并排挑 + 意见留痕** | 随聊天滚走，难横比 | 适合画图，但 LLM 读不懂 | 原生 `kept`/`rejected` + 锚点批注，直接编译成 `studio_feedback` |
| **Agent 感知与操作** | 重读千行文字 | 依赖截图或复杂插件 | 读 `studio_ui` 控件清单，调 `studio_invoke` 直接建卡连线排版 |
| **多 Agent 接手成本** | 人工重总结 | 导图转述 | 一键生成 `studio_brief`（含工作区产出 + 学习区架构导图与讲义） |
| **数据归属** | 云端会话 | 第三方云端 | 本地明文 `project.json` / `state.json` / `events.jsonl` / `assets/` |

---

## 30 秒启动

需要 **Node.js 18+**，无需 `npm install`：

```bash
git clone https://github.com/huanweide/agent-studio.git
cd agent-studio
node server.mjs
```

浏览器打开 **<http://127.0.0.1:8780/>**（可选跑 `node scripts/seed-demo.mjs` 生成演示项目）。

### 直接下载 Release 压缩包

不想装 Git 也能用：前往 [**Releases v1.1.0**](https://github.com/huanweide/agent-studio/releases/tag/v1.1.0) 下载 **`agent-studio-v1.1.0.zip`**（完整绿色可运行包）或 **`agent-studio-skill-v1.1.0.zip`**（独立 Skill 包），解压后运行 `node server.mjs`。

---

## 安装 Agent Skill 与 MCP

把完整协同规范（[`skills/agent-studio/SKILL.md`](skills/agent-studio/SKILL.md)）一键装进你的 Agent：

```bash
# macOS / Linux（~/.agents/skills 或 ~/.claude/skills）
mkdir -p ~/.agents/skills/agent-studio && curl -fsSL https://raw.githubusercontent.com/huanweide/agent-studio/main/skills/agent-studio/SKILL.md -o ~/.agents/skills/agent-studio/SKILL.md
```

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force "$HOME\.agents\skills\agent-studio" | Out-Null
Invoke-WebRequest "https://raw.githubusercontent.com/huanweide/agent-studio/main/skills/agent-studio/SKILL.md" -OutFile "$HOME\.agents\skills\agent-studio\SKILL.md"
```

也可以在 [GitHub Releases](https://github.com/huanweide/agent-studio/releases/tag/v1.1.0) 直接下载 **`agent-studio-skill-v1.1.0.zip`** 解压到任意 Agent 的 `skills/` 目录。

### 接入 MCP 配置

```json
{
  "mcpServers": {
    "agent-studio": {
      "command": "node",
      "args": ["/你的绝对路径/agent-studio/mcp.mjs"],
      "env": { "STUDIO_URL": "http://127.0.0.1:8780" }
    }
  }
}
```

---

## 架构与数据流

```text
人（浏览器 / 侧边栏）── POST /action ──┐
                                       ├──▶ server.mjs :: invoke() ──▶ studio-data/projects/<id>/
Agent（MCP / CLI）  ── POST /agent  ──┘       │                         ├── project.json & state.json
       ▲                                      │                         ├── events.jsonl（只追加流水）
       └── GET /ui · /feedback · /brief ──────┘                         └── assets/ & exports/
                                              ▼
                                     /p/:id/raw/*.html（CSP 沙箱隔离）
                                     /view/:id/:itemId（全屏独立缩放页）
```

人的点击与 Agent 的工具调用最终汇聚到 `invoke()`（`server.mjs`），原子落盘并实时同步到浏览器前端；HTTP 耗时、错误与人机动作比实时汇总至 `/api/metrics` 与 `studio-data/metrics-errors.jsonl`。

<details>
<summary>展开查看：仓库目录结构 &amp; 14 个 MCP 工具清单</summary>

```text
agent-studio/
├── server.mjs                  # HTTP 服务、invoke() 动作总线、拓扑排版、/api/metrics 遥测
├── mcp.mjs                     # MCP stdio JSON-RPC 服务（14 个工具）
├── agent.mjs                   # CLI 客户端（19 条命令，含 doctor / metrics / board / bg）
├── lib/                        # store.mjs、templates.mjs（6 模板）、capabilities.mjs（44 动作）
├── public/                     # index.html、styles.css、render-md.js（离线渲染）、app.js
├── skills/agent-studio/        # 开源通用版 Agent Skill（SKILL.md）
├── .agents/skills/verify-agent-studio/  # 项目专属回归验证 Skill
├── .github/workflows/ci.yml    # GitHub Actions 自动化 lint + verify:ci 门禁
└── scripts/                    # art.mjs、seed-demo.mjs、lint.mjs、verify.mjs、build-release.ps1、board.mjs、lint-board.mjs
```

**14 个 MCP 工具**：`studio_projects` · `studio_templates` · `studio_capabilities` · `studio_create_project` · `studio_upload` · `studio_state` · `studio_ui` · `studio_invoke` · `studio_feedback` · `studio_brief` · `studio_open` · `studio_export` · `studio_board` · `studio_team`。

</details>

---

## 工程校验与 CLI

| 命令 | 作用 |
|---|---|
| `npm run lint` | 语法全检、版本号一致、无个人路径/凭据泄漏、README 链接及图床宽高比检查（禁横竖混排） |
| `npm run check` | 本地与 CI 同款零依赖门禁：先跑 `lint`，再自动拉起隔离端口跑 `verify:ci` |
| `npm run verify` | 完整双视口真机验收（含 `1440×900` 自由画布/公式/导图 + `420×820` 窄侧栏 Playwright 实测） |
| `npm run doctor` | 一键体检：Node 版本、核心文件、HTTP 服务存活、5xx 错误率与项目存储健康 |
| `npm run metrics` | 打印运行仪表盘：总请求、2xx/4xx/5xx、p50/p95/max 延迟、人机动作比与最近报错 |
| `npm run pack:release` | 打包干净的发布包与独立 Skill 压缩包，并输出 `SHA256SUMS.txt` |
| `node agent.mjs board <项目> [--room=..] [--zone=分区名] [--out=..png] [--no-shot]` | **给用户看项目只要这一条**：切屏 → 适应全板 → 白板截图（`studio-data/boards/`）→ 标注清单（分区 / 卡片 ✓保留 ✗删除 / 未处理批注） |
| `node agent.mjs bg <项目> --file=<png|jpg|gif|webp> [--fit=cover\|contain\|tile] [--dim=0.15]` | 画布背景换成图片或动图（GIF 自动播放）；`--clear` 恢复纸色点阵 |
| `npm run lint:board -- <项目>` | 看板展示体检：空板、无图、资产缺失、卡片不在分区、分区重叠、批注锚失效、流程台状态非法（有失败先修再发） |

- **后续路线图**：画布分区一键导出 SVG/PNG；未处理 `♥` 批注快捷键轮巡；「暖纸 / 暗夜」双主题一键切换。
- **License**：[MIT](LICENSE)

<div align="center">

如果 `agent-studio` 帮你告别了漫无止境的聊天翻页，欢迎点一颗 ⭐ **Star** 支持一下！

</div>

## 桌面评审

[Windows 安装、MCP 配置、原会话评审与验收](DESKTOP.md) · 侧栏 8793。原服务 8780 保持独立。

## 多个 Agent 如何共创

先在同一服务及项目登记工位，主工作室默认 8780。派单方通过 `agent.task` 指向具体工位和卡片，再由支持调度的客户端启动执行者。共享项目 ID、房间 ID、工位名及任务 ID。登记任务不会自动唤起其他模型。

1. 执行方用 `node agent.mjs team 项目ID --author=工位名` 核对地址和任务。
2. 执行方用 `team 项目ID claim 任务ID --author=工位名` 认领。交付时改用 `submit` 并附 `--text=证据`。
3. 派单方用 `accept` 或 `reject` 并附复核结论。退回后沿用原单重交。加 `--all` 可查已结案任务。
4. MCP 客户端重连后调用 `studio_team`，传 project、author、op、taskId、text。网页右侧展开「Agent 间沟通与记录」查看证据和关联卡。

工位名用于协作分工，不能用来认证身份。认领标记基于近期消息，历史消息轮换后以任务与复核记录为准。
