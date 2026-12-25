# SPEC：agent工作室（agent-studio）v1.0

> 活文档。项目整体形式、数据模型、存储、模板、能力目录、接口与验收都以本文件为准；改动先改这里，再改代码。
> 最后更新：2026-12-16

## 0. 一页速览

**agent工作室** = 一个本地跑的「项目工作空间」网站：左侧是项目与工作区的导航，右侧是当前工作区的内容面板；人和 LLM（HTTP / CLI / MCP）读写同一份磁盘状态，共用一个动作总线。

三句话：

1. **形式**：侧边栏导航的网站（项目 → 工作区 → 内容），不是聊天室。
2. **能力**：后端给的是**通用原语**（加卡片、连线、批注、写文档、推流程、调工位），不是写死的业务按钮（没有"下一章""渲染视频"这种内置功能）；LLM 读能力目录后自己组合。
3. **存放**：每个项目一个目录 `studio-data/projects/<项目id>/`，项目内一份 `state.json` + 只追加的 `events.jsonl` + `assets/` + `exports/`；新建项目 = 建目录 + 按模板实例化。

## 1. 定位与不做什么

**做什么**：给一个人＋若干 LLM 用的项目工作室。LLM 在这里交付产出物（图卡、说明、文档、流程进度），人在这里看、批注、裁决，最后导出一份可读的 SPEC-OUT。

**不做什么（v1.0 明确砍掉）**：

| 不做 | 原因 |
|---|---|
| 聊天窗口 / 消息流 | 反馈挂在对象上（批注线程），不需要对话记录对齐 |
| 内置生图 / 写小说 / 视频渲染 | 工作室只提供能力原语；真模型经 HTTP / CLI / MCP 接进来 |
| 用户账号 / 权限系统 | 单机单人＋Agent，本机即权限 |
| 数据库 / 构建链 | 纯 Node 18+ 标准库 + 原生 HTML/CSS/JS，零依赖、离线可跑 |
| 多人实时协同（CRDT） | 最后写赢；`state.ui` 是单例（单机一个人＋Agent） |
| 移动端 | 桌面浏览器优先 |

## 2. 整体形式：侧边栏导航的网站

```
┌──────────────────────┬──────────────────────────────────────────────────────────┐
│ agent工作室            │  顶栏（浮在内容上）：项目名 · 统计 · [工位头像] · 演示开关  │
│ ┌──────────────────┐ │                                                          │
│ │ 项目          +  │ │                                                          │
│ │ ● 官网着陆页改版   │ │            主区 = 当前工作区                              │
│ │ ● 机器人外观设计   │ │          ┌───────────────────────────────┐               │
│ │ ● 品牌周边海报     │ │          │ 画布：无限画布 + 卡片 + 批注     │               │
│ └──────────────────┘ │          │ 文档台：文档列表 + 文档阅读/追加   │               │
│ ┌──────────────────┐ │          │ 流程台：阶段队列 + 进度           │               │
│ │ 工作区        +  │ │          └───────────────────────────────┘               │
│ │ ▸ 主画布          │ │                                                          │
│ │ ▸ 评审板          │ │        底部工具条（仅画布）  右下：小地图 + 缩放            │
│ │ ▸ 文档台          │ │                                                          │
│ └──────────────────┘ │                                                          │
│ ┌──────────────────┐ │                                                          │
│ │ 当前工作区控件     │ │                                                          │
│ │ 视角 / 批注 / 回收 │ │                                                          │
│ └──────────────────┘ │                                                          │
│ 导出 SPEC-OUT · 运行说明 │                                                       │
└──────────────────────┴──────────────────────────────────────────────────────────┘
```

- **一级导航＝项目**（侧栏「项目」）：切换、新建、设置（改名/简介/颜色/删除=移入回收目录）。
- **二级导航＝工作区**（侧栏「工作区」）：一个项目里可建多个工作区，三种类型：
  - **画布** `canvas`：无限画布，放图卡 / 便签 / 说明卡 / 连线 / 批注；
  - **文档台** `desk`：多篇文档，每篇由若干段落组成，可追加、改写、锁定；
  - **流程台** `flow`：一组有序阶段（待开始 / 进行中 / 已完成），带进度和备注。
- **三级＝当前工作区的控件与内容**：侧栏底部渲染该工作区的专属控件（视角/批注/回收站，或文档列表，或流程控制）；主区渲染内容。
- 侧栏可收起；收起后主区左上角有展开按钮。

## 3. 数据模型

