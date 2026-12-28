// agent工作室 · 协作秩序（v1.5.0）：分类 / 工作树 / 越界保护 / 错误说明 / 即时对接 / 工作室提醒
// 纯函数为主（不读写文件、不依赖 server），方便单测；服务器只做状态存取与动作接线。

export const CATEGORIES = ['统筹', '前端', '后端', '策划', '美术', '测试', '通用'];
export const DEFAULT_CATEGORY = '通用';

export function normCategory(v) {
  const s = String(v ?? '').trim().slice(0, 12);
  return s || DEFAULT_CATEGORY;
}

/** 路径归一：反斜杠→/、去 ./、去尾部 / 和 *（工作树按目录前缀归属） */
export function normPath(p) {
  let s = String(p ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
  s = s.replace(/\/+/g, '/').replace(/\/+$/, '').replace(/\/?\*+$/, '');
  if (!s || s === '*' || s === '.' || s === '/') return '';
  return s.slice(0, 140);
}

export function normWorktree(input) {
  const src = input && typeof input === 'object' ? input : {};
  const paths = Array.from(new Set((Array.isArray(src.paths) ? src.paths : []).map(normPath).filter(Boolean))).slice(0, 16);
  const rooms = Array.from(new Set((Array.isArray(src.rooms) ? src.rooms : []).map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 24);
  return { paths, rooms };
}

/** agent.update 增量合并工作树：传 worktree 对象，或 worktreePaths / worktreeRooms 数组 */
export function mergeWorktree(prev, patch = {}) {
  const base = normWorktree(prev);
  const next = { paths: base.paths.slice(), rooms: base.rooms.slice() };
  const p = patch.worktree && typeof patch.worktree === 'object' ? patch.worktree : null;
  const pathsIn = p && Array.isArray(p.paths) ? p.paths : patch.worktreePaths;
  const roomsIn = p && Array.isArray(p.rooms) ? p.rooms : patch.worktreeRooms;
  if (pathsIn !== undefined) next.paths = Array.isArray(pathsIn) ? pathsIn : [];
  if (roomsIn !== undefined) next.rooms = Array.isArray(roomsIn) ? roomsIn : [];
  return normWorktree(next);
}

/** 两个路径声明是否重叠（相同 / 前缀目录关系；按平台习惯忽略大小写） */
export function pathsOverlap(a, b) {
  const x = normPath(a).toLowerCase(), y = normPath(b).toLowerCase();
  if (!x || !y) return false;
  return x === y || x.startsWith(y + '/') || y.startsWith(x + '/');
}

/** 工作树冲突：路径重叠或工作区被别人认领 → 返回冲突对象，否则 null */
export function checkWorktreeConflict(roster, agentId, worktree) {
  const mine = normWorktree(worktree);
  for (const other of roster || []) {
    if (!other || other.id === agentId) continue;
    const w = normWorktree(other.worktree);
    const theirPath = mine.paths.find((p) => w.paths.some((q) => pathsOverlap(p, q)));
    if (theirPath) {
      const theirs = w.paths.find((q) => pathsOverlap(theirPath, q));
      return { kind: 'path', mine: theirPath, theirs, owner: { id: other.id, name: other.name }, message: `路径「${theirPath}」和「${other.name}」的工作树「${theirs}」重叠` };
    }
    const theirRoom = mine.rooms.find((r) => w.rooms.includes(r));
    if (theirRoom) {
      return { kind: 'room', mine: theirRoom, theirs: theirRoom, owner: { id: other.id, name: other.name }, message: `工作区 ${theirRoom} 已在「${other.name}」的工作树里` };
    }
  }
  return null;
}

export function worktreeOwner(roster, roomId) {
  if (!roomId) return null;
  const all = (roster || []).filter((a) => a && normWorktree(a.worktree).rooms.includes(roomId));
  return all.find((a) => a.status !== 'disabled') || all[0] || null;
}

export function pathOwner(roster, p) {
  const norm = normPath(p);
  if (!norm) return null;
  const all = (roster || []).filter((a) => a && normWorktree(a.worktree).paths.some((q) => pathsOverlap(norm, q)));
  return all.find((a) => a.status !== 'disabled') || all[0] || null;
}

const sameName = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

/** 交接授权：from 把工作对接给 to（待确认或已确认都即时生效；退回/被替换/关闭不生效）。
 *  同一对人只认最新一张对接单：旧 accepted 不能在被退回的新单之后继续放行。 */
export function activeHandoffBetween(st, fromName, toName) {
  const list = st.handoffs || [];
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i];
    if (h && sameName(h.fromName, fromName) && sameName(h.toName, toName)) {
      return ['pending', 'accepted'].includes(h.status) ? h : null;
    }
  }
  return null;
}

