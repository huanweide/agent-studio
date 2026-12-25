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
  const n = {
    id: noticeId(),
    to: String(input.to || 'all').slice(0, 24),
    from: String(input.from || '工作室').slice(0, 24),
    kind: input.kind === 'conflict' ? 'conflict' : input.kind === 'handoff' ? 'handoff' : input.kind === 'scope' ? 'scope' : 'error',
    code: Number.isFinite(Number(input.code)) ? Number(input.code) : 0,
    action: String(input.action || '').slice(0, 40),
    text: String(input.text || '').slice(0, 600),
    explain: String(input.explain || '').slice(0, 400),
    hint: String(input.hint || '').slice(0, 500),
    ref: input.ref || null,
    createdAt: new Date().toISOString(),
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

/** 错误翻译（给 Agent 的说明 + 下一步建议）：工作室替报错做解释，避免 Agent 反复瞎试 */
export function explainError({ status = 400, action = '', message = '' } = {}) {
  const m = String(message || '');
  let explain = `动作 ${action || '（未知）'} 未通过（HTTP ${status}）：${m}`;
  let hint = '';
  if (/工作树|越界|覆盖别人|别人的工作区域/.test(m)) {
    explain = `工作树保护：${m}`;
    hint = '先 studio_invoke {action:"agent.checkScope", args:{roomId/path}} 看归属；要和对方协调用 agent.ask，或让对方 agent.handoff 把工作对接给你（即时生效，待你确认）；无主区域可用 agent.update 声明 worktree；不要绕过直接改别人的区域。';
  } else if (status === 423 || /锁定/.test(m)) {
    explain = `文档已锁定（locked），锁定后任何角色都不能改写：${m}`;
    hint = '先 doc.setStatus {docId, status:"draft"} 解锁，再写。';
  } else if (/找不到(工作区|卡片|文档|工位|阶段|标注|任务|段落|项目|要交出的|接手|标注对象)/.test(m)) {
    explain = `目标不存在或已被移走：${m}`;
    hint = '先读 studio_state / studio_ui 拿最新 id（别照抄旧 id），再重试同一动作。';
  } else if (status === 409) {
    explain = `状态冲突，动作没生效：${m}`;
    hint = '重读 studio_state 看最新状态后按新版本重试；不要盲目覆盖。';
  } else if (status === 401 || status === 403) {
    explain = `身份/权限没对上：${m}`;
    hint = 'Agent 都是全权限，检查 author / from 是否写成正确工位名。';
  } else if (status === 404) {
    explain = `地址或对象找不到：${m}`;
    hint = '核对项目 id（studio_projects）与对象 id（studio_state）。';
  } else if (status >= 500) {
    explain = `工作室内部出错（HTTP ${status}）：${m}`;
    hint = '稍后重试一次；仍失败就把报错和 studio_state 摘要 agent.ask 给主人决断。';
  } else {
    hint = '按报错提示改参数后重试一次；同一个错误连续两次不过，就 agent.ask {to:"主人"} 请主人决断，别反复瞎试。';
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
