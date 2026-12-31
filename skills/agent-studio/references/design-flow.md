# 设计 / 动效类任务的双钻石与原型配方

> 按需加载：仅当任务为「设计 / 好看 / 高级 / 质感 / 动效 / 效果 / 转化 / 落地页 / 视觉语言 / 风格」时读取。普通「看项目 / 看进度」走主文件第 0 节，不读本文件。

## 1. 双钻石流程

**第 1 钻 · 发散（风格意向，不写页面）**：在画布起「意向」分区，放 5–7 张 note 卡，每张一个风格方向（一句话概括 + 3–5 个关键词或参考），可配一张总览 SVG。只求广、宏观。

**第 1 钻 · 聚焦（人判断）**：摆出意向卡让斯瑞选，红心保留、批注否决，排除「俗气」方向（卡通、写实感），保留有张力的。**AI 不替他选**。

**第 2 钻 · 发散（具体方案）**：只在选定方向上出 4 个真正不同的方案（字体、配色、布局都不同，不是同一模板换色），每个做 `kind:"preview"` 可交互卡并排对比。

**第 2 钻 · 聚焦（打磨成产品）**：斯瑞选一版 → 补功能、打磨 UX → 另起空上下文评审子 Agent，只给当前截图，按「顶尖设计工作室会如何呈现这种风格？最大差距？0–10 分」评审，意见须具体可改 → 主 Agent 针对改 → 重新截图复评，循环到 ≥9 分 → 再落实现、测试与验收。

## 2. 五个技巧（按优先级，嵌进流程用）

1. 风格指令具体大胆：「像素游戏感，每个板块像游戏一样同时是完整落地页」「等轴微距 3D 城市，各功能用不同建筑展示」「非常规布局、不和谐配色与字体、副空间不对称」；「大胆排版、不要局限于常规设计风格」最通用。
2. 评审子 Agent 必须空上下文（主 Agent 有历史包袱，自评不客观）；便宜快的模型改代码、设计能力强的模型评审。
3. 主动用图片、3D、着色器丰富视觉：水晶、流光、笔触划线、日冕光效；透明底或绿底衔接图放容器接缝处。
4. 复杂动画可生成单色背景循环视频（绿幕）→ 色键抠背景得透明底 → 随鼠标位置切帧或随滚动推进动画阶段，做「一镜到底」。
5. 删无价值文字：图形能看懂就不写；难懂图标补 label 或 tooltip；网站文案最好斯瑞亲手写。

**边界**：双钻石只在设计 / 审美 / 动效类任务启动；等待斯瑞选方向或方案时停住，不抢跑。

## 3. 动效 / 效果类：先聊后做 + 粗原型

- **先核对再动手**：除非原话已细到具体实现，否则先聊整体感觉——给 3–5 个创造性方向（名字 + 机制 + 感觉），等选定再执行。
- **要「几个典型」**：选定后一次做 3–4 个各自独立成体的粗原型放白板，每个只保留核心效果的最小场景（一小条底栏 + 3 个按钮、hover 就能跑）。
- **原型不求圆满**：大概感觉即可；不写完整页面、不堆文案、不调像素、不补全功能，省时间优先。融合版与单效果版分别单独做出来。
- **做完继续聊**：按主文件第 0 节截图 + 标注清单后停住，等斯瑞说保留哪个、怎么融合、往哪细化。

## 4. 可交互原型卡落地配方（实测 5/5 hover 生效）

**原理**：`item.add` 传 `kind:"preview"` + `html`（单个自包含 HTML：内联 `<style>` + `<script>`，不引外部资源/CDN）→ 存成 `studio-data/projects/<pid>/assets/pv_<itemId>.html`，画布用沙箱 iframe（`allow-scripts`）渲染，hover / 点击 / 拖动 / 键盘都能真跑。

**CLI 落地（一次一张）**：
```powershell
cd "C:\Users\Administrator\Desktop\agent program\agent-studio"
$t = "$env:TEMP\prj-<项目id>"   # 先把每个原型的完整 HTML 写到这里
node agent.mjs do <pid> item.add --roomId=<canvasRoomId> --kind=preview `
  --title="01 磁吸浮起" --caption="鼠标靠近按钮，被吸过去再弹回" `
  --w=460 --h=320 --x=60 --y=60 --htmlFile="$t\p1.html"
```
- 批量加卡时 PowerShell 别写 `--title=$c[1]`（会被解析成整串），先 `$title=$c[1]` 再传；加错用 `item.update` 校正。
- 模板自带「从这里开始」便签会挡画面：`node agent.mjs do <pid> item.delete --id=<itemId> --force=true` 软删。
- 用 `zone.add`（`itemIds` 数组）包成「悬浮效果 · 粗原型」分区，再 `node agent.mjs board <项目>` 出图 + 标注清单。

**卡内配方（460×320 一卡一机制）**：深色 `radial-gradient` 背景，底部居中玻璃胶囊 dock（半透明底 + inset 高光 + 大投影）+ 4 个 46px 圆角按钮（内联 SVG，`stroke:currentColor`）；左上小字编号/名字，右上 11px 操作提示。

**四种实测机制（可直接抄）**：
1. **磁吸**：`pointermove` 算光标到按钮中心距离 d，`k=Math.pow(1-d/R,1.6)`，写 `transform: translate(dx*k*.16 px, dy*k*.14-7k px) scale(1+.07k)` 和动态 `boxShadow`；`transition: transform .42s cubic-bezier(.2,1.5,.3,1)` 带回弹；`pointerleave` 复位。
2. **液态拖尾**：dock `position:relative`，内含绝对定位渐变 `.blob`；按钮 `pointerenter` 时 `blob.style.transform = translateX(btn.offsetLeft-14)px`，同时加 `.stretch`（宽度 92px + 变形 border-radius），260ms 后移除；`transition: cubic-bezier(.58,-.3,.3,1.32)`。
3. **聚光灯景深**：按钮内 `pointermove` 更新 `--x/--y`，背景 `radial-gradient(circle 52px at var(--x) var(--y), rgba(255,255,255,.26), transparent 68%)`；`.dock:has(.btn:hover) .btn:not(:hover){opacity:.36; transform:scale(.92); filter:saturate(.4)}`；hover 按钮 `translateY(-8px) scale(1.1)` + 蓝色投影。
4. **翻盖露出**：`.slot{perspective:420px}`，`.cap{transform-origin:50% 100%}`；hover 时 `transform: translateY(-15px) rotateX(-32deg) rotateY(var(--ry))`，`--ry` 按光标横向位置算（±13deg）；底下的 `.lab` 小标签 opacity 0→1、上移到位。
5. **融合**：同一张卡里 blob 拖尾 + 磁吸同时跑（`pointerenter` 走拖尾，`pointermove` 走磁吸位移）。

**验证**：`playwright-core`（无头 msedge）打开 `http://127.0.0.1:8780/p/<pid>/raw/pv_<itemId>.html`，`page.mouse.move` 到第二个按钮中心，等 ~650ms，`page.evaluate` 取 `getComputedStyle(btn).transform`（≠ none）、`.blob` transform（非 0 位移）、其他按钮 opacity（0.36）、`.slot:hover .lab` opacity（1），收集 `pageerror`（0）。5 张全过才算数。

**心得**：让人「觉得活」的不是动画多，而是三件事——跟手（pointermove 实时算）、有惯性（回弹 cubic-bezier）、周围有反应（其他按钮退后 / blob 被拖动）。
