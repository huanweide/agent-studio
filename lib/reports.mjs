// agent工作室 · 原生 Declarative Living Report（A2UI 风格声明式活报告引擎）
// 彻底取代 Agent 手写裸 HTML 报告：纯 JSON 组件树 + 强类型校验 + 版本快照 Diff + 块级拍板与批注直连 feedback。
import { randomUUID } from 'node:crypto';

export const REPORT_BLOCK_TYPES = [
  'kpi-strip',
  'compare-table',
  'diff-viewer',
  'timeline-flow',
  'evidence-grid',
  'interactive-chart',
  'callout-verdict',
  'param-sandbox',
  'code-spotlight',
  'decision-gate',
  'markdown',
];

const BLOCK_TYPE_SET = new Set(REPORT_BLOCK_TYPES);
const MAX_VERSIONS = 12;
const MAX_BLOCK_BYTES = 64 * 1024;
const MAX_REPORT_BYTES = 256 * 1024;
const MAX_ANNOTATIONS = 200;

function cleanStr(v, max = 4000) {
  return String(v ?? '').trim().slice(0, max);
}

function normBlock(raw, idx, fail) {
  if (!raw || typeof raw !== 'object') {
    fail(400, `第 ${idx + 1} 个报告区块必须是对象`);
  }
  const type = cleanStr(raw.type, 40);
  if (!BLOCK_TYPE_SET.has(type)) {
    fail(400, `不支持的报告区块类型「${type || '(空)'}」。请使用声明式区块：${REPORT_BLOCK_TYPES.join(' / ')}（不要传裸 HTML）`);
  }
  const id = cleanStr(raw.id || `bk_${idx + 1}`, 64).replace(/[^A-Za-z0-9_.-]/g, '_');
  const title = cleanStr(raw.title || '', 120);
  const out = { ...structuredClone(raw), id, type, title };
  // 剔除任何潜在可执行字段
  delete out.html;
  delete out.script;
  const bytes = Buffer.byteLength(JSON.stringify(out), 'utf8');
  if (bytes > MAX_BLOCK_BYTES) {
    fail(400, `报告区块 ${id} 体积超限（${bytes} B > ${MAX_BLOCK_BYTES} B），请精简数据或改为摘要引用`);
  }
  return out;
}

function ensureReports(st) {
  if (!Array.isArray(st.reports)) st.reports = [];
  return st.reports;
}

export function listReports(st) {
  return ensureReports(st).map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary || '',
    version: r.version || 1,
    author: r.author || '',
    roomId: r.roomId || null,
    cardId: r.cardId || null,
    blockCount: (r.blocks || []).length,
    decisionCount: Object.keys(r.decisions || {}).length,
    annotationCount: (r.annotations || []).length,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));
}

export function getReport(st, rid) {
  return ensureReports(st).find((r) => r.id === rid) || null;
}

export function publishReport(st, args, actor, fail) {
  const title = cleanStr(args.title, 120);
  if (!title) fail(400, '活报告缺少必填字段 title（标题）');
  if (!Array.isArray(args.blocks) || args.blocks.length < 1 || args.blocks.length > 60) {
    fail(400, 'blocks 必须是 1–60 个声明式区块数组');
  }
  const blocks = args.blocks.map((b, i) => normBlock(b, i, fail));
  const totalBytes = Buffer.byteLength(JSON.stringify(blocks), 'utf8');
  if (totalBytes > MAX_REPORT_BYTES) {
    fail(400, `整份活报告区块总体积超限（${totalBytes} B > ${MAX_REPORT_BYTES} B）`);
  }
  const seen = new Set();
  for (const b of blocks) {
    if (seen.has(b.id)) fail(400, `报告区块 id 重复：${b.id}`);
    seen.add(b.id);
  }
  const now = new Date().toISOString();
  const reports = ensureReports(st);
  const existing = args.id ? reports.find((r) => r.id === String(args.id)) : null;

  if (existing) {
    existing.title = title;
    if (args.summary !== undefined) existing.summary = cleanStr(args.summary, 400);
    existing.version = (existing.version || 1) + 1;
    existing.blocks = blocks;
    existing.updatedAt = now;
    existing.updatedBy = actor?.name || 'Agent';
    existing.versions = [...(existing.versions || []), {
      version: existing.version,
      at: now,
      author: existing.updatedBy,
      note: cleanStr(args.versionNote || `更新至 v${existing.version}`, 160),
      blocks: structuredClone(blocks),
    }].slice(-MAX_VERSIONS);
    return { report: existing, isNew: false };
  }

  const id = args.id && /^rp_[A-Za-z0-9_-]{3,40}$/.test(String(args.id))
    ? String(args.id)
    : 'rp_' + randomUUID().replace(/-/g, '').slice(0, 8);
  const report = {
    id,
    title,
    summary: cleanStr(args.summary || '', 400),
    author: actor?.name || 'Agent',
    roomId: args.roomId || null,
    cardId: null,
    version: 1,
    blocks,
    versions: [{
      version: 1,
      at: now,
      author: actor?.name || 'Agent',
      note: cleanStr(args.versionNote || '首次发布 v1', 160),
      blocks: structuredClone(blocks),
    }],
    decisions: {},
    annotations: [],
    createdAt: now,
    updatedAt: now,
  };
  reports.push(report);
  return { report, isNew: true };
}

