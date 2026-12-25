// agent工作室 · 工作室管家（整理 / 一键清理 / 定时清理 / 停用 Agent 清除）
// 只用纯数据函数 + 少量文件操作；由 server.mjs 的动作总线 / 定时器调用，便于单测。
import fs from 'node:fs';
import path from 'node:path';
import {shortId, nowIso} from './store.mjs';

export const HOUSE_DEFAULTS = Object.freeze({
  enabled: true,
  everyMinutes: 360,
  deletedItemHours: 24,
  askKeepDone: 12,
  trashDays: 7,
  tasksKeepDone: 120,
});

const clampNum = (v, fallback, lo, hi) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n)));
};

// 定时清理配置（持久化在 studio-data/housekeeping.json）
export function normalizeSchedule(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const every = clampNum(o.everyMinutes, HOUSE_DEFAULTS.everyMinutes, 1, 7 * 24 * 60);
  return {
    enabled: o.enabled === undefined ? HOUSE_DEFAULTS.enabled : !!o.enabled,
    everyMinutes: every,
    deletedItemHours: clampNum(o.deletedItemHours, HOUSE_DEFAULTS.deletedItemHours, 0, 24 * 90),
    askKeepDone: clampNum(o.askKeepDone, HOUSE_DEFAULTS.askKeepDone, 0, 500),
    trashDays: clampNum(o.trashDays, HOUSE_DEFAULTS.trashDays, 1, 365),
    updatedAt: o.updatedAt || null,
    lastRunAt: o.lastRunAt || null,
    nextRunAt: o.nextRunAt || null,
    lastReport: o.lastReport || null,
  };
}
export function nextRunAtEvery(nowMs, everyMinutes) {
  return new Date(nowMs + everyMinutes * 60 * 1000).toISOString();
}
export function scheduleDue(sched, nowMs = Date.now()) {
  if (!sched || !sched.enabled) return false;
  if (!sched.nextRunAt) return true;
  const t = Date.parse(sched.nextRunAt);
  return Number.isFinite(t) && t <= nowMs;
}

// 与旧 server.mjs 语义一致：open 全留；已处理按时间保留最近 keepDone 条；auto 再去掉 72h 前的已处理
export function pruneAsks(st, opts = {}) {
  if (!Array.isArray(st.asks)) { st.asks = []; return 0; }
  const before = st.asks.length;
  const keepN = opts.keepDone === undefined ? 24 : Math.max(0, Math.round(Number(opts.keepDone) || 0));
  let done = st.asks.filter((q) => q.status !== 'open');
  if (opts.auto) {
    const cutoff = Date.now() - 72 * 3600 * 1000;
    done = done.filter((q) => !(q.repliedAt && Date.parse(q.repliedAt) < cutoff));
  }
  const ranked = done.map((q, i) => ({ q, i, t: Date.parse(q.repliedAt || q.createdAt || '') || 0 }))
    .sort((a, b) => (a.t - b.t) || (a.i - b.i));
  const keep = keepN > 0 ? new Set(ranked.slice(-keepN).map((x) => x.q)) : new Set();
  st.asks = st.asks.filter((q) => q.status === 'open' || keep.has(q));
  return before - st.asks.length;
}

export function findAgentIn(st, key) {
  const k = String(key || '').trim().toLowerCase();
  if (!k) return null;
  return (st.roster || []).find((x) => x.id === key || String(x.name || '').toLowerCase() === k) || null;
}

// 整理：只动结构性的脏数据，不删正文/卡片
export function tidyState(st, opts = {}) {
  const report = { removedEdges: 0, removedMarks: 0, prunedAsks: 0, cleanedSelection: 0, cleanedOpenMark: 0, fixedProgress: 0 };
  if (!opts.skipAsks) report.prunedAsks = pruneAsks(st, { keepDone: opts.askKeepDone === undefined ? HOUSE_DEFAULTS.askKeepDone : opts.askKeepDone, auto: opts.autoAsks !== false });
  for (const r of st.rooms || []) {
    if (r.kind !== 'canvas') continue;
    const ids = new Set((r.items || []).map((i) => i.id));
    if (Array.isArray(r.edges)) {
      const keep = r.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
      report.removedEdges += r.edges.length - keep.length;
      r.edges = keep;
    }
    if (Array.isArray(r.marks)) {
      const keep = r.marks.filter((m) => !(m.anchor && m.anchor.itemId) || ids.has(m.anchor.itemId));
      report.removedMarks += r.marks.length - keep.length;
      r.marks = keep;
    }
  }
  const u = st.ui || {};
  const rooms = st.rooms || [];
  const act = rooms.find((r) => r.id === u.activeRoom) || rooms[0];
  if (Array.isArray(u.selection)) {
    const live = new Set(act && act.kind === 'canvas' ? (act.items || []).filter((i) => !i.deleted).map((i) => i.id) : []);
    const next = u.selection.filter((id) => live.has(id));
    report.cleanedSelection = u.selection.length - next.length;
    u.selection = next;
  }
  if (u.openMarkId) {
    const mk = act && act.kind === 'canvas' ? (act.marks || []).find((m) => m.id === u.openMarkId) : null;
    if (!mk || mk.status !== 'open') { u.openMarkId = null; report.cleanedOpenMark = 1; }
  }
  for (const a of st.roster || []) {
    if (typeof a.progress === 'number' && (a.progress < 0 || a.progress > 100 || !Number.isFinite(a.progress))) {
      a.progress = Math.max(0, Math.min(100, Math.round(Number(a.progress) || 0))); report.fixedProgress++;
    }
  }
  report.changed = (report.removedEdges + report.removedMarks + report.prunedAsks + report.cleanedSelection + report.cleanedOpenMark + report.fixedProgress) > 0;
  return report;
}

