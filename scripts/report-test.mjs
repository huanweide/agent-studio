// TDD 契约测试：阶段 B（原生 Declarative Living Report 活报告引擎）
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.STUDIO_DATA = mkdtempSync(join(tmpdir(), 'studio-report-'));
process.env.STUDIO_TEST_ONLY = '1';

const { createProject, invoke, loadProject, server } = await import('../server.mjs');
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

async function jsonReq(method, path, body) {
  const r = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data, text };
}

try {
  const p = createProject({ name: '活报告测试', template: 'canvas' });
  const pid = p.id;
  const roomId = loadProject(pid).state.ui.activeRoom;

  // 1. 坏 Schema 校验 → 400 + 人话提示
  const bad1 = await jsonReq('POST', `/api/projects/${pid}/agent`, {
    action: 'report.publish',
    author: '报告测试',
    args: { blocks: [] },
  });
  assert.equal(bad1.status, 400, '缺 title 应返回 400');

  const bad2 = await jsonReq('POST', `/api/projects/${pid}/agent`, {
    action: 'report.publish',
    author: '报告测试',
    args: { title: '非法区块', blocks: [{ id: 'b1', type: 'raw-html-hack', html: '<script>alert(1)</script>' }] },
  });
  assert.equal(bad2.status, 400, '未知 block type 应返回 400 并拦截裸 HTML');

  // 2. 发布包含全部 10 种原生区块的活报告 v1
  const v1Blocks = [
    { id: 'b_kpi', type: 'kpi-strip', title: '核心指标', items: [{ label: '延迟', before: '900ms', after: '12ms', delta: '-98%' }] },
    { id: 'b_tbl', type: 'compare-table', title: '方案矩阵', columns: ['方案', '收益'], rows: [{ id: 'r1', cells: ['SSE 推送', '98'] }, { id: 'r2', cells: ['批事务', '96'] }] },
    { id: 'b_diff', type: 'diff-viewer', title: '前后对照', beforeLabel: '旧版', afterLabel: '新版', beforeSummary: '轮询', afterSummary: 'SSE' },
    { id: 'b_time', type: 'timeline-flow', title: '阶段进度', steps: [{ label: '阶段A', status: 'done', note: '完成' }] },
    { id: 'b_ev', type: 'evidence-grid', title: '证据墙', items: [{ label: '单测通过', value: '100%' }] },
    { id: 'b_chart', type: 'interactive-chart', title: '耗时对比', unit: 'ms', series: [{ label: '旧版', value: 900 }, { label: '新版', value: 12 }] },
    { id: 'b_verdict', type: 'callout-verdict', title: '结论建议', level: 'success', text: '建议全量切换到极简现代白。' },
    { id: 'b_param', type: 'param-sandbox', title: '参数沙箱', label: '卡片数', min: 10, max: 500, value: 237, unit: '张', formula: 'dom = Math.min(v, 42)' },
    { id: 'b_code', type: 'code-spotlight', title: '核心代码', path: 'lib/batch.mjs', lines: '1-30', snippet: 'export function runBatch() {}' },
    { id: 'b_gate', type: 'decision-gate', title: '上线拍板', question: '是否开启默认 SSE？', options: ['开启', '保持轮询'] },
  ];

  const pub1 = invoke(pid, 'report.publish', {
    roomId,
    title: 'v2.0 架构验收活报告',
    summary: '覆盖 10 种原生声明式组件',
    blocks: v1Blocks,
    placeCard: true,
  }, { kind: 'agent', name: '报告Agent' });

  assert.equal(pub1.result.report.version, 1);
  const rid = pub1.result.report.id;
  assert.ok(rid.startsWith('rp_'));
  assert.ok(pub1.result.card?.id, 'placeCard:true 应在画布生成轻量入口卡');

  // 3. v2 版本迭代 + 自动 Diff
  const v2Blocks = v1Blocks.map((b) =>
    b.id === 'b_kpi'
      ? { ...b, items: [{ label: '延迟', before: '900ms', after: '8ms', delta: '-99%' }] }
      : b
  ).filter((b) => b.id !== 'b_ev');
  v2Blocks.push({ id: 'b_new', type: 'markdown', title: '补充说明', text: '新增 SSE 重连策略说明。' });

  const pub2 = invoke(pid, 'report.publish', {
    id: rid,
    title: 'v2.0 架构验收活报告',
    blocks: v2Blocks,
  }, { kind: 'agent', name: '报告Agent' });
  assert.equal(pub2.result.report.version, 2);

  const diffRes = await jsonReq('GET', `/api/projects/${pid}/reports/${rid}/diff?from=1&to=2`);
  assert.equal(diffRes.status, 200);
  assert.deepEqual(diffRes.data.diff.added.map((x) => x.id), ['b_new']);
  assert.deepEqual(diffRes.data.diff.removed.map((x) => x.id), ['b_ev']);
  assert.deepEqual(diffRes.data.diff.modified.map((x) => x.id), ['b_kpi']);

  // 4. report.patch 精准更新单块
  invoke(pid, 'report.patch', {
    reportId: rid,
    blockId: 'b_verdict',
    block: { text: '已确认全量切换方案 C 极简现代白。' },
  }, { kind: 'agent', name: '报告Agent' });

  // 5. 块级拍板 + 批注 → 闭环进入 studio_feedback
  invoke(pid, 'report.decide', {
    reportId: rid,
    blockId: 'b_tbl',
    rowId: 'r1',
    verdict: 'accepted',
    note: '优先上线 SSE',
  }, { kind: 'human', name: '本人' });

  invoke(pid, 'report.annotate', {
    reportId: rid,
    blockId: 'b_chart',
    text: '补充 P95 延迟柱子',
  }, { kind: 'human', name: '本人' });

  const fb = await jsonReq('GET', `/api/projects/${pid}/feedback`);
  assert.equal(fb.status, 200);
  assert.ok(Array.isArray(fb.data.reportDecisions) && fb.data.reportDecisions.length >= 1, 'feedback 应带 reportDecisions');
  assert.ok(Array.isArray(fb.data.reportAnnotations) && fb.data.reportAnnotations.length >= 1, 'feedback 应带 reportAnnotations');
  assert.ok(fb.data.actionableSummary.includes('优先上线 SSE') || fb.data.actionableSummary.includes('活报告'), 'actionableSummary 应包含活报告拍板');

  // 6. 独立阅读页 HTTP 200
  const pageRes = await jsonReq('GET', `/report/${pid}/${rid}`);
  assert.equal(pageRes.status, 200);
  assert.ok(pageRes.text.includes('report-renderer.js'), '独立报告页应复用原生活报告渲染器');

  console.log(`PASS report-test | rid=${rid} | versions=2 | blocks=${v2Blocks.length} | diff=+1/-1/~1`);
} finally {
  server.close();
}
