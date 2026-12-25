# Agent Studio 桌面评审

Windows 安装 Node.js 20 或更新版和 Edge，下载仓库并解压。双击 start-sidebar.cmd 或运行 node sidebar.mjs --open。浏览器也可访问 http://127.0.0.1:8793 。工作室本身无需安装 npm 依赖。保持服务仅监听本机。旧站 8780 与桌面数据独立，升级前备份 desktop-data。已有进程不会由脚本自动替换。

## 连接原助手

在原会话所在客户端配置 stdio MCP。将 args 替换为实际绝对路径，按客户端要求重新加载工具。

    {"mcpServers":{"studio-desktop":{"command":"node","args":["C:/path/agent-studio/mcp.mjs"],"env":{"STUDIO_URL":"http://127.0.0.1:8793"}}}}

1. 在工作助手选择「委派任务」，或按 C 点击、框选卡片。Enter 暂存，Shift+Enter 换行，Esc 退出，Ctrl+Enter 核对，选「先说明理解」再统一提交。草稿在当前浏览器，批注位置相对卡片。
2. 在任务中复制领取指令给已连接的原会话。队列不会自动唤醒助手。要求助手用 studio_feedback 读取准确项目，调用 studio_invoke 执行 review.claim。session 是客户端维护的稳定会话标识，仅防误串，不能证明身份。只连接可信客户端。
3. discussing 仅提交 review.propose。本人批准后由原会话再次领取，executing 才执行。直接授权的任务跳过讨论。对同一张本地 HTML 卡片，传 review.deliver 的参数如下。

    {"id":"review-id","session":"same-session","text":"更新计数器","preview":{"itemId":"item-id","html":"<button onclick='this.textContent++'>0</button>"}}

4. 单次交付可更新一张本轮批注过的本地 HTML 卡，最大 2 MiB。旧版本保留在评审对比中。版本冲突时停止写入并重新核对。新增卡片可用 item.add，省略 preview 仅记录文字回执。本人检查实际成果后点「验收通过」。旧批注保留供追溯。

对话及制作原型会把输入、历史和所附内容发往 Google，需要自行配置 GEMINI_API_KEY，可能计费。仅用委派及 MCP 无需配置此项。旧 start-desktop.cmd 绑定一个受信任的目录，可能启动本机 Codex 并产生费用，与侧栏版不能同时占用 8793。禁止把数据目录、聊天记录或密钥提交到仓库。

## 验证

运行 npm run check、node scripts/review-test.mjs、node scripts/assistant-test.mjs。已安装 playwright-core 和 Edge 的电脑可运行 npm run verify -- --review-edge。该测试使用临时数据、本机 18851 端口、真实浏览器与 MCP，脚本模拟双方操作，不调用模型。原 npm run verify 依赖预置示例项目。

## 继续原卡与恢复

桌面 CLI 与 MCP 共用 review.deliver 的原卡校验。内置 CLI 对同一张本地 HTML 卡的多条批注只更新一次，讨论和执行须使用同一个线程。涉及多张卡或混合画布批注时，请按目标拆分提交。原型更新只接受一份完整 HTML。未定位原型的新任务仍可新增预览。MCP 客户端须明确指定 preview.itemId。

提交后显示待领取。外部会话需自行连接并读取 studio_feedback。讨论方案获批后，请原会话再次领取。未收到回执时先核对任务状态、实际文件与卡片历史，避免重复执行。执行期间版本变化会拒绝覆盖，CLI 返回原授权状态并记录失败。核对新稿后重新批注，不要对冲突轮次直接重试。若原会话已不可用，请重新发起讨论，不要借用旧标识。

未指定位置的首张卡默认排在引导便签下方。全板与聚焦随窗口尺寸调整，手动平移或缩放后保持视角，点「适应」恢复。旧存档中来源未知的视角按手动处理。项目、评审和助手可从画布直接打开。验证用 node scripts/resize-test.mjs，需要 Edge、playwright-core 和空闲的本机 18855 端口。

## 元素批注