/** 写工作区前的作用域判定：人永远可以；Agent 只能写自己的 / 无主共享的 / 交接授权里的 */
export function roomWriteScope(st, actor, roomId) {
  if (!actor || actor.kind === 'human') return { allowed: true, owner: null };
  const owner = worktreeOwner(st.roster, roomId);
  if (!owner) return { allowed: true, owner: null };
  if (sameName(owner.name, actor.name)) return { allowed: true, owner: owner.name };
  const h = activeHandoffBetween(st, owner.name, actor.name);
  if (h) return { allowed: true, owner: owner.name, viaHandoff: h.id };
  return {
    allowed: false, owner: owner.name,
    reason: `工作区属于「${owner.name}」（${owner.category || DEFAULT_CATEGORY}）的工作树，不能覆盖别人的工作区域`,
  };
}

export function pathWriteScope(st, actor, p) {
  if (!actor || actor.kind === 'human') return { allowed: true, owner: null };
  const owner = pathOwner(st.roster, p);
  if (!owner) return { allowed: true, owner: null };
  if (sameName(owner.name, actor.name)) return { allowed: true, owner: owner.name };
  const h = activeHandoffBetween(st, owner.name, actor.name);
  if (h) return { allowed: true, owner: owner.name, viaHandoff: h.id };
  return {
    allowed: false, owner: owner.name,
    reason: `路径「${normPath(p)}」属于「${owner.name}」（${owner.category || DEFAULT_CATEGORY}）的工作树，不能覆盖别人的工作区域`,
  };
}

/** agent.checkScope：让 Agent 自己核对「我/某工位」的工作树，以及一个路径或工作区归谁 */
export function scopeView(st, roster, actorName, args = {}) {
  const who = String(args.agent || args.name || actorName || '').trim();
  const a = (roster || []).find((x) => x.name === who || x.id === who);
  if (!a) return { error: `找不到工位：${who || '（未指定）'}` };
  const wt = normWorktree(a.worktree);
  const out = {
    agent: a.name, category: normCategory(a.category),
    worktree: { paths: wt.paths.slice(), rooms: wt.rooms.map((id) => { const r = (st.rooms || []).find((x) => x.id === id); return { id, name: r ? r.name : '（已删除）' }; }) },
  };
  const actor = { kind: 'agent', name: a.name };
  const pathStr = args.path !== undefined ? String(args.path) : '';
  const roomId = args.roomId !== undefined ? String(args.roomId) : '';
  if (roomId) {
    const s = roomWriteScope(st, actor, roomId);
    out.room = { roomId, allowed: !!s.allowed, owner: s.owner || null, viaHandoff: s.viaHandoff || null, reason: s.allowed ? '' : s.reason };
  }
  if (pathStr) {
    const s = pathWriteScope(st, actor, pathStr);
    out.path = { path: normPath(pathStr), allowed: !!s.allowed, owner: s.owner || null, viaHandoff: s.viaHandoff || null, reason: s.allowed ? '' : s.reason };
  }
  if (!roomId && !pathStr) {
    out.rule = '只在自己的工作树（paths 路径 + rooms 工作区）里制作；别人的区域先 agent.ask 协调或等对方 agent.handoff 对接；无主区域可协商后用 agent.update 声明';
  }
  return out;
}

// ---------------------------------------------------------------- 工作室提醒（错误 / 冲突 / 对接）
function noticeId() {
  return 'nt_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function pushNotice(st, input = {}) {
  if (!Array.isArray(st.notices)) st.notices = [];
  const to = String(input.to || 'all').slice(0, 24);
  const from = String(input.from || '工作室').slice(0, 24);
  const kind = input.kind === 'conflict' ? 'conflict' : input.kind === 'handoff' ? 'handoff' : input.kind === 'scope' ? 'scope' : input.kind === 'share' ? 'share' : 'error';
  const action = String(input.action || '').slice(0, 40);
  const text = String(input.text || '').slice(0, 600);
  const now = new Date().toISOString();
  // 同源未读提醒自动合并计数，避免连点或重试时刷出 3 条一模一样的红框
  const dup = st.notices.find((x) => !x.read && x.kind === kind && x.action === action && x.to === to && x.text === text);
  if (dup) {
    dup.count = (Number(dup.count) || 1) + 1;
    dup.createdAt = now;
    if (input.explain) dup.explain = String(input.explain).slice(0, 400);
    if (input.hint) dup.hint = String(input.hint).slice(0, 500);
    return dup;
  }
  const n = {
    id: noticeId(),
    to,
    from,
    kind,
    code: Number.isFinite(Number(input.code)) ? Number(input.code) : 0,
    action,
    text,
    explain: String(input.explain || '').slice(0, 400),
    hint: String(input.hint || '').slice(0, 500),
    ref: input.ref || null,
    count: 1,
    createdAt: now,
    read: false,
  };
  st.notices.push(n);
  pruneNotices(st);
  return n;
}

