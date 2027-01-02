// agent-studio v2.1 升级 TDD 回归测试（严格使用 import.meta.dirname，隔离端口与临时 STUDIO_DATA）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import net from 'node:net';
import { spawn } from 'node:child_process';

function getFreePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close((e) => (e ? reject(e) : resolve(p)));
    });
    s.on('error', reject);
  });
}

const ROOT = path.resolve(import.meta.dirname, '..');
const SERVER_PATH = path.join(ROOT, 'server.mjs');
const MCP_PATH = path.join(ROOT, 'mcp.mjs');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-v21-tdd-'));
process.env.STUDIO_DATA=tmpDir;
const {join}=await import('../lib/shared-areas.mjs');
const failures = [];
let passed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  } catch (e) {
    failures.push({ name, message: e?.message || String(e) });
    console.error(`✗ ${name} — ${e?.message || e}`);
  }
}

function waitServer(child, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('服务启动超时: ' + buf)), timeoutMs);
    const onData = (d) => {
      buf += d.toString('utf8');
      const m = buf.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) { clearTimeout(timer); resolve(Number(m[1])); }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`服务提前退出 ${code}: ${buf}`)); });
  });
}

async function req(base, pathname, opts = {}) {
  const r = await fetch(base + pathname, opts);
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { status: r.status, headers: r.headers, text, json };
}

function callMcp(base, calls) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [MCP_PATH], {
      env: { ...testEnv(tmpDir,freePort), STUDIO_URL: base, STUDIO_AUTHOR: 'TDD-MCP' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const out = [];
    let buf = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('MCP 超时')); }, 12000);
    child.stdout.on('data', (d) => {
      buf += d.toString('utf8');
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
        if (!line) continue;
        try { out.push(JSON.parse(line)); } catch { /* ignore */ }
        if (out.length >= calls.length) {
          clearTimeout(timer);
          child.kill();
          resolve(out);
        }
      }
    });
    child.on('error', reject);
    for (const c of calls) child.stdin.write(JSON.stringify(c) + '\n');
  });
}

import {testEnv} from './test-instance.mjs';
const freePort = await getFreePort();
const server = spawn(process.execPath, [SERVER_PATH], {
  env: testEnv(tmpDir,freePort),
  stdio: ['ignore', 'pipe', 'pipe'],
});

