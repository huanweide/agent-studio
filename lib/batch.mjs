// agent工作室 · 原子批事务执行器（支持 $ref 链式引用、未定义引用 fail-fast、内存+文件+事件全回滚）
// 2027-01-01 A2：快照/回滚统一走 lib/tx.mjs（project 也纳入备份，素材文件登记 writtenFiles 统一清理）。
import { beginTx, rollbackTx } from './tx.mjs';

const REF_RE = /^\$([A-Za-z_][A-Za-z0-9_-]*)$/;

function resolveRefs(val, refs, fail) {
  if (typeof val === 'string') {
    const m = val.match(REF_RE);
    if (m) {
      if (Object.hasOwn(refs, m[1])) return refs[m[1]];
      fail(400, `批事务引用了未定义的变量：${val}（请先在前序步骤用 "as": "${m[1]}" 声明）`);
    }
    return val;
  }
  if (Array.isArray(val)) return val.map((x) => resolveRefs(x, refs, fail));
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = resolveRefs(v, refs, fail);
    return out;
  }
  return val;
}

function extractRefId(result) {
  if (!result || typeof result !== 'object') return undefined;
  return result.item?.id
    || result.room?.id
    || result.doc?.id
    || result.node?.id
    || result.report?.id
    || result.zone?.id
    || result.edge?.id
    || result.mark?.id
    || result.stage?.id
    || result.agent?.id
    || result.id;
}

export function runBatch({ ops, ctx, actor, execOne, finalize, fail }) {
  if (!Array.isArray(ops) || ops.length < 1 || ops.length > 60) {
    fail(400, 'ops 必须是 1–60 条动作数组');
  }
  // A2-03（2027-01-01）：涉及跨项目全局数据的动作不支持事务回滚（library.json / housekeeping.json
  // 在项目状态之外），批次开头直接拒绝组合，保留单项入口单独调用。
  const GLOBAL_SIDE_EFFECT = new Set(['library.upsert', 'library.mark', 'studio.schedule']);
  for (const op of ops) {
    const action = typeof op?.action === 'string' ? op.action.trim() : '';
    if (GLOBAL_SIDE_EFFECT.has(action) || (action === 'learn.collect' && op.args?.syncLibrary !== false)) {
      fail(400, `动作 ${op.action} 涉及跨项目全局数据，不支持批次回滚——请把它拆出来单独调用`);
    }
  }
  const t0 = performance.now();
  const snap = beginTx(ctx);
  const tx = ctx._tx;
  const refs = {};
  const results = [];

  try {
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (!op || typeof op !== 'object' || typeof op.action !== 'string' || !op.action.trim()) {
        fail(400, `批事务第 ${i + 1} 步缺少合法 action`);
      }
      const args = resolveRefs(op.args || {}, refs, fail);
      const out = execOne(op.action.trim(), args, actor);
      const refId = extractRefId(out);
      if (op.as && typeof op.as === 'string' && refId) {
        refs[op.as] = refId;
      }
      results.push({ index: i, action: op.action, as: op.as || null, id: refId || null, result: out });
    }
    const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
    const summary = finalize({ count: ops.length, refs, results, elapsedMs, tx });
    return { results, refs, count: ops.length, elapsedMs, ...summary };
  } catch (err) {
    // 全量回滚内存状态（state+project）+ 清理本事务期间写入的资产文件（events 与 ui.set 均已暂存，未落盘）
    rollbackTx(ctx, snap);
    throw err;
  } finally {
    ctx._tx = snap.prevTx;
  }
}