export function pruneNotices(st, keep = 80) {
  if (!Array.isArray(st.notices)) { st.notices = []; return; }
  if (st.notices.length > keep) {
    // 先丢最早的已读，再丢最早的未读
    const read = st.notices.filter((n) => n.read);
    const unread = st.notices.filter((n) => !n.read);
    const room = keep - unread.length;
    st.notices = room > 0 ? [...read.slice(-room), ...unread].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))) : unread.slice(-keep);
  }
}

export function unreadNotices(st, toName) {
  const list = (st.notices || []).filter((n) => !n.read && (!toName || n.to === toName || n.to === 'all'));
  return list.slice(-20);
}

export function recentNotices(st, limit = 20) {
  return (st.notices || []).slice(-Math.max(1, limit));
}

export function ackNotice(st, input = {}) {
  const list = st.notices || [];
  if (input.all) {
    const to = String(input.to || '').trim();
    let n = 0;
    for (const x of list) if (!x.read && (!to || x.to === to || x.to === 'all')) { x.read = true; x.readAt = new Date().toISOString(); n++; }
    return { acked: n };
  }
  const x = list.find((q) => q.id === input.id);
  if (!x) return { acked: 0, error: '找不到这条提醒：' + (input.id || '（未指定）') };
  if (!x.read) { x.read = true; x.readAt = new Date().toISOString(); }
  return { acked: 1, notice: x };
}

/** 人话动作名映射（避免直接把 view.focus 之类的内部词糊用户脸上） */
export const ACTION_LABEL = {
  'view.focus': '定位卡片',
  'view.focusZone': '定位分区',
  'view.fit': '适应全板',
  'room.open': '切换工作区',
  'item.add': '添加卡片',
  'item.update': '修改卡片',
  'item.delete': '删除卡片',
  'mark.create': '写批注',
  'mark.reply': '回复批注',
  'edge.add': '连线',
  'agent.leave': '退出工位',
  'agent.handoff': '交接工位',
  'agent.ask': '发起确认',
};
export function humanAction(action) {
  return ACTION_LABEL[action] || action || '操作';
}

/** 错误翻译（说人话的说明 + 下一步怎么办） */
export function explainError({ status = 400, action = '', message = '' } = {}) {
  const m = String(message || '');
  const actLabel = humanAction(action);
  let explain = `「${actLabel}」没做成：${m}`;
  let hint = '';
  if (/工作树|越界|覆盖别人|别人的工作区域/.test(m)) {
    explain = `这块区域已经归别人负责了，不能直接覆盖。`;
    hint = '先和负责的 Agent 打声招呼确认分工，或等对方交接给你（agent.checkScope 查归属 / agent.handoff 交接）。';
  } else if (status === 423 || /锁定/.test(m)) {
    explain = `这份文档已经锁定，暂时谁都不能改。`;
    hint = '确实要改的话，先把它切回「草稿」状态（doc.setStatus draft）。';
  } else if (/找不到(工作区|卡片|文档|工位|阶段|标注|任务|段落|项目|要交出的|接手|标注对象)/.test(m)) {
    explain = `目标已经被删掉、移走，或者页面里还留着旧链接。`;
    hint = '刷新一下页面看最新内容即可；如果是 Agent 在操作，请它先读 studio_state 拿最新列表再试。';
  } else if (status === 409) {
    explain = `内容刚刚被别人改过了，这次没覆盖。`;
    hint = '先看一眼最新状态，再决定要不要重新操作。';
  } else if (status === 401 || status === 403) {
    explain = `身份没对上，动作没放行。`;
    hint = '检查是谁发起的操作（工位名是否正确）。';
  } else if (status === 404) {
    explain = `要找的东西不存在了。`;
    hint = '确认项目或卡片是不是已经被清理掉。';
  } else if (status >= 500) {
    explain = `工作室后台出了点小故障（HTTP ${status}）。`;
    hint = '刷新或稍后重试一次；反复出错再排查日志。';
  } else {
    hint = '按上面的提示改好再试一次。';
  }
  return { explain, hint };
}

