<div align="center">

[简体中文](README.md) | English

# agent-studio (`agent工作室`)

**An infinite canvas & MCP workspace shared by humans and AI agents — zero screenshots, zero dependencies, local-first.**

[![Release](https://img.shields.io/badge/Release-v1.6.0-1D9E75?style=flat-square)](https://github.com/huanweide/agent-studio/releases/tag/v1.6.0)
[![Node](https://img.shields.io/badge/Node-18%2B-3B372E?style=flat-square)](#-30-second-quick-start)
[![Dependencies](https://img.shields.io/badge/Dependencies-0-5B4BD6?style=flat-square)](#-verified-capabilities--boundaries)
[![MCP](https://img.shields.io/badge/MCP-13_Tools-2F6FEB?style=flat-square)](#-install-agent-skill--mcp)
[![Skill](https://img.shields.io/badge/Skill-Ready-C2501F?style=flat-square)](skills/agent-studio/SKILL.md)
[![License](https://img.shields.io/badge/License-MIT-6E6A5E?style=flat-square)](LICENSE)

<br>

![agent-studio walkthrough showing the free-mode canvas with labeled arrows and live UI previews, checklist flow board, offline math/code study desk, and SVG architecture mindmap](docs/screenshots/hero-demo.gif)

[Download Release](https://github.com/huanweide/agent-studio/releases/latest) · [Install Skill](#-install-agent-skill--mcp) · [Live Views](#-live-views) · [Quick Start](#-30-second-quick-start) · [Capabilities](#-verified-capabilities--boundaries) · [Checks & CLI](#-engineering-checks--cli)

</div>

---

Instead of trapping artifacts inside a scrolling chat thread, `agent-studio` stores each project in a plain local directory and routes **both human clicks and agent MCP calls through the same `invoke()` bus** — humans review directly on the canvas while agents inspect `studio_ui` and `studio_feedback` without taking screenshots. **With several agents in parallel, each stays inside its own worktree**: categories, declared paths/rooms, out-of-scope writes rejected with an explanation, and handoffs that take effect instantly while awaiting confirmation. **The Architecture Atlas puts structure before prose**: feature cards link to code-block cards (short path + one-line "what this block does"), interactive HTML mock cards, and concept-vs-actual comparison cards. Surfaces show only short fields; clicking a card reveals `path:lines`, code snippets, live HTML, full comparison images and diffs. When two agents' features point at the same code block, both are notified to align ownership via `agent.msg`.

## Who Is This For

| If you want to… | Start here | What happens |
|---|---|---|
| **Compare live UI prototypes side by side** | Create a `review` or `studio` project | Agents place sandboxed HTML previews on the canvas; you mark `✓ Keep` / `✕ Reject` and pin notes |
| **Graph architecture & hand off across agents** | Add cards → `edge.add` → `canvas.arrange` | Server lays out DAG layers with labeled arrows, wraps zones, and compiles `studio_brief` |
| **Learn while building (docs, math, mindmaps)** | Open the blue **Learn** section or `study` template | Offline Markdown, tables, copyable code, LaTeX math, and zoomable SVG mindmaps |
| **Architecture atlas (v1.6.0)** | Top-bar **图谱 / Atlas** → `atlas.node` + `atlas.link` | Four built-in card kinds — `feature`, `code` (`path:lines` + snippet), `mock` (interactive HTML), `result` (concept vs actual screenshot). Surfaces show short fields only; clicking reveals details. Shared cards notify both owners to align via `agent.msg` |
| **Collaboration order (v1.5.0)** | `agent.update` category + `worktree {paths, rooms}` | Each agent declares its own paths/rooms; writing into another agent's worktree returns `409` with `explain`/`hint` and logs a studio notice; `agent.checkScope` self-checks ownership; `agent.handoff` takes effect instantly (pending confirm via `agent.handoffAck`); failed actions leave notices (`notice.list` / `notice.ack`) |
| **Architecture atlas (v1.6.0)** | Top-bar **图谱 / Atlas** → `atlas.node` cards + `atlas.link` | Three-column map: who → feature → code block / interactive HTML mock / concept-vs-actual result. Surfaces keep only short fields; clicking opens `path:lines`, code snippets, live sandboxed HTML, full comparison images and diffs. Shared cards auto-notify both owners to align via `agent.msg` |
| **Track agent progress without fake percentages** | Switch to the **Flow** checklist | Agents tick stages with `flow.check` (`✓ Done`); progress bar reflects `done / total` |

---

## Live Views

### Architecture Atlas: who → feature → code block / interactive mock / actual result (v1.6.0)

<table>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/atlas-main.png" alt="Architecture atlas three-column mindmap: agents, feature cards, and code-block/mock/result cards with connector lines converging on a shared code block; the side detail shows path:lines, code snippet, shared warning and alignment messages" />
      <p><b>Atlas Main Screen (details on click)</b>: three columns — who → features → how it lands. Surfaces show only <b>title / one-line summary / short path / thumbnails / owner</b> and category color; connectors carry ownership. The shared <code>public/styles.css</code> code block is selected: only then does the right panel reveal the full <code>path:lines</code>, code snippet, change points, the "shared by 2 owners (千惠 ⇄ 青砖)" warning and three alignment messages under the card (who edits which part). The stats bar summarizes features / code blocks (new·edit) / mocks / results (aligned·diff) / shared points / messages.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/atlas-mock.png" alt="Selected interactive mock card: right panel runs the interactive HTML concept inside a sandboxed iframe, with design points and linked feature" />
      <p><b>Interactive Front-End Mock</b>: a <code>mock</code> card stores real HTML — the surface shows only a thumbnail, clicking runs it live inside a sandboxed iframe; design points, the served feature and messages sit alongside.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/atlas-compare.png" alt="Selected result comparison card: side-by-side concept mock and actual product screenshot with diff points" />
      <p><b>Concept vs Actual Product</b>: a <code>result</code> card puts the concept mock next to the real product screenshot, marks <code>aligned / diff</code>, and lists the diff points on click — no wall of prose.</p>
    </td>
  </tr>
</table>

### Multi-agent collaboration order & output ownership (v1.5.0)

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/collab-rail.png" alt="Collaboration rail showing studio notices (scope-violation 409 explanation + instant handoff notice) and pending handoff with Confirm / Return actions" />
      <p><b>Studio Notices + Instant Handoff</b>: Writing into another agent's worktree is rejected with <code>409</code> and logged as a studio notice carrying <code>explain</code> / <code>hint</code> (run <code>agent.checkScope</code>, then <code>agent.handoff</code>). Handoff takes effect instantly and stays pending until the receiver hits <b>Accept</b> or <b>Return</b> (which restores both sides).</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/collab-stations.png" alt="Right-rail station cards showing category chips (美术/前端/后端), current task, progress bar, worktree paths and rooms, output counts and handoff state" />
      <p><b>Station Cards: Category · Worktree · Live State</b>: Every agent declares a category (统筹 / 前端 / 后端 / 策划 / 美术 / 测试 / 通用) and a worktree (<code>paths</code> + <code>rooms</code>; rooms it creates join automatically). Cards show progress, pinned card, output count, kept marks and handoff state.</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/collab-outputs.png" alt="Outputs overview grouped by author: cards and docs carry author attribution and reviewer, filterable by kind and review state, searchable and jump-to-item" />
      <p><b>Outputs Overview (grouped by author)</b>: Every card and doc records <code>author</code>; kept/rejected marks record who reviewed them. Group by author, filter by kind (note / preview / doc / image / SVG) and review state, search and jump straight to the item. Outputs need no confirmation; the red dot + sound only fire for <code>agent.ask {to:"主人"}</code> or decisions waiting on you.</p>
    </td>
  </tr>
</table>

### Canvas, Flow & Learn Zone

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/hero-canvas.png" alt="Free-mode canvas with labeled DAG arrows, semantic zones, sandboxed UI previews, and pulsing heart feedback badges" />
      <p><b>Free-Mode Canvas</b>: Scroll directly to zoom, drag blank space to pan, double-click to drop a note. Agents connect cards with labeled arrows, auto-layout DAGs, and trigger pulsing <code>♥</code> badges on pending feedback.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/flow-checklist.png" alt="Agent-driven checklist flow view showing completed checkmarks without percentage guessing" />
      <p><b>Agent Checklist Flow</b>: No invented percentages. Agents check off stages via <code>flow.check</code> while humans retain one-click override on any stage circle.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/learn-desk-math.png" alt="Offline study desk rendering Markdown tables, syntax-styled code blocks, and LaTeX formulas" />
      <p><b>Offline Study Desk</b>: Zero external CDN calls. Renders Markdown tables, copyable code blocks, LaTeX equations, and sanitized inline SVGs; locking a doc returns <code>423</code> to agents.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/learn-mindmap.png" alt="Learn-zone architecture diagram and SVG mindmap with standalone zoomable view" />
      <p><b>Architecture & SVG Mindmaps</b>: Agents embed crisp diagrams with <code>kind: "svg"</code> in the Learn section; pan/zoom right on the canvas or pop open a standalone full-screen view.</p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="250" align="center" valign="middle">
      <img src="docs/screenshots/narrow-sidebar.png" width="220" alt="Responsive 420x820 narrow IDE side-pane layout with collapsed drawer and zero horizontal overflow" />
    </td>
    <td valign="middle">
      <h3>IDE Side-Pane Friendly (≤ 720px)</h3>
      <p>Fits cleanly inside Antigravity / VS Code / Cursor side-pane webviews without breaking layout:</p>
      <ul>
        <li><b>Auto-collapsed drawer</b>: Sidebar tucks away into a one-tap slide-out drawer</li>
        <li><b>Decluttered canvas</b>: Hides the minimap and tightens the top bar automatically</li>
        <li><b>Verified zero overflow</b>: Playwright checks confirm <code>scrollWidth &lt;= innerWidth</code> at <code>420×820</code></li>
      </ul>
    </td>
  </tr>
</table>

---

## Verified Capabilities & Boundaries

| Capability | Verified Spec | Notes |
|---|---|---|
| **Runtime footprint** | `0` npm dependencies | Pure Node.js 18+ HTTP server + vanilla JS/CSS + offline Markdown/math renderer |
| **Action bus** | `44` unified actions | Canvas (`note`/`image`/`preview`/`svg`), labeled edges, zones, DAG layout, docs, checklists |
| **MCP & CLI** | `14` MCP tools · team CLI | Machine-readable `studio_ui`, `studio_feedback`, `studio_brief`, `studio_board` (one-command board screenshot + digest), plus `board`/`bg`/`doctor`/`metrics` CLI |
| **Human guardrails** | `403` / `423` + CSP `sandbox` | Agents cannot resolve marks (`403`) or edit locked docs (`423`); previews run with `sandbox allow-scripts` |
| **Observability & CI** | `/api/metrics` + GitHub Actions | Tracks p50/p95 latency, human/agent ratio & error log; PRs run `lint` + `verify:ci` |
| **Built-in LLM weights** | ❌ Not included | Connects to your existing MCP/CLI agents (Antigravity, Claude Code, Codex, Cursor) |
| **Cloud sync / multiplayer CRDT** | ❌ Not included | Single-user + multi-agent local-first storage under `studio-data/projects/<id>/` |

### How It Compares

> Inspired by Figma/Miro's spatial canvas and Claude Artifacts' isolated previews, with local filesystem ownership and native MCP control added from day one.

| Aspect | Chat + Artifacts | Generic Whiteboards | **agent-studio** |
|---|---|---|---|
| **Side-by-side selection** | Buried in scrollback | Manual copying, no agent verdict | Built-in `kept`/`rejected` + pinned marks compiled into `studio_feedback` |
| **Agent perception** | Re-reads long text history | Requires screenshots | Reads `studio_ui` JSON manifest + invokes exact button actions |
| **Multi-agent handoff** | Re-summarize manually | Export static image | One-click `studio_brief` with Work outputs + Learn architecture & notes |
| **Data ownership** | Cloud session | Proprietary cloud | Plain `project.json` / `state.json` / `events.jsonl` / `assets/` on disk |

---

## 30-Second Quick Start

Requires **Node.js 18+** (no `npm install`):

```bash
git clone https://github.com/huanweide/agent-studio.git
cd agent-studio
node server.mjs
```

Open **<http://127.0.0.1:8780/>** (optionally seed interactive demos with `node scripts/seed-demo.mjs`).

### Download Pre-packaged Release

Prefer a standalone archive without `git`? Grab **`agent-studio-v1.1.0.zip`** or **`agent-studio-skill-v1.1.0.zip`** from [**Releases v1.1.0**](https://github.com/huanweide/agent-studio/releases/tag/v1.1.0), unzip, and run `node server.mjs`.

---

## Install Agent Skill & MCP

Give your coding agent the full collaboration protocol ([`skills/agent-studio/SKILL.md`](skills/agent-studio/SKILL.md)):

```bash
# macOS / Linux (e.g. ~/.agents/skills or ~/.claude/skills)
mkdir -p ~/.agents/skills/agent-studio && curl -fsSL https://raw.githubusercontent.com/huanweide/agent-studio/main/skills/agent-studio/SKILL.md -o ~/.agents/skills/agent-studio/SKILL.md
```

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force "$HOME\.agents\skills\agent-studio" | Out-Null
Invoke-WebRequest "https://raw.githubusercontent.com/huanweide/agent-studio/main/skills/agent-studio/SKILL.md" -OutFile "$HOME\.agents\skills\agent-studio\SKILL.md"
```

Or download **`agent-studio-skill-v1.1.0.zip`** directly from [GitHub Releases](https://github.com/huanweide/agent-studio/releases/tag/v1.1.0).

### Connect via MCP

Add to your MCP client config (e.g. `mcp_config.json`):

```json
{
  "mcpServers": {
    "agent-studio": {
      "command": "node",
      "args": ["/absolute/path/to/agent-studio/mcp.mjs"],
      "env": { "STUDIO_URL": "http://127.0.0.1:8780" }
    }
  }
}
```

---

## Architecture & Data Flow

```text
Human (Browser / Side-Pane) ── POST /action ──┐
                                              ├──▶ server.mjs :: invoke() ──▶ studio-data/projects/<id>/
Agent (MCP / CLI)           ── POST /agent  ──┘       │                         ├── project.json & state.json
       ▲                                              │                         ├── events.jsonl (append-only)
       └── GET /ui · /feedback · /brief ──────────────┘                         └── assets/ & exports/
                                                      ▼
                                            /p/:id/raw/*.html (CSP sandbox)
                                            /view/:id/:itemId (standalone zoom view)
```

Human clicks and agent tool calls converge on `invoke()` (`server.mjs`), updating disk state atomically while pushing live updates to the browser and recording latency/error telemetry under `/api/metrics`.

<details>
<summary>Expand: Repository layout &amp; all 14 MCP tools</summary>

```text
agent-studio/
├── server.mjs                  # HTTP server, invoke() bus, DAG layout, /api/metrics telemetry
├── mcp.mjs                     # MCP stdio JSON-RPC server (12 tools)
├── agent.mjs                   # CLI client (19 commands including doctor / metrics / board / bg)
├── lib/                        # store.mjs, templates.mjs (6 templates), capabilities.mjs (44 actions)
├── public/                     # index.html, styles.css, render-md.js (offline MD/Math/SVG), app.js
├── skills/agent-studio/        # Open-source Agent Skill (SKILL.md)
├── .agents/skills/verify-agent-studio/  # Repo-local verification skill
├── .github/workflows/ci.yml    # GitHub Actions CI gate (lint + verify:ci)
└── scripts/                    # art.mjs, seed-demo.mjs, lint.mjs, verify.mjs, build-release.ps1
```

**14 MCP tools**: `studio_projects` · `studio_templates` · `studio_capabilities` · `studio_create_project` · `studio_state` · `studio_ui` · `studio_invoke` · `studio_feedback` · `studio_brief` · `studio_open` · `studio_export` · `studio_board` · `studio_upload` · `studio_team`.

</details>

---

## Engineering Checks & CLI

| Command | Purpose |
|---|---|
| `npm run lint` | Syntax check, version sync, secret/path leak scan, README link & aspect-ratio lock check |
| `npm run check` | Identical to CI: runs `lint` + isolated headless `verify:ci` on an ephemeral port |
| `npm run verify` | Full end-to-end suite including dual-viewport Edge Playwright assertions & screenshot updates |
| `npm run doctor` | Health check covering Node version, core files, live HTTP status, 5xx errors & project files |
| `npm run metrics` | Live dashboard: request counts, p50/p95/max latency, human vs. agent actions & recent errors |
| `npm run pack:release` | Builds clean app & standalone skill archives plus `SHA256SUMS.txt` |

- **Roadmap**: One-click SVG/PNG export on canvas zones; keyboard quick-filter for pending `♥` marks; multi-theme toggle (`Warm Paper` / `Dark Workbench`).
- **License**: [MIT](LICENSE)

<div align="center">

If `agent-studio` saves you from scrolling through endless AI chat logs, consider giving it a ⭐ **Star**!

</div>
