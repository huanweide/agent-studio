# agent工作室

GitHub：<https://github.com/huanweide/agent-studio> · 本地服务：<http://127.0.0.1:8780/>

人和 LLM 共用的项目工作空间：一个可本地运行的网页，加上一套让 Agent 直接读写、直接操作的动作协议。

它不是聊天室。所有产出都放进项目工作区；人看屏幕、点按钮、写批注；LLM 读同一份状态、调同一套动作，不需要截图，也不需要把聊天记录复制来复制去。

## 为什么做这个

| 老问题 | 这里的做法 |
|---|---|
| 模型说了很多，人看不到产出 | 产出是画布卡片、文档段落、流程阶段，一直在工作区里 |
| 人 feedback 只能靠聊天传话 | 批注钉在具体卡片上，带 open/old 状态，LLM 读锚点小簇即可 |
| LLM 不知道界面上有什么按钮 | `GET /api/ui` 给出机器可读控件清单，每个按钮都有 action 和参数 |
| 人和 LLM 各写各的文件，互相覆盖 | 人和 LLM 调同一个 `invoke()`，差别只在 `who=human|agent` |
| 多项目混在一起 | 每个项目一个目录，项目下多个工作区，侧边栏切换 |
| 让 LLM 自由创作时容易乱写 | 只暴露有限模板和动作目录：给能力，不给伪限制 |

## 30 秒启动

需要 Node 18+（本机 Node 22 可用），不需要 npm install，没有外部依赖。

```powershell
cd "C:\Users\Administrator\Desktop\agent program\agent-studio"
node server.mjs
```

打开 <http://127.0.0.1:8780/>。首次为空；用左上「新建」建项目，或跑：

```powershell
node scripts/seed-demo.mjs
```

生成三个演示项目：官网着陆页改版、机器人外观设计、尊途 · 第二卷。

## 界面长什么样

侧边栏是导航：项目 → 工作区 → 视角 / 待处理批注 / 文档 / 阶段 / 回收站。主区按工作区类型切换：

- **画布**：无限画布，工具条 `V/H/P/C/L/N/A/U`；卡片、说明、连线、粉色批注、批注线程、软删回收站、小地图。
- **文档台**：多篇文档，可追加、改写、锁定/解锁；锁定时 Agent 写入返回 423。
- **流程台**：阶段队列，可新增阶段、开始/暂停/继续/下一阶段，进度和状态都留痕。

截图：

![画布评审](docs/screenshots/02-web-review.png)

![文档台](docs/screenshots/04-desk.png)

![流程台](docs/screenshots/05-flow.png)

## 数据存储：每个项目一个文件夹

```text
agent-studio/
├── server.mjs                 # HTTP 服务 + 统一动作总线 invoke()
├── agent.mjs                  # CLI：人/LLM 都能用
├── mcp.mjs                    # MCP stdio 服务
├── SPEC.md                    # 完整规格与验收记录
├── lib/
│   ├── store.mjs              # 项目目录与 state 读写
│   ├── templates.mjs          # 5 个项目模板 / 3 种工作区
│   └── capabilities.mjs       # 动作目录（能力表）
├── public/                    # 网页：index.html / styles.css / app.js
├── scripts/
│   ├── art.mjs                # 程序生成 SVG 意象图（无外部生图 API）
│   └── seed-demo.mjs          # 演示种子
└── studio-data/               # 运行时数据（gitignore，不提交）
    └── projects/<project-id>/
        ├── project.json       # 项目信息 + 工作区 + state + events + ui
        ├── assets/            # 上传图片 / 生成图
        └── exports/           # SPEC-OUT 导出
```

项目存在磁盘上，不在浏览器内存里；刷新不丢。删除卡片/工作区是软删，进回收站可恢复。`studio-data/` 已加入 `.gitignore`；要备份项目就复制对应目录，要交出去就导出 `SPEC-OUT`。

## 新建项目与模板

网页左上「新建」打开模板弹窗；CLI 也可建：

```powershell
node agent.mjs new "客户提案" --template=review --desc="3 版主视觉选 1"
```

只有 **5 个项目模板**（刻意少量，不给用户一堆选项）：

| 模板 | 初始工作区 |
|---|---|
| `canvas` 空白画布 | 主画布 |
| `review` 评审板 | 评审板（待审区 + 定稿区） |
| `desk` 文档台 | 文档台（结构化文档） |
| `flow` 流程台 | 流程台（阶段队列） |
| `studio` 全功能 | 主画布 + 文档台 + 流程台 |

项目建好后可继续用侧栏「新建」加工作区，类型只有 `canvas / desk / flow` 三种。模板只是初始摆法，不锁死后续操作。

