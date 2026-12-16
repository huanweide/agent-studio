---
name: agent-studio
description: Collaborate with humans on a shared local visual workspace (http://127.0.0.1:8780/) via MCP. Use when presenting multiple interactive UI prototypes side by side, laying out architecture graphs with labeled arrows and zones, posting study notes with math/SVG mindmaps, or tracking agent checklists without percentage guessing.
---

# agent-studio · Agent Collaboration Protocol

Use `agent-studio` as a shared spatial workspace instead of dumping long walls of text in chat. Humans inspect, compare, and pin feedback on the canvas; agents read `studio_ui` / `studio_feedback` and act via `studio_invoke`.

## 1. Service Health & Auto-Start

Before invoking MCP tools, check `$STUDIO_URL/api/health` (defaults to `http://127.0.0.1:8780`):

- If reachable (`ok: true`), proceed directly.
- If unreachable, start the zero-dependency server in the background from your `agent-studio` directory:
  ```bash
  node server.mjs
  ```
- Configure your MCP client to run `node /path/to/agent-studio/mcp.mjs` with `STUDIO_URL=http://127.0.0.1:8780`.

## 2. MCP 11-Tool Quick Reference

| Tool | Purpose |
|---|---|
| `studio_projects` / `studio_templates` / `studio_capabilities` | List projects, 6 templates (`canvas/review/desk/flow/studio/study`), and all 44 actions |
| `studio_create_project` | Create a new project (`demo: false` by default so no fake bot auto-replies) |
| `studio_ui` | Read the machine-readable screen manifest (work/learn rooms, items, edges, marks, controls) — **no screenshots needed** |
| `studio_invoke` | Execute any agent action (cards, edges, zones, layout, docs, checklist) |
| `studio_feedback` | Fetch human verdicts (`kept`/`rejected`), open marks, and actionable summary |
| `studio_brief` | Export a Markdown handoff brief covering both `work` and `learn` sections |
| `studio_open` | Focus a project/room/card or push a standalone `/view/:pid/:itemId` link (`launchBrowser: false` unless requested) |
| `studio_state` / `studio_export` | Read raw state JSON / export `SPEC-OUT` Markdown |

## 3. Standard 5-Step Canvas Flow (Never Scatter Cards Randomly)

1. **Create cards first** (`item.add`, no manual `x, y` needed):
   - `kind: "note"` for reasoning or module cards
   - `kind: "preview"` with `html` (isolated via `sandbox="allow-scripts"`) or `url` for interactive prototypes
   - `kind: "svg"` with `svg` markup for crisp mindmaps and architecture diagrams
   - `kind: "image"` for uploaded assets
2. **Connect with labeled arrows** (`edge.add`): specify `from`, `to`, `kind` (`arrow`/`derived`/`about`), and concise `label`.
3. **Run smart layout** (`canvas.arrange`):
   - `mode: "flow", direction: "LR"` for DAG topological layering (automatically accounts for mark heights below cards);
   - `mode: "sections"` when there are no edges to group by card type.
4. **Wrap into semantic zones** (`zone.add`): pass `{ name, itemIds }` so the server computes tight bounding boxes automatically.
5. **Fit viewport** (`view.fit`): center the full board for the user.

## 4. Checklists, Study Zone & Heart-Mark Etiquette

- **Flow checklists without percentages**: Call `flow.check { stageId, done: true }` (or `status: "running" | "done" | "pending"`). Do not invent arbitrary percentages.
- **Keep Work and Learn separate**: Create learning rooms with `room.create { kind: "canvas" | "desk", section: "learn" }`. Docs render offline Markdown, tables, code blocks, LaTeX math, and sanitized inline `<svg>`.
- **Respond via conclusion + Heart ♥ (no in-canvas chat)**:
  - Read pending marks via `studio_feedback`.
  - After handling a mark, post one concise conclusion via `mark.reply` — the UI lights up a pulsing `♥` badge so the human can review and click `✓` to resolve (`mark.resolve` is human-only and returns `403` for agents).
- **Respect locked documents**: Writing to a `locked` doc returns `423` until the human unlocks it.

## 5. Present in Side-Pane / Browser

After finishing updates, call `studio_open` (`project`, `roomId`, `launchBrowser: false`) and open `http://127.0.0.1:8780/#p=<project-id>&r=<room-id>` in the side-pane browser so the user can interact directly.
