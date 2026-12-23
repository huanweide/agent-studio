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
