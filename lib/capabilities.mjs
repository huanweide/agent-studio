// agent工作室 · 能力目录（动作清单）
// 人点的按钮和 LLM 调的工具共用这一份 action；args 说明用于给 LLM 阅读 / 拼参数。
export const CAPABILITIES = [
  {"action":"review.submit","group":"评审","desc":"提交整轮意见","actor":"human","args":{"id":"string","session":"string?","text":"string?"},"example":{"id":"review-id"}},
  {"action":"review.claim","group":"评审","desc":"领取评审，按返回状态执行","args":{"id":"string","session":"string?","text":"string?"},"example":{"id":"review-id"}},
  {"action":"review.propose","group":"评审","desc":"仅说明理解，等待批准","args":{"id":"string","session":"string?","text":"string?"},"example":{"id":"review-id"}},
  {"action":"review.approve","group":"评审","desc":"批准方案","actor":"human","args":{"id":"string","session":"string?","text":"string?"},"example":{"id":"review-id"}},
  {"action":"review.accept","group":"评审","actor":"human","desc":"本人验收交付","args":{"id":"string"},"example":{"id":"review-id"}},
  {"action":"review.deliver","group":"评审","desc":"原会话交付，preview 更新被批注的本地原型","args":{"id":"string","session":"string","text":"string","preview":"{itemId,html}?"},"example":{"id":"review-id","session":"original","text":"已更新"}},
  // ---- 项目 / 工作区 ----
  { action: 'project.update', group: '项目', desc: '改项目名 / 简介 / 颜色', args: { name: 'string?', description: 'string?', color: '#RRGGBB?' }, example: { name: '官网改版' } },
  { action: 'project.demo', group: '项目', desc: '（兼容保留）开关旧版离线模拟回复', args: { on: 'boolean' }, example: { on: false } },
  { action: 'project.background', group: '项目', desc: '画布背景换成图片（支持动图 gif；先 /upload 拿 url 传 asset，或外链 url）；clear 恢复纸色点阵；fit cover|contain|tile；dim 0–0.85 淡/压暗', args: { asset: 'string?', url: 'string?', clear: 'boolean?', fit: 'string?', dim: 'number?' }, example: { asset: '/p/<pid>/assets/up_xxx.gif', fit: 'cover', dim: 0.15 } },
  { action: 'room.open', group: '工作区', desc: '切换当前工作区（更新屏幕）', args: { roomId: 'string' }, example: { roomId: 'rm_xxx' } },
  { action: 'room.create', group: '工作区', desc: '新建工作区（可选归属 work 工作区 / learn 学习区）；Agent 创建时该工作区自动记入它的工作树（传 shared:true 表示共享不占工作树）', args: { kind: 'canvas|desk|flow', name: 'string?', section: 'work|learn?', shared: 'boolean?' }, example: { kind: 'canvas', name: '架构导图', section: 'learn' } },
  { action: 'room.rename', group: '工作区', desc: '改工作区名或分区', args: { roomId: 'string?', name: 'string?', section: 'work|learn?' }, example: { name: '新名字' } },
  { action: 'room.delete', group: '工作区', desc: '删除工作区（不能删最后一个）', args: { roomId: 'string' }, actor: 'human' },
  // ---- 视图 / 工具 ----
  { action: 'tool.set', group: '视图', desc: '切换画布工具（屏幕工具条同步高亮）', args: { tool: 'select|hand|pin|note|arrow' }, example: { tool: 'pin' } },
  { action: 'view.fit', group: '视图', desc: '画布适应全板（服务端算相机）', args: {} },
  { action: 'view.focus', group: '视图', desc: '飞到某张卡：必要时切工作区、选中它、把相机对准它', args: { itemId: 'string' } },
  { action: 'view.focusZone', group: '视图', desc: '飞到画布某分区', args: { zoneId: 'string' } },
  { action: 'ui.set', group: '视图', desc: '人侧手势回写：相机 / 视口 / 选中 / 工具 / 打开的批注（不记事件）', args: { cam: '{x,y,z}?', vp: '{w,h}?', selection: 'string[]?', tool: 'string?', openMarkId: 'string|null?', activeRoom: 'string?' } },
  // ---- 画布 ----
  { action: 'item.add', group: '画布', desc: '加卡片：note（便签/说明卡）、image（图卡）、preview（可交互HTML或本地URL活预览卡）、svg（矢量思维导图/架构图卡）；不传坐标自动找空位', args: { kind: 'note|image|preview|svg', x: 'number?', y: 'number?', w: 'number?', h: 'number?', title: 'string?', text: 'string?', caption: 'string?', summary: 'string?', tags: 'string[]?', html: 'string?', svg: 'string?', url: 'string?', asset: 'string?', author: 'string?', role: 'string?', ai: 'boolean?', anchorId: 'string?', roomId: 'string?' }, example: { kind: 'preview', title: '风格 A · 暗金宣纸', html: '<!doctype html>...', summary: '深色阅读器，行宽68ch', ai: true, author: '小设' } },
  { action: 'item.update', group: '画布', desc: '改卡片标题 / 正文 / 图注 / 摘要 / 位置 / 尺寸 / 颜色 / 源码（preview 传 html、svg 传 svg）', args: { id: 'string', title: 'string?', text: 'string?', caption: 'string?', summary: 'string?', url: 'string?', html: 'string?', svg: 'string?', x: 'number?', y: 'number?', w: 'number?', h: 'number?', color: 'string?' } },
  { action: 'item.delete', group: '画布', desc: '软删卡片（进回收站，可恢复；Agent 可直接调用，无需 force）', args: { id: 'string', force: 'boolean?（仅 Agent 需要）' } },
  { action: 'item.restore', group: '画布', desc: '从回收站恢复卡片', args: { id: 'string' } },
  { action: 'item.review', group: '画布', desc: '可选标记卡片结论（成果不需要待确认；kept=保留 / rejected=不行，传空=撤销标记）', args: { id: 'string', verdict: 'kept|rejected|' } },
  { action: 'edge.add', group: '画布', desc: '给两张卡连线（带方向箭头和可选文字标签）', args: { from: 'itemId', to: 'itemId', kind: 'derived|about|arrow?', label: 'string?', roomId: 'string?' }, example: { from: 'it_a', to: 'it_b', kind: 'arrow', label: 'JSON-RPC' } },
  { action: 'edge.delete', group: '画布', desc: '删除连线', args: { id: 'string' } },
  { action: 'zone.add', group: '画布', desc: '新增或更新分区框（传 itemIds 自动计算外接矩形包住对应卡片）', args: { name: 'string', itemIds: 'string[]?', x: 'number?', y: 'number?', w: 'number?', h: 'number?', padding: 'number?', roomId: 'string?' }, example: { name: '核心链路', itemIds: ['it_a', 'it_b'] } },
  { action: 'zone.delete', group: '画布', desc: '删除分区框', args: { zoneId: 'string', roomId: 'string?' } },
  { action: 'mark.create', group: '画布', desc: '写批注：传 itemId 钉在卡片下方（自动错开），否则传 x/y 贴在画布上', args: { text: 'string', itemId: 'string?', x: 'number?', y: 'number?', roomId: 'string?' }, example: { text: '选 2，标题再大点', itemId: 'it_xxx' } },
  { action: 'mark.reply', group: '画布', desc: 'Agent 写一条处理结论供人点击红心 ♥ 查看（非聊天室）', args: { markId: 'string', text: 'string' } },
  { action: 'mark.resolve', group: '画布', desc: '关单（open → old；Agent 也可直接关单）', args: { markId: 'string' }, actor: 'human' },
  { action: 'mark.reopen', group: '画布', desc: '重新打开批注（Agent 也可直接重开）', args: { markId: 'string' }, actor: 'human' },
  { action: 'canvas.arrange', group: '画布', desc: '智能整体排版并自动适应全板视角：flow（按连线拓扑分层）、sections（按类型分组并配分区框）、grid（网格）、auto（有连线自动用 flow，否则 sections）', args: { mode: 'auto|flow|sections|grid?', direction: 'LR|TB?', gapX: 'number?', gapY: 'number?', autoZones: 'boolean?', roomId: 'string?', expectedRev: 'number?', expectedCount: 'number?' }, example: { mode: 'flow', direction: 'LR', gapX: 110, gapY: 40 } },
  // ---- 文档台 ----
  { action: 'doc.create', group: '文档', desc: '新建文档', args: { title: 'string', text: 'string?', roomId: 'string?' }, example: { title: '改版说明', text: '第一段。\\n\\n第二段。' } },
  { action: 'doc.rename', group: '文档', desc: '改文档标题（锁定则拒绝）', args: { docId: 'string', title: 'string' } },
  { action: 'doc.delete', group: '文档', desc: '删除文档', args: { docId: 'string' } },
  { action: 'doc.select', group: '文档', desc: '切当前文档', args: { docId: 'string' } },
  { action: 'doc.append', group: '文档', desc: '追加一段或多段（空行分段；文档 locked 时拒绝）', args: { docId: 'string?', text: 'string' }, example: { docId: 'dc_xxx', text: '新增的一段。' } },
  { action: 'doc.block.update', group: '文档', desc: '改写某一段（锁定则拒绝）', args: { docId: 'string', blockId: 'string', text: 'string' } },
  { action: 'doc.block.delete', group: '文档', desc: '删除某一段（锁定则拒绝）', args: { docId: 'string', blockId: 'string' } },
  { action: 'doc.setStatus', group: '文档', desc: '改文档状态 draft / final / locked（Agent 也可设置；锁定后写入仍 423）', args: { docId: 'string', status: 'draft|final|locked' }, actor: 'human' },
  // ---- 流程台 ----
  { action: 'flow.add', group: '流程', desc: '追加阶段', args: { name: 'string', note: 'string?', roomId: 'string?' } },
  { action: 'flow.update', group: '流程', desc: '改阶段名 / 备注', args: { stageId: 'string', name: 'string?', note: 'string?' } },
  { action: 'flow.start', group: '流程', desc: '开始流程（第一个 pending 阶段转 running）', args: { stageId: 'string?' } },
  { action: 'flow.pause', group: '流程', desc: '暂停流程', args: {} },
  { action: 'flow.resume', group: '流程', desc: '继续流程', args: {} },
  { action: 'flow.reset', group: '流程', desc: '重置全部阶段', args: {} },
  { action: 'flow.check', group: '流程', desc: '给某阶段打勾完成或切换状态（Agent 汇报进度推荐用它，不用百分比）', args: { stageId: 'string?', done: 'boolean?', status: 'pending|running|done?', note: 'string?', roomId: 'string?' }, example: { stageId: 'st_xxx', done: true } },
  { action: 'flow.setProgress', group: '流程', desc: '（兼容保留）上报进度 0–100（100 自动 done）', args: { stageId: 'string?', percent: 'number' }, example: { percent: 100 } },
  { action: 'flow.advance', group: '流程', desc: '推进：当前阶段打勾完成，下一阶段转进行中', args: { stageId: 'string?' } },
  // ---- 工位 ----
  { action: 'agent.update', group: '工位', desc: '更新工位状态（working / idle / disabled）/ 分类 category（统筹·前端·后端·策划·美术·测试·通用）/ 工作树 worktree {paths:[目录前缀], rooms:[工作区id]}（路径或工作区与别人重叠会 409）；add:true 时新建工位', args: { id: 'string?', name: 'string?', role: 'string?', glyph: 'string?', color: 'string?', status: 'working|idle|disabled?', doing: 'string?', roomId: 'string?', itemId: 'string?', progress: 'number?', add: 'boolean?', category: 'string?', worktree: '{paths?:string[], rooms?:string[]}?' }, example: { name: '千漓', category: '后端', worktree: { paths: ['src/core/game'], rooms: [] } } },
  // ---- 协作台：成果报告 / 交接 / 退出 / 请你确认 ----
  { action: 'agent.report', group: '工位', desc: '提交/更新自己的成果报告（显示在右侧协作栏，点开头像可看）；截图 shots 可选——有截图就附（先上传拿 /p/<pid>/assets/… 地址），没有不强求；不改 doing/status 除非显式传', args: { id: 'string?', name: 'string?', title: 'string', summary: 'string?', points: 'string[]?', shots: 'string[]?（本项目资产地址，最多 6 张）', itemId: 'string?', at: 'string?' }, example: { title: 'v3.104 可玩性四块已落地', summary: '城镇动作总表+竞技场+庭院+战斗渲染，57/57 PASS', points: ['城镇：town-actions 动作总表', '竞技场：arena.ts 赔率/押注/生死斗'], shots: ['/p/storyloom-wnnz/assets/up_xxx.png'], itemId: 'it_7eyptg' } },
  { action: 'agent.handoff', group: '工位', desc: '即时对接：把工作交给另一位 Agent（写明 to+note）；对接立即生效（自己转 idle、接手方立刻 working 并拿到 doing/守卡/空间），对接单初始「待确认」→ 对方 agent.handoffAck 确认或退回', args: { from: 'string?（默认自己/传 id）', to: 'string（接手 Agent 的 id 或名字）', note: 'string?' }, example: { from: '青砖', to: '千惠·地牢线', note: '竞技场后端已接好，前端榜单交给你' } },
  { action: 'agent.leave', group: '工位', desc: '删除/退出工位（不传 id/name=删自己；Agent 也可删任意工位）', args: { id: 'string?', name: 'string?' }, example: { id: 'a_xxx' } },
  { action: 'agent.ask', group: '工位', desc: '互相标注「请你确认」：from（默认自己）→ to（Agent id/名字，或 * 全体，或 "主人" 请主人决断——仅 to:"主人" 会亮红点+提示音并提醒收件箱）；截图 shots 可选（有就附，没有不强求）；已处理历史自动只留最近 24 条', args: { from: 'string?', to: 'string', text: 'string', ref: 'string?（关联卡片 itemId）', shots: 'string[]?（本项目资产地址）' }, example: { to: '青砖', text: 'TownVenueId 加 brothel 分支由你加还是我加？', ref: 'it_3a3mpb', shots: ['/p/storyloom-wnnz/assets/up_xxx.png'] } },
  { action: 'agent.confirm', group: '工位', desc: '回应「请你确认」：被标注方（或人）确认/否决并附一句结论', args: { askId: 'string', text: 'string?', reject: 'boolean?' }, example: { askId: 'ak_xxx', text: '接口已核对，按你的方案走' } },
  { action: 'agent.cleanup', group: '工位', desc: '自我清理：删掉已处理（已确认/否决/已关闭）的协作留言，保留全部待确认与最近 keep 条已处理（默认 0 全清）', args: { keep: 'number?' }, example: { keep: 0 } },
  // ---- 工作室管家（2026-12-25 v1.3.0）：整理 / 一键清理 / 定时清理 / 停用清除 / 派任务 ----
  { action: 'agent.disable', group: '工位', desc: '停用工位（status=disabled，保留工位待「清除停用」一并清掉）', args: { id: 'string?', name: 'string?', reason: 'string?' }, example: { name: '青砖', reason: '任务完成' } },
  { action: 'agent.enable', group: '工位', desc: '启用已停用工位（回到 idle）', args: { id: 'string?', name: 'string?' }, example: { name: '青砖' } },
  { action: 'agent.purgeDisabled', group: '工位', desc: '一键清除所有已停用（disabled）的工位，并关闭它们名下未处理的确认与任务', args: {}, example: {} },
  { action: 'agent.task', group: '工位', desc: '给其他 Agent 派任务/留言（存 st.tasks，右栏协作区展示；可附 ref 卡片与 shots 截图）；to 可为工位 id/名字或 * 全体', args: { from: 'string?', to: 'string', title: 'string?', text: 'string', ref: 'string?', shots: 'string[]?' }, example: { to: '青砖', title: '核对接口', text: '把 TownSandbox 的 brothel 入口接上' } },
  { action: 'agent.taskDone', group: '工位', desc: '任务回执：把一条派给自己的任务标为完成并写一句结果', args: { taskId: 'string', text: 'string?' }, example: { taskId: 'tk_xxx', text: '已接好并自测' } },
  { action: 'agent.handoffAck', group: '工位', desc: '回应即时对接单：accept:true（默认）确认接手；accept:false/退回 则双方状态还原到交接前；仅 pending 单可回应', args: { id: 'string（对接单 id）', accept: 'boolean?' }, example: { id: 'hf_xxx', accept: true } },
  { action: 'agent.checkScope', group: '工位', desc: '自查工作树与归属：返回该工位分类/工作树（paths+rooms），传 path 或 roomId 判定能不能写、归谁、是否因对接授权', args: { agent: 'string?（缺省=自己）', path: 'string?', roomId: 'string?' }, example: { path: 'src/core/game/arena.ts' } },
  { action: 'notice.list', group: '工位', desc: '读工作室提醒（报错/冲突/对接说明，未读）；缺省看自己的', args: { to: 'string?' }, example: {} },
  { action: 'notice.ack', group: '工位', desc: '确认已读工作室提醒：传 id 或 all:true（只清自己的；to 可指定）', args: { id: 'string?', all: 'boolean?', to: 'string?' }, example: { id: 'nt_xxx' } },
  { action: 'studio.tidy', group: '工作室管家', desc: '整理当前项目：清孤儿连线/失效批注、收敛已处理确认（保留最近 N 条）、清无效选中；不改正文（排布局用 canvas.arrange）', args: { askKeepDone: 'number?', autoAsks: 'boolean?' }, example: { askKeepDone: 12 } },
  { action: 'studio.cleanup', group: '工作室管家', desc: '一键清理当前项目：永久移除回收站（已软删）卡片及其批注/连线、清空已处理确认、整理结构；deletedBefore（时间戳毫秒）可选，只清早于它的已删卡', args: { deletedBefore: 'number?', keepAsks: 'number?', tasksKeepDone: 'number?' }, example: {} },
  { action: 'studio.schedule', group: '工作室管家', desc: '查看/设置全局定时清理（每 N 分钟自动整理+清理全部项目，写 studio-data/housekeeping.json 并启停定时器）', args: { enabled: 'boolean?', everyMinutes: 'number?', show: 'boolean?' }, example: { enabled: true, everyMinutes: 360 } },
];

export function capabilityCatalog() {
  return CAPABILITIES.map((c) => ({ ...c, actor: c.actor || 'both' }));
}
