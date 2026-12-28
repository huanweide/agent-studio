<div align="center">

[English](README.md) | **简体中文**

# agent工作室 (Agent Studio)

**让人和 AI Agent 共用一块本地优先的无限画布：声明式活报告 + 自增长提示词图书馆 + 17 工具极速 MCP，零 npm 依赖。**

[![CI](https://github.com/huanweide/agent-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/huanweide/agent-studio/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/Release-v2.0.0-111827?style=flat-square)](https://github.com/huanweide/agent-studio/releases)
[![Node](https://img.shields.io/badge/Node-18%2B-059669?style=flat-square)](#-30-秒启动)
[![Dependencies](https://img.shields.io/badge/Dependencies-0-4F46E5?style=flat-square)](#-能力与边界)
[![MCP](https://img.shields.io/badge/MCP-17_Tools-2563EB?style=flat-square)](#-接入-mcp-与-skill)
[![M8ven Score](https://m8ven.ai/badge/mcp/huanweide-agent-studio-vxe4vq?v=bab39f043bfbfefac633176b16c0491a)](https://m8ven.ai/mcp/huanweide-agent-studio-vxe4vq?s=readme)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-10B981?style=flat-square)](CONTRIBUTING.md)
[![License](https://img.shields.io/badge/License-MIT-6B7280?style=flat-square)](LICENSE)

<br>

<img src="docs/screenshots/v2-hero-en.png" alt="agent工作室 v2.0 方案 C 极简现代白界面：无限画布、活报告、提示词概念图书馆与中英双语切换" />

[30 秒启动](#-30-秒启动) · [实测基准](#-实测提速基准) · [实机效果](#-实机效果) · [接入 MCP](#-接入-mcp-与-skill) · [English](README.md)

</div>

---

它不是另一个聊天窗口。`agent-studio` 把每个项目存成本地明文目录，让**人的浏览器点击和 Agent 的 17 个 MCP 工具走同一条 `invoke()` 总线**——告别翻几百行聊天记录、告别丑陋且点不动的裸 HTML 报告、告别每秒轮询与 20 次串行调用。内置 **`EN / 中` 一键双语切换**（默认简体中文，URL 加 `?lang=en` 直达英文）。

## 实测提速基准

以下全部数字来自 `node scripts/perf-protocol-test.mjs` 实测（已纳入 `npm run check`）：

| 指标 | 升级前（v1.6） | 升级后（v2.0） | 变化 |
|---|---|---|---|
| **状态同步延迟**（轮询 → SSE 长连接） | `900 ms` | **`4.9 ms`** | **约 183× 更快** |
| **20 步建板**（10 卡 + 9 连线 + 1 分区） | 20+ 次请求/写盘 | **`1 次 / 31.2 ms`** | 原子回滚 0 残留 |
| **feedback 唤醒延迟**（忙等 → 事件流） | `750 ms` | **`78.2 ms`** | **约 9.6× 更快** |
| **state 摘要投影体积** | `76,969 B` | **`688 B`** | **`-99.1%` 上下文** |
| **`studio_invoke` 工具描述** | `2,911 字` | **`270 字`** | **`-90.7%` Schema** |
| **运行时 npm 第三方依赖** | `0` | **`0`** | 纯 Node ≥ 18 原生 |

---

## 实机效果

### 1. 原生声明式活报告（淘汰裸 HTML 报告）

<table>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/v2-living-report-en.png" alt="原生声明式活报告：KPI 对比、可拍板决策矩阵、原生 SVG 柱状图、左右拉帘与块级批注" />
      <p><b>11 种原生声明式 JSON 区块</b>：<code>kpi-strip</code>、<code>compare-table</code>、<code>diff-viewer</code>、<code>timeline-flow</code>、<code>evidence-grid</code>、<code>interactive-chart</code>、<code>callout-verdict</code>、<code>param-sandbox</code>、<code>code-spotlight</code>、<code>decision-gate</code>、<code>markdown</code>。点任意行的 <b>采纳 / 退回 / 贴批注</b> 直接回写 <code>studio_feedback</code>，自动生成 <code>v1 → v2</code> 版本 Diff。</p>
    </td>
  </tr>
</table>

### 2. 自增长提示词概念图书馆 + 全局 `Ctrl+K` 命令面板

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/v2-prompt-library-en.png" alt="自增长提示词概念图书馆：玻璃态模糊滑块互动小效果、大白话解释与一键复制给 AI 的提示词" />
      <p><b>提示词概念图书馆（跨项目越用越厚）</b>：内置 10 条高频提示词概念（玻璃态、悬浮态、渐进式披露、手风琴与抽屉、命令面板、乐观更新、视口剔除、声明式界面、SSE、原子批事务），<b>全部配离线可玩小效果</b>。支持别名搜（如搜「毛玻璃」命中「玻璃态」）、一键复制标准提示词、三态掌握度与个人笔记，并自动从 <code>learn.collect</code> / <code>studio_library</code> 去重增长。</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/v2-cmdk-en.png" alt="全局 Ctrl+K 命令面板：模糊搜索项目、空间、活报告、提示词概念与快捷动作" />
      <p><b>极简现代白 + <code>Ctrl+K</code> + <code>Ctrl+Z</code></b>：一键切换中英双语与深空暗色；超过 40 张卡自动开启视口剔除保障流畅度；50 步撤销重做命令栈。</p>
    </td>
  </tr>
</table>

### 3. 架构图谱与多 Agent 工作树协作

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/atlas-main.png" alt="架构图谱三栏脑图" />
      <p><b>架构图谱</b>：三栏「工位 → 功能 → 代码块 / 构想 / 实拍对照」，共享代码卡自动提醒双方 <code>agent.msg</code> 对齐分工。</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/collab-stations.png" alt="多 Agent 工位卡与工作树保护" />
      <p><b>工作树防踩踏</b>：各自声明负责路径与工作区，越界写返回 <code>409</code> 并附解释与建议；对接即时生效、支持退回还原。</p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="240" align="center" valign="middle">
      <img src="docs/screenshots/narrow-sidebar.png" width="220" alt="420x820 窄侧栏零横向溢出适配" />
    </td>
    <td valign="middle">
      <h3>IDE 窄侧栏适配（≤ 720px）</h3>
      <p>放进 Antigravity / VS Code / Cursor 侧边栏自动收起左栏成抽屉、隐藏小地图，实测 <code>420×820</code> 零横向溢出。</p>
    </td>
  </tr>
</table>

---

## 30 秒启动

需要 **Node.js 18+**，无需 `npm install`：

```bash
git clone https://github.com/huanweide/agent-studio.git
cd agent-studio
node server.mjs
```

打开 **<http://127.0.0.1:8780/>**（英文直达：<http://127.0.0.1:8780/?lang=en>，顶栏随时点 `EN / 中` 切换）。

---

## 接入 MCP 与 Skill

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

- **17 个 MCP 工具**（唯一正本 [`lib/manifest.mjs`](lib/manifest.mjs)）：`studio_projects`、`studio_templates`、`studio_capabilities`、`studio_create_project`、`studio_upload`、`studio_state`、`studio_ui`、`studio_invoke`、`studio_batch`、`studio_report`、`studio_library`、`studio_feedback`、`studio_brief`、`studio_open`、`studio_export`、`studio_board`、`studio_team`。
- **Skill 规范**：[`skills/agent-studio/SKILL.md`](skills/agent-studio/SKILL.md)
- **协作与贡献**：[`CONTRIBUTING.md`](CONTRIBUTING.md)

## 能力与边界

| 项 | 状态 |
|---|---|
| 运行时依赖 | `0` 个 npm 第三方包 |
| 内置大模型权重 | ❌ 不内置（作为协作底座接你的现有 Agent） |
| 数据归属 | 100% 本地明文目录 `studio-data/` |
| 工程校验 | `npm run check`（lint + 11 套隔离测试 + `verify:ci`）& `npm run test:studio-ui` |

<div align="center">

如果 **agent工作室** 帮你告别了漫无止境的聊天翻页和死板报告，欢迎点一颗 ⭐ **Star** 支持！

[MIT License](LICENSE) · [English README](README.md)

</div>
