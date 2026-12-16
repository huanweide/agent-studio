// agent工作室 · 能力目录（动作清单）
// 人点的按钮和 LLM 调的工具共用这一份 action；args 说明用于给 LLM 阅读 / 拼参数。
export const CAPABILITIES = [
  // ---- 项目 / 工作区 ----
  { action: 'project.update', group: '项目', desc: '改项目名 / 简介 / 颜色', args: { name: 'string?', description: 'string?', color: '#RRGGBB?' }, example: { name: '官网改版' } },
  { action: 'project.demo', group: '项目', desc: '开关内置演示 Agent（对新批注自动回复 + 加说明卡）', args: { on: 'boolean' }, example: { on: false } },
  { action: 'room.open', group: '工作区', desc: '切换当前工作区（更新屏幕）', args: { roomId: 'string' }, example: { roomId: 'rm_xxx' } },
  { action: 'room.create', group: '工作区', desc: '新建工作区', args: { kind: 'canvas|desk|flow', name: 'string?' }, example: { kind: 'canvas', name: '第二块画布' } },
  { action: 'room.rename', group: '工作区', desc: '改工作区名', args: { roomId: 'string?', name: 'string' }, example: { name: '新名字' } },
  { action: 'room.delete', group: '工作区', desc: '删除工作区（仅人；不能删最后一个）', args: { roomId: 'string' }, actor: 'human' },
  // ---- 视图 / 工具 ----
  { action: 'tool.set', group: '视图', desc: '切换画布工具（屏幕工具条同步高亮）', args: { tool: 'select|hand|pin|note|arrow' }, example: { tool: 'pin' } },
  { action: 'view.fit', group: '视图', desc: '画布适应全板（服务端算相机）', args: {} },
  { action: 'view.focus', group: '视图', desc: '飞到某张卡：必要时切工作区、选中它、把相机对准它', args: { itemId: 'string' } },
  { action: 'view.focusZone', group: '视图', desc: '飞到画布某分区', args: { zoneId: 'string' } },
  { action: 'ui.set', group: '视图', desc: '人侧手势回写：相机 / 视口 / 选中 / 工具 / 打开的批注（不记事件）', args: { cam: '{x,y,z}?', vp: '{w,h}?', selection: 'string[]?', tool: 'string?', openMarkId: 'string|null?', activeRoom: 'string?' } },
  // ---- 画布 ----
  { action: 'item.add', group: '画布', desc: '加卡片：note（便签/说明卡）或 image（图卡）；不传坐标时服务端自动找空位，传 anchorId 优先放它右侧', args: { kind: 'note|image', x: 'number?', y: 'number?', w: 'number?', h: 'number?', title: 'string?', text: 'string?', caption: 'string?', asset: 'string?', author: 'string?', role: 'string?', ai: 'boolean?', anchorId: 'string?', roomId: 'string?' }, example: { kind: 'note', title: '说明', text: '……', ai: true, author: '小工' } },
  { action: 'item.update', group: '画布', desc: '改卡片标题 / 正文 / 图注 / 位置 / 尺寸 / 颜色', args: { id: 'string', title: 'string?', text: 'string?', caption: 'string?', x: 'number?', y: 'number?', w: 'number?', h: 'number?', color: 'string?' } },
  { action: 'item.delete', group: '画布', desc: '软删卡片（进回收站，可恢复）。Agent 调用必须带 force:true', args: { id: 'string', force: 'boolean?（仅 Agent 需要）' } },
  { action: 'item.restore', group: '画布', desc: '从回收站恢复卡片', args: { id: 'string' } },
  { action: 'item.review', group: '画布', desc: '给卡片打评审结论', args: { id: 'string', verdict: 'kept|rejected|pending' } },
  { action: 'edge.add', group: '画布', desc: '给两张卡连线', args: { from: 'itemId', to: 'itemId', kind: 'derived|about|arrow?' }, example: { from: 'it_a', to: 'it_b', kind: 'arrow' } },
  { action: 'edge.delete', group: '画布', desc: '删除连线', args: { id: 'string' } },
  { action: 'mark.create', group: '画布', desc: '写批注：传 itemId 钉在卡片下方（自动错开），否则传 x/y 贴在画布上。人写的批注会触发演示 Agent（开启时）', args: { text: 'string', itemId: 'string?', x: 'number?', y: 'number?', roomId: 'string?' }, example: { text: '选 2，标题再大点', itemId: 'it_xxx' } },
  { action: 'mark.reply', group: '画布', desc: '在批注线程里回复', args: { markId: 'string', text: 'string' } },
  { action: 'mark.resolve', group: '画布', desc: '关单（open → old，仅人）', args: { markId: 'string' }, actor: 'human' },
  { action: 'mark.reopen', group: '画布', desc: '重新打开批注（仅人）', args: { markId: 'string' }, actor: 'human' },
  { action: 'canvas.arrange', group: '画布', desc: '按行自动排布卡片（预留卡片下方批注高度）', args: {} },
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
  { action: 'flow.start', group: '流程', desc: '开始流程（仅人；第一个 pending 阶段转 running）', args: { stageId: 'string?' }, actor: 'human' },
  { action: 'flow.pause', group: '流程', desc: '暂停流程（仅人）', args: {}, actor: 'human' },
  { action: 'flow.resume', group: '流程', desc: '继续流程（仅人）', args: {}, actor: 'human' },
  { action: 'flow.reset', group: '流程', desc: '重置全部阶段（仅人）', args: {}, actor: 'human' },
  { action: 'flow.setProgress', group: '流程', desc: '上报某阶段进度 0–100（100 自动 done）', args: { stageId: 'string?（默认当前 running 阶段）', percent: 'number' }, example: { percent: 40 } },
  { action: 'flow.advance', group: '流程', desc: '推进：当前阶段置 done，下一阶段置 running；全完成则流程 done', args: { stageId: 'string?' } },
  // ---- 工位 ----
  { action: 'agent.update', group: '工位', desc: '更新工位状态；add:true 时新建工位', args: { id: 'string?', name: 'string?', role: 'string?', glyph: 'string?', color: 'string?', status: 'working|idle?', doing: 'string?', roomId: 'string?', itemId: 'string?', progress: 'number?', add: 'boolean?' }, example: { name: '小设', role: '视觉', add: true, status: 'working', doing: '出 4 版首页' } },
];

export function capabilityCatalog() {
  return CAPABILITIES.map((c) => ({ ...c, actor: c.actor || 'both' }));
}