### 3.1 全局 `studio.json`

```jsonc
{ "name": "agent工作室", "owner": "斯瑞", "version": "1.0.0", "createdAt": "ISO",
  "projects": ["web-landing-a1b2", "robot-look-c3d4"] }   // 仅存项目 id 列表，顺序即侧栏顺序
```

### 3.2 项目目录

```
studio-data/
  studio.json
  projects/<pid>/
    project.json        # 项目元数据（下面的 Project）
    state.json          # 项目内容与 UI 状态（下面的 State，唯一内容真相）
    events.jsonl        # 只追加事件流水，每行一条
    assets/             # 本项目的图片等资源（/p/<pid>/assets/<file> 静态访问）
    exports/            # 导出的 SPEC-OUT-<pid>.md
  trash/<pid>-<ts>/     # 被删除的项目（整目录移入，可手动恢复）
```

`project.json`：

```jsonc
{ "id": "web-landing-a1b2", "name": "官网着陆页改版", "template": "canvas",
  "description": "把首页改到能上线", "color": "#5B4BD6",
  "createdAt": "ISO", "updatedAt": "ISO", "demo": true }   // demo = 内置演示 Agent 开关
```

`state.json`：

```jsonc
{
  "meta": { "rev": 12, "template": "canvas", "createdAt": "ISO", "updatedAt": "ISO" },
  "rooms": [ /* 见 3.3，至少一个，数组顺序即侧栏顺序 */ ],
  "roster": [ { "id": "a_main", "name": "小工", "role": "工作室助手", "glyph": "工",
                "color": "#7C5CFC", "status": "idle", "doing": "", "roomId": null,
                "itemId": null, "progress": 0 } ],
  "ui": { "activeRoom": "rm_xxx", "tool": "select", "selection": [], "openMarkId": null,
          "cam": { "x": 0, "y": 0, "z": 1 }, "vp": { "w": 1400, "h": 860 }, "seq": 0 }
}
```

- `meta.rev`：内容版本号，每次内容变更 +1；页面轮询发现 rev 变了才重绘。
- `ui`：当前屏幕的权威状态（打开哪个工作区、工具、选中、打开的批注线程、相机、视口）。`ui.seq` 只在「服务端权威改动」（LLM 调 `view.*` / `tool.set` / `room.open` / 客户端 `ui.invoke`）时 +1；人自己的平移缩放、选中通过 `ui.set` 回写但不加 seq，避免自己的手势被回灌。
- `events.jsonl` 不存进 `state.json`，由服务端内存缓存最近 400 条 + 读盘恢复。

### 3.3 三种工作区

**画布 `canvas`**：

```jsonc
{ "id": "rm_ab12cd", "kind": "canvas", "name": "主画布", "createdAt": "ISO",
  "zones": [ { "id": "z_a", "name": "待审区", "x": 0, "y": 0, "w": 1500, "h": 760 } ],
  "items": [ {
      "id": "it_x", "kind": "image" | "note",
      "x": 0, "y": 0, "w": 240, "h": 300,          // note 的 h 可省略，按内容自适应
      "asset": "/p/<pid>/assets/xxx.png",           // image 用
      "title": "说明标题", "text": "便签/说明正文",   // note 用
      "caption": "图下说明",                          // image 用
      "ai": true, "by": "agent", "author": "小设", "role": "设计推理",
      "review": "kept" | "rejected",   // 可选标记；不写 = 未标记（成果不需要待确认）
      "deleted": false, "createdAt": "ISO"
  } ],
  "edges": [ { "id": "e_x", "from": "it_a", "to": "it_b", "kind": "derived" | "about" | "arrow", "by": "human" | "agent" } ],
  "marks": [ { "id": "m_x", "anchor": { "itemId": "it_a", "dx": 8, "dy": 318 } | { "x": 120, "y": 200 },
               "text": "…", "author": "human" | "agent", "authorName": "斯瑞",
               "status": "open" | "old", "createdAt": "ISO", "closedAt": null,
               "replies": [ { "author": "agent", "authorName": "小工", "text": "…", "at": "ISO" } ] } ]
}
```

规则：

