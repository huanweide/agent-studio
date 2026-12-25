// agent工作室 · v1.5.0 协作秩序：分类 / 工作树 / 越界保护 / 错误说明 / 即时对接 / 工作室提醒
// 运行：node scripts/collab-test.mjs（临时数据目录 + 隔离服务）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-collab-'));
process.env.STUDIO_DATA = tmp;
process.env.STUDIO_TEST_ONLY = '1';
delete process.env.STUDIO_CODEX_ROOT;

const check = (...a) => { for (const x of a) if (!x) throw new Error('bad'); };
const C = await import('../lib/collab.mjs');

// ---------- 1. 纯函数 ----------
check(C.CATEGORIES.includes('前端'), C.CATEGORIES.includes('后端'), C.CATEGORIES.includes('通用'));
assert.equal(C.normCategory(''), '通用');
assert.equal(C.normPath('./src/ui/*'), 'src/ui');
assert.equal(C.pathsOverlap('src/ui', 'src/ui/card.tsx'), true);
assert.equal(C.pathsOverlap('src/ui', 'src/uikit'), false);
const roster = [
  { id: 'a1', name: '甲', status: 'idle', category: '前端', worktree: { paths: ['src/ui'], rooms: ['r1'] } },
  { id: 'a2', name: '乙', status: 'idle', category: '后端', worktree: { paths: ['src/api'], rooms: ['r2'] } },
];
assert.equal(C.checkWorktreeConflict(roster, 'a2', { paths: ['src/ui/btn'], rooms: [] }).kind, 'path');
assert.equal(C.checkWorktreeConflict(roster, 'a2', { paths: [], rooms: ['r1'] }).kind, 'room');
assert.equal(C.checkWorktreeConflict(roster, 'a2', { paths: ['src/api/x'], rooms: ['r2'] }), null, '自己的区域不算冲突');
const stMin = { roster, handoffs: [], rooms: [{ id: 'r1' }, { id: 'r2' }, { id: 'r3' }] };
const asA = { kind: 'agent', name: '甲' }, asB = { kind: 'agent', name: '乙' }, asH = { kind: 'human', name: '斯瑞' };
assert.equal(C.roomWriteScope(stMin, asA, 'r1').allowed, true);
assert.equal(C.roomWriteScope(stMin, asB, 'r1').allowed, false, '乙不能覆盖甲的工作区');
assert.equal(C.roomWriteScope(stMin, asH, 'r1').allowed, true, '人永远可以');
assert.equal(C.roomWriteScope(stMin, asB, 'r3').allowed, true, '无主区域可协商');
assert.equal(C.pathWriteScope(stMin, asB, 'src/ui/a.tsx').allowed, false);
assert.equal(C.pathWriteScope(stMin, asA, 'src/ui/a.tsx').allowed, true);
const ex = C.explainError({ status: 409, action: 'item.add', message: '越界：工作区属于「甲」的工作树' });
assert.match(ex.hint, /checkScope|handoff/, '越界给下一步指引');
assert.match(C.explainError({ status: 423, action: 'doc.append', message: '文档已锁定' }).hint, /doc\.setStatus/, '锁定 423 给解锁指引');
assert.match(C.explainError({ status: 404, action: 'item.update', message: '找不到卡片' }).hint, /studio_state/, '404 提示读最新 id');
const pn = C.pushNotice({ notices: [] }, { to: '乙', kind: 'error', text: 'x' });
assert.equal(pn.read, false);
assert.equal(C.ackNotice({ notices: [pn] }, { id: pn.id }).acked, 1);
console.log('PASS 纯函数：分类/工作树重叠/作用域/错误翻译/提醒已读');

