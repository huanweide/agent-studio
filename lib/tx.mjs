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
    prevEvents: ctx.events.slice(),
    prevEvSeq: ctx.evSeq,
  };
}

export function rollbackTx(ctx, snap) {
  const tx = ctx._tx;
  // state 已原子替换后，必须补完本次提交，不能再删除它所引用的素材。
  if (tx?.committed) {
    ctx.needsRecovery = true;
    return;
  }
  if (tx) {
    if (tx.pendingFile) {
      try { fs.rmSync(tx.pendingFile,{force:true}); } catch { ctx.needsRecovery=true; }
    }
    for (const file of tx.writtenFiles) {
      try { fs.rmSync(file, { force: true }); } catch { /* ignore */ }
    }
    ctx._tx = snap.prevTx;
  }
  ctx.state = snap.prevState;
  ctx.project = snap.prevProject;
  ctx.events = snap.prevEvents;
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
  ctx.project.updatedAt = st.meta.updatedAt;
  if (pendingFile) {
    writeJson(pendingFile, { rev: st.meta.rev, at: st.meta.updatedAt, project: ctx.project, events: txEvents });
    if (tx) tx.pendingFile=pendingFile;
  }
  writeJson(stateFile, st);
  if (tx) tx.committed = true;
  writeJson(projectFile, ctx.project);
  if (txEvents.length) {
    fs.appendFileSync(eventsFile, txEvents.map((ev) => JSON.stringify(ev) + '\n').join(''), 'utf8');
  }
  if (pendingFile) fs.rmSync(pendingFile, { force: true });
}

/** 重启重放：pending 存在说明上次提交中断。state 已到新版→补 project+事件(去重)；否则丢弃 pending 保完整旧版。 */
export function recoverPending({ pendingFile, stateFile, projectFile, eventsFile }) {
  if (!pendingFile || !fs.existsSync(pendingFile)) return false;
  // 读写失败保留恢复记录并向调用方报错，禁止后续写入覆盖未完成的提交。
  const pend = JSON.parse(fs.readFileSync(pendingFile, 'utf8'));
  const cur = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  if (!pend.project || !Number.isFinite(pend.rev) || !Number.isFinite(cur.meta?.rev)) {
    throw new Error('提交记录不完整，请核对项目存档');
  }
  if (cur.meta.rev === pend.rev) {
    writeJson(projectFile, { ...pend.project, updatedAt: pend.at ?? pend.project.updatedAt });
    appendEventsOnce(eventsFile, pend.events);
  }
  fs.rmSync(pendingFile, { force: true });
  return true;
}

function appendEventsOnce(eventsFile, events) {
  if (!Array.isArray(events) || !events.length) return;
  let raw = fs.existsSync(eventsFile) ? fs.readFileSync(eventsFile, 'utf8') : '';
  // 仅修复中断留下的末尾半行，完整旧行保持不动。
  if (raw && !raw.endsWith('\n')) {
    const end = raw.lastIndexOf('\n') + 1;
    let partial = false;
    try { JSON.parse(raw.slice(end)); } catch { partial = true; }
    if (partial) {
      raw = raw.slice(0, end);
      fs.truncateSync(eventsFile, Buffer.byteLength(raw));
    } else fs.appendFileSync(eventsFile, '\n', 'utf8');
  }
  const lastLine = raw.trimEnd().split('\n').at(-1);
  const last = lastLine ? JSON.parse(lastLine).seq : -1;
  const missing = events.filter(ev => ev.seq > last);
  if (missing.length) fs.appendFileSync(eventsFile, missing.map(ev => JSON.stringify(ev) + '\n').join(''), 'utf8');
}