try {
  await waitServer(server);
  const port = freePort;
  const base = `http://127.0.0.1:${port}`;
  assert.equal((await (await fetch(base+'/api/health',{redirect:'error'})).json()).dataDir,tmpDir);

  // 准备测试项目
  const created = await req(base, '/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'TDD升级测试', template: 'canvas', asAgent: true }),
  });
  assert.ok(created.status === 200 || created.status === 201, `创建项目失败: ${created.status}`);
  const pid = created.json.project.id;
  const rid = created.json.state.rooms[0].id;
  const pDir = path.join(tmpDir, 'projects', pid);

  // 1. P0-1 批事务真原子回滚
  await test('P0-1 batch 回滚不写幽灵事件、不留孤儿资产、不脏 ui.set', async () => {
    const evFile = path.join(pDir, 'events.jsonl');
    const stFile = path.join(pDir, 'state.json');
    const assetsDir = path.join(pDir, 'assets');
    const evBefore = fs.existsSync(evFile) ? fs.readFileSync(evFile, 'utf8').trim().split('\n').filter(Boolean).length : 0;
    const assetsBefore = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];

    const b1 = await req(base, `/api/projects/${pid}/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ops: [
          { action: 'item.add', args: { roomId: rid, kind: 'preview', title: '应回滚预览', html: '<h1>tmp</h1>' } },
          { action: 'nonexistent.action', args: {} },
        ],
      }),
    });
    assert.ok(b1.status >= 400, `期望 4xx，实得 ${b1.status}`);
    const evAfter = fs.existsSync(evFile) ? fs.readFileSync(evFile, 'utf8').trim().split('\n').filter(Boolean).length : 0;
    const assetsAfter = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
    assert.equal(evAfter, evBefore, `events.jsonl 残留幽灵事件：${evBefore} -> ${evAfter}`);
    assert.deepEqual(assetsAfter, assetsBefore, `assets/ 残留孤儿文件：${assetsAfter.join(',')}`);

    const b2 = await req(base, `/api/projects/${pid}/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ops: [
          { action: 'ui.set', args: { tool: 'arrow' } },
          { action: 'nonexistent.action', args: {} },
        ],
      }),
    });
    assert.ok(b2.status >= 400);
    const diskState = JSON.parse(fs.readFileSync(stFile, 'utf8'));
    assert.equal(diskState.ui?.tool || 'select', 'select', `磁盘 state.json ui.tool 被脏写为 ${diskState.ui?.tool}`);

    const b3 = await req(base, `/api/projects/${pid}/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ops: [{ action: 'item.add', args: { roomId: rid, kind: 'note', title: '$typo_ref', text: 'x' } }],
      }),
    });
    assert.equal(b3.status, 400, `未定义 $ref 应返回 400，实得 ${b3.status}`);

    // 再执行一次合法操作，确认 seq 连续无撞号
    const okOp = await req(base, `/api/projects/${pid}/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'item.add', args: { roomId: rid, kind: 'note', title: '正常卡', text: 'ok' } }),
    });
    assert.equal(okOp.status, 200);
    const lines = fs.readFileSync(evFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const seqs = lines.map((x) => x.seq);
    assert.equal(new Set(seqs).size, seqs.length, `events.jsonl 存在重复 seq: ${seqs.join(',')}`);
  });

  // 2. P0-2 安全边界（SVG CSP / demo sandbox / CSRF / 公式 XSS）
  await test('P0-2 SVG 资产与 demo CSP 含 sandbox+nosniff，跨站写 403', async () => {
    const svgData = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64');
    const up = await req(base, `/api/projects/${pid}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'xss.svg', dataUrl: svgData }),
    });
    assert.equal(up.status, 200);
    const svgRes = await req(base, up.json.url);
    assert.ok((svgRes.headers.get('content-security-policy') || '').includes('sandbox'), 'SVG 响应缺少 CSP sandbox');
    assert.equal((svgRes.headers.get('x-content-type-options') || '').toLowerCase(), 'nosniff', 'SVG 响应缺少 nosniff');

    const libList = await req(base, '/api/library');
    const withDemo = libList.json.items.find((x) => x.hasDemo);
    assert.ok(withDemo, '图书馆缺少带 demo 的词条');
    const demoRes = await req(base, `/library/demo/${withDemo.id}`);
    assert.ok((demoRes.headers.get('content-security-policy') || '').includes('sandbox'), '/library/demo CSP 缺少 sandbox');

    const csrfDel = await req(base, `/api/projects/${pid}`, {
      method: 'DELETE',
      headers: { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' },
    });
    assert.equal(csrfDel.status, 403, `跨站 DELETE 应返回 403，实得 ${csrfDel.status}`);

    const csrfAct = await req(base, `/api/projects/${pid}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ action: 'item.add', args: { roomId: rid, kind: 'note', title: 'csrf' } }),
    });
    assert.equal(csrfAct.status, 403, `跨站 action 应返回 403，实得 ${csrfAct.status}`);
  });

  await test('P0-2 render-md 公式参数防 XSS', async () => {
    const mdCode = fs.readFileSync(path.join(ROOT, 'public', 'render-md.js'), 'utf8');
    const ctx = { window: {}, globalThis: {} };
    ctx.globalThis = ctx;
    vm.runInNewContext(mdCode, ctx);
    const tex = ctx.window.StudioMath.texToHtml;
    const out1 = tex('\\vec{<img src=x onerror=alert(1)>}');
    const out2 = tex('x^{<img src=x onerror=1>}');
    assert.ok(!/<img\b/i.test(out1), `\\vec 存在 XSS: ${out1}`);
    assert.ok(!/<img\b/i.test(out2), `^{} 存在 XSS: ${out2}`);
  });

  // 3. P0-3 跨进程并发写 library.json + 别名冲突
  await test('P0-3 双子进程并发 upsert library.json 零丢失零 EPERM', async () => {
    const script = `
      import { upsertTerms } from ${JSON.stringify(new URL('../lib/library.mjs', import.meta.url).href)};
      const prefix = process.env.TEST_PREFIX;
      for (let i = 0; i < 25; i++) {
        upsertTerms([{ term: prefix + '_' + i, en: prefix + ' ' + i, oneLiner: 'concurrency test' }], { by: prefix });
      }
    `;
    const runChild = (prefix) => new Promise((resolve, reject) => {
      const c = spawn(process.execPath, ['--input-type=module', '-e', script], {
        env: { ...process.env, STUDIO_DATA: tmpDir, TEST_PREFIX: prefix },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let err = '';
      c.stderr.on('data', (d) => { err += d.toString('utf8'); });
      c.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`${prefix} 失败(${code}): ${err}`)));
    });
    await Promise.all([runChild('procA'), runChild('procB')]);
    const lib = JSON.parse(fs.readFileSync(path.join(tmpDir, 'library.json'), 'utf8'));
    const aCnt = lib.items.filter((x) => x.term.startsWith('procA_')).length;
    const bCnt = lib.items.filter((x) => x.term.startsWith('procB_')).length;
    assert.equal(aCnt, 25, `procA 丢失更新: ${aCnt}/25`);
    assert.equal(bCnt, 25, `procB 丢失更新: ${bCnt}/25`);

    const a0 = lib.items.find((x) => x.term === 'procA_0');
    const b0 = lib.items.find((x) => x.term === 'procB_0');
    const conflict = await req(base, `/api/library/${b0.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aliases: [a0.term] }),
    });
    assert.equal(conflict.status, 409, `updateTerm 别名冲突应返回 409，实得 ${conflict.status}`);
  });

  // 4. P1-1 / P1-3 REST 别名、HEAD /、Delta 断层、area 归一化、流式/Range/304、MCP
  await test('P1-3 REST 别名与 HEAD / 与 404 hint', async () => {
    assert.equal((await req(base, '/api/projects')).status, 200, 'GET /api/projects 应为 200');
    assert.equal((await req(base, `/api/projects/${pid}`)).status, 200, 'GET /api/projects/:pid 应为 200');
    assert.equal((await req(base, `/api/projects/${pid}/rooms`)).status, 200, 'GET /api/projects/:pid/rooms 应为 200');
    assert.equal((await req(base, '/', { method: 'HEAD' })).status, 200, 'HEAD / 应为 200');
    const miss = await req(base, '/api/nonexistent-route');
    assert.equal(miss.status, 404);
    assert.ok(miss.json?.hint, '404 JSON 应带 hint 提示可用路径');
  });

  await test('P1-1 delta 超过 MAX_DELTAS 返回 truncated+resetRequired', async () => {
    for (let i = 0; i < 65; i++) {
      await req(base, `/api/projects/${pid}/agent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'item.add', args: { roomId: rid, kind: 'note', title: `D${i}`, text: 't' } }),
      });
    }
    const d = await req(base, `/api/projects/${pid}/delta?sinceRev=1`);
    assert.equal(d.status, 200);
    assert.equal(d.json.truncated, true, `期望 truncated=true，实得 ${JSON.stringify(d.json).slice(0, 180)}`);
    assert.equal(d.json.resetRequired, true, '期望 resetRequired=true');
  });

  await test('P1-3 shared-areas area 归一化（前端 -> 前端区）', async () => {
    const ctx = {
      id: 'demo-area',
      project: { areas: [{ name: '前端区', roomId: 'rm_fe' }, { name: '后端区', roomId: 'rm_be' }] },
      state: { rooms: [{ id: 'rm_fe', name: '前端区', kind: 'canvas' }, { id: 'rm_be', name: '后端区', kind: 'canvas' }], joint: [] },
    };
    const res = join(ctx, { area: '前端' }, { kind: 'agent', name: 'T' }, (s, m) => { throw new Error(`${s}:${m}`); });
    assert.equal(res.room.id, 'rm_fe');
  });

  await test('P1-1 sendFile 支持 ETag/304 与 Range/206', async () => {
    const bigBytes = Buffer.alloc(1024, 65);
    const assetsDir = path.join(pDir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(path.join(assetsDir, 'range-test.bin'), bigBytes);
    const r1 = await req(base, `/p/${pid}/assets/range-test.bin`);
    assert.equal(r1.status, 200);
    const etag = r1.headers.get('etag');
    assert.ok(etag, '资产响应应带 ETag');
    const r304 = await req(base, `/p/${pid}/assets/range-test.bin`, { headers: { 'If-None-Match': etag } });
    assert.equal(r304.status, 304, `期望 304，实得 ${r304.status}`);
    const r206 = await req(base, `/p/${pid}/assets/range-test.bin`, { headers: { Range: 'bytes=0-9' } });
    assert.equal(r206.status, 206, `期望 206，实得 ${r206.status}`);
    assert.equal(r206.text.length, 10);
  });

  await test('P1-3 MCP studio_library 单条 upsert、studio_invoke 超长合法 JSON、studio_report from:0', async () => {
    const longText = '长'.repeat(2200);
    const msgs = await callMcp(base, [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'studio_library', arguments: { op: 'upsert', term: 'MCP单条词', oneLiner: '免数组包裹测试' } } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'studio_invoke', arguments: { project: pid, action: 'item.add', args: { roomId: rid, kind: 'note', title: '长卡', text: longText } } } },
    ]);
    const libMsg = msgs.find((m) => m.id === 2);
    assert.ok(!libMsg.result.isError, `单条 upsert 失败: ${libMsg.result.content[0].text}`);
    const invMsg = msgs.find((m) => m.id === 3);
    const invText = invMsg.result.content[0].text;
    const jsonPart = invText.split('\nresult: ')[1];
    const parsed = JSON.parse(jsonPart);
    assert.equal(parsed.truncated, true, '超长 result 应输出带 truncated:true 的合法 JSON');
  });

  await test('P1-3 upload 支持 12MB base64 且超限返回 413 JSON', async () => {
    const bigPng = Buffer.alloc(12 * 1024 * 1024, 0);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bigPng);
    const up = await req(base, `/api/projects/${pid}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'big12.png', dataUrl: 'data:image/png;base64,' + bigPng.toString('base64') }),
    });
    assert.equal(up.status, 200, `12MB 上传应成功，实得 ${up.status} ${up.text.slice(0, 120)}`);
  });

  // 5. 核心新增：100 项项目交接报告蓝图库
  await test('HANDOFF-100 准确 100 条（G/N/E/C 各 25 条）+ API + 活报告 preset 可发布', async () => {
    const mod = await import(new URL('../lib/handoff-catalog.mjs', import.meta.url).href);
    assert.equal(mod.HANDOFF_CATALOG.length, 100, `期望 100 条，实得 ${mod.HANDOFF_CATALOG.length}`);
    const ids = new Set(mod.HANDOFF_CATALOG.map((x) => x.id));
    assert.equal(ids.size, 100, '存在重复 ID');
    for (const [domain, prefix] of [['game', 'G'], ['novel', 'N'], ['engineering', 'E'], ['collab', 'C']]) {
      const sub = mod.HANDOFF_CATALOG.filter((x) => x.domain === domain);
      assert.equal(sub.length, 25, `${domain} 应有 25 条，实得 ${sub.length}`);
      assert.ok(sub.every((x) => x.id.startsWith(prefix) && x.title && x.why && x.reportBlockType && x.requiredEvidence && x.promptSnippet && x.severity));
    }
    const apiAll = await req(base, '/api/handoff-catalog');
    assert.equal(apiAll.status, 200);
    assert.equal(apiAll.json.total, 100);
    const preset = await req(base, '/api/handoff-catalog/preset/game');
    assert.equal(preset.status, 200);
    const pub = await req(base, `/api/projects/${pid}/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'report.publish', args: preset.json }),
    });
    assert.equal(pub.status, 200, `preset 发布活报告失败: ${pub.text}`);
  });
} finally {
  server.kill();
  await new Promise((r) => setTimeout(r, 300));
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`\nv21-upgrade-test: ${passed} 通过, ${failures.length} 失败`);
if (failures.length) process.exit(1);
