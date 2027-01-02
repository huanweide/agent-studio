// agent工作室 · 工作室管家（v1.3.0）单测 + 隔离服务端到端
// 运行：node scripts/housekeeping-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-hk-'));
process.env.STUDIO_DATA = tmp;
process.env.STUDIO_TEST_ONLY = '1';
delete process.env.STUDIO_CODEX_ROOT;

const hs = await import('../lib/housekeeping.mjs');
const { parseAssistantCommand, executeAssistantCommand } = await import('../lib/assistant-commands.mjs');
const { MODELS } = await import('../lib/llm.mjs');

// ---------- 1. 纯函数：整理 ----------
const t0 = Date.now();
const old = new Date(t0 - 80 * 3600 * 1000).toISOString();
const st = {
  rooms: [{
    id: 'r1', kind: 'canvas', name: '画布', items: [{ id: 'i1', deleted: false }, { id: 'i2', deleted: true, deletedAt: new Date(t0 - 1000).toISOString() }],
    edges: [{ id: 'e1', from: 'i1', to: 'i2' }, { id: 'e2', from: 'i1', to: 'ghost' }, { id: 'e3', from: 'i1', to: 'i1' }],
    marks: [{ id: 'm1', anchor: { itemId: 'i1' }, status: 'open', createdAt: old }, { id: 'm2', anchor: { itemId: 'ghost' }, status: 'open' }, { id: 'm3', anchor: { x: 1, y: 2 }, status: 'open' }],
    zones: [],
  }],
  ui: { activeRoom: 'r1', selection: ['i1', 'i2', 'ghost'], openMarkId: 'm2' },
  roster: [{ id: 'a1', name: '甲', status: 'idle', progress: 150 }],
  asks: [
    { id: 'q1', status: 'confirmed', repliedAt: new Date(t0 - 100 * 3600 * 1000).toISOString(), from: 'a1', to: '*' },
    { id: 'q2', status: 'open', from: 'a1', to: '*' },
    { id: 'q3', status: 'confirmed', repliedAt: new Date(t0 - 1000).toISOString(), from: 'a1', to: '*' },
  ],
  tasks: [],
};
const tr = hs.tidyState(st, { askKeepDone: 1 });
assert.equal(tr.removedEdges, 2, '孤儿/自环连线清掉');
assert.equal(tr.removedMarks, 1, '锚点已不存在的批注清掉');
assert.equal(tr.cleanedSelection, 2, '选中项里不存在的/已删的清掉');
assert.equal(tr.cleanedOpenMark, 1, '指向失效批注的 openMarkId 清掉');
assert.equal(tr.fixedProgress, 1, 'progress 回到 0..100');
assert.equal(st.asks.filter((q) => q.status !== 'open').length, 1, '已处理确认只留最近 1 条');
assert.equal(st.asks.filter((q) => q.status === 'open').length, 1, 'open 全留');

// ---------- 2. 纯函数：一键清理 ----------
const cst = {
  rooms: [{
    id: 'r1', kind: 'canvas', items: [
      { id: 'keep' }, { id: 'delOld', deleted: true, deletedAt: new Date(t0 - 10 * 3600 * 1000).toISOString() },
      { id: 'delNew', deleted: true, deletedAt: new Date(t0 - 10 * 1000).toISOString() },
    ],
    edges: [{ id: 'e1', from: 'keep', to: 'delOld' }],
    marks: [{ id: 'm1', anchor: { itemId: 'delOld' }, status: 'open' }, { id: 'm2', anchor: { itemId: 'keep' }, status: 'open' }],
    zones: [],
  }],
  ui: { activeRoom: 'r1', selection: ['keep'], openMarkId: null },
  roster: [{ id: 'a1', name: '甲' }],
  asks: [{ id: 'q1', status: 'confirmed' }, { id: 'q2', status: 'open' }],
  tasks: [],
};
// 只清 1 小时前删的：delOld 清，delNew 留
const cr1 = hs.cleanupProjectState(cst, { deletedBefore: t0 - 3600 * 1000, keepAsks: 0 });
assert.equal(cr1.purgedItems, 1);
assert.ok(cst.rooms[0].items.some((i) => i.id === 'delNew'), '晚于阈值的回收站卡片保留');
assert.ok(!cst.rooms[0].items.some((i) => i.id === 'delOld'));
assert.equal(cr1.purgedMarks, 1, '挂在被清卡上的批注一起清掉');
assert.equal(cr1.removedEdges, 1, '指向被清卡的连线清掉');
assert.equal(cst.asks.filter((q) => q.status !== 'open').length, 0, 'keepAsks=0 清空已处理确认');
// 默认（deletedBefore 不传）清空整个回收站
const cr2 = hs.cleanupProjectState(cst, { keepAsks: 0 });
assert.equal(cr2.purgedItems, 1, 'delNew 也被清掉');
assert.equal(cst.rooms[0].items.length, 1);