/** 待确认对接单（供 UI / 提醒统计） */
export function pendingHandoffs(st) {
  return (st.handoffs || []).filter((h) => h.status === 'pending');
}

export function recentHandoffs(st, limit = 8) {
  return (st.handoffs || []).slice(-Math.max(1, limit));
}

// ================================================================ v1.6.0 架构图谱（atlas）
// 四类内置卡片：功能 feature / 代码块 code / 前端构想 mock（可交互 HTML）/ 实拍对照 result（构想图 vs 实拍图）
// 表面只放字段（短路径、一句话、缩略图），细节（代码片段、HTML、对照图、要点）点开卡片才看。
export const ATLAS_KINDS = ['feature', 'code', 'mock', 'result'];
export const ATLAS_KIND_LABEL = { feature: '功能', code: '代码块', mock: '前端构想', result: '实拍对照' };
export const ATLAS_FEATURE_STATUS = ['idea', 'doing', 'done', 'compare'];
export const ATLAS_CHANGES = ['new', 'edit', 'ref'];
export const ATLAS_VERDICTS = ['aligned', 'diff', 'pending'];
export const ATLAS_RELS = ['implements', 'mock', 'result', 'depends'];

export function atlasId(prefix = 'an') {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
}

/** 短路径：只留尾部能认出的 2~3 段（表面只露短路径，完整 path 在点开详情里） */
export function shortPath(p, keep = 30) {
  const s = String(p ?? '').replace(/\\/g, '/').trim();
  if (s.length <= keep) return s;
  const parts = s.split('/');
  let out = parts[parts.length - 1];
  for (let i = parts.length - 2; i >= 0; i--) {
    const next = parts[i] + '/' + out;
    if (next.length > keep) break;
    out = next;
  }
  return out.length < s.length ? '…/' + out : out;
}

function atlasArr(v, max, len) {
  return Array.isArray(v) ? v.map((x) => String(x ?? '').trim().slice(0, len)).filter(Boolean).slice(0, max) : [];
}

export function normAtlasNode(input = {}) {
  const src = input && typeof input === 'object' ? input : {};
  const kind = ATLAS_KINDS.includes(src.kind) ? src.kind : 'feature';
  const node = {
    id: String(src.id || '').slice(0, 40) || atlasId(),
    kind,
    title: String(src.title || '').trim().slice(0, 36),
    summary: String(src.summary || '').trim().slice(0, 72),
    owner: String(src.owner || '').trim().slice(0, 24),
    status: ATLAS_FEATURE_STATUS.includes(src.status) ? src.status : '',
    change: ATLAS_CHANGES.includes(src.change) ? src.change : '',
    path: String(src.path || '').trim().slice(0, 220),
    lines: String(src.lines || '').trim().slice(0, 24),
    lang: String(src.lang || '').trim().slice(0, 16),
    role: String(src.role || '').trim().slice(0, 72),
    code: String(src.code || '').slice(0, 6000),
    html: String(src.html || '').slice(0, 80000),
    asset: String(src.asset || '').trim().slice(0, 240),
    actual: String(src.actual || '').trim().slice(0, 240),
    verdict: ATLAS_VERDICTS.includes(src.verdict) ? src.verdict : '',
    points: atlasArr(src.points, 4, 64),
    tags: atlasArr(src.tags, 6, 16),
    updatedAt: src.updatedAt || '',
  };
  if (kind === 'feature') { node.status = node.status || 'doing'; }
  if (kind === 'code') { node.change = node.change || 'edit'; } else { node.path = ''; node.lines = ''; node.lang = ''; node.code = ''; node.change = ''; }
  if (kind !== 'feature') node.status = '';
  if (kind !== 'mock') node.html = '';
  if (kind === 'result') { node.verdict = node.verdict || 'pending'; } else { node.asset = ''; node.actual = ''; node.verdict = ''; }
  if (kind !== 'code') node.role = (kind === 'mock' || kind === 'result') ? node.role : '';
  return node;
}