1. **item 是唯一可画对象**，两种：`image`（图卡 + caption）和 `note`（便签 / 模型说明卡）。
2. **软删**：`deleted: true` 后页面隐藏，文件与数据保留，回收站可恢复；锚在它身上的批注、指向它的连线一并隐藏。只有人能删/恢复（LLM 默认不允许 `item.delete`，除非显式传 `force:true`）。
3. **mark（批注）**：锚在卡片上（`itemId + dx/dy`，自动在已有批注下方错开）或画布空白点（`x/y`）。状态机 `open → old`（人关单）→ 可重开。Agent 的回复写进 `replies`，**不自动关单**，裁决权只属于人。
4. **review（可选标记）**：v1.4.1 起成果**不需要待确认**——`item.add` 不再默认写 `pending`；`review` 只保留 `kept / rejected` 两种可选标记（传空=撤销），卡片角标显示；旧数据里的 `pending` 一律按未标记处理。
5. **来源标记**：`ai: true` 的卡片带 ✦；`by` 记 `human` / `agent`。
6. 边三种：`derived`（产出生自锚点）、`about`（说明卡指向它评论的对象）、`arrow`（手动画的连线）。

**文档台 `desk`**：

```jsonc
{ "id": "rm_doc", "kind": "desk", "name": "文档", "activeDocId": "dc_x",
  "docs": [ { "id": "dc_x", "title": "项目说明", "status": "draft" | "final" | "locked",
              "blocks": [ { "id": "bk_x", "text": "一段文字" } ],
              "createdAt": "ISO", "updatedAt": "ISO" } ] }
```

- 文档 = 标题 + 有序段落（block）。`doc.append` 以空行分段追加；`doc.block.update` / `doc.block.delete` 改单段。
- 只有人能改状态；`locked` 的文档**拒绝任何写入**（append / block.update / block.delete / rename 报错，除非先 `doc.setStatus` 回 `draft`）。

**流程台 `flow`**：

```jsonc
{ "id": "rm_flow", "kind": "flow", "name": "流程",
  "flow": { "status": "idle" | "running" | "paused" | "done",
            "stages": [ { "id": "st_x", "name": "准备", "note": "…",
                          "status": "pending" | "running" | "paused" | "done", "progress": 0 } ] } }
```

- 流程**不会自己走**：进度只由显式动作推进（`flow.setProgress` / `flow.advance`），人或 LLM 都可以调；`flow.start / pause / resume / reset` 是人的控制面。LLM 干活时自己报进度，人的侧栏看板显示。
- `flow.setProgress` 到 100 自动把该阶段置 `done`；全部 done 时流程置 `done`。

### 3.4 事件

```jsonc
{ "seq": 41, "at": "ISO", "roomId": "rm_x", "roomName": "主画布",
  "actor": { "kind": "human" | "agent" | "system", "name": "斯瑞" },
  "action": "mark.create", "text": "批注：「选 2，标题再大点」", "ref": "m_x" }
```

所有**内容变更**都会写一条事件（`ui.set` 不写）。事件只追加，不修改不删除。

## 4. 存储与写入纪律

| 项 | 规则 |
|---|---|
| 位置 | 默认 `<repo>/studio-data/`，可用环境变量 `STUDIO_DATA` 指到别处（Git 忽略运行数据） |
| 写盘 | 原子写：同目录写 `*.tmp-<pid>` 再 `rename` 覆盖；写完全量 `state.json`（项目规模下可接受） |
| 读盘 | 启动或首次访问某项目时懒加载；`state.json` 缺失/损坏时**不覆盖**，返回错误并在控制台提示；项目缺失时从模板重建只在 `POST /api/projects` 发生 |
| 资源文件 | 上传图片存 `projects/<pid>/assets/`，文件名 `up_<随机>.<ext>`，只允许 png/jpg/jpeg/gif/webp/svg，≤12MB；访问路径 `/p/<pid>/assets/<file>`，服务端做路径穿越校验 |
| 删除 | 删除卡片=软删（可恢复）；删除工作区=从 `rooms` 移除（不可恢复，UI 二次确认，若剩最后一个则拒绝）；删除项目=整目录移入 `studio-data/trash/<pid>-<时间戳>/`（可手动搬回） |
| 并发 | 单进程 Node 事件循环，动作串行；无租约。第二台浏览器同时操作会互相覆盖 `ui`，但内容动作各自落盘 |
| 备份 | 直接复制 `studio-data/` 即可；没有隐藏数据库 |

## 5. 新建项目与模板

### 5.1 新建项目流程

1. 侧栏「项目 + 新建」→ 弹窗：填名称、选模板（5 选 1）、可选简介。
2. `POST /api/projects {name, template, description}`：
   - 生成 id：`<英文slug或 p> + 4位随机`（如 `prj-a1b2`）；
   - 建 `projects/<id>/` 与 `assets/`、`exports/`；
   - `template.build(name)` 生成 `state.json`（含默认工作区、开场便签、默认工位）；
   - 写入 `project.json`、`studio.json`，记一条 `project.create` 事件；
   - 返回新项目，前端切过去并选中。