// ---------- 3. 纯函数：停用 / 启用 / 清除停用 ----------
const dst = {
  roster: [{ id: 'a1', name: '青砖', status: 'idle' }, { id: 'a2', name: '旧工', status: 'working' }],
  asks: [{ id: 'q1', status: 'open', to: 'a1', from: null }, { id: 'q2', status: 'open', to: 'a2', from: 'x' }],
  tasks: [{ id: 't1', status: 'open', to: 'a1', fromName: '助手', text: 'a' }, { id: 't2', status: 'open', to: 'a2', fromName: '助手', text: 'b' }],
};
assert.ok(hs.disableAgent(dst, '青砖', '任务完成'));
assert.equal(dst.roster[0].status, 'disabled');
assert.equal(dst.roster[0].disabledReason, '任务完成');
assert.ok(hs.enableAgent(dst, '青砖'));
assert.equal(dst.roster[0].status, 'idle');
hs.disableAgent(dst, '青砖');
hs.disableAgent(dst, '旧工');
const pg = hs.purgeDisabledAgents(dst);
assert.deepEqual(pg.removed.sort(), ['旧工', '青砖'].sort());
assert.equal(dst.roster.length, 0);
assert.equal(pg.removedAsks, 2);
assert.equal(pg.removedTasks, 2);
assert.equal(dst.asks.every((q) => q.status === 'closed'), true);
assert.equal(dst.tasks.every((t) => t.status === 'cancelled'), true);

// ---------- 4. 纯函数：派任务 / 完成 ----------
const tst = { roster: [{ id: 'a1', name: '青砖', status: 'idle' }], tasks: [] };
const added = hs.addTask(tst, { fromName: '助手', to: '青砖', text: '核对接口', title: '接口' });
assert.ok(added.task && added.task.id.startsWith('tk'));
assert.equal(added.task.to, 'a1');
assert.equal(hs.addTask(tst, { fromName: '助手', to: '不存在', text: 'x' }).error.includes('找不到'), true);
assert.equal(hs.addTask(tst, { fromName: '助手', to: '青砖', text: '' }).error.includes('不能为空'), true);
assert.ok(hs.addTask(tst, { fromName: '助手', to: '*', text: '全体通知' }).task.toName === '全体');
const fin = hs.finishTask(tst, added.task.id, { byName: '青砖', text: '已完成' });
assert.equal(fin.task.status, 'done');
assert.equal(fin.task.doneBy, '青砖');
assert.equal(hs.finishTask(tst, added.task.id).already, true);
assert.equal(hs.finishTask(tst, 'tk_missing'), null);

// ---------- 5. 纯函数：回收站目录 ----------
const trashTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-trash-'));
fs.mkdirSync(path.join(trashTmp, 'old-1700000000000'));
fs.mkdirSync(path.join(trashTmp, 'new-1799999999999'));
const pt = hs.purgeTrashDir(trashTmp, { olderBefore: 1750000000000 });
assert.deepEqual(pt.removed, ['old-1700000000000']);
assert.ok(fs.existsSync(path.join(trashTmp, 'new-1799999999999')));
const ptDry = hs.purgeTrashDir(trashTmp, { olderBefore: 1900000000000, dryRun: true });
assert.deepEqual(ptDry.removed, ['new-1799999999999']);
assert.ok(fs.existsSync(path.join(trashTmp, 'new-1799999999999')), 'dryRun 不删');
fs.rmSync(trashTmp, { recursive: true, force: true });

