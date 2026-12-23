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
  { action: 'room.create', group: '工作区', desc: '新建工作区（可选归属 work 工作区 / learn 学习区）', args: { kind: 'canvas|desk|flow', name: 'string?', section: 'work|learn?' }, example: { kind: 'canvas', name: '架构导图', section: 'learn' } },
  { action: 'room.rename', group: '工作区', desc: '改工作区名或分区', args: { roomId: 'string?', name: 'string?', section: 'work|learn?' }, example: { name: '新名字' } },
  { action: 'room.delete', group: '工作区', desc: '删除工作区（仅人；不能删最后一个）', args: { roomId: 'string' }, actor: 'human' },
  // ---- 视图 / 工具 ----
  { action: 'tool.set', group: '视图', desc: '切换画布工具（屏幕工具条同步高亮）', args: { tool: 'select|hand|pin|note|arrow' }, example: { tool: 'pin' } },
  { action: 'view.fit', group: '视图', desc: '画布适应全板（服务端算相机）', args: {} },
  { action: 'view.focus', group: '视图', desc: '飞到某张卡：必要时切工作区、选中它、把相机对准它', args: { itemId: 'string' } },
  { action: 'view.focusZone', group: '视图', desc: '飞到画布某分区', args: { zoneId: 'string' } },
  { action: 'ui.set', group: '视图', desc: '人侧手势回写：相机 / 视口 / 选中 / 工具 / 打开的批注（不记事件）', args: { cam: '{x,y,z}?', vp: '{w,h}?', selection: 'string[]?', tool: 'string?', openMarkId: 'string|null?', activeRoom: 'string?' } },
  // ---- 画布 ----
  { action: 'item.add', group: '画布', desc: '加卡片：note（便签/说明卡）、image（图卡）、preview（可交互HTML或本地URL活预览卡）、svg（矢量思维导图/架构图卡）；不传坐标自动找空位', args: { kind: 'note|image|preview|svg', x: 'number?', y: 'number?', w: 'number?', h: 'number?', title: 'string?', text: 'string?', caption: 'string?', summary: 'string?', tags: 'string[]?', html: 'string?', svg: 'string?', url: 'string?', asset: 'string?', author: 'string?', role: 'string?', ai: 'boolean?', anchorId: 'string?', roomId: 'string?' }, example: { kind: 'preview', title: '风格 A · 暗金宣纸', html: '<!doctype html>...', summary: '深色阅读器，行宽68ch', ai: true, author: '小设' } },
  { action: 'item.update', group: '画布', desc: '改卡片标题 / 正文 / 图注 / 摘要 / 位置 / 尺寸 / 颜色 / 源码（preview 传 html、svg 传 svg）', args: { id: 'string', title: 'string?', text: 'string?', caption: 'string?', summary: 'string?', url: 'string?', html: 'string?', svg: 'string?', x: 'number?', y: 'number?', w: 'number?', h: 'number?', color: 'string?' } },
  { action: 'item.delete', group: '画布', desc: '软删卡片（进回收站，可恢复）。Agent 调用必须带 force:true', args: { id: 'string', force: 'boolean?（仅 Agent 需要）' } },
  { action: 'item.restore', group: '画布', desc: '从回收站恢复卡片', args: { id: 'string' } },
  { action: 'item.review', group: '画布', desc: '给卡片打评审结论', args: { id: 'string', verdict: 'kept|rejected|pending' } },
  { action: 'edge.add', group: '画布', desc: '给两张卡连线（带方向箭头和可选文字标签）', args: { from: 'itemId', to: 'itemId', kind: 'derived|about|arrow?', label: 'string?', roomId: 'string?' }, example: { from: 'it_a', to: 'it_b', kind: 'arrow', label: 'JSON-RPC' } },
  { action: 'edge.delete', group: '画布', desc: '删除连线', args: { id: 'string' } },
  { action: 'zone.add', group: '画布', desc: '新增或更新分区框（传 itemIds 自动计算外接矩形包住对应卡片）', args: { name: 'string', itemIds: 'string[]?', x: 'number?', y: 'number?', w: 'number?', h: 'number?', padding: 'number?', roomId: 'string?' }, example: { name: '核心链路', itemIds: ['it_a', 'it_b'] } },
  { action: 'zone.delete', group: '画布', desc: '删除分区框', args: { zoneId: 'string', roomId: 'string?' } },
  { action: 'mark.create', group: '画布', desc: '写批注：传 itemId 钉在卡片下方（自动错开），否则传 x/y 贴在画布上', args: { text: 'string', itemId: 'string?', x: 'number?', y: 'number?', roomId: 'string?' }, example: { text: '选 2，标题再大点', itemId: 'it_xxx' } },
  { action: 'mark.reply', group: '画布', desc: 'Agent 写一条处理结论供人点击红心 ♥ 查看（非聊天室）', args: { markId: 'string', text: 'string' } },
  { action: 'mark.resolve', group: '画布', desc: '关单（open → old，仅人）', args: { markId: 'string' }, actor: 'human' },
  { action: 'mark.reopen', group: '画布', desc: '重新打开批注（仅人）', args: { markId: 'string' }, actor: 'human' },
  { action: 'canvas.arrange', group: '画布', desc: '智能整体排版并自动适应全板视角：flow（按连线拓扑分层）、sections（按类型分组并配分区框）、grid（网格）、auto（有连线自动用 flow，否则 sections）', args: { mode: 'auto|flow|sections|grid?', direction: 'LR|TB?', gapX: 'number?', gapY: 'number?', autoZones: 'boolean?', roomId: 'string?', expectedRev: 'number?', expectedCount: 'number?' }, example: { mode: 'flow', direction: 'LR', gapX: 110, gapY: 40 } },
  // ---- 文档台 ----
  { action: 'doc.create', group: '文档', desc: '新建文档', args: { title: 'string', text: 'string?', roomId: 'string?' }, example: { title: '改版说明', text: '第一段。\\n\\n第二段。' } },
  { action: 'doc.rename', group: '文档', desc: '改文档标题（锁定则拒绝）', args: { docId: 'string', title: 'string' } },
  { action: 'doc.delete', group: '文档', desc: '删除文档', args: { docId: 'string' } },
  { action: 'doc.select', group: '文档', desc: '切当前文档', args: { docId: 'string' } },
  { action: 'doc.append', group: '文档', desc: '追加一段或多段（空行分段；文档 locked 时拒绝）', args: { docId: 'string?', text: 'string' }, example: { docId: 'dc_xxx', text: '新增的一段。' } },
  { action: 'doc.block.update', group: '文档', desc: '改写某一段（锁定则拒绝）', args: { docId: 'string', blockId: 'string', text: 'string' } },
  { action: 'doc.block.delete', group: '文档', desc: '删除某一段（锁定则拒绝）', args: { docId: 'string', blockId: 'string' } },
  { action: 'doc.setStatus', group: '文档', desc: '改文档状态 draft / final / locked（仅人）', args: { docId: 'string', status: 'draft|final|locked' }, actor: 'human' },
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
  { action: 'agent.update', group: '工位', desc: '更新工位状态；add:true 时新建工位', args: { id: 'string?', name: 'string?', role: 'string?', glyph: 'string?', color: 'string?', status: 'working|idle?', doing: 'string?', roomId: 'string?', itemId: 'string?', progress: 'number?', add: 'boolean?' }, example: { name: '小设', role: '视觉', add: true, status: 'working', doing: '出 4 版首页' } },
];

export function capabilityCatalog() {
  return CAPABILITIES.map((c) => ({ ...c, actor: c.actor || 'both' }));
}