3. LLM 也可以建：`POST /api/projects` 或 CLI `agent.mjs new "名称" --template=review`。

### 5.2 项目模板（5 个，给 LLM 用，也是人点「新建项目」的选项）

模板**不是业务**（不是"下一章""渲染视频"），它只决定「初始建哪几个工作区 + 放什么骨架内容」；建完之后用的是同一套能力，不受模板限制，随便加工作区。

| id | 名称 | 初始工作区 | 骨架内容 |
|---|---|---|---|
| `canvas` | 空白画布 | 画布「主画布」 | 一张「从这里开始」便签 |
| `review` | 评审板 | 画布「评审板」 | 两个分区（待审区 / 定稿区）+ 使用说明便签 |
| `desk` | 文档台 | 文档台「文档」 | 一份《项目说明》文档（目标 / 范围 / 约束 / 验收 四段占位） |
| `flow` | 流程台 | 流程台「流程」 | 四个阶段（准备 / 制作 / 校验 / 交付） |
| `studio` | 全功能工作区 | 画布「主画布」+ 文档台「文档」+ 流程台「流程」 | 上面三者合集 |

租户（工作区）模板：`room.create {kind:"canvas"|"desk"|"flow", name}` 用同一套工厂函数生成空工作区。

### 5.3 LLM 怎么知道有什么模板 / 能力

- `GET /api/templates`（CLI：`agent.mjs templates`）→ 模板 id、名称、说明、初始工作区。
- `GET /api/capabilities`（CLI：`agent.mjs caps`）→ 全部动作的 `action / group / desc / args / example`。
- `GET /api/projects/<pid>/ui`（CLI：`agent.mjs ui <pid>`）→ 当前屏幕：活动工作区、视口相机、选中、每个工作区的摘要数据、当前可用控件及其 `action+args`。
- 这三份是机器可读的，**LLM 不需要看截图**：读 `ui` → 知道现场；读 `capabilities` → 知道能做什么；调 `POST /api/projects/<pid>/agent {action,args}` → 做事。

## 6. 统一动作总线（能力目录）

一条原则：**人点的每个按钮、LLM 调的每个工具，都是同一条 `action`，走同一个 `invoke()`**；差别只在事件里的 `actor.kind`（`human` / `agent`）。

| 组 | action | 作用 |
|---|---|---|
| 项目/工作区 | `project.update` | 改项目名/简介/颜色 |
| | `project.demo` | 开关内置演示 Agent |
| | `room.open` | 切到某工作区（更新 `ui.activeRoom`） |
| | `room.create` | 新建工作区 `{kind, name}` |
| | `room.rename` / `room.delete` | 改名 / 删除（不能删最后一个） |
| 视图/工具 | `tool.set` | 切画布工具 `select / hand / pin / note / arrow` |
| | `view.fit` | 适应全板 |
| | `view.focus` | 飞向某张卡（可跨工作区，切过去并选中） |
| | `view.focusZone` | 飞向某分区 |
| | `ui.set` | 人侧手势回写（相机 / 视口 / 选中 / 工具 / 打开的批注），不记事件 |
| 画布 | `item.add` | 加卡 `{kind:"note"\|"image", x,y,w,h, title,text,caption,asset, ai, author, role, anchorId?}`；不传坐标时自动找空位（锚点右侧优先） |
| | `item.update` | 改标题/正文/说明/位置/尺寸/颜色 |
| | `item.delete` / `item.restore` | 软删 / 恢复（Agent 调 delete 需 `force:true`） |
| | `item.review` | 可选标记 `{id, verdict:"kept"\|"rejected"\|""}`（空=撤销标记） |
| | `edge.add` / `edge.delete` | 连线 / 删线 |
| | `mark.create` | 批注 `{text, itemId?}`（贴卡下自动错开）或 `{text, x, y}`（画布空白） |
| | `mark.reply` / `mark.resolve` / `mark.reopen` | 线程：回复 / 关单（仅人）/ 重开（仅人） |
| | `canvas.arrange` | 按行自动排卡（预留卡片下方批注高度） |
| 文档 | `doc.create` / `doc.rename` / `doc.delete` | 新建 / 改名 / 删除文档 |
| | `doc.select` | 切当前文档 |
| | `doc.append` | 追加一段或多段（空行分段；锁定则拒绝） |
| | `doc.block.update` / `doc.block.delete` | 改 / 删单段（锁定则拒绝） |
| | `doc.setStatus` | `draft → final → locked` 或解锁（仅人） |
| 流程 | `flow.add` | 加阶段 `{name, note}` |
| | `flow.update` | 改阶段名/备注 |
| | `flow.start` / `flow.pause` / `flow.resume` / `flow.reset` | 流程控制（仅人） |
| | `flow.setProgress` | 报某阶段进度 0–100（人或 LLM） |
| | `flow.advance` | 当前阶段置完成、下一阶段置进行中；全完则流程完成（人或 LLM） |
| 工位 | `agent.update` | 登记/更新工位 `{id? 或 name, role?, glyph?, color?, status:"working"\|"idle", doing?, roomId?, itemId?, progress?, add?}` |

