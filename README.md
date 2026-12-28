<div align="center">

**简体中文** | [English](README.en.md)

# agent工作室 (Agent Studio)

**让人和 AI Agent 共用一块本地优先的无限画布：声明式活报告 + 自增长提示词图书馆 + 17 工具极速 MCP，零 npm 依赖。**

[![CI](https://github.com/huanweide/agent-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/huanweide/agent-studio/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/Release-v2.0.0-111827?style=flat-square)](https://github.com/huanweide/agent-studio/releases)
[![Node](https://img.shields.io/badge/Node-18%2B-059669?style=flat-square)](#-30-秒启动)
[![Dependencies](https://img.shields.io/badge/Dependencies-0-4F46E5?style=flat-square)](#-诚实能力边界)
[![MCP](https://img.shields.io/badge/MCP-17_Tools-2563EB?style=flat-square)](#-接入任意-mcp-agent)
[![M8ven Score](https://m8ven.ai/badge/mcp/huanweide-agent-studio-vxe4vq?v=bab39f043bfbfefac633176b16c0491a)](https://m8ven.ai/mcp/huanweide-agent-studio-vxe4vq?s=readme)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-10B981?style=flat-square)](CONTRIBUTING.md)
[![License](https://img.shields.io/badge/License-MIT-6B7280?style=flat-square)](LICENSE)

<br>

<img src="docs/screenshots/v2-hero-zh.png" alt="agent工作室 v2.0 极简现代白主界面：无限画布、活报告、提示词概念图书馆与中英切换" />

[30 秒启动](#-30-秒启动) · [实测提速基准](#-实测提速基准) · [实机效果](#-实机效果) · [接入 MCP](#-接入任意-mcp-agent) · [English](README.en.md)

</div>

---

> **它不是另一个聊天窗口。** 人类在**极简现代白（Precision Mono）**的无限画布上直接点选、拍板、批注；AI Agent（Antigravity、Claude Code、Codex、Cursor）通过 **17 个 MCP 工具** 走同一条 `invoke()` 总线——零截图猜意图、零构建步骤、零 npm 安装，100% 本地明文 JSON。内置 **`EN / 中`** 一键双语切换（默认简体中文，URL 加 `?lang=en` 直达英文）。

## 为什么开发者愿意点 Star

| 每天都能遇到的痛点 | agent工作室 v2.0 的解法 |
|---|---|
| **200 行聊天记录瀑布流**，方案对比极其费眼 | 把多个方案并排摊开在无限画布上，一键 **采纳 / 退回** + 锚点批注，自动汇总回 `studio_feedback` |
| **一次性裸 HTML 报告**，费 token、样式打架、点不动 | **原生声明式活报告（Living Reports）**：11 种交互式 JSON 区块、行级拍板、块级批注与自动 `v1 → v2` Diff |
| **900ms 轮询 + 20 次串行 MCP 调用**，拖泥带水 | **4.9ms SSE 推送**、**原子批事务 `studio_batch`**（`$ref` 链式引用 + 失败全量回滚）、**事件唤醒**与**按需投影**（省 **`99.1%`** 上下文） |
| **向 AI 提需求记不住专业词**，反复形容「那种磨砂玻璃感」 | 内置**自增长提示词概念图书馆**：玻璃态、悬浮态、渐进式披露等 10 条高频概念，**全部配离线可玩小效果 + 一键复制提示词** |

---

## 实测提速基准

以下全部数字直接来自 `node scripts/perf-protocol-test.mjs` 实测（已纳入 `npm run check` 门禁）：

| 指标 | 升级前（v1.6） | 升级后（v2.0） | 提升 |
|---|---|---|---|
| **状态同步延迟**（轮询 → SSE 长连接） | `900 ms` | **`4.9 ms`** | **约 183× 更快** |
| **20 步建板**（10 卡 + 9 连线 + 1 分区） | 20+ 次请求/写盘 | **`1 次 / 31.2 ms`** | 原子回滚 0 残留 |
| **feedback 唤醒延迟**（忙等 → 事件流） | `750 ms` | **`78.2 ms`** | **约 9.6× 更快** |
| **state 摘要投影体积**（按需投影） | `76,969 B` | **`688 B`** | **`-99.1%` 上下文** |
| **`studio_invoke` 工具描述**（Schema 瘦身） | `2,911 字` | **`270 字`** | **`-90.7%` 开销** |
| **运行时 npm 第三方依赖** | `0` | **`0`** | 纯 Node.js ≥ 18 标准库 |

---

## 实机效果

### 1. 原生声明式活报告（淘汰一次性裸 HTML 报告）

<table>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/v2-living-report-zh.png" alt="原生声明式活报告：KPI 对比、可拍板决策矩阵、左右拉帘对比与块级批注" />
      <p><b>11 种原生声明式 JSON 区块</b>：<code>kpi-strip</code>、<code>compare-table</code>、<code>diff-viewer</code>、<code>timeline-flow</code>、<code>evidence-grid</code>、<code>interactive-chart</code>、<code>callout-verdict</code>、<code>param-sandbox</code>、<code>code-spotlight</code>、<code>decision-gate</code>、<code>markdown</code>。在任意一行点击 <b>采纳 / 退回 / 贴批注</b> 会直接回写 <code>studio_feedback</code>，Agent 立刻知道该改哪一行；版本快照自动生成 <code>v1 → v2</code> Diff。</p>
    </td>
  </tr>
</table>

### 2. 自增长「提示词概念」图书馆（跨项目越用越厚）

<table>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/v2-prompt-library-zh.png" alt="自增长提示词概念图书馆：玻璃态彩球磨砂滑块互动小效果、大白话解释与一键复制标准提示词" />
      <p>内置 <b>10 条高频提示词概念</b>（玻璃态、悬浮态、渐进式披露、手风琴与抽屉、命令面板、乐观更新、视口剔除、声明式界面、服务端推送 SSE、原子批事务），<b>10/10 配离线可玩 <code>srcdoc</code> 互动小效果</b>。支持别名搜索（搜「毛玻璃」命中「玻璃态」）、大白话解释、一键复制标准提示词、三态掌握度与个人笔记，并可通过 <code>studio_library</code> 与 <code>learn.collect</code> 跨项目自动去重沉淀。</p>
      <p>同步搭载全局 <b><code>Ctrl+K / Cmd+K</code> 命令面板</b>、50 步 <b><code>Ctrl+Z / Ctrl+Shift+Z</code> 撤销重做</b>、40+ 卡片自动视口剔除、深空暗色主题与一键 <b><code>EN / 中</code></b> 切换。</p>
    </td>
  </tr>
</table>

### 3. 架构图谱与多 Agent 工作树协作

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/atlas-main.png" alt="架构图谱三栏脑图：工位到功能到代码块、构想与实拍对照" />
      <p><b>架构图谱</b>：三栏联动「工位 → 功能 → 代码块 / 构想 / 实拍对照」。当 ≥2 个 Agent 同时涉及同一张代码卡时，自动标出共享点并在卡下留出对齐通道。</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/collab-stations.png" alt="多 Agent 工位卡与工作树防踩踏保护" />
      <p><b>工作树防踩踏</b>：每个 Agent 各自声明负责路径与工作区。越界写入直接返回 <code>409</code> 并附带可读的 <code>explain/hint</code> 提示；对接即时生效，支持确认或退回还原。</p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="240" align="center" valign="middle">
      <img src="docs/screenshots/narrow-sidebar.png" width="220" alt="420x820 IDE 窄侧栏零横向溢出适配" />
    </td>
    <td valign="middle">
      <h3>IDE 窄侧栏模式（≤ 720px）</h3>
      <p>直接塞进 Antigravity、VS Code、Cursor 的侧边栏浏览器里即可使用：自动收起左栏成抽屉、隐藏小地图，实测 <code>420×820</code> 视口零横向溢出。</p>
    </td>
  </tr>
</table>

---

## 30 秒启动

只需要 **Node.js 18+**，无需 `npm install`，无需构建步骤：

```bash
git clone https://github.com/huanweide/agent-studio.git
cd agent-studio
node server.mjs
```

打开 **<http://127.0.0.1:8780/>**（英文直达：<http://127.0.0.1:8780/?lang=en>，顶栏随时点 `EN / 中` 一键切换）。

可选：注入演示种子数据 `node scripts/seed-demo.mjs`。

---

## 接入任意 MCP Agent

将以下配置加入你的 MCP 客户端（Claude Code、Cursor、Antigravity、Codex 等）：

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

### 17 个 MCP 工具（唯一真相源：[`lib/manifest.mjs`](lib/manifest.mjs)）

| 分类 | 工具 |
|---|---|
| **极速批事务与同步** | `studio_batch`（原子 `$ref` 批事务） · `studio_state`（`view=summary\|room\|atlas\|reports\|full`） · `studio_feedback`（事件唤醒） |
| **活报告与提示词库** | `studio_report`（`list/get/publish/patch/diff/decide/annotate`） · `studio_library`（自增长提示词概念 + 互动小效果） |
| **画布与多 Agent 协作** | `studio_invoke` · `studio_ui` · `studio_open` · `studio_board` · `studio_team` · `studio_upload` |
| **项目与自发现** | `studio_projects` · `studio_templates` · `studio_capabilities` · `studio_create_project` · `studio_brief` · `studio_export` |

配套 Agent Skill 规范见：[`skills/agent-studio/SKILL.md`](skills/agent-studio/SKILL.md)。

---

## 架构一览

```text
人类（浏览器 / IDE 侧栏） ── POST /action ──┐
                                              ├──▶ server.mjs :: invoke() ──▶ studio-data/ (明文 JSON)
Agent（17 MCP 工具 / CLI）── POST /batch  ──┘       │                         ├── project.json & state.json
       ▲                   ── POST /agent            │                         ├── events.jsonl（只追加）
       │                                             ▼                         └── library.json（跨项目）
       └── SSE /stream (4.9ms) · /feedback · /reports · /state?view=summary
```

---

## 诚实能力边界

| 维度 | 说明 |
|---|---|
| **运行时依赖** | `0` 个 npm 第三方包（纯 Node.js ≥ 18 + 原生 ES/CSS） |
| **内置大模型权重** | ❌ 不内置 — 专门用来把你现有的 MCP Agent 接到同一块可视画布上 |
| **数据归属** | 100% 本地明文目录（`studio-data/`），随时备份/迁移/版本管理 |
| **云同步 / 账号体系** | ❌ 不内置 — 面向单机本地优先与多 Agent 协作工作流 |

## 校验与质量门禁

```bash
npm run check           # 静态/排版/单一真相源 lint + 11 套隔离端到端测试 + verify:ci
npm run test:studio-ui  # Playwright 真机浏览器回归（图谱、提示词库 srcdoc、中文关联标签）
npm run doctor          # 本地服务与数据存储健康检查
```

所有关键规矩都固化在代码与门禁中，而非只写在文档里——见 [`AGENTS.md`](AGENTS.md) 与 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

---

<div align="center">

如果 **agent工作室** 帮你告别了漫无止境的聊天翻页和死板的裸 HTML 报告，**欢迎点一颗 ⭐ Star** —— 这能让更多开发者发现本地优先的 Agent 工具！

[MIT License](LICENSE) · [English README](README.en.md)

</div>