// ---------- 6. 口令解析 ----------
const P = (x) => parseAssistantCommand(x);
assert.equal(P('整理').type, 'tidy');
assert.equal(P('帮我整理一下项目').type, 'tidy');
assert.equal(P('整理画布'), null, '整理画布不算整理数据');
assert.equal(P('一键清理').type, 'cleanup');
assert.equal(P('清理').type, 'cleanup');
assert.equal(P('清理回收站').type, 'cleanup');
assert.equal(P('清理状态').type, 'status');
assert.equal(P('清除停用 agent').type, 'purgeDisabled');
assert.equal(P('清理所有已停用的agent').type, 'purgeDisabled');
assert.equal(P('清停用').type, 'purgeDisabled');
assert.deepEqual([P('停用 青砖').type, P('停用 青砖').name], ['disable', '青砖']);
assert.deepEqual([P('启用青砖').type, P('启用青砖').name], ['enable', '青砖']);
assert.deepEqual([P('给青砖发任务：检查接口').type, P('给青砖发任务：检查接口').to, P('给青砖发任务：检查接口').text], ['task', '青砖', '检查接口']);
assert.deepEqual([P('通知 CLI：来对齐一下').to, P('通知 CLI：来对齐一下').text], ['CLI', '来对齐一下']);
assert.equal(P('给千惠·地牢线发任务：看下接口').to, '千惠·地牢线');
assert.deepEqual([P('定时清理每2小时').type, P('定时清理每2小时').everyMinutes], ['schedule', 120]);
assert.deepEqual([P('定时清理 每 30 分钟').everyMinutes], [30]);
assert.equal(P('开启定时清理').enabled, true);
assert.equal(P('关闭定时清理').enabled, false);
assert.equal(P('定时清理状态').show, true);
assert.equal(P('状态').type, 'status');
assert.equal(P('帮助').type, 'help');
assert.equal(P('今天天气怎么样'), null);
assert.equal(P('停用 定时清理').type, 'schedule');

// ---------- 7. 口令执行（mock invoke） ----------
const calls = [];
const mockInvoke = (pid, action, args) => { calls.push([pid, action, args]); return { result: { removedEdges: 1, removedMarks: 0, prunedAsks: 1, cleanedSelection: 0, cleanedOpenMark: 0, purgedItems: 2, purgedMarks: 1, removed: ['青砖'], removedAsks: 1, removedTasks: 0, agent: { name: '青砖' }, task: { toName: '青砖', text: '检查接口' } } }; };
let sched = { enabled: true, everyMinutes: 360 };
const runCmd = (text) => executeAssistantCommand(text, { pid: 'p1', invoke: mockInvoke, schedule: { get: () => sched, set: (p) => (sched = { ...sched, ...p }) }, state: { rooms: [], roster: [], asks: [], tasks: [] } });
let r = await runCmd('整理');
assert.equal(r.ok, true); assert.equal(calls.at(-1)[1], 'studio.tidy');
r = await runCmd('一键清理'); assert.equal(calls.at(-1)[1], 'studio.cleanup');
r = await runCmd('清除停用 agent'); assert.equal(calls.at(-1)[1], 'agent.purgeDisabled'); assert.ok(r.message.includes('青砖'));
r = await runCmd('停用 青砖'); assert.equal(calls.at(-1)[1], 'agent.disable'); assert.equal(calls.at(-1)[2].name, '青砖');
r = await runCmd('启用 青砖'); assert.equal(calls.at(-1)[1], 'agent.enable');
r = await runCmd('给青砖发任务：检查接口'); assert.equal(calls.at(-1)[1], 'agent.task'); assert.equal(calls.at(-1)[2].to, '青砖');
r = await runCmd('定时清理每2小时'); assert.equal(sched.everyMinutes, 120); assert.equal(sched.enabled, true);
r = await runCmd('关闭定时清理'); assert.equal(sched.enabled, false);
r = await runCmd('帮助'); assert.ok(r.message.includes('一键清理'));
r = await runCmd('今天天气'); assert.equal(r.handled, false);