**权限规则（服务端强制）**：

**v1.6.0（2026-12-25）：架构图谱（atlas）。** 四类内置卡片：`feature`（title + summary≤44字 + status + owner + points）；`code`（title + path + lines + role≠空 + change new/edit/ref + code≤6000 + points）；`mock`（title + html 可交互 HTML≤80000，沙箱 iframe 运行 + points）；`result`（title + asset 构想图 + actual 实拍截图（必须为本项目已上传资产）+ verdict aligned/diff/pending + 差异点）。`atlas.node {id?}` upsert（kind 创建后不可改，缺必填项 400）；`atlas.link {from,to,rel?}`（rel：implements/mock/result/depends，重复 409）；`atlas.unlink`；`atlas.remove`。`agent.msg {from?,to,text,ref?}` Agent↔Agent 通讯（可挂图谱卡片 `ref`，不亮红点）。派生归属：`atlasOwners` = 节点 owner + 牵到它的功能卡 owner（depends 不算）；被 ≥2 位未停用 Agent 牵到 → 共享点，`notifyAtlasShared` 向每位发一次 `kind:"share"` 工作室提醒（附 `agent.msg {ref}` 对齐模板），提醒键去重存 `atlas.notified`。`studio_state` 返回 `atlas` 统计、`atlasShared`、`messages`；前端顶栏「图谱」浮层三栏（工位 / 功能 / 落地卡）+ SVG 连线（工位→功能、功能→落地卡按类型配色、功能依赖虚线、Agent 间通讯虚线弧+`通讯 ×n`）+ 右侧点开详情（代码块完整路径与片段、可交互 iframe、对照两图与差异、卡片下通讯、折叠报告）；共享代码块卡片加红框与「共享·待分工」标。

**v1.5.0（2026-12-25）：协作秩序。** Agent 用 `agent.update` 设 `category`（统筹/前端/后端/策划/美术/测试/通用）与 `worktree {paths,rooms}`（自建区自动归入，增量可改）；路径/工作区重叠的声明返回 `409 工作树冲突`；Agent 写到别人的工作区/路径返回 `409 越界`（人永远可写，无主区域可写，对接授权内可写），响应带 `explain/hint/noticeId` 并写一条工作室提醒；`agent.checkScope {agent?,path?,roomId?}` 自查归属；`agent.handoff` 即时生效（接手方立刻拿到 doing/守卡/空间，状态「待确认」），`agent.handoffAck {id,accept}` 确认或退回并还原双方状态；`notice.list` / `notice.ack` 管理提醒（`studio_state` 带 `notices`/`handoffs`/`categories`）。

**v1.4.1（2026-12-25）：成果免确认 + 仅主人决断才提醒。** 成果不再默认待确认（`item.add` 不写 `review`；`item.review` 仅可选 `kept/rejected`，空=撤销）；`agent.report` / `agent.ask` 的 `shots` 保持可选（有就附、没有不强求）；`agent.ask` 支持 `to:"主人"`（或 `owner`/`human`/主人名）→ 记为 `to:"owner"`，前端红点（`#owner-dot`、`#ar-open.has-decision`）+ 提示音 + 标题 `● (N)` + 侧栏「待决断」+ 协作栏 `ar-ask.owner` 高亮；普通 Agent 标注/任务不触发通知。

**v1.4.0（2026-12-25）：前端口径升级。** 右侧工位卡/顶栏在场条显示 Agent 名字、正在做啥、进度、所在卡；卡片与文档记录 `author`，保留/不行写 `reviewBy`/`reviewAt`；新增「产出总览」面板（按作者分组，类型/确认状态/搜索筛选，定位到卡或文档）；侧栏把工作区/学习区融合为「空间」分段（全部/工作区/学习区）并加项目脉搏统计条。

