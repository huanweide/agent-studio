# MCP 17 工具完整速查（v2.1.0 · 唯一正本 `lib/manifest.mjs`）

> 按需加载：写调用参数、排查工具行为、跨 Agent 交接时读取。日常「看项目」只需主文件第 0 节一条龙命令。

## 工具全表

| 工具 | 何时用 / 作用 |
|---|---|
| `studio_projects` / `studio_templates` / `studio_capabilities` | 查项目列表、6 套模板（`canvas/review/desk/flow/studio/study`）、全部动作参数 |
| `studio_create_project` | 新建项目（默认 `demo: false` 不触发假状态机）；先读 `studio_brief entryOnly:true` |
| `studio_ui` | 读机器可读屏幕清单（工作区/学习区分区、卡片、连线、批注红心状态、可用动作），**不要靠截图猜界面** |
| `studio_upload` | 上传本地截图/图片（png/jpg/webp/svg，≤12MB；SVG 强制 `sandbox`+`nosniff`）拿 `/p/<pid>/assets/…`，挂到 `agent.report/agent.ask` 的 `shots:[url]` |
| `studio_invoke` | 以 Agent 身份执行单条动作（≥2 步优先 `studio_batch`）；超 1200 字返回值自动转 `{truncated:true, preview, keys}` |
| `studio_batch` | ★ 真原子批事务（1–60 步）：一次往返、事件/资产/`ui.set` 统一延迟落盘、出错 100% 回滚不留幽灵事件或孤儿文件、未定义 `$ref` 400 fail-fast |
| `studio_report` | ★ 原生声明式活报告 + 100 项交接蓝图（取代裸 HTML 报告）：`list/get/publish/patch/diff/decide/annotate/catalog/preset`；`catalog` 查 `game/novel/engineering/collab` 各 25 项，`preset` 直接生成可发布区块；内置 11 种交互区块与字段级 Diff，拍板批注直连 `studio_feedback` |
| `studio_library` | ★ 自增长提示词概念图书馆：`list/get/upsert/mark`，`upsert` 兼容数组 `items` 与单条词条，跨进程文件锁防并发丢失、别名冲突 409、附离线可玩 `demoHtml` 与一键插入画布 |
| `studio_team` | 双工位任务协作（`list/claim/submit/accept/reject`） |
| `studio_feedback` | **核心**：一次拿到人保留/否决、未处理批注线程、活报告拍板与批注；支持 `waitSeconds` 事件长连接唤醒（无忙等轮询） |
| `studio_brief` | 生成给其他 Agent 快速接手的 Markdown 速览（走 `?view=summary` 省上下文；新建空间前先传 `entryOnly: true`） |
| `studio_open` | 推送导航信号切项目/聚焦卡片（`openView: true` 推全屏独立视图；不乱弹外部浏览器传 `launchBrowser: false`） |
| `studio_state` / `studio_export` | 读状态（先传 `view="summary"` 省 99% 上下文，可选 `room/atlas/reports/full`）/ 导出 `SPEC-OUT` Markdown（默认只读，`?save=1` 才落盘） |
| `studio_board` | ★ 同 `agent.mjs board` 一条龙：切屏 + 适应全板 + 白板截图 + 标注清单（参数 `project, room?, zone?, maxlen?, noShot?`） |

## 里程碑 / 跨 Agent 交接协议（v2.1.0）

完成游戏、小说或软件工程里程碑准备交接给下一位 Agent 前，先调 `studio_report {op:"catalog", domain:"game|novel|engineering/collab"}` 核对 **100 项交接蓝图**中的必备证据（特别是 P0 项），再调 `studio_report {op:"preset", domain}` 或直接 `publish` 发布可逐行拍板的活报告，严禁把「未验证」写成「已通过」。
