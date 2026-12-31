// agent工作室 · 统一事务快照（2027-01-01 A2 改造）
// 一处管理项目副本、状态变更、待写素材、事件与界面通知：
//   beginTx   —— 深拷贝 state/project 快照 + 开启事务（事件暂存、文件登记生效）
//   rollbackTx —— 内存整体还原 + 删除事务期间登记写入的资产文件（磁盘自始未写业务状态）
//   commitTx   —— 先写 commit.pending.json（完整新版副本 + 待写事件）→ state → project → 事件日志 → 删 pending。
//                 任一阶段中断，重启加载时按 pending 恢复：state 已新则补齐重放（去重），否则丢弃 pending 保完整旧版。
import fs from 'node:fs';
import { nowIso, writeJson } from './store.mjs';

export function beginTx(ctx) {
  const prevTx = ctx._tx;
  ctx._tx = { active: true, events: [], writtenFiles: [], touchedUi: false };
  return {
    prevTx,
    prevState: structuredClone(ctx.state),
    prevProject: structuredClone(ctx.project),
    prevEventsLen: ctx.events.length,
    prevEvSeq: ctx.evSeq,
  };
}

export function rollbackTx(ctx, snap) {
  const tx = ctx._tx;
  if (tx) {
    for (const file of tx.writtenFiles) {
      try { fs.rmSync(file, { force: true }); } catch { /* ignore */ }
    }
    ctx._tx = snap.prevTx;
  }
  ctx.state = snap.prevState;
  ctx.project = snap.prevProject;
  ctx.events.length = snap.prevEventsLen;
  ctx.evSeq = snap.prevEvSeq;
}

export function commitTx(ctx, { eventsFile, stateFile, projectFile, pendingFile }) {
  const st = ctx.state;
  st.meta.rev += 1;
  st.meta.updatedAt = nowIso();
  const tx = ctx._tx;
  const txEvents = tx && tx.events.length ? tx.events : [];
  // 恢复记录：只存轻量标记 + project + 待写事件（state.json 由 writeJson 原子写保证要么旧要么新，
  // 恢复时按磁盘 state.meta.rev 与 pend.rev 对比判断新版是否已落，避免每动作多写整份 state）
  if (pendingFile) {
    writeJson(pendingFile, { rev: st.meta.rev, at: st.meta.updatedAt, project: ctx.project, events: txEvents });
  }
  writeJson(stateFile, st);
  ctx.project.updatedAt = st.meta.updatedAt;
  writeJson(projectFile, ctx.project);
  if (txEvents.length) {
    fs.appendFileSync(eventsFile, txEvents.map((ev) => JSON.stringify(ev) + '\n').join(''), 'utf8');
  }
  if (pendingFile) fs.rmSync(pendingFile, { force: true });
}

/** 重启重放：pending 存在说明上次提交中断。state 已到新版→补 project+事件(去重)；否则丢弃 pending 保完整旧版。 */
export function recoverPending({ pendingFile, stateFile, projectFile, eventsFile }) {
  const pend = (() => { try { return JSON.parse(fs.readFileSync(pendingFile, 'utf8')); } catch { return null; } })();
  if (!pend || !pend.project) return false;
  try {
    const cur = (() => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return null; } })();
    const applied = !!cur && cur.meta && cur.meta.rev === pend.rev;
    if (applied) {
      const proj = (() => { try { return JSON.parse(fs.readFileSync(projectFile, 'utf8')); } catch { return null; } })();
      if (!proj || proj.updatedAt !== pend.project.updatedAt) writeJson(projectFile, pend.project);
      appendEventsOnce(eventsFile, pend.events);
    }
    fs.rmSync(pendingFile, { force: true });
    return true;
  } catch { return false; }
}

function appendEventsOnce(eventsFile, events) {
  if (!Array.isArray(events) || !events.length) return;
  const lastSeq = events[events.length - 1].seq;
  let lastOnDisk = -1;
  try {
    const raw = fs.readFileSync(eventsFile, 'utf8');
    const lines = raw.split('\n').filter(Boolean);
    if (lines.length) lastOnDisk = (JSON.parse(lines[lines.length - 1]).seq) || -1;
  } catch { /* 还没有事件文件 */ }
  if (lastOnDisk >= lastSeq) return; // 重复恢复：事件已在盘上，不再追加
  fs.appendFileSync(eventsFile, events.map((ev) => JSON.stringify(ev) + '\n').join(''), 'utf8');
}
