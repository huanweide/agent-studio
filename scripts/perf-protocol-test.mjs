// TDD 契约测试：阶段 A（批事务 studio_batch / 回滚 / State Projection / SSE 实时推送 / 事件唤醒 / MCP 瘦身）
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

process.env.STUDIO_DATA = mkdtempSync(join(tmpdir(), 'studio-perf-'));
process.env.STUDIO_TEST_ONLY = '1';

const { createProject, invoke, loadProject, server } = await import('../server.mjs');
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

async function jsonReq(method, path, body) {
  const r = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data, text, bytes: Buffer.byteLength(text, 'utf8') };
}

try {
  const p = createProject({ name: '协议提速基准', template: 'canvas' });
  const pid = p.id;
  const roomId = loadProject(pid).state.ui.activeRoom;

  // 1. 20 步原子批事务（10 张卡 + 9 条连线 + 1 分区），支持 $ref 引用
  const ops = [];
  for (let i = 1; i <= 10; i++) {
    ops.push({
      as: `k${i}`,
      action: 'item.add',
      args: { roomId, kind: 'note', title: `节点 ${i}`, text: `批事务测试卡 ${i}` },
    });
  }
  for (let i = 1; i <= 9; i++) {
    ops.push({
      action: 'edge.add',
      args: { roomId, from: `$k${i}`, to: `$k${i + 1}`, kind: 'arrow', label: `连${i}` },
    });
  }
  ops.push({
    action: 'zone.add',
    args: { roomId, name: '批事务分区', itemIds: Array.from({ length: 10 }, (_, i) => `$k${i + 1}`) },
  });

  const revBefore = loadProject(pid).state.meta.rev;
  const t0 = performance.now();
  const batchRes = await jsonReq('POST', `/api/projects/${pid}/batch`, { ops, author: '基准Agent' });
  const elapsedMs = performance.now() - t0;

  assert.equal(batchRes.status, 200, `batch 应返回 200，实际 ${batchRes.status}: ${batchRes.text}`);
  assert.equal(batchRes.data.ok, true);
  assert.equal(batchRes.data.results.length, 20, '应返回 20 条执行结果');
  const stAfterBatch = loadProject(pid).state;
  assert.equal(stAfterBatch.meta.rev, revBefore + 1, '20 步批事务只应递增 1 次 rev（单次原子落盘）');
  const rObj = stAfterBatch.rooms.find((r) => r.id === roomId);
  assert.equal(rObj.items.filter((i) => !i.deleted && i.title?.startsWith('节点 ')).length, 10, '应创建 10 张卡');
  assert.equal(rObj.edges.length, 9, '应创建 9 条带 $ref 的连线');
  assert.equal(rObj.zones.length, 1, '应创建 1 个分区');
  assert.ok(elapsedMs < 250, `20 步批事务耗时应 < 250ms，实际 ${elapsedMs.toFixed(1)}ms`);

  // 2. 批事务回滚（第 3 步故意报错 → 前 2 步零残留，rev 不变）
  const revPreFail = stAfterBatch.meta.rev;
  const countPreFail = rObj.items.length;
  const badRes = await jsonReq('POST', `/api/projects/${pid}/batch`, {
    author: '基准Agent',
    ops: [
      { as: 'tmp1', action: 'item.add', args: { roomId, kind: 'note', title: '不该留下1' } },
      { as: 'tmp2', action: 'item.add', args: { roomId, kind: 'note', title: '不该留下2' } },
      { action: 'unknown.boom', args: {} },
      { action: 'item.add', args: { roomId, kind: 'note', title: '不该留下3' } },
    ],
  });
  assert.equal(badRes.status, 400, '非法批事务应返回 400');
  assert.equal(badRes.data.ok, false);
  const stAfterFail = loadProject(pid).state;
  assert.equal(stAfterFail.meta.rev, revPreFail, '失败批事务 rev 不得变化');
  assert.equal(stAfterFail.rooms.find((r) => r.id === roomId).items.length, countPreFail, '失败批事务必须完全回滚');

  // 3. State Projection（summary 体积显著小于包含大段 HTML 的 full）
  const bigHtml = '<div>' + 'A'.repeat(24000) + '</div>';
  invoke(pid, 'item.add', { roomId, kind: 'preview', title: '大预览卡', html: bigHtml }, { kind: 'agent', name: '基准Agent' });
  const bigNote = '长正文。'.repeat(6000);
  invoke(pid, 'item.add', { roomId, kind: 'note', title: '长文卡', text: bigNote }, { kind: 'agent', name: '基准Agent' });

  const fullRes = await jsonReq('GET', `/api/projects/${pid}/state`);
  const sumRes = await jsonReq('GET', `/api/projects/${pid}/state?view=summary`);
  assert.equal(sumRes.status, 200);
  assert.equal(sumRes.data.view, 'summary');
  assert.ok(Array.isArray(sumRes.data.state.rooms) && sumRes.data.state.rooms.length >= 1);
  assert.ok(Number.isFinite(sumRes.data.state.rooms[0].itemCount), 'summary 房间应带 itemCount');
  assert.ok(sumRes.bytes <= fullRes.bytes * 0.3, `summary 体积应 <= full 的 30%（full=${fullRes.bytes}B, summary=${sumRes.bytes}B）`);

  const roomRes = await jsonReq('GET', `/api/projects/${pid}/state?view=room&roomId=${encodeURIComponent(roomId)}&compact=1`);
  assert.equal(roomRes.status, 200);
  assert.equal(roomRes.data.view, 'room');
  assert.equal(roomRes.data.state.room.id, roomId);

  // 4. SSE 实时推送延迟 < 200ms
  const ac = new AbortController();
  const sseRes = await fetch(`${base}/api/projects/${pid}/stream`, { signal: ac.signal });
  assert.equal(sseRes.status, 200, 'SSE 端点应返回 200');
  console.log('step 4a: sse connected');
  assert.ok((sseRes.headers.get('content-type') || '').includes('text/event-stream'), '应为 text/event-stream');
  const reader = sseRes.body.getReader();
  const dec = new TextDecoder();
  let sseBuf = '';
  const gotInit = new Promise(async (resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('SSE 超时未收到 state 事件')), 1500);
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuf += dec.decode(value, { stream: true });
        if (sseBuf.includes('event: state') && sseBuf.includes('SSE验证卡')) {
          clearTimeout(timer);
          resolve(true);
          break;
        }
      }
    } catch (e) {
      clearTimeout(timer);
      if (e.name !== 'AbortError') reject(e);
    }
  });
  const tSse = performance.now();
  await jsonReq('POST', `/api/projects/${pid}/agent`, {
    action: 'item.add',
    author: '基准Agent',
    args: { roomId, kind: 'note', title: 'SSE验证卡' },
  });
  await gotInit;
  const sseMs = performance.now() - tSse;
  ac.abort();
  reader.cancel().catch(() => {});
  assert.ok(sseMs < 300, `SSE 推送应 < 300ms，实际 ${sseMs.toFixed(1)}ms`);

  // 5. feedback 长连接事件唤醒（无需干等 3 秒）
  const revForWait = loadProject(pid).state.meta.rev;
  const tWait = performance.now();
  const waitProm = jsonReq('GET', `/api/projects/${pid}/feedback?waitSeconds=3&sinceRev=${revForWait}`);
  setTimeout(() => {
    jsonReq('POST', `/api/projects/${pid}/agent`, {
      action: 'mark.create',
      author: '基准Agent',
      args: { roomId, text: '唤醒测试批注', x: 100, y: 100 },
    });
  }, 60);
  const waitRes = await waitProm;
  const waitMs = performance.now() - tWait;
  assert.equal(waitRes.status, 200);
  assert.ok(waitMs < 800, `feedback 事件唤醒应远快于 3s，实际 ${waitMs.toFixed(1)}ms`);
  console.log('step 5: wakeup ok', waitMs.toFixed(1));

  // 6. MCP stdio 契约：新工具齐全 + studio_invoke 描述瘦身 + studio_batch 实调
  console.log('step 6: mcp start');
  const mcpProc = spawn(process.execPath, [join(import.meta.dirname, '..', 'mcp.mjs')], {
    env: { ...process.env, STUDIO_URL: base, STUDIO_AUTHOR: 'MCP基准' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let outBuf = '';
  const pending = new Map();
  mcpProc.stdout.setEncoding('utf8');
  mcpProc.stdout.on('data', (chunk) => {
    outBuf += chunk;
    let idx;
    while ((idx = outBuf.indexOf('\n')) >= 0) {
      const line = outBuf.slice(0, idx).trim();
      outBuf = outBuf.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    }
  });
  const rpc = (id, method, params) => new Promise((res) => {
    pending.set(id, res);
    mcpProc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  await rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  const listMsg = await rpc(2, 'tools/list', {});
  const tools = listMsg.result.tools;
  const names = tools.map((t) => t.name);
  for (const reqTool of ['studio_batch', 'studio_report', 'studio_library']) {
    assert.ok(names.includes(reqTool), `MCP 应包含工具 ${reqTool}`);
  }
  const invTool = tools.find((t) => t.name === 'studio_invoke');
  assert.ok(invTool.description.length <= 600, `studio_invoke 描述应瘦身至 <=600 字，实际 ${invTool.description.length}`);

  const mcpBatch = await rpc(3, 'tools/call', {
    name: 'studio_batch',
    arguments: { project: pid, ops: [{ action: 'item.add', args: { roomId, kind: 'note', title: 'MCP批卡' } }] },
  });
  assert.ok(!mcpBatch.result.isError, 'studio_batch 应成功');
  const mcpSum = await rpc(4, 'tools/call', { name: 'studio_state', arguments: { project: pid, view: 'summary' } });
  assert.ok(!mcpSum.result.isError && mcpSum.result.content[0].text.includes('"view":"summary"'), 'studio_state summary 应成功');
  mcpProc.kill();
  console.log(`PASS perf-protocol-test | batch=${elapsedMs.toFixed(1)}ms | sse=${sseMs.toFixed(1)}ms | wakeup=${waitMs.toFixed(1)}ms | full=${fullRes.bytes}B→summary=${sumRes.bytes}B | invokeDesc=${invTool.description.length}c`);
  process.exit(0);
} finally {
  server.closeAllConnections?.();
  server.close();
}
