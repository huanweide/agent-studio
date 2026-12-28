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

  // ---------- v1.6.0 架构图谱：四类卡片 / 连线 / 共享点提醒 / 卡片下通讯 ----------
  // 纯函数：短路径、节点规范化、共享计算
  assert.equal(C.shortPath('src/game/doll/attire.ts', 30), 'src/game/doll/attire.ts');
  assert.match(C.shortPath('C:/Users/x/projects/very/deep/folder/public/styles.css', 24), /^…?\//);
  const nn = C.normAtlasNode({ kind: 'code', title: '衣装状态机', path: 'src/game/doll/attire.ts', lines: '96-184', role: '衣装层状态与切换演算', code: 'x', status: 'done', summary: 'S', html: '<b>x</b>', verdict: 'aligned', points: ['a', 'b', 'c', 'd', 'e'] });
  assert.equal(nn.kind, 'code'); assert.equal(nn.change, 'edit'); assert.equal(nn.status, ''); assert.equal(nn.html, ''); assert.equal(nn.verdict, ''); assert.equal(nn.points.length, 4);
  const atMin = C.normAtlas({
    nodes: [
      { id: 'f1', kind: 'feature', title: 'F1', owner: '甲' },
      { id: 'f2', kind: 'feature', title: 'F2', owner: '乙' },
      { id: 'c1', kind: 'code', title: '代码块', path: 'a/b.ts', role: '干活' },
    ],
    links: [{ from: 'f1', to: 'c1' }, { from: 'f2', to: 'c1' }, { from: 'f1', to: 'nope' }, { from: 'f1', to: 'c1' }],
  });
  assert.equal(atMin.nodes.length, 3); assert.equal(atMin.links.length, 2, '重复/悬空连线被丢弃');
  assert.equal(atMin.links[0].rel, 'implements');
  const shMin = C.atlasShared(atMin, [{ name: '甲', status: 'working' }, { name: '乙', status: 'working' }]);
  assert.equal(shMin.length, 1); assert.deepEqual(shMin[0].owners.sort(), ['甲', '乙'].sort());
  const stMin2 = C.atlasStats(atMin, [{ name: '甲' }, { name: '乙' }]);
  assert.equal(stMin2.features.total, 2); assert.equal(stMin2.codes.total, 1); assert.equal(stMin2.shared, 1);

  // 端到端：建功能/代码/构想/对照，连线触发共享提醒，卡片下 agent.msg 对齐
  r = await act(pid, '甲', 'atlas.node', { kind: 'feature', title: '衣装分层互动', summary: '三层衣装可换，切换即演算', status: 'doing', points: ['三层可换', '切换即演算'] });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const fa = r.j.result.node;
  assert.equal(fa.owner, '甲'); assert.equal(fa.summary, '三层衣装可换，切换即演算');
  r = await act(pid, '甲', 'atlas.node', { kind: 'code', title: '衣装状态机', path: 'src/game/doll/attire.ts', lines: '96-184', role: '衣装层状态与切换演算', code: 'export function applyLayers() {}', points: ['attireLayers'] });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const code = r.j.result.node;
  assert.equal(code.owner, '甲'); assert.equal(code.change, 'edit');
  r = await act(pid, '乙', 'atlas.node', { kind: 'feature', title: '共享样式变量', summary: '图谱卡片与主题变量共用样式段', status: 'doing' });
  const fb = r.j.result.node; assert.equal(fb.owner, '乙');
  r = await act(pid, '甲', 'atlas.link', { from: fa.id, to: code.id });
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.result.link.rel, 'implements');
  r = await act(pid, '乙', 'atlas.link', { from: fb.id, to: code.id });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.result.shared.length, 1, '第二人牵到同一代码块 → 共享点');
  assert.deepEqual(r.j.result.shared[0].owners.sort(), ['甲', '乙'].sort());
  // 共享提醒发给两位
  r = await act(pid, '乙', 'notice.list', {});
  const shareNotice = r.j.result.notices.find((n) => n.kind === 'share');
  assert.ok(shareNotice, '共享代码块应发工作室提醒'); assert.match(shareNotice.hint, /说清各自改哪段|留言|agent\.msg/);
  r = await act(pid, '甲', 'notice.list', {});
  assert.ok(r.j.result.notices.some((n) => n.kind === 'share'), '另一方也收到共享提醒');
  // 卡片下通讯：乙 → 甲，ref=代码块 id
  r = await act(pid, '乙', 'agent.msg', { to: '甲', ref: code.id, text: '我只加 .atlas-* 新段，不动 .ar-* 旧规则；主题变量归你改' });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.result.message.from, '乙'); assert.equal(r.j.result.message.to, '甲'); assert.equal(r.j.result.message.ref, code.id);
  // 可交互构想（HTML）与实拍对照（两类图片）
  r = await act(pid, '甲', 'atlas.node', { kind: 'mock', title: '衣装切换条 · 前端构想', summary: '三段切换 + 回执', html: '<!doctype html><button id="b">切换</button>', points: ['三段切换', '即时回执'] });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const mock = r.j.result.node; assert.match(mock.html, /button/);
  r = await act(pid, '甲', 'atlas.link', { from: fa.id, to: mock.id }); assert.equal(r.status, 200);
  const up = await api('POST', `/api/projects/${pid}/upload`, { name: 'px.png', dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=' });
  assert.equal(up.status, 200); const assetUrl = up.j.url;
  r = await act(pid, '甲', 'atlas.node', { kind: 'result', title: '衣装切换 · 构想 vs 实拍', asset: assetUrl, actual: assetUrl, verdict: 'diff', points: ['回执音偏晚 120ms'] });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const res = r.j.result.node; assert.equal(res.verdict, 'diff');
  r = await act(pid, '甲', 'atlas.link', { from: fa.id, to: res.id }); assert.equal(r.status, 200);
  // 校验：代码块卡缺 path / 构想卡缺 html / 对照卡无图 → 400
  r = await act(pid, '甲', 'atlas.node', { kind: 'code', title: '坏卡', role: 'x' }); assert.equal(r.status, 400);
  r = await act(pid, '甲', 'atlas.node', { kind: 'mock', title: '坏构想' }); assert.equal(r.status, 400);
  r = await act(pid, '甲', 'atlas.node', { kind: 'result', title: '坏对照' }); assert.equal(r.status, 400);
  r = await act(pid, '甲', 'agent.msg', { to: '甲', text: '自言自语' }); assert.equal(r.status, 400, '不能只给自己发通讯');
  r = await act(pid, '甲', 'agent.msg', { to: '乙', ref: 'an_nope', text: 'x' }); assert.equal(r.status, 404, 'ref 必须指向真实卡片');
  // 状态里能读到全部细节，统计与共享可算
  st = await stateOf(pid);
  assert.equal(st.atlas.nodes.length, 5);
  assert.equal(st.atlas.links.length, 4);
  assert.equal(st.messages.length, 1);
  assert.equal(st.atlas.nodes.find((n) => n.id === code.id).lines, '96-184');
  assert.match(st.atlas.nodes.find((n) => n.id === mock.id).html, /button/);
  const man = (await api('GET', `/api/projects/${pid}/ui`)).j;
  assert.ok(man.atlas && man.atlas.codes.total === 1 && man.atlas.shared === 1, 'studio_state 带图谱统计');
  assert.ok(Array.isArray(man.atlasShared) && man.atlasShared.length === 1, 'studio_state 带共享点');
  // 修改卡片（传 id 更新 verdict 与代码片段）
  r = await act(pid, '甲', 'atlas.node', { id: res.id, verdict: 'aligned', points: ['已对齐'] });
  assert.equal(r.status, 200); assert.equal(r.j.result.node.verdict, 'aligned'); assert.equal(r.j.result.node.asset, assetUrl, '更新不清空未改字段');
  // 新动作进目录
  const capsA = (await api('GET', '/api/capabilities')).j.capabilities.map((c) => c.action);
  for (const must of ['atlas.node', 'atlas.link', 'atlas.unlink', 'atlas.remove', 'agent.msg']) assert.ok(capsA.includes(must), '缺少动作 ' + must);

  // 启用共享区的项目复用老画布，同一目标只保留一份声明。
  const demo=(await api('POST','/api/projects',{name:'共同开发',template:'canvas'})).j;
  const shared=demo.project.id;
  const call=async(author,action,args={},status=200)=>{
    const res=await act(shared,author,action,args);
    assert.equal(res.status,status,action+' '+JSON.stringify(res.j).slice(0,250));
    return res.j.result;
  };
  const front=demo.state.rooms.find(x=>x.kind==='canvas').id;
  const back=(await call('甲','room.create',{name:'接口',shared:true})).room.id;
  const areas=[{name:'前端区',roomId:front},{name:'后端区',roomId:back}];
  await call('甲','project.update',{areas:[areas[0],areas[0]]},400);
  await call('甲','project.update',{areas});
  await call('甲','room.delete',{roomId:front},409);
  await call('甲','agent.update',{name:'甲',worktreeRooms:[front]},409);
  const initial=(await stateOf(shared)).rooms.length;
  await call('甲','room.create',{name:'前端界面'});
  assert.equal((await stateOf(shared)).joint?.length||0,0);
  await call('甲','room.create',{area:'空',topic:'花厅交互',part:'测试'},400);
  await call('甲','room.create',{area:'前端区',topic:'花厅交互'},400);
  const topic='花厅交互';
  const start=await call('甲','room.create',{topic,part:'渲染',need:'接口',agreement:'共用人物id'});
  assert.equal(start.roomId,front);
  await call('甲','room.create',{topic,part:'绘制人物',area:'前端区'});
  await call('乙','room.create',{area:'后端区',topic,part:'接口',agreement:'不同约定'},409);
  const joined=await call('乙','room.create',{area:'后端区',topic,part:'接口'});
  assert.equal(joined.roomId,front);
  assert.equal(joined.job.members.length,2);
  assert.equal(joined.job.members[0].need,'接口');
  assert.equal(joined.job.members[1].area,'后端区');
  await call('乙','room.create',{topic:'其他',area:'后端区',part:'双开'},409);
  await call('甲','room.create',{area:'后端区'});
  const add=async(title,opts={})=>(await call('甲','item.add',{title,text:title,...opts})).item.id;
  const draft=await add('草稿'), kept=await add('交付',{temporary:false}), reviewed=await add('评审'), task=await add('关联');
  const marked=await add('批注'), report=await add('成果报告');
  await call('甲','mark.create',{itemId:marked,roomId:front,text:'保留意见'});
  await call('甲','agent.report',{title:'完成',itemId:report});
  await call('甲','item.review',{id:reviewed,verdict:'kept'});
  await call('甲','agent.task',{to:'乙',title:'检查',text:'检查接口',ref:task});
  const first=await call('甲','room.finish');
  assert.equal(first.remaining,1);
  const cards=async()=>(await stateOf(shared)).rooms.find(x=>x.id===front).items.filter(i=>!i.deleted).map(i=>i.id);
  assert.ok((await cards()).includes(draft));
  await call('乙','agent.update',{name:'乙',status:'idle'});
  const ended=await stateOf(shared);
  assert.equal(ended.rooms.length,initial);
  assert.equal(ended.joint.length,0);
  const ids=await cards();
  assert.ok(!ids.includes(draft) && [kept,reviewed,task,marked,report].every(i=>ids.includes(i)));
  await call('甲','item.restore',{id:draft});
  assert.ok((await cards()).includes(draft));
  await call('甲','room.create',{topic,part:'复查'});
  await call('甲','agent.leave');
  assert.equal((await stateOf(shared)).joint.length,0);
  await call('乙','project.update',{areas:[]});
  assert.equal((await stateOf(shared)).rooms.find(x=>x.id===back).name,'接口');
  console.log('PASS 共享区复用、共同声明、多人收工、保护评审与任务、草稿恢复、还原区名');

  // 新动作进动作目录
  const caps = (await api('GET', '/api/capabilities')).j.capabilities.map((c) => c.action);
  for (const must of ['agent.handoff', 'agent.handoffAck', 'agent.checkScope', 'notice.list', 'notice.ack']) assert.ok(caps.includes(must), '缺少动作 ' + must);
  await api('DELETE', `/api/projects/${pid}`);
  console.log('PASS 端到端：分类/工作树冲突/越界409+提醒/自查归属/即时对接+待确认/退回还原/提醒已读');
  console.log('PASS 架构图谱：四类卡片(功能/代码块/可交互构想/实拍对照)/连线/共享点提醒/卡片下通讯/校验');
} finally {
  server.close();
  if (server.closeAllConnections) { try { server.closeAllConnections(); } catch {} }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