**v1.3.0（2026-12-25）：工作室管家。** 新增 `studio.tidy` / `studio.cleanup` / `studio.schedule` / `agent.disable` / `agent.enable` / `agent.purgeDisabled` / `agent.task` / `agent.taskDone` 八个动作；`/api/housekeeping`（GET 状态，POST `run|tidy|purge-disabled|config`）；`/api/projects/<pid>/assistant`（助手口令，走同一 `invoke()` 总线）；助手模型路由 `lib/llm.mjs`（硅基流动 / DeepSeek / Gemini），定时清理在服务内运行并持久化到 `studio-data/housekeeping.json`。

**v1.2.0（2026-12-25 斯瑞令）：Agent 全权限，代替人类操作。**
- `actor.kind === "agent"` 时所有动作都可执行（原「仅人」的 `mark.resolve` / `mark.reopen`、`doc.setStatus`、`flow.start|pause|resume|reset`、`room.delete`、`review.submit/approve/accept` 均放行；`item.delete` 直接软删进回收站，不再要求 `force:true`）。事件仍按 `actor=agent` 记账可追溯；`lib/capabilities.mjs` 的 `actor:'human'` 仅作历史标记。
- Agent 可删自己（`agent.leave` 不传 id/name）、可删任意工位、可新增工位（`agent.update {add:true}`）、可回应任何「请你确认」（`agent.confirm`）。
- 锁定的文档再次写入仍是 `423`（与 actor 无关）。

**动作返回值**：`invoke` 返回 `{ok:true, result, project, state}`；失败返回 `{ok:false, error}` + HTTP 4xx。`result` 里带新对象（如 `{item}`, `{mark}`, `{doc}`, `{stage}`, `{agent}`）方便 LLM 接着用。

## 7. HTTP API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | `{ok, name, version, projects}` |
| GET | `/api/studio` | 工作室信息 + 项目摘要列表（含每个项目的工作区数、未处理批注数） |
| GET | `/api/templates` | 5 个项目模板 + 3 种工作区类型 |
| GET | `/api/capabilities` | 能力目录 |
| POST | `/api/projects` | 新建项目 `{name, template, description?}` |
| GET | `/api/projects/:pid/state` | `{project, state}` |
| PATCH | `/api/projects/:pid` | 改项目元数据 `{name?, description?, color?, demo?}`（等价 `project.update`） |
| DELETE | `/api/projects/:pid` | 软删：整目录移入 `trash/` |
| POST | `/api/projects/:pid/action` | **人**的动作：`{action, args}` |
| POST | `/api/projects/:pid/agent` | **Agent** 的动作：`{action, args, author?}` |
| GET | `/api/projects/:pid/ui` | 机器可读 UI 清单（见 5.3） |
| GET | `/api/projects/:pid/events?since=N` | 事件流水（`seq > N`） |
| GET | `/api/projects/:pid/export` | 生成并返回 SPEC-OUT Markdown，同时写 `exports/SPEC-OUT-<pid>.md` |
| POST | `/api/projects/:pid/upload` | `{name, dataUrl}` → `{url}`（存 `assets/`） |
| GET | `/p/:pid/assets/:file` | 静态资源 |
| GET | `/` `/app.js` `/styles.css` | 前端静态文件 |

## 8. CLI 与 MCP

### 8.1 CLI `agent.mjs`

```text
node agent.mjs projects                      列出项目
node agent.mjs templates                     列出项目模板
node agent.mjs new "名称" --template=review   新建项目
node agent.mjs state <项目> [--json]          项目摘要（工作区、批注、工位、UI）
node agent.mjs ui <项目> [--json]             机器可读屏幕清单
node agent.mjs caps [--json]                  能力目录
node agent.mjs canvas <项目> [工作区]          画布摘要（卡片坐标 + 批注）
node agent.mjs marks <项目> [工作区]           未处理批注
node agent.mjs context <项目> <批注id>         只取锚点小簇（锚点卡 + 批注线程 + 邻居）
node agent.mjs do <项目> <action> [--k=v ...] [--json]   以 Agent 身份调动作
node agent.mjs watch <项目> [秒=20] [--types=mark.create,item.add]   等新事件
node agent.mjs export <项目>                   打印 SPEC-OUT
```

