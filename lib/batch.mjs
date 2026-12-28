// agent工作室 · 原子批事务执行器（支持 $ref 链式引用、失败全回滚、单次落盘与单次 SSE 广播）
const REF_RE = /^\$([A-Za-z_][A-Za-z0-9_-]*)$/;

function resolveRefs(val, refs) {
  if (typeof val === 'string') {
    const m = val.match(REF_RE);
    if (m && Object.hasOwn(refs, m[1])) return refs[m[1]];
    return val;
  }
  if (Array.isArray(val)) return val.map((x) => resolveRefs(x, refs));
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = resolveRefs(v, refs);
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
  const t0 = performance.now();
  const prevState = structuredClone(ctx.state);
  const prevUpdatedAt = ctx.project.updatedAt;
  const prevEventsLen = ctx.events.length;
  const prevEvSeq = ctx.evSeq;
  const refs = {};
  const results = [];

  try {
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (!op || typeof op !== 'object' || typeof op.action !== 'string' || !op.action.trim()) {
        fail(400, `批事务第 ${i + 1} 步缺少合法 action`);
      }
      const args = resolveRefs(op.args || {}, refs);
      const out = execOne(op.action.trim(), args, actor);
      const refId = extractRefId(out);
      if (op.as && typeof op.as === 'string' && refId) {
        refs[op.as] = refId;
      }
      results.push({ index: i, action: op.action, as: op.as || null, id: refId || null, result: out });
    }
    const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
    const summary = finalize({ count: ops.length, refs, results, elapsedMs });
    return { results, refs, count: ops.length, elapsedMs, ...summary };
  } catch (err) {
    // 全量回滚内存状态（不触碰磁盘）
    ctx.state = prevState;
    ctx.project.updatedAt = prevUpdatedAt;
    ctx.events.length = prevEventsLen;
    ctx.evSeq = prevEvSeq;
    throw err;
  }
}
