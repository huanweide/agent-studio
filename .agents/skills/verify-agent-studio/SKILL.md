---
name: verify-agent-studio
description: "agent-studio 专属验证技能：冷启动隔离检查、Doctor/Metrics 诊断、协议/MCP/双视口 Playwright 真机驱动、证据回收与临时项目清理。在改动 server.mjs、lib/、public/、agent.mjs、mcp.mjs 或 README.md 后调用。"
---

# verify-agent-studio

> 改动代码或 README 后，用本技能按固定顺序收集可观测证据，不凭印象宣布完成。

## 1. 启动（Launch）

- 检查本地常驻服务是否运行：`node agent.mjs doctor`
- 若 `http://127.0.0.1:8780` 未启动，后台启动：`node server.mjs`
- 若只验证协议/渲染/MCP（无需真浏览器，如 CI 或无桌面环境），直接跑隔离模式的 `npm run verify:ci`（自动起临时端口与临时 `STUDIO_DATA_DIR`，用完自毁）。

## 2. 体检（Doctor）

```powershell
npm run lint
npm run doctor
npm run metrics
```

通过标准：
- `npm run lint`：JS/MJS 语法、版本号一致、无本机路径/凭据泄漏、README 链接有效且无横竖图混排，全部 `✓`。
- `npm run doctor`：`5xx = 0`、`HTTP 服务存活`、`项目存储健康` 全部 `✓`。

## 3. 驱动与验收（Drive）

- **快速沙箱回归（每次改代码必跑）**：`npm run check`（依次跑 `lint` + `verify:ci`）。
- **完整真机回归（改前端 JS/CSS、画布交互、README 截图时必跑）**：`npm run verify`。
- **关键手工/Agent 验收动线**：
  1. `1440×900` 视口：直接滚轮缩放、左键拖空白平移、`preview` 遮罩点击交互+`Esc` 退出、`flow.check` 无 `%`、学习区公式不含 `<sub>s</sub>`。
  2. `420×820` 窄侧栏视口：`panel-closed` 自动收起、`minimap` 隐藏、`scrollWidth <= innerWidth`。

## 4. 证据收集（Evidence）

验收结论必须附带以下可观测输出，缺一不可：
1. `npm run lint` 的通过/失败行数。
2. `npm run verify:ci` 或 `npm run verify` 的 `ALL VERIFICATIONS PASSED.` 输出。
3. 若刷新了界面截图，用 `read_file` 实际查看 `docs/screenshots/hero-canvas.png`、`docs/screenshots/learn-desk-math.png`、`docs/screenshots/learn-mindmap.png`。
4. 观察 `npm run metrics` 的 `5xx` 计数（必须为 `0`）与 `p95Ms`。
5. **常开页面热更新闭环**：验证线上 `GET /` 的 `Cache-Control` 含 `no-store`、注入 `?v=<uiHash>` 且与 `GET /api/live` 一致、不含已删除元素。

## 5. 清理（Cleanup）

- `verify.mjs` 创建的临时项目（`__verify_tmp__`、`__mcp_tmp__`）必须在 `finally` 块内调用 `DELETE /api/projects/:pid` 删除。
- `verify:ci` 的子进程与 `os.tmpdir()` 临时目录必须在 `finally` 内杀死并 `fs.rmSync`。
- 不要把 `studio-data/` 或 `dist/` 提交进 git。

## 6. 功能 → 验证映射表

| 改动部位 | 对应必跑命令 | 重点看哪条断言 |
|---|---|---|
| `public/render-md.js` | `npm run verify:ci` | `render-md` 单元测试（`\frac{T_{full\_state}}` 与 SVG XSS） |
| `server.mjs` / `lib/*` / `mcp.mjs` | `npm run check` | `403`/`423` 门禁、CSP `sandbox allow-scripts`、`/api/metrics`、`11` 个 MCP 工具、`GET /` 防缓存与 `uiHash` |
| `public/app.js` / `styles.css` / `index.html` | `npm run verify` | 双视口 Playwright + 刷新 `docs/screenshots/*.png` + `uiHash` 变更自动 reload 逻辑 |
| `README*.md` / `skills/*` | `npm run lint` | 本地链接存在、`Release-vX.Y.Z` 徽章一致、无横竖图混排、无泄漏个人路径 |
| 发布压缩包 `scripts/build-release.ps1` | `npm run pack:release` | 输出 `dist/agent-studio-v*.zip` + `SHA256SUMS.txt` |