## LLM 怎么接（重点）

### 1. 先看能力目录，不要猜

```powershell
node agent.mjs caps
node agent.mjs templates
node agent.mjs projects
```

`caps` 是全部可用动作及参数，包括权限标记 `[仅人]`。LLM 不需要读源码。

### 2. 再看屏幕清单，不用截图

```powershell
node agent.mjs ui "官网着陆页改版"
node agent.mjs ui "官网着陆页改版" --json
```

返回：活动项目/工作区、相机、视口、选中节点、未处理批注、当前工作区摘要，以及**每个可见控件对应的 action + args**。网页里人点的按钮，和 LLM 调的 action，是同一串名字。

### 3. 调动作

```powershell
node agent.mjs do "官网着陆页改版" view.fit
node agent.mjs do "官网着陆页改版" item.add --kind=note --title="方案 A" --text=" cheaper, faster, lighter" --ai=true --author=小工
node agent.mjs do "官网着陆页改版" mark.create --text="标题再大一点"
node agent.mjs do "尊途 · 第二卷" doc.append --text="第二段：..."
node agent.mjs do "尊途 · 第二卷" flow.setProgress --percent=40
```

或直接 HTTP：

```text
POST /api/projects/<project-id>/agent   { action, args, author }   # Agent 身份
POST /api/projects/<project-id>/action  { action, args }           # 人身份
GET  /api/projects/<project-id>/ui                                 # 屏幕清单
GET  /api/capabilities                                             # 能力目录
```

两条 HTTP 路径进入同一个 `invoke()`；事件流里记 `who=human|agent`，谁做了什么一目了然。仅人可做的动作（批注关单/重开、锁定/解锁文档、开始/暂停/推进流程、删工作区）Agent 调用返回 403。

### 4. 取小上下文

```powershell
node agent.mjs canvas "官网着陆页改版"
node agent.mjs marks "官网着陆页改版"
node agent.mjs context "官网着陆页改版" <markId>
node agent.mjs watch "官网着陆页改版" 20
```

`context` 只返回：批注锚点卡片 + 批注线程 + 邻近节点。LLM 不读整块画布，上下文不会被 96 张图撑爆。`watch` 等人类的新动作。

### 5. MCP 接入

把下面配置进 MCP 客户端即可（`mcp.mjs` 是 stdio JSON-RPC）：

```json
{
  "mcpServers": {
    "agent-studio": {
      "command": "node",
      "args": ["C:/Users/Administrator/Desktop/agent program/agent-studio/mcp.mjs"]
    }
  }
}
```

8 个工具：`studio_projects`、`studio_templates`、`studio_capabilities`、`studio_create_project`、`studio_state`、`studio_ui`、`studio_invoke`、`studio_export`。

## 导出

网页左下「导出 SPEC-OUT」或：

```powershell
node agent.mjs export "官网着陆页改版"
```

导出固定六段：摘要 / 工作区边界 / 产出清单 / 批注台账 / 未决问题 / 最近事件；同时写到项目 `exports/SPEC-OUT-<project>.md`。

## 实测通过

- 网页：模板建项目、新建三种工作区、新建文档、追加、锁定/解锁、卡片批注→演示 Agent 回复→关单/重开、便签、连线、软删/恢复、视角控制、待处理批注聚焦。
- CLI：`new / projects / templates / caps / state / ui / canvas / marks / context / do / watch / export` 全部可用；Agent 调 `view.fit` 后网页相机跟随；Agent 调 `item.add` 后网页出现卡片。
- MCP：initialize、tools/list（8 工具）、`studio_ui`、`studio_invoke`、`studio_export` 均通过。
- 权限：Agent 调 `flow.start` 返回 403；文档锁定时 Agent 写返回 423，解锁后可写。
- 截图：见 `docs/screenshots/`；完整实测记录见 `SPEC.md`。

## 诚实边界

- 内置演示 Agent 的图是程序生成的 SVG 意象图，视频/小说续写是模板状态机；不是真 AI 生图/渲染/写作。接入真模型时替换 `server.mjs` 的 `runDemoAnswer` 等演示逻辑，动作总线不用改。
- 单机单进程、最后写赢；没有 CRDT 多人实时协同，也没有全局 undo（但软删可恢复）。
- `state.ui` 是单例：同一项目两个浏览器窗口会互相切工作区/抢相机。这是有意的简化，换来的好处是 LLM 与网页看到同一块屏幕。
- 手绘笔画能画能存，但不能像卡片一样选中删除。

详细规格与取舍见 [SPEC.md](SPEC.md)。