- `<项目>` 可写项目 id，也可写项目名的一部分（唯一匹配即可）。
- `--k=v` 的值能 `JSON.parse` 就按 JSON 解析（数字/数组/对象/布尔），否则当字符串。
- 环境变量 `STUDIO_URL` 覆盖服务地址（默认 `http://127.0.0.1:8780`）。

### 8.2 MCP（stdio）`mcp.mjs`

工具：`studio_projects`、`studio_templates`、`studio_capabilities`、`studio_state`、`studio_ui`、`studio_invoke`、`studio_create_project`、`studio_export`。
配置：`{ "mcpServers": { "agent-studio": { "command": "node", "args": ["<绝对路径>/mcp.mjs"] } } }`。

## 9. 导出 SPEC-OUT

`GET /api/projects/:pid/export` 实时从 `state.json` + 事件生成 Markdown：

1. 项目概览（模板、简介、创建时间、统计）
2. 工作区与职责（表）
3. 各工作区产出：画布（卡片清单含状态/位置/作者、连线、说明卡）/ 文档（全文）/ 流程（阶段表）
4. 批注台账（每条含状态、锚点、全部回复，带时间和作者）
5. 未决问题（open 批注 + 状态为 pending 的评审卡）
6. 最近事件（最近 20 条，时间 / 谁 / 动作 / 摘要）

导出文件写入 `projects/<pid>/exports/SPEC-OUT-<pid>.md`，接口返回正文。人可在侧栏「导出 SPEC-OUT」弹窗里看、复制、下载。

## 10. 前端交互规格

### 10.1 侧边栏

- 顶部：logo + **agent工作室** + 收起按钮。
- 项目：每行 `色点 + 名称 + 未处理批注数`；悬停出「⋯」→ 项目设置弹窗（改名/简介/颜色/删除）。选中项目后下面出现它的工作区列表。
- 工作区：每行 `类型图标 + 名称 + 未处理批注数(画布)`；「+ 新建」→ 选类型 + 名称。
- 当前工作区控件：
  - 画布：视角（整板 / 各分区 / 自动整理布局）、待处理批注列表（点了飞过去并打开线程）、回收站（列出被软删的卡，可恢复）。
  - 文档台：文档列表（标题 + 状态徽标 + 字数）+「新建文档」。
  - 流程台：状态徽标 + 开始/暂停/继续/重置 +「下一阶段」+ 阶段列表（点了滚动到对应阶段）。
- 底部：导出 SPEC-OUT、运行说明。

### 10.2 画布

- 工具条 6 键：选择 `V`、抓手 `H`、批注 `C`（点卡留批注）、便签 `N`（空白处贴批注）、连线 `A`（点两张卡）、上传图片 `U`。
- 平移：滚轮 / 抓手 / 空格+拖 / 中键；缩放：`Ctrl`+滚轮 / `+/−` / 缩放胶囊；`0` 或 `F` 适应全板。
- 点击选中（粉框），Shift 多选；拖动移动（松手落盘）；`Del` 软删；`Esc` 取消选中/退出工具。
- 卡片右上角悬停按钮：`保留`（✓）、`不行`（✕）、`删`。被否决的卡变灰并有「不行」角标；保留有绿色角标。
- 点粉色批注卡 → 线程气泡：查看回复、回复（Enter 发送）、`✓ 标记已处理` / `重新打开`。
- 双击图卡打开灯箱。
- 工位头像条（顶栏右侧）：`working` 呼吸光圈，点开看状态卡；「演示 Agent」开关（项目级）。
- 右下：小地图（点击/拖动跳转）+ 缩放条。

### 10.3 文档台

- 主区：文档阅读页（标题、状态徽标、段数/字数、段落正文）+ 底部追加框（`Ctrl+Enter` 追加）+ 状态按钮（草稿 → 定稿 → 锁定 / 解锁）。
- 空文档台：提示「新建文档」。
- 锁定状态：追加框禁用，显示「已锁定」。

### 10.4 流程台

- 主区：阶段卡片列表（序号、名称、状态徽标、进度条、备注），当前进行中高亮。
- 侧栏与主区都能点控制按钮（同一批 `data-act`）。
- 空流程：提示用 `flow.add` 添加阶段。

### 10.5 弹窗

新建项目（名称 / 5 模板卡片 / 简介）、新建工作区（3 类型 / 名称）、项目设置、新建文档、导出（Markdown 预览 + 下载/复制）、运行说明。

## 11. 验收清单（v1.0）