// 一键清理（当前项目状态）：永久移除回收站里已软删的卡（可按时间阈值），清掉已处理确认，再收一遍孤儿结构
export function cleanupProjectState(st, opts = {}) {
  const report = { purgedItems: 0, purgedMarks: 0, removedEdges: 0, prunedAsks: 0, cleanedSelection: 0, cleanedOpenMark: 0 };
  const deletedBefore = opts.deletedBefore === undefined ? null : opts.deletedBefore; // null=全部回收站
  for (const r of st.rooms || []) {
    if (r.kind !== 'canvas') continue;
    const gone = new Set();
    for (const it of r.items || []) {
      if (!it.deleted) continue;
      const t = Date.parse(it.deletedAt || '') || 0;
      if (deletedBefore == null || t < deletedBefore) gone.add(it.id);
    }
    if (!gone.size) continue;
    r.items = (r.items || []).filter((i) => !gone.has(i.id));
    report.purgedItems += gone.size;
    if (Array.isArray(r.marks)) {
      const before = r.marks.length;
      r.marks = r.marks.filter((m) => !(m.anchor && m.anchor.itemId && gone.has(m.anchor.itemId)));
      report.purgedMarks += before - r.marks.length;
    }
    if (Array.isArray(r.edges)) {
      const before = r.edges.length;
      r.edges = r.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to));
      report.removedEdges += before - r.edges.length;
    }
  }
  const keepAsks = opts.keepAsks === undefined ? 0 : Math.max(0, Math.round(Number(opts.keepAsks) || 0));
  report.prunedAsks = pruneAsks(st, { keepDone: keepAsks });
  const t = tidyState(st, { skipAsks: true, autoAsks: false });
  report.removedEdges += t.removedEdges;
  report.purgedMarks += t.removedMarks;
  report.cleanedSelection += t.cleanedSelection;
  report.cleanedOpenMark += t.cleanedOpenMark;
  // 已处理任务只留最近 N 条（open 全留）
  const keepDone = opts.tasksKeepDone === undefined ? HOUSE_DEFAULTS.tasksKeepDone : Math.max(0, Math.round(Number(opts.tasksKeepDone) || 0));
  if (Array.isArray(st.tasks)) {
    const done = st.tasks.filter((t2) => t2.status !== 'open');
    if (done.length > keepDone) {
      const drop = new Set(done.sort((a, b) => (Date.parse(a.doneAt || a.createdAt || '') || 0) - (Date.parse(b.doneAt || b.createdAt || '') || 0)).slice(0, done.length - keepDone));
      st.tasks = st.tasks.filter((t2) => !drop.has(t2));
    }
  }
  report.changed = (report.purgedItems + report.purgedMarks + report.removedEdges + report.prunedAsks + report.cleanedSelection + report.cleanedOpenMark) > 0;
  return report;
}

// 停用 / 启用
export function disableAgent(st, key, reason = '') {
  const a = findAgentIn(st, key);
  if (!a) return null;
  a.status = 'disabled';
  a.disabledAt = nowIso();
  a.disabledReason = String(reason || '').slice(0, 120);
  a.doing = ('已停用' + (reason ? '：' + reason : '')).slice(0, 120);
  a.lastAt = nowIso();
  return a;
}
export function enableAgent(st, key) {
  const a = findAgentIn(st, key);
  if (!a) return null;
  a.status = 'idle';
  delete a.disabledAt;
  delete a.disabledReason;
  a.doing = '已启用，待命';
  a.lastAt = nowIso();
  return a;
}

