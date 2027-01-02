<div align="center">

**简体中文** | [English](README.en.md)

# agent工作室 (Agent Studio)

**让人和 AI Agent 共用一块本地优先的无限画布：100 项交接蓝图 + 声明式活报告 + 自增长提示词图书馆 + 17 工具极速 MCP（全中文描述）+ 三层渐进式披露 Skill，零 npm 依赖。**

[![CI](https://github.com/huanweide/agent-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/huanweide/agent-studio/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/Release-v2.1.1-111827?style=flat-square)](https://github.com/huanweide/agent-studio/releases)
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

| 每天都能遇到的痛点 | agent工作室 v2.1.1 的解法 |
|---|---|
| **200 行聊天记录瀑布流**，方案对比极其费眼 | 把多个方案并排摊开在无限画布上，一键 **采纳 / 退回** + 锚点批注，自动汇总回 `studio_feedback` |
| **多 Agent 交接总是漏存档/吃书/忘贴证据** | 内置 **100 种项目交接蓝图库**（游戏 25 · 小说 25 · 工程 25 · 协作 25），一键筛选勾选并生成可拍板活报告 |
| **一次性裸 HTML 报告**，费 token、样式打架、点不动 | **原生声明式活报告（Living Reports）**：11 种交互式 JSON 区块（`markdown` 完整排版）、安全表达式沙箱、行级拍板与字段级 Diff |
| **900ms 轮询 + 批事务半途失败留幽灵数据** | **SSE 实时推送** + **真原子批事务 `studio_batch`**（事件/资产/`ui.set` 延迟落盘、出错 100% 回滚、未定义 `$ref` 400）+ **按需投影**（省 **`99.1%`** 上下文） |
| **并发写丢数据、暗色对比度看不清、窄屏挤爆** | 跨进程 `withFileLock` + Windows `EPERM` 重试、SVG/demo `sandbox` + 跨站写 `403`、WCAG AA 暗色对比度（`6.29:1`）、`420px` 溢出菜单 |
| **向 AI 提需求记不住专业词** | 内置**自增长提示词概念图书馆**：玻璃态、悬浮态、渐进式披露等高频概念，**离线可玩小效果 + 编辑/删除 + 一键插画布** |
| **文档写错对象、保存失败却污染下次、旧响应覆盖新画面** | **v2.1.1 保护写入**：过期文档编号 `404` 拒写、单步事务失败全回滚 + 中断恢复重放、统一接收层旧响应不回跳（详见 [Release v2.1.1](https://github.com/huanweide/agent-studio/releases/tag/v2.1.1)） |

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

### 1. 100 种项目交接 Agent 报告蓝图库（v2.1.0 新特性）

<table>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/v21-handoff-100-zh.png" alt="100 种项目交接 Agent 报告蓝图库：游戏制作 25、小说创作 25、软件工程 25、跨类多 Agent 25" />
      <p>正本位于 <code>lib/handoff-catalog.mjs</code>，打通 <b>HTTP API + MCP <code>studio_report {op:"catalog"|"preset"}</code> + 活报告 UI + Markdown 手册</b>五处同源。覆盖 <b>游戏制作（G01–G25）</b>、<b>小说创作（N01–N25）</b>、<b>软件工程（E01–E25）</b>、<b>跨类多 Agent 治理（C01–C25）</b>，支持关键词检索、进度勾选、复制 Markdown 与一键生成当前项目的交接验收活报告。</p>
    </td>
  </tr>
</table>

### 2. 原生声明式活报告 & 学习区三栏讲义台

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/v2-living-report-zh.png" alt="原生声明式活报告：KPI 对比、可拍板决策矩阵、左右拉帘对比与块级批注" />
      <p><b>11 种原生声明式 JSON 区块</b>（<code>markdown</code> 完整渲染、安全表达式 <code>param-sandbox</code>、字段级 Diff、仅看未决、复制 MD、独立页深暗主题与 toast 完备）。暗色激活按钮实测对比度 <b>6.29:1</b>（WCAG AA）。</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/v21-desk-study-zh.png" alt="全新三栏现代讲义台：左侧知识索引、中间讲义公式、右侧 AI 助教与成长足迹" />
      <p><b>全新三栏学习区讲义台</b>：左侧知识索引与筛选、中间讲义与 LaTeX 公式、右侧 AI 助教气泡与成长足迹，浅色/暗色双皮肤统一，彻底告别原生裸控件。</p>
    </td>
  </tr>
</table>

### 3. 自增长「提示词概念」图书馆（跨项目越用越厚）

<table>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/v2-prompt-library-zh.png" alt="自增长提示词概念图书馆：玻璃态彩球磨砂滑块互动小效果、大白话解释与一键复制标准提示词" />
      <p>内置 <b>10 条高频提示词概念</b>（玻璃态、悬浮态、渐进式披露、手风琴与抽屉、命令面板、乐观更新、视口剔除、声明式界面、服务端推送 SSE、原子批事务），<b>10/10 配离线可玩 <code>srcdoc</code> 互动小效果</b>。支持别名搜索（搜「毛玻璃」命中「玻璃态」）、大白话解释、一键复制标准提示词、三态掌握度与个人笔记，并可通过 <code>studio_library</code> 与 <code>learn.collect</code> 跨项目自动去重沉淀。</p>
      <p>同步搭载全局 <b><code>Ctrl+K / Cmd+K</code> 命令面板</b>、50 步 <b><code>Ctrl+Z / Ctrl+Shift+Z</code> 撤销重做</b>、40+ 卡片自动视口剔除、深空暗色主题与一键 <b><code>EN / 中</code></b> 切换。</p>
    </td>
  </tr>
</table>

### 4. 架构图谱与多 Agent 工作树协作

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
| **活报告与交接蓝图** | `studio_report`（`list/get/publish/patch/diff/decide/annotate/catalog/preset`，内置 100 项交接蓝图） · `studio_library`（单条/批量 `upsert` + 互动小效果 + 编辑删除） |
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
npm run check:live      # 只读核对本机 8780 的版本、前后端指纹和项目目录
npm run check           # 本机先核对常驻实例，再运行隔离测试。CI 用临时副本复现版本与数据错误
npm run verify          # 临时项目、独立端口、双视口浏览器，截图默认写入系统临时目录
npm run test:studio-ui  # Edge 页面、评审、助手交付及旧标签页刷新
npm run doctor          # 本地服务与数据存储健康检查
```

服务在启动时固定界面文件。修改代码后重启服务，再运行 `npm run check:live`。如果报告索引不一致，先保留原目录，核对是否有另一个进程使用了同一份数据。

关键规则都固化在代码与门禁中，而非只写在文档里——见 [`AGENTS.md`](AGENTS.md) 与 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

---

<div align="center">

如果 **agent工作室** 帮你告别了漫无止境的聊天翻页和死板的裸 HTML 报告，**欢迎点一颗 ⭐ Star** —— 这能让更多开发者发现本地优先的 Agent 工具！

[MIT License](LICENSE) · [English README](README.en.md)

</div>