| # | 验收项 | 判定 |
|---|---|---|
| 1 | 打开 `http://127.0.0.1:8780/`，侧栏有品牌、项目列表、工作区列表、当前工作区控件 | 无头浏览器截图确认 |
| 2 | 新建项目：选模板 `review` → 新目录出现在 `studio-data/projects/`，含 `project.json`/`state.json`/`events.jsonl`/`assets/`/`exports/`；侧栏出现并切过去 | 页面 + 目录检查 |
| 3 | 项目内新建工作区（文档台 / 流程台），切换后主区切到对应视图 | 页面实测 |
| 4 | 画布：批注工具点卡写批注 → 落盘；演示 Agent 1.3 秒后回复 + 加说明卡；线程气泡关单 `open→old`；重开 | 页面 + state 检查 |
| 5 | 画布：便签、连线、保留/不行、软删 → 回收站恢复、自动整理、聚焦、导出 | 页面实测 |
| 6 | 文档台：追加段落、改段、锁定后拒绝写入（403/400）、解锁后再写 | API + 页面 |
| 7 | 流程台：加阶段、开始、报进度 40、推进、暂停、重置；全部完成自动 `done` | API + 页面 |
| 8 | LLM 侧：`caps`、`ui`、`do room.create`、`do item.add`、`do doc.append`、`do flow.setProgress` 生效且页面自动跟随；`do mark.resolve` 被拒（403） | CLI 实测 |
| 9 | MCP：initialize / tools/list / tools/call `studio_ui`、`studio_invoke` 正常 | stdio 实测 |
| 10 | 导出 SPEC-OUT：Markdown 含 6 段，落盘 `exports/` | API + 文件检查 |
| 11 | 演示 Agent 关闭后，新批注不再自动回复 | 实测 |
| 12 | 删除项目：目录进 `trash/`，studio.json 去掉 | 实测 |

## 12. 边界与取舍（诚实）

| 维度 | 现状 | 说明 |
|---|---|---|
| 内置模型 | 没有 | 演示 Agent 只做「回复 + 说明卡」；真创作由外部 LLM 经 HTTP / CLI / MCP 完成 |
| 图片 | 无生图；只有人上传的图片 | `item.add kind:"image"` 的 asset 必须来自上传或外部直接写入 `assets/` |
| 并发 | 单进程最后写赢；`state.ui` 单例 | 单人＋Agent；多浏览器同开只保证内容不丢，不保证光标/相机一致 |
| 文档编辑 | 段落追加 + 整段改写/删除；没有富文本、没有行内光标编辑 | 文本由人或 LLM 通过动作写入 |
| 流程 | 不自动推进、不跑真实任务 | 进度来自人或 LLM 的显式调用 |
| 画布规模 | DOM 卡 + SVG 线层，目标 ≤300 卡 | 上千节点需换 Canvas 引擎 |
| 撤销 | 无全局 undo；删除是软删 | 批注/文档删除不可恢复 |
| 移动端 | 不支持触屏手势 | 桌面优先 |
| 鉴权 | 无 | 只监听 127.0.0.1 时安全；要暴露公网需自行加反向代理鉴权 |

## 13. 变更记录

- **v1.0（2026-12-16）**：首个正式版本。侧边栏导航（项目 → 工作区）、项目目录化存储、5 个项目模板 + 3 种工作区、41 个通用动作、机器可读 UI 清单、CLI / MCP、SPEC-OUT 导出。由此前 `workbench-v2` 的共享画布 v3.1 演进而来：去掉写死的视频/小说任务，改为 canvas / desk / flow 三种通用工作区。

## 14. 交付记录（2026-12-16）

- GitHub：<https://github.com/huanweide/agent-studio>（仓库名用 `agent-studio`，中文名「agent工作室」保留在 README / 页面 / 服务里；GitHub 仓库名不接受完整中文）。
- 远端：只走 `ghssh`，URL `git@github.com-huanweide:huanweide/agent-studio.git`，`main` 分支。
- 交付文件：服务端 `server.mjs`、数据层 `lib/`、前端 `public/`、CLI `agent.mjs`、MCP `mcp.mjs`、种子 `scripts/`、规格 `SPEC.md`、说明 `README.md`、截图 `docs/screenshots/`、MIT `LICENSE`。
- 运行时数据 `studio-data/` 已加入 `.gitignore`；演示数据由 `node scripts/seed-demo.mjs` 生成。
- 最终实测：语法检查全绿；服务健康 3 项目；CLI 12 命令与 MCP 8 工具通过；权限 403/423 通过；网页五类截图已归档。
