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
