<div align="center">

# agent工作室 (agent-studio)

**让人和 Agent 共用一块自由画布：零截图、零构建、直连操控。**

![Node](https://img.shields.io/badge/Node-18%2B-1D9E75?style=flat-square)
![Dependencies](https://img.shields.io/badge/Dependencies-0-5B4BD6?style=flat-square)
![MCP Tools](https://img.shields.io/badge/MCP-11_Tools-2F6FEB?style=flat-square)
![Actions](https://img.shields.io/badge/Actions-44-C2501F?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-3B372E?style=flat-square)

<br>

![工作区主画布：Agent 自动连线、拓扑分层排版、语义分区框、两套可交互 HTML 风格原型与红心批注同屏展示](docs/screenshots/hero-canvas.png)

[实机效果](#实机效果) · [你是谁怎么用](#按你的场景直接进) · [30 秒启动](#30-秒启动) · [能力与协议](#可验证能力) · [架构](#架构与数据流) · [FAQ](#常见边界)

</div>

---

它不是另一个聊天窗口。`agent-studio` 把每个项目存成本地文件夹，用**同一套 `invoke()` 动作总线**同时服务人的浏览器点击和 Agent 的 MCP / CLI 调用：产出直接落在画布、讲义台与勾选清单上，人不复制粘贴对话，Agent 不截图猜像素。

## 按你的场景直接进

| 你是谁 / 想干嘛 | 先做什么 | 你会看到什么 |
|---|---|---|
| **想直观控盘项目、别让 AI 瞎改工程** | 开首页点「新建」→ 选 `studio` / `review` | Agent 在画布并排摆出多版可交互 HTML 原型，你点 `✓ 保留` / `✕ 不行` 或贴批注 |
| **做开发顺便学架构、看公式与思维导图** | 看左侧栏蓝色「**学习区**」或选 `study` 模板 | 离线渲染 Markdown 表格/代码块/公式 + 可缩放 SVG 思维导图 + 全屏独立查看页 |
| **只想看 Agent 做到哪、不想估百分比** | 切到「**流程台**」 | Agent 自己调 `flow.check` 打勾（`✓`）推进的阶段清单，无伪百分比 |
| **要把自己的 LLM / MCP 客户端接进来** | 配置 [mcp.mjs](mcp.mjs) 或调用 `node agent.mjs` | 11 个 MCP 工具 + 44 个标准动作 + `studio_ui` 机器可读屏幕清单 |

---

## 实机效果

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/hero-canvas.png" alt="自由画布：滚轮直接缩放、左键拖空白平移、带箭头中文标签连线、自动包裹分区与红心批注" />
      <p><b>工作区画布（自由模式常开）</b>：滚轮直接缩放、左键拖空白平移、双击贴便签；<code>edge.add</code> 连带箭头中文标签，<code>canvas.arrange</code> 自动拓扑分层，批注有新结论时红心 <code>♥</code> 闪烁提示。</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/flow-checklist.png" alt="勾选式流程台：取消百分比，Agent 通过 flow.check 直接打勾，人类可随时点击左侧圆圈修改" />
      <p><b>勾选式流程清单</b>：去掉让人手控的百分比，Agent 每完成一步调 <code>flow.check</code> 打勾（<code>✓</code>），进度条按 <code>已完成 X / Y 项</code> 真实计算。</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/learn-desk-math.png" alt="学习区讲义台：完全离线渲染 Markdown 表格、可复制代码块、数学公式与矢量 SVG" />
      <p><b>学习区讲义台（零外网离线渲染）</b>：Agent 直接把章节讲义、表格、代码块、LaTeX 公式和内嵌 SVG 贴进同一文档；锁定（<code>423</code>）后防误覆盖。</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/narrow-sidebar.png" alt="420px 窄侧边栏自适应布局：左栏收起为抽屉、隐藏小地图、无横向溢出" />
      <p><b>窄侧边栏适配（≤ 720px）</b>：放进 IDE 右侧边栏时自动收起左栏改成抽屉、隐藏小地图、紧凑顶栏，实测 <code>420×820</code> 零横向溢出。</p>
    </td>
  </tr>
</table>

---

## 可验证能力

| 维度 | 当前版本实测规格 | 说明 |
|---|---|---|
| **运行时依赖** | `0` 个 npm 第三方包 | 纯 Node 18+ 原生 HTTP + 原生浏览器 JS/CSS（含离线公式/Markdown 渲染器） |
| **动作总线** | `44` 个统一动作（`invoke()`） | 涵盖画布卡片（`note/image/preview/svg`）、带标连线、自动分区、拓扑排版、文档与勾选清单 |
| **MCP 工具** | `11` 个 stdio JSON-RPC 工具 | `studio_projects` / `ui` / `invoke` / `feedback` / `brief` / `open` / `export` 等 |
| **权限隔离** | `403` / `423` 硬门禁 + CSP 沙箱 | 关单（`mark.resolve`）与锁文档（`doc.setStatus`）仅人可执行；`preview` HTML 走 `sandbox="allow-scripts"` |
| **自由模式操作** | 零工具切换完成 95% 操作 | 滚轮直接缩放、`1` 恢复 `1:1`、`0` 适应全板、点击原型进入交互、`Esc` 退出 |

### 与常见形态的差异（克制对比）

> 交互灵感借鉴自 Figma / Miro 的无限画布与 Claude Artifacts 的实时预览隔离；区别只在于把控制权直接接进本地文件系统与 Agent MCP 协议。

| 对比项 | 纯聊天框 + Artifacts | 通用白板（Figma / Miro） | **agent工作室** |
|---|---|---|---|
| **多方案并排 + 批注归档** | 随对话滚走，难横比 | 强，但 LLM 看不懂 | 方案卡带 `kept/rejected` + 锚点批注，直接编译成 `studio_feedback` |
| **Agent 操控方式** | 复制粘贴或重生成整段 | 需看截图或复杂插件 | `studio_ui` 机器清单 + `studio_invoke` 直接增改、连线与分层排版 |
| **多 Agent 接手成本** | 重读千行聊天记录 | 人工口头转述 | 一键导出 `studio_brief`（含工作区产出 + 学习区架构导图与讲义） |
| **数据归属** | 云端会话里 | 第三方云端 | 本机 `studio-data/projects/<id>/` 明文 JSON + 资产文件 |

---

## 30 秒启动

需要 **Node 18+**，不需要 `npm install`：

```powershell
git clone https://github.com/huanweide/agent-studio.git
cd agent-studio
node server.mjs
```

浏览器打开 **<http://127.0.0.1:8780/>**。可选写入演示项目（含可交互小说阅读器风格选型与正态分布交互讲义）：

```powershell
node scripts/seed-demo.mjs
```

### 接入 MCP（让你的 Agent 直接操作工作台）

把下面配置写入你的 MCP 客户端（如 `~/.gemini/config/mcp_config.json`）：

```json
{
  "mcpServers": {
    "agent-studio": {
      "command": "node",
      "args": ["<你的绝对路径>/agent-studio/mcp.mjs"],
      "env": {
        "STUDIO_URL": "http://127.0.0.1:8780",
        "STUDIO_AUTHOR": "Antigravity"
      }
    }
  }
}
```

也可以直接走命令行或 HTTP：

```powershell
node agent.mjs ui <项目名或id>        # 读取当前屏幕控件清单
node agent.mjs feedback <项目>        # 汇总人的保留/否决与待处理批注
node agent.mjs brief <项目>           # 生成跨 Agent 交接速览
node agent.mjs open <项目> --view     # 推导航信号或拉起全屏独立视图
```

---

## 架构与数据流

```text
人（浏览器 / 侧边栏）── POST /action ──┐
                                       ├──▶ server.mjs :: invoke() ──▶ studio-data/projects/<pid>/
Agent（MCP / CLI）  ── POST /agent  ──┘       │                         ├── project.json
       ▲                                      │                         ├── state.json（唯一真相）
       └── GET /ui · /feedback · /brief ──────┘                         ├── events.jsonl（只追加流水）
                                              ▼                         └── assets/ + exports/
                                     /p/:pid/raw/*.html（CSP 沙箱隔离）
                                     /view/:pid/:itemId（全屏查看与缩放）
```

<details>
<summary>展开查看：仓库目录结构 &amp; 11 个 MCP 工具清单</summary>

```text
agent-studio/
├── server.mjs               # HTTP 服务、invoke() 动作总线、拓扑排版、feedback/brief/liveNav
├── agent.mjs                # CLI 客户端（15 条命令）
├── mcp.mjs                  # MCP stdio JSON-RPC 服务（11 个工具）
├── lib/
│   ├── store.mjs            # 原子写与项目目录管理
│   ├── templates.mjs        # 6 个模板（canvas / review / desk / flow / studio / study）
│   └── capabilities.mjs     # 44 个动作能力目录与参数规范
├── public/
│   ├── index.html           # 侧边栏（工作区 / 学习区）+ 画布 / 文档 / 流程视图
│   ├── styles.css           # 暖纸风格、红心脉冲、文档公式排版、<=720px 窄屏抽屉
│   ├── render-md.js         # 零依赖离线 Markdown / 代码块 / LaTeX 公式 / 安全 SVG 渲染器
│   └── app.js               # 自由模式交互、增量 DOM 复用、liveNav 自动跳转
└── scripts/
    ├── art.mjs              # SVG 意象图生成器
    ├── seed-demo.mjs        # 演示种子生成
    └── verify.mjs           # 协议 / 403-423 / MCP / 双视口 Playwright 回归测试
```

**11 个 MCP 工具**：`studio_projects` · `studio_templates` · `studio_capabilities` · `studio_create_project` · `studio_state` · `studio_ui` · `studio_invoke` · `studio_feedback` · `studio_brief` · `studio_open` · `studio_export`。

</details>

---

## 常见边界

- **本身不含大模型权重**：`agent-studio` 是工作空间与协议底座，连接你本地的 Antigravity / Codex / Claude 等 MCP 客户端干活；内置「演示」开关默认关闭，仅用于无外部模型时体验回复。
- **不直接读取外网 CDN**：公式、代码块与 SVG 全部本地离线渲染；`preview` HTML 强制走 `sandbox="allow-scripts"`，确保不可信原型脚本无法读取工作台宿主。
- **回归测试**：在服务运行状态下执行 `node scripts/verify.mjs`，可复现全部协议、权限、MCP 与双视口浏览器检查。

## License

[MIT](LICENSE)