// ---------- 8. 模型清单含硅基流动与兜底 ----------
assert.ok(MODELS.some((m) => m.provider === 'siliconflow' && m.id === 'Qwen/Qwen2.5-7B-Instruct'));
assert.ok(MODELS.some((m) => m.id === 'deepseek-chat'));

// ---------- 8b. 助手 command 动作（口令走线程消息，未命中交回大模型） ----------
const { assistant } = await import('../lib/assistant.mjs');
const pdir = path.join(tmp, 'projects', 'p-cmd');
fs.mkdirSync(pdir, { recursive: true });
const pctx = { id: 'p-cmd', dir: pdir, project: { id: 'p-cmd' }, state: { rooms: [], roster: [] }, events: [] };
let cmdSeen = '';
const svc = assistant({
  loadProject: () => pctx, invoke: () => { throw Error('command mock 不应 invoke'); },
  pFiles: () => ({ assetsDir: path.join(pdir, 'assets') }), ask: async () => 'LLM',
  commands: async (text) => text === '闲聊' ? { handled: false } : ((cmdSeen = text), { handled: true, ok: true, message: '已执行：' + text, intent: { type: 'tidy' } }),
});
const aout = await svc({ project: 'p-cmd', action: 'command', text: '整理', id: '11111111-1111-4111-8111-111111111111', room: 'rm_x' });
assert.equal(aout.handled, true);
assert.equal(cmdSeen, '整理');
assert.equal(aout.thread.messages.at(-1).answer, '已执行：整理');
assert.equal(aout.thread.messages.at(-1).command, 'tidy');
const aout2 = await svc({ project: 'p-cmd', action: 'command', text: '闲聊', id: '22222222-2222-4222-8222-222222222222', room: 'rm_x' });
assert.equal(aout2.handled, false);
assert.equal(aout2.thread.messages.length, 1, '未命中的口令不写线程');