// ---------- 2. 隔离服务端到端 ----------
const srvMod = await import('../server.mjs');
const server = srvMod.server;
await new Promise((res) => server.listen(0, '127.0.0.1', res));
const base = `http://127.0.0.1:${server.address().port}`;
async function api(method, p, body) {
  const resp = await fetch(base + p, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  return { status: resp.status, j: await resp.json() };
}
const act = async (pid, author, action, args = {}) => api('POST', `/api/projects/${pid}/agent`, { action, args, author });
const stateOf = async (pid) => (await api('GET', `/api/projects/${pid}/state`)).j.state;
try {
  const created = await api('POST', '/api/projects', { name: '协同测试', template: 'canvas', asAgent: true, author: '甲' });
  assert.equal(created.status, 201);
  const pid = created.j.project.id;

  // 分类 + 工作树：甲（前端）建自己的区，乙（后端）另建一个
  let r = await act(pid, '甲', 'agent.update', { add: true, name: '甲', role: '界面', category: '前端' });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  r = await act(pid, '甲', 'room.create', { kind: 'canvas', name: '甲的界面区' });
  const roomA = r.j.result.room.id;
  r = await act(pid, '乙', 'agent.update', { add: true, name: '乙', role: '接口', category: '后端' });
  r = await act(pid, '乙', 'room.create', { kind: 'canvas', name: '乙的接口区' });
  const roomB = r.j.result.room.id;
  let st = await stateOf(pid);
  let A = st.roster.find((x) => x.name === '甲'), B = st.roster.find((x) => x.name === '乙');
  assert.equal(A.category, '前端'); assert.equal(B.category, '后端');
  assert.ok(A.worktree.rooms.includes(roomA), '甲的工作树自动含其自建区');
  assert.ok(B.worktree.rooms.includes(roomB));
  // 甲声明路径工作树
  r = await act(pid, '甲', 'agent.update', { name: '甲', worktree: { paths: ['src/ui'], rooms: [roomA] } });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  // 路径声明 + 冲突拒绝
  r = await act(pid, '乙', 'agent.update', { name: '乙', worktree: { paths: ['src/ui'], rooms: [] } });
  assert.equal(r.status, 409, '乙不能声明甲已占用的路径');
  assert.ok(r.j.hint, '冲突响应带 explain/hint');
  r = await act(pid, '乙', 'agent.update', { name: '乙', worktree: { paths: ['src/api'], rooms: [roomB] } });
  assert.equal(r.status, 200);
  // 越界写入拒绝：乙写甲的工作区 → 409 + 工作室提醒
  r = await act(pid, '乙', 'item.add', { roomId: roomA, kind: 'note', title: '越界卡', text: 'x' });
  assert.equal(r.status, 409, '乙不能写甲的工作区');
  assert.match(r.j.error, /越界|工作树/);
  assert.ok(r.j.explain && r.j.hint, '报错带工作室说明与下一步');
  st = await stateOf(pid);
  assert.ok(st.notices.some((n) => n.kind === 'conflict' && /越界|工作树/.test(n.text)), '越界记入工作室提醒');
  // 自己 / 无主区域可写
  r = await act(pid, '乙', 'item.add', { roomId: roomB, kind: 'note', title: '乙的卡', text: 'ok' });
  assert.equal(r.status, 200);
  r = await act(pid, '乙', 'item.add', { roomId: created.j.state.rooms.find((x) => x.kind === 'canvas').id, kind: 'note', title: '无主共享卡', text: 'ok' });
  assert.equal(r.status, 200, '无主区域可写');
  // checkScope 自查
  r = await act(pid, '乙', 'agent.checkScope', { agent: '乙', roomId: roomA, path: 'src/ui/card.tsx' });
  assert.equal(r.status, 200);
  assert.equal(r.j.result.room.allowed, false); assert.equal(r.j.result.room.owner, '甲');
  assert.equal(r.j.result.path.allowed, false); assert.equal(r.j.result.path.owner, '甲');

  // 即时对接：甲 → 乙，立即生效（待确认）；乙立刻能写甲的区
  r = await act(pid, '甲', 'agent.handoff', { to: '乙', note: '把界面区的卡片交给乙' });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const hf = r.j.result.handoff;
  assert.equal(hf.status, 'pending');
  st = await stateOf(pid);
  B = st.roster.find((x) => x.name === '乙');
  assert.equal(B.status, 'working'); assert.match(B.doing, /接手自「甲」/);
  assert.equal(B.roomId, roomA);
  assert.ok(st.notices.some((n) => n.kind === 'handoff' && n.to === '乙'), '乙收到对接提醒');
  r = await act(pid, '乙', 'item.add', { roomId: roomA, kind: 'note', title: '接手后写卡', text: 'ok' });
  assert.equal(r.status, 200, '对接后乙可写甲的区');
  // 退回：状态还原，再写又被拦
  r = await act(pid, '乙', 'agent.handoffAck', { id: hf.id, accept: false });
  assert.equal(r.status, 200);
  assert.equal(r.j.result.handoff.status, 'returned');
  r = await act(pid, '乙', 'item.add', { roomId: roomA, kind: 'note', title: '退回后再写', text: 'no' });
  assert.equal(r.status, 409, '退回后乙又不能写甲的区');
  // 再来一次并确认
  r = await act(pid, '甲', 'agent.handoff', { to: '乙', note: '再对接一次' });
  const hf2 = r.j.result.handoff;
  r = await act(pid, '乙', 'agent.handoffAck', { id: hf2.id, accept: true });
  assert.equal(r.j.result.handoff.status, 'accepted');
  // 提醒已读
  r = await act(pid, '乙', 'notice.list', {});
  const unread = r.j.result.notices;
  assert.ok(unread.length > 0);
  r = await act(pid, '乙', 'notice.ack', { all: true });
  assert.ok(r.j.result.acked >= 1);
  r = await act(pid, '乙', 'notice.list', {});
  assert.equal(r.j.result.notices.length, 0, '确认后未读清空');

  // 新动作进动作目录
  const caps = (await api('GET', '/api/capabilities')).j.capabilities.map((c) => c.action);
  for (const must of ['agent.handoff', 'agent.handoffAck', 'agent.checkScope', 'notice.list', 'notice.ack']) assert.ok(caps.includes(must), '缺少动作 ' + must);
  await api('DELETE', `/api/projects/${pid}`);
  console.log('PASS 端到端：分类/工作树冲突/越界409+提醒/自查归属/即时对接+待确认/退回还原/提醒已读');
} finally {
  server.close();
  if (server.closeAllConnections) { try { server.closeAllConnections(); } catch {} }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