export function normAtlas(input) {
  const src = input && typeof input === 'object' ? input : {};
  const seen = new Set();
  const nodes = [];
  for (const n of Array.isArray(src.nodes) ? src.nodes : []) {
    const nn = normAtlasNode(n);
    if (!nn.title || seen.has(nn.id)) continue;
    seen.add(nn.id); nodes.push(nn);
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links = [];
  const lseen = new Set();
  for (const l of Array.isArray(src.links) ? src.links : []) {
    const from = String(l && l.from || ''), to = String(l && l.to || '');
    if (!byId.has(from) || !byId.has(to) || from === to) continue;
    const k = from + '>' + to;
    if (lseen.has(k)) continue;
    lseen.add(k);
    const target = byId.get(to);
    const rel = ATLAS_RELS.includes(l.rel) ? l.rel
      : target.kind === 'feature' ? 'depends' : target.kind === 'mock' ? 'mock' : target.kind === 'result' ? 'result' : 'implements';
    links.push({ id: String(l.id || '').slice(0, 40) || atlasId('al'), from, to, rel, note: String(l.note || '').slice(0, 120) });
  }
  const notified = (Array.isArray(src.notified) ? src.notified : []).map(String).slice(-200);
  return { nodes, links, notified };
}

/** 有效负责人：节点自己 owner + 所有牵到它的功能卡 owner（depends 不算） */
export function atlasOwners(atlas, roster) {
  const at = atlas || {};
  const byId = new Map((at.nodes || []).map((n) => [n.id, n]));
  const disabled = new Set((roster || []).filter((a) => a && a.status === 'disabled').map((a) => a.name));
  const map = new Map();
  const add = (id, nm) => {
    const name = String(nm || '').trim();
    if (!name || disabled.has(name)) return;
    if (!map.has(id)) map.set(id, []);
    if (!map.get(id).includes(name)) map.get(id).push(name);
  };
  for (const n of at.nodes || []) add(n.id, n.owner);
  for (const l of at.links || []) {
    if (l.rel === 'depends') continue;
    const f = byId.get(l.from), t = byId.get(l.to);
    if (f && t && f.kind === 'feature') add(t.id, f.owner);
  }
  return map;
}

/** 共享点：被 ≥2 位 Agent 牵到的卡片（同一代码块 / 同一功能起点需要双方沟通分工） */
export function atlasShared(atlas, roster) {
  const map = atlasOwners(atlas, roster);
  const out = [];
  for (const n of (atlas && atlas.nodes) || []) {
    const owners = map.get(n.id) || [];
    if (owners.length >= 2) out.push({ node: n, owners });
  }
  return out;
}

export function atlasStats(atlas, roster) {
  const nodes = (atlas && atlas.nodes) || [];
  const links = (atlas && atlas.links) || [];
  const by = (k) => nodes.filter((n) => n.kind === k);
  const feats = by('feature'), codes = by('code'), mocks = by('mock'), results = by('result');
  return {
    total: nodes.length, links: links.length,
    features: {
      total: feats.length,
      idea: feats.filter((n) => n.status === 'idea').length,
      doing: feats.filter((n) => n.status === 'doing').length,
      done: feats.filter((n) => n.status === 'done').length,
      compare: feats.filter((n) => n.status === 'compare').length,
    },
    codes: { total: codes.length, new: codes.filter((n) => n.change === 'new').length, edit: codes.filter((n) => n.change === 'edit').length, ref: codes.filter((n) => n.change === 'ref').length },
    mocks: mocks.length,
    results: { total: results.length, aligned: results.filter((n) => n.verdict === 'aligned').length, diff: results.filter((n) => n.verdict === 'diff').length, pending: results.filter((n) => n.verdict === 'pending').length },
    shared: atlasShared(atlas, roster).length,
  };
}

// ---------------- Agent ↔ Agent 通讯（挂图谱卡片，收敛成连线/气泡，不打扰主人）
export function normMessage(input = {}) {
  const src = input && typeof input === 'object' ? input : {};
  return {
    id: String(src.id || '').slice(0, 40) || atlasId('ms'),
    from: String(src.from || '').trim().slice(0, 24),
    to: String(src.to || '').trim().slice(0, 24),
    text: String(src.text || '').trim().slice(0, 600),
    ref: String(src.ref || '').trim().slice(0, 40) || null,
    at: src.at || new Date().toISOString(),
  };
}
export function pushMessage(st, input = {}) {
  if (!Array.isArray(st.messages)) st.messages = [];
  const m = normMessage(input);
  st.messages.push(m);
  while (st.messages.length > 120) st.messages.shift();
  return m;
}
export function recentMessages(st, limit = 40) {
  return (st.messages || []).slice(-Math.max(1, limit));
}