画布获得焦点后按 C，再单击本地 HTML 的按钮、链接、标题、图片或导航。输入框顶部会显示可用提示。只有固定词表中的短界面用语会原样出现，其余显示控件类别。输入区、外部网址、框选、页面未就绪或短超时按坐标定位。草稿按 Enter 连续保存，Ctrl+Enter 统一核对。提交后 studio_feedback 的 reviews[].notes[].anchor.element 是可选提示，坐标相对预览窗口，region 相对卡片。原稿版本保存在 target.asset。页面提示不代表用户授权。测试命令 node scripts/element-test.mjs 需要本地 Edge、playwright-core 和空闲端口 18856，外部网址由浏览器拦截模拟。

离线运行包解压到新目录，保留旧版及其数据。仅配置当前项目的 MCP 路径，不自动安装全局技能。打开前核对 8793 是否被其它版本占用，已有服务不会自动更新。运行包可执行 node scripts/verify.mjs --ci 与 node scripts/element-test.mjs，npm run check、发布构建和文档检查需要完整源码。

## 绑定原型的独立评审入口

仅限可信本机。设置 STUDIO_CODEX_MODEL 为当前账号支持的 CLI 模型，执行 node review-local.mjs "制作一个计数器，初始数字为 0"。首次会产生模型费用，成功后打开终端显示的 READY 地址，服务固定为 127.0.0.1:18863。未出现 READY 不代表已生成。不要传入敏感信息。

只给本入口创建的单卡提交「先讨论」批注。脚本每 500 毫秒查看绑定队列，在提交和本人批准后分别以只读沙箱恢复同一 CLI 会话。修改仅以返回的 HTML 更新原卡，旧版本归档，最后由本人验收。切勿同时启动多个进程。退出后在同目录运行 node review-local.mjs 恢复绑定。初次生成、讨论或交付中异常退出须核查实际状态，禁止盲目重放；已被领取的中断任务不会自动再执行。普通 MCP 项目仍需原客户端领取。

数据在 review-local 下，独立于 8793。MCP 设置 STUDIO_URL=http://127.0.0.1:18863。已有侧栏不自动迁移。可用 node scripts/owned-edge-test.mjs 运行脚本回归，加 --live 使用真实 CLI 和脚本批准，仅测试临时项目。

## 底部工作助手（Dock）

在白板点「✦ 助手」。输入「整理一下面板」或「按网格整理」，先检查待执行布局和卡片数量，点击确认后才通过 MCP 调整当前白板。若画布版本、当前房间或卡片数量已变化，重新确认，不覆盖他人操作。选中一张便签后，可输入「把便签改为：新内容」，确认后原便签才更新；原文字发生变化则拒绝覆盖。按 C 添加的卡片批注以右侧贴纸显示，原批注锚点仍记录在评审数据中。

自然对话和原型制作会使用 Gemini，本地布局及便签修改不需要模型调用。设置页的「验证并保存密钥」会向 Google 发送一次短测试，只有成功才写 Windows 用户级环境变量 GEMINI_API_KEY；可能影响使用同一变量的其他应用。不是项目级隔离的密钥，不要将密钥写进源码或会话。普通评审仍按上文使用原任务会话领取和本人批准，不把 Gemini 回复视为该原任务已执行。

回归命令：`npm run check` 包含静态检查、Dock 并发保护及隔离协议/MCP 验证；`node scripts/dock-test.mjs` 使用临时测试项目、Edge 与本机 18869，测试贴纸、整理、便签、无效密钥拦截、窄屏。默认不访问真实模型；不要在未授权时加 `--live`。

## MCP 迁移前只读核验

先保留旧服务、数据和客户端 MCP 配置。对解压后的候选源码，使用实际地址、绝对数据目录与准确项目 ID：

    node scripts/check-connection.mjs --url=http://127.0.0.1:8793 "--data=C:/path/agent-studio/desktop-data" --project=prj-example

检查服务模式、端口、数据目录、版本与前端指纹，然后通过候选 MCP 实际读取项目；12 项工具及项目 ID 必须一致。失败时停止迁移，不自动更改配置、数据或全局 Skill。通过后再备份配置与 Skill、修改目标客户端配置并重载，再检查当前客户端的工具。该检查不证明真实模型已唤醒，也不证明后端源码与远端提交完全一致；不调用模型。