// 一键清除所有「停用」的工位，并顺手关掉它名下未处理的确认/任务
export function purgeDisabledAgents(st) {
  const disabled = (st.roster || []).filter((a) => a.status === 'disabled');
  if (!disabled.length) return { removed: [], removedAsks: 0, removedTasks: 0 };
  const ids = new Set(disabled.map((a) => a.id));
  st.roster = (st.roster || []).filter((a) => !ids.has(a.id));
  let removedAsks = 0;
  for (const q of st.asks || []) {
    if (q.status === 'open' && (ids.has(q.to) || ids.has(q.from))) {
      q.status = 'closed'; q.repliedBy = '清除停用 Agent'; q.repliedAt = nowIso(); removedAsks++;
    }
  }
  let removedTasks = 0;
  if (!Array.isArray(st.tasks)) st.tasks = [];
  for (const t of st.tasks) {
    if (t.status === 'open' && (ids.has(t.to) || ids.has(t.fromId))) {
      t.status = 'cancelled'; t.closedBy = '清除停用 Agent'; t.closedAt = nowIso(); removedTasks++;
    }
  }
  return { removed: disabled.map((a) => a.name), removedAsks, removedTasks };
}

// 给其他 Agent 派任务/留言（st.tasks）
export function addTask(st, { fromId = null, fromName = '助手', to, title = '', text = '', ref = null, shots = [] } = {}) {
  if (!Array.isArray(st.tasks)) st.tasks = [];
  const target = to === '*' ? null : findAgentIn(st, to);
  if (to !== '*' && !target) return { error: '找不到任务接收 Agent：' + (to || '（未指定）') };
  const body = String(text || '').trim();
  if (!body) return { error: '任务内容不能为空（text）' };
  const task = {
    id: shortId('tk'),
    fromId: fromId || null,
    fromName: String(fromName || '助手').slice(0, 24),
    to: target ? target.id : '*',
    toName: target ? target.name : '全体',
    title: String(title || body).slice(0, 60),
    text: body.slice(0, 600),
    ref: ref || null,
    shots: Array.isArray(shots) ? shots.slice(0, 3) : [],
    status: 'open',
    createdAt: nowIso(),
    reply: '',
    doneBy: null,
    doneAt: null,
  };
  st.tasks.push(task);
  // 只裁掉过量的已处理任务，不丢 open
  const open = st.tasks.filter((t) => t.status === 'open');
  const done = st.tasks.filter((t) => t.status !== 'open').sort((a, b) => (Date.parse(a.doneAt || a.createdAt || '') || 0) - (Date.parse(b.doneAt || b.createdAt || '') || 0));
  if (done.length > 120) {
    const drop = new Set(done.slice(0, done.length - 120));
    st.tasks = st.tasks.filter((t) => t.status === 'open' || !drop.has(t));
  }
  if (open.length > 500) st.tasks = st.tasks.slice(-600);
  return { task, target };
}
export function finishTask(st, taskId, { byName = '', text = '' } = {}) {
  const task = (st.tasks || []).find((t) => t.id === taskId);
  if (!task) return null;
  if (task.status !== 'open') return { task, already: true };
  task.status = 'done';
  task.reply = String(text || '').slice(0, 400);
  task.doneBy = String(byName || task.toName || '').slice(0, 24) || task.toName;
  task.doneAt = nowIso();
  return { task };
}

export function ensureAssistantSeat(st) {
  if (!Array.isArray(st.roster)) st.roster = [];
  let a = findAgentIn(st, '助手');
  if (!a) {
    a = { id: shortId('a'), name: '助手', role: '工作室助手', glyph: '助', color: '#B07C2E', status: 'idle', doing: '', roomId: null, itemId: null, progress: 0 };
    st.roster.unshift(a);
  }
  return a;
}

// 清理 studio-data/trash 里超过保留期的项目回收站目录；dryRun 只数不删
export function purgeTrashDir(trashDir, { olderBefore = null, dryRun = false } = {}) {
  const base = path.resolve(trashDir);
  const out = { removed: [], kept: 0 };
  if (!fs.existsSync(base)) return out;
  for (const name of fs.readdirSync(base)) {
    const full = path.join(base, name);
    let st;
    try { st = fs.statSync(full); } catch { continue; }
    if (!st.isDirectory()) continue;
    const m = name.match(/-(\d{10,})$/);
    const ts = m ? Number(m[1]) : null;
    const expired = olderBefore == null || (ts !== null && ts <= olderBefore);
    if (!expired) { out.kept++; continue; }
    if (!dryRun) {
      const resolved = path.resolve(full);
      if (!resolved.startsWith(base + path.sep)) continue;
      fs.rmSync(resolved, { recursive: true, force: true });
    }
    out.removed.push(name);
  }
  return out;
}
