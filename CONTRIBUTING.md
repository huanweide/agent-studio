# Contributing to Agent Studio

Thanks for helping improve **Agent Studio**! The repository is intentionally **zero-dependency** (Node.js ≥ 18 stdlib + vanilla browser ES/CSS) and enforces its architecture through automated checks.

## Architecture at a Glance

- `lib/manifest.mjs` — **single source of truth** for `UI_ASSETS` and `MCP_TOOL_NAMES`
- `server.mjs` — HTTP server, unified `invoke()` bus, SSE `/stream`, atomic `/batch`
- `lib/events-bus.mjs`, `lib/batch.mjs`, `lib/projection.mjs` — fast sync, transactional batch & state projection
- `lib/reports.mjs`, `public/report-renderer.js` — Declarative Living Reports (11 block types + Diff + decisions)
- `lib/library.mjs`, `public/library-ui.js` — self-growing Prompt Concept Library with sandboxed offline demos
- `public/studio-v2.css`, `public/i18n.js`, `public/cmd-palette.js` — Precision Mono theme, EN/ZH switcher & `Ctrl+K`
- `mcp.mjs`, `agent.mjs` — 17-tool MCP stdio server & CLI

## Local Quality Gates

Run before opening a PR:

```bash
npm run check           # static lint + 11 isolated tests + CI verify
npm run test:studio-ui  # Playwright real-browser regression
```

## Hard Rules

1. **Zero npm runtime dependencies** — do not introduce build tools or third-party packages.
2. **One source of truth** — update `lib/manifest.mjs` whenever adding a frontend asset or MCP tool.
3. **No secrets or personal paths** — enforced automatically by `scripts/lint.mjs`.
4. **Tests must be cwd-independent** — use `import.meta.dirname`, never `process.cwd()`.
5. **Respect z-index layering** — keep `.overlay` strictly above `#copilot` (enforced by `scripts/lint.mjs`).

See [`AGENTS.md`](AGENTS.md) for the compact navigation table and rule-to-check mapping.