export function patchReport(st, args, actor, fail) {
  const r = getReport(st, cleanStr(args.reportId || args.id, 64));
  if (!r) fail(404, '找不到活报告');
  const blockId = cleanStr(args.blockId, 64);
  const idx = r.blocks.findIndex((b) => b.id === blockId);
  if (idx < 0) fail(404, `报告中找不到区块：${blockId}`);
  const patch = args.block && typeof args.block === 'object' ? args.block : {};
  const merged = normBlock({ ...r.blocks[idx], ...patch, id: blockId }, idx, fail);
  r.blocks[idx] = merged;
  const now = new Date().toISOString();
  r.version = (r.version || 1) + 1;
  r.updatedAt = now;
  r.updatedBy = actor?.name || 'Agent';
  r.versions = [...(r.versions || []), {
    version: r.version,
    at: now,
    author: r.updatedBy,
    note: `局部更新区块 ${blockId}`,
    blocks: structuredClone(r.blocks),
  }].slice(-MAX_VERSIONS);
  return { report: r, block: merged };
}

export function decideReport(st, args, actor, fail) {
  const r = getReport(st, cleanStr(args.reportId || args.id, 64));
  if (!r) fail(404, '找不到活报告');
  const blockId = cleanStr(args.blockId, 64);
  const block = r.blocks.find((b) => b.id === blockId);
  if (!block) fail(404, `报告中找不到区块：${blockId}`);
  const verdict = cleanStr(args.verdict, 24);
  if (!['accepted', 'rejected', 'pending', ''].includes(verdict)) {
    fail(400, 'verdict 须为 accepted / rejected / pending 或空字符串');
  }
  const rowId = cleanStr(args.rowId || '', 64);
  const key = rowId ? `${blockId}::${rowId}` : blockId;
  if (!r.decisions || typeof r.decisions !== 'object') r.decisions = {};
  const now = new Date().toISOString();
  if (!verdict) {
    delete r.decisions[key];
  } else {
    r.decisions[key] = {
      key,
      reportId: r.id,
      reportTitle: r.title,
      blockId,
      blockTitle: block.title || block.type,
      rowId: rowId || null,
      verdict,
      choice: cleanStr(args.choice || '', 120) || null,
      note: cleanStr(args.note || '', 400),
      by: actor?.name || '本人',
      at: now,
    };
  }
  r.updatedAt = now;
  return { report: r, decision: r.decisions[key] || null };
}

export function annotateReport(st, args, actor, fail) {
  const r = getReport(st, cleanStr(args.reportId || args.id, 64));
  if (!r) fail(404, '找不到活报告');
  const blockId = cleanStr(args.blockId, 64);
  const block = r.blocks.find((b) => b.id === blockId);
  if (!block) fail(404, `报告中找不到区块：${blockId}`);
  const text = cleanStr(args.text, 600);
  if (!text) fail(400, '批注内容不能为空');
  if (!Array.isArray(r.annotations)) r.annotations = [];
  if (r.annotations.length >= MAX_ANNOTATIONS) {
    fail(400, `单份报告批注已达上限（${MAX_ANNOTATIONS} 条），请先整理或新建版本`);
  }
  const ann = {
    id: 'ra_' + randomUUID().replace(/-/g, '').slice(0, 8),
    reportId: r.id,
    reportTitle: r.title,
    blockId,
    blockTitle: block.title || block.type,
    rowId: cleanStr(args.rowId || '', 64) || null,
    text,
    author: actor?.name || '本人',
    authorKind: actor?.kind || 'human',
    status: 'open',
    at: new Date().toISOString(),
  };
  r.annotations.push(ann);
  r.updatedAt = ann.at;
  return { report: r, annotation: ann };
}

export function diffReport(st, reportId, fromVer, toVer, fail) {
  const r = getReport(st, cleanStr(reportId, 64));
  if (!r) fail(404, '找不到活报告');
  const versions = r.versions || [];
  if (!versions.length) fail(400, '该报告暂无版本历史');
  const latest = versions[versions.length - 1];
  const prev = versions.length >= 2 ? versions[versions.length - 2] : latest;
  const vFrom = fromVer ? versions.find((v) => v.version === Number(fromVer)) : prev;
  const vTo = toVer ? versions.find((v) => v.version === Number(toVer)) : latest;
  if (!vFrom || !vTo) fail(404, '找不到指定报告版本');

  const mapA = new Map((vFrom.blocks || []).map((b) => [b.id, b]));
  const mapB = new Map((vTo.blocks || []).map((b) => [b.id, b]));
  const added = [], removed = [], modified = [], unchanged = [];

  for (const [id, b] of mapB.entries()) {
    if (!mapA.has(id)) added.push({ id, title: b.title || b.type, type: b.type, after: b });
    else if (JSON.stringify(mapA.get(id)) !== JSON.stringify(b)) modified.push({ id, title: b.title || b.type, type: b.type, before: mapA.get(id), after: b });
    else unchanged.push({ id, title: b.title || b.type, type: b.type });
  }
  for (const [id, a] of mapA.entries()) {
    if (!mapB.has(id)) removed.push({ id, title: a.title || a.type, type: a.type, before: a });
  }
  return { reportId: r.id, title: r.title, from: vFrom.version, to: vTo.version, added, removed, modified, unchanged };
}

export function summarizeReportFeedback(st) {
  const reportDecisions = [];
  const reportAnnotations = [];
  for (const r of ensureReports(st)) {
    for (const d of Object.values(r.decisions || {})) reportDecisions.push(d);
    for (const a of r.annotations || []) if (a.status === 'open') reportAnnotations.push(a);
  }
  return { reportDecisions, reportAnnotations };
}
