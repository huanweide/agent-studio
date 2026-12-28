# Storyloom · 共同开发
仓库在 agent-studio 同级的 storyloom-ai/。先读 AGENTS.md 与 00-项目总览.md 的边界，按 07-文件索引.md 找模块。02-进展.md 只读相关段落，真机问题查 08-真机定位与操作经验.md。
先看在做的事，按协作目标选区。3D 管模型与动作，前端管界面与交互，后端管规则与数据，创作管故事与设定。共同改一件事，沿用同一个 topic 和约定。不要按人名、日期、测试轮次建面板。
room.create 传 area、topic、part（我负责什么）、need（需要谁提供什么）、agreement（共用约定），使用各自的 author。回传 roomId 后复用该画布。协作期间 Agent 在本区新卡默认临时，定稿传 temporary:false。收工调用 room.finish，最后一人离开回收无引用草稿。
先查 git status 和 node scripts/agent-parallel.mjs status。开发走独立工作树，3001 留给主树。临时证据放 _work/storyloom-upgrade/，不动他人改动和日常存档。
节省 Token 先查符号再读片段，不默认拉整板、长日志或原图。先用本地规则和隔离档。游戏本沿用 Gemini，小说模型不动。真模型实测先核对授权、预算和唯一调用人，超限即停。
