<div align="center">

[简体中文](README.md) | **English**

# Agent Studio

**Local-first infinite canvas, 100-item agent handoff blueprints, declarative Living Reports, and 17-tool MCP workspace for humans & AI agents — zero npm dependencies.**

[![CI](https://github.com/huanweide/agent-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/huanweide/agent-studio/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/Release-v2.1.1-111827?style=flat-square)](https://github.com/huanweide/agent-studio/releases)
[![Node](https://img.shields.io/badge/Node-18%2B-059669?style=flat-square)](#-30-second-quickstart)
[![Dependencies](https://img.shields.io/badge/Dependencies-0-4F46E5?style=flat-square)](#-honest-boundaries)
[![MCP](https://img.shields.io/badge/MCP-17_Tools-2563EB?style=flat-square)](#-connect-any-mcp-agent)
[![M8ven Score](https://m8ven.ai/badge/mcp/huanweide-agent-studio-vxe4vq?v=bab39f043bfbfefac633176b16c0491a)](https://m8ven.ai/mcp/huanweide-agent-studio-vxe4vq?s=readme)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-10B981?style=flat-square)](CONTRIBUTING.md)
[![License](https://img.shields.io/badge/License-MIT-6B7280?style=flat-square)](LICENSE)

<br>

<img src="docs/screenshots/v2-hero-en.png" alt="Agent Studio v2.0 Precision Mono Workspace: infinite canvas, interactive cards, Living Reports, Prompt Library, and EN/ZH switcher" />

[30-Second Quickstart](#-30-second-quickstart) · [Benchmarks](#-measured-benchmarks) · [Showcase](#-feature-showcase) · [Connect MCP](#-connect-any-mcp-agent) · [简体中文](README.md)

</div>

---

> **Not another chat box.** Humans click in a **Precision Mono** infinite canvas; AI agents (Antigravity, Claude Code, Codex, Cursor) call the exact same `invoke()` bus over **17 MCP tools** — zero screenshots, zero build step, zero npm installs, 100% local plain-text JSON.

## Why Developers Star Agent Studio

| Pain you feel every day | How Agent Studio v2.0 solves it |
|---|---|
| **200-line chat walls** make comparing UI options painful | Lay out options side-by-side on an infinite canvas with one-click `Accept / Reject` & anchored annotations compiled into `studio_feedback` |
| **Throwaway raw HTML reports** burn tokens & clash with themes | **Declarative Living Reports** (A2UI-style JSON blocks): 11 native interactive components, inline decisions, block annotations & automatic `v1 → v2` Diff |
| **900ms polling & 20x serial MCP round-trips** feel sluggish | **4.9ms SSE push**, **atomic `studio_batch`** (`$ref` chaining + full rollback), **event-driven wakeup**, and **state projection** (`-99.1%` payload) |
| **Hard to remember UI/architecture terms when prompting AI** | Built-in **Self-Growing Prompt Concept Library** with live offline interactive demos (Glassmorphism, Hover Elevation, Progressive Disclosure, SSE, Batch Tx…) |

---

## Measured Benchmarks

All numbers below come directly from `node scripts/perf-protocol-test.mjs` (included in `npm run check`):

| Metric | Before (v1.6) | After (v2.0) | Improvement |
|---|---|---|---|
| **State Sync Latency** (polling → SSE) | `900 ms` | **`4.9 ms`** | **~183× faster** |
| **20-Op Board Build** (10 cards + 9 edges + 1 zone) | 20+ HTTP / disk writes | **`1 tx / 31.2 ms`** | Atomic rollback on error |
| **Feedback Wakeup** (busy wait → event stream) | `750 ms` | **`78.2 ms`** | **~9.6× faster** |
| **State Summary Payload** (projection) | `76,969 B` | **`688 B`** | **`-99.1%` context tokens** |
| **`studio_invoke` Tool Description** | `2,911 chars` | **`270 chars`** | **`-90.7%` schema overhead** |
| **Runtime npm Dependencies** | `0` | **`0`** | Pure Node.js ≥ 18 stdlib |

---

## Feature Showcase

### 0. 100-Item Agent Handoff Blueprints (New in v2.1.0)

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/v21-handoff-100-zh.png" alt="100-Item Agent Handoff Blueprints: Game 25, Novel 25, Engineering 25, Multi-Agent Collab 25" />
      <p><b>One source of truth (<code>lib/handoff-catalog.mjs</code>)</b> powering HTTP API, MCP <code>studio_report {op:"catalog"|"preset"}</code>, and the interactive UI across <b>Game Dev (G01–G25)</b>, <b>Novel Writing (N01–N25)</b>, <b>Engineering (E01–E25)</b>, and <b>Multi-Agent Collab (C01–C25)</b> — search, check off evidence, copy Markdown, or publish a live report in one click.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/v21-desk-study-zh.png" alt="Redesigned 3-column Study Desk with Knowledge Index, LaTeX Lesson, and AI Coach" />
      <p><b>v2.1 Hardening & Polish</b>: redesigned 3-column Study Desk, true atomic batch rollback (events/assets/`ui.set` deferred + undefined `$ref` fail-fast), Windows `withFileLock` retry, SVG/demo CSP `sandbox` + CSRF `403`, streaming `ETag`/`304`/`Range`, WCAG AA dark mode (`6.29:1`), and zero-overflow `420px` mobile overflow menu.</p>
    </td>
  </tr>
</table>

### 1. Declarative Living Reports (Goodbye Throwaway HTML)

<table>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/screenshots/v2-living-report-en.png" alt="Declarative Living Reports: KPI comparisons, clickable decision matrix, SVG chart, curtain diff, code spotlight, and block annotations" />
      <p><b>11 native JSON block types</b> — <code>kpi-strip</code>, <code>compare-table</code>, <code>diff-viewer</code>, <code>timeline-flow</code>, <code>evidence-grid</code>, <code>interactive-chart</code>, <code>callout-verdict</code>, <code>param-sandbox</code>, <code>code-spotlight</code>, <code>decision-gate</code>, and <code>markdown</code>. Every click on <b>Accept / Reject / Annotate</b> writes straight back into <code>studio_feedback</code> so agents immediately know which exact row to change. Version snapshots generate automatic <code>v1 → v2</code> Diffs.</p>
    </td>
  </tr>
</table>

### 2. Self-Growing Prompt Concept Library + `Ctrl+K` Command Palette

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/v2-prompt-library-en.png" alt="Self-Growing Prompt Concept Library featuring live interactive Glassmorphism demo, plain-English meaning, and ready-to-paste AI prompt" />
      <p><b>Prompt Library with live offline demos</b>: learn concepts like <i>Glassmorphism</i>, <i>Hover Elevation</i>, <i>Progressive Disclosure</i>, <i>Optimistic UI</i>, <i>Viewport Culling</i>, <i>SSE</i>, and <i>Atomic Batch</i> by playing with sandboxed interactive widgets, then copy the ready-to-paste prompt straight to your AI. Grows automatically across projects via <code>studio_library</code> and <code>learn.collect</code> with alias deduplication.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/v2-cmdk-en.png" alt="Global Ctrl+K Command Palette fuzzy-searching Glassmorphism, rooms, cards, Living Reports, and quick actions" />
      <p><b>Global <code>Ctrl+K</code> Command Palette + EN/中文 Toggle</b>: jump instantaneously to any project, canvas room, card, Living Report, prompt concept, or action. Includes viewport culling for 300+ card canvases, 50-step <code>Ctrl+Z / Ctrl+Shift+Z</code> undo/redo, and one-click <b>EN / 中文</b> switching (<code>?lang=en</code>).</p>
    </td>
  </tr>
</table>

### 3. Architecture Atlas & Multi-Agent Worktree Collaboration

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/atlas-main.png" alt="Architecture Atlas three-column mind map linking stations to features to code blocks, interactive mocks, and visual diffs" />
      <p><b>Architecture Atlas</b>: three-column clickable graph (<i>Agent → Feature → Code / Mock / Actual Screenshot</i>). When ≥2 agents touch the same file card, it flags a shared point and keeps alignment messages right under the card.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/collab-stations.png" alt="Multi-agent station cards with categories, worktree ownership, live progress, and handoff state" />
      <p><b>Worktree Guardrails</b>: each agent claims a category and owned paths/rooms. Cross-boundary writes return <code>409</code> with human-readable <code>explain/hint</code> notices; handoffs take effect immediately with confirm/revert.</p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="240" align="center" valign="middle">
      <img src="docs/screenshots/narrow-sidebar.png" width="220" alt="420x820 IDE narrow sidebar responsive layout with zero horizontal overflow" />
    </td>
    <td valign="middle">
      <h3>IDE Narrow Sidebar Mode (≤ 720px)</h3>
      <p>Drops right into Antigravity, VS Code, or Cursor side-pane browsers with automatic compact drawer navigation, hidden minimap, and verified zero horizontal overflow at <code>420×820</code>.</p>
    </td>
  </tr>
</table>

---

## 30-Second Quickstart

Requires **Node.js 18+**. No `npm install`, no build step:

```bash
git clone https://github.com/huanweide/agent-studio.git
cd agent-studio
node server.mjs
```

Open **<http://127.0.0.1:8780/?lang=en>** (or omit `?lang=en` for Simplified Chinese; toggle anytime via the top-bar `EN / 中` button).

Optional demo seed: `node scripts/seed-demo.mjs`

---

## Connect Any MCP Agent

Add to your MCP config (Claude Code, Cursor, Antigravity, Codex, etc.):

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

### 17 MCP Tools (Single Source of Truth: [`lib/manifest.mjs`](lib/manifest.mjs))

| Category | Tools |
|---|---|
| **Fast Batch & Sync** | `studio_batch` (atomic `$ref` transactions) · `studio_state` (`view=summary\|room\|atlas\|reports\|full`) · `studio_feedback` (event-driven wakeup) |
| **Living Reports & Library** | `studio_report` (`list/get/publish/patch/diff/decide/annotate`) · `studio_library` (self-growing prompt concepts + live demos) |
| **Canvas & Collaboration** | `studio_invoke` · `studio_ui` · `studio_open` · `studio_board` · `studio_team` · `studio_upload` |
| **Project & Discovery** | `studio_projects` · `studio_templates` · `studio_capabilities` · `studio_create_project` · `studio_brief` · `studio_export` |

Install the companion Agent Skill: see [`skills/agent-studio/SKILL.md`](skills/agent-studio/SKILL.md).

---

## Architecture

```text
Human (Browser / IDE Pane) ── POST /action ──┐
                                              ├──▶ server.mjs :: invoke() ──▶ studio-data/ (plain JSON)
Agent (17 MCP Tools / CLI) ── POST /batch  ──┘       │                         ├── project.json & state.json
       ▲                   ── POST /agent            │                         ├── events.jsonl (append-only)
       │                                             ▼                         └── library.json (cross-project)
       └── SSE /stream (4.9ms) · /feedback · /reports · /state?view=summary
```

---

## Honest Boundaries

| Aspect | Status |
|---|---|
| **Runtime dependencies** | `0` npm packages (pure Node.js ≥ 18 + vanilla ES/CSS) |
| **Built-in LLM weights** | No — brings your existing MCP agents onto a shared visual canvas |
| **Data ownership** | 100% local plain-text directories (`studio-data/`) |
| **Cloud sync / auth** | No — designed for single-operator local-first + multi-agent workflows |

## Verification & Quality Gates

```bash
npm run check           # 20 static/lint gates + 12 isolated E2E suites (incl. v2.1 security/locking/100-item blueprints) + CI verify
npm run test:studio-ui  # Playwright real-browser regression (atlas, library srcdoc, 100-item blueprint, dark contrast ≥4.5:1, Esc)
npm run doctor          # Local service & storage health check
```

Every invariant is enforced by code rather than prose — see [`AGENTS.md`](AGENTS.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md).

---

<div align="center">

If **Agent Studio** saved you from endless chat scrolling and ugly throwaway HTML reports, **please consider dropping a ⭐ Star** — it genuinely helps other builders discover local-first agent tools!

[MIT License](LICENSE) · [简体中文 README](README.md)

</div>