// ---------- 9. 隔离服务端到端（临时数据目录 + 随机端口） ----------
// 独立的命令测试只创建消息文件，不能把它伪装成正式的已索引项目。
fs.renameSync(pdir, path.join(tmp, 'command-fixture'));
const srvMod = await import('../server.mjs');
const server = srvMod.server;
await new Promise((res) => server.listen(0, '127.0.0.1', res));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;
async function api(method, p, body) {
  const resp = await fetch(base + p, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await resp.json();
  return { status: resp.status, j };
}
try {
  const created = await api('POST', '/api/projects', { name: '管家测试', template: 'canvas', asAgent: true, author: '测试员' });
  assert.equal(created.status, 201);
  const pid = created.j.project.id;
  const room = created.j.state.rooms.find((r) => r.kind === 'canvas');
  // 两张卡：A 保留，B 删除进回收站并挂批注 + 连线
  const a = (await api('POST', `/api/projects/${pid}/agent`, { action: 'item.add', args: { roomId: room.id, kind: 'note', title: 'A', text: 'keep', x: 10, y: 10 }, author: '测试员' })).j.result.item;
  const b = (await api('POST', `/api/projects/${pid}/agent`, { action: 'item.add', args: { roomId: room.id, kind: 'note', title: 'B', text: 'del', x: 400, y: 10 }, author: '测试员' })).j.result.item;
  await api('POST', `/api/projects/${pid}/agent`, { action: 'edge.add', args: { roomId: room.id, from: a.id, to: b.id }, author: '测试员' });
  await api('POST', `/api/projects/${pid}/agent`, { action: 'mark.create', args: { roomId: room.id, itemId: b.id, text: '挂 B 的批注' }, author: '测试员' });
  await api('POST', `/api/projects/${pid}/agent`, { action: 'item.delete', args: { id: b.id }, author: '测试员' });
  // 工位：加一个青砖，派任务、停用、清除停用
  await api('POST', `/api/projects/${pid}/agent`, { action: 'agent.update', args: { add: true, name: '青砖', role: '城镇' }, author: '测试员' });
  let r = await api('POST', `/api/projects/${pid}/assistant`, { text: '给青砖发任务：检查接口', room: room.id });
  assert.equal(r.status, 200); assert.equal(r.j.handled, true); assert.ok(r.j.message.includes('青砖'));
  r = await api('POST', `/api/projects/${pid}/assistant`, { text: '停用 青砖', room: room.id });
  assert.equal(r.j.handled, true);
  let st1 = (await api('GET', `/api/projects/${pid}/state`)).j;
  assert.equal(st1.state.roster.find((x) => x.name === '青砖').status, 'disabled');
  assert.equal(st1.state.tasks.filter((t) => t.status === 'open').length, 1);
  // 整理 & 一键清理
  r = await api('POST', `/api/projects/${pid}/assistant`, { text: '一键清理', room: room.id });
  assert.equal(r.j.handled, true);
  st1 = (await api('GET', `/api/projects/${pid}/state`)).j;
  const cv = st1.state.rooms.find((x) => x.id === room.id);
  assert.equal(cv.items.some((i) => i.id === b.id), false, '回收站里的 B 被永久清掉');
  assert.equal(cv.items.some((i) => i.id === a.id), true, '保留卡 A 还在');
  assert.equal(cv.items.length, 2, '只剩初始便签 + 保留卡 A');
  assert.equal(cv.edges.length, 0, '指向 B 的连线清掉');
  assert.equal(cv.marks.filter((m) => m.anchor && m.anchor.itemId === b.id).length, 0, '挂 B 的批注清掉');
  // 清除停用 agent（含把青砖的任务取消）
  r = await api('POST', `/api/projects/${pid}/assistant`, { text: '清除停用 agent', room: room.id });
  assert.equal(r.j.handled, true);
  st1 = (await api('GET', `/api/projects/${pid}/state`)).j;
  assert.equal(st1.state.roster.some((x) => x.name === '青砖'), false);
  assert.equal(st1.state.tasks.find((t) => t.status === 'cancelled') !== undefined, true);
  // 定时清理配置 & 立即全站维护
  let hk = await api('GET', '/api/housekeeping');
  assert.equal(hk.status, 200); assert.equal(typeof hk.j.schedule.everyMinutes, 'number');
  hk = await api('POST', '/api/housekeeping', { action: 'config', enabled: true, everyMinutes: 90 });
  assert.equal(hk.j.schedule.everyMinutes, 90);
  hk = await api('POST', '/api/housekeeping', { action: 'run' });
  assert.equal(hk.status, 200); assert.equal(hk.j.report.reason, 'manual');
  hk = await api('POST', '/api/housekeeping', { action: 'purge-disabled' });
  assert.equal(hk.status, 200); assert.ok(Array.isArray(hk.j.report.removed));
  // 新动作出现在动作目录（studio_invoke / MCP 共用）
  const caps = (await api('GET', '/api/capabilities')).j.capabilities.map((c) => c.action);
  for (const must of ['studio.tidy', 'studio.cleanup', 'studio.schedule', 'agent.disable', 'agent.enable', 'agent.purgeDisabled', 'agent.task', 'agent.taskDone']) assert.ok(caps.includes(must), '缺少动作 ' + must);
  // 清理临时项目
  await api('DELETE', `/api/projects/${pid}`);
  console.log('PASS 管家：整理/一键清理/停用清除/派任务/口令/定时配置/隔离服务端到端');
} finally {
  await new Promise((res) => server.close(res));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 忽略 */ }
}
