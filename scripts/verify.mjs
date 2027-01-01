// 自动化端到端验收脚本：支持完整模式（含双视口浏览器）与 --ci 沙箱无浏览器模式
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const IS_CI = process.argv.includes('--ci');
// CI 模式下指向临时数据目录（供测试直读磁盘文件，等价全新进程冷读）
let CI_DATA_DIR = null;
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const SHOT_DIR = process.env.STUDIO_SHOT_DIR || path.join(ROOT, 'docs', 'screenshots');

let BASE = process.env.STUDIO_URL || 'http://127.0.0.1:8780';

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitForHealth(url, timeoutMs = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch { /* retrying */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`服务在 ${timeoutMs}ms 内未就绪: ${url}`);
}

function resolvePlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_PATH,
    'playwright-core',
    path.join(os.homedir(), 'node_modules', 'playwright-core', 'index.js'),
  ].filter(Boolean);
  for (const c of candidates) {
    try { return require(c); } catch { /* next */ }
  }
  throw new Error('找不到 playwright-core，请设置 PLAYWRIGHT_PATH 或安装 playwright-core');
}

function resolveBrowserPath() {
  if (process.env.BROWSER_PATH && fs.existsSync(process.env.BROWSER_PATH)) return process.env.BROWSER_PATH;
  const candidates = process.platform === 'win32'
    ? [
        path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      ]
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  return candidates.find((p) => fs.existsSync(p));
}

async function req(method, urlPath, body) {
  const r = await fetch(BASE + urlPath, {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, ok: r.ok, headers: r.headers, data: json, text };
}

function testRenderMdUnit() {
  console.log('0) 离线 Markdown & LaTeX 渲染器单元测试...');
  const code = fs.readFileSync(path.join(ROOT, 'public', 'render-md.js'), 'utf8');
  const ctx = { window: {}, globalThis: {} };
  ctx.globalThis = ctx;
  vm.runInNewContext(code, ctx);
  const { render, texToHtml } = ctx.window.StudioMD || ctx.StudioMD;
  assert.ok(typeof render === 'function' && typeof texToHtml === 'function');

  // 回归校验：嵌套 \frac 里的转义下划线 \_ 不能在回溯时触发二次下标
  const fHtml = texToHtml('\\frac{T_{full\\_state}}{T_{ui}}');
  assert.ok(fHtml.includes('full_state'), `应保留字面下划线 full_state: ${fHtml}`);
  assert.ok(!fHtml.includes('<sub>s</sub>'), `不应误触发 secondary 下标: ${fHtml}`);

  // XSS 与 SVG 净化校验
  const xss = render('<svg viewBox="0 0 10 10"><script>alert(1)</script><rect onload="x()" width="10" height="10"/></svg>');
  assert.ok(!xss.includes('<script>') && !xss.includes('onload='), `SVG 未正确净化: ${xss}`);
  console.log('   ✓ render-md 公式递归下划线回归 + SVG XSS 净化通过');
}

async function testProtocolAndSecurity() {
  console.log('1) 协议、权限、沙箱安全与运行仪表检查...');
  const h = await req('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.equal(h.data.ok, true);

  // 创建临时测试项目（studio 模板含 work + learn，且默认 demo === false）
  const created = await req('POST', '/api/projects', {
    name: '__verify_tmp__', template: 'studio', description: '自动化回归临时项目', asAgent: true, author: 'Verifier',
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.project.demo, false, '新建项目应默认关闭 demo 状态机');
  assert.equal(created.data.state.roster.length, 0, '新建项目不应塞入默认假占位工位');
  const pid = created.data.project.id;
  const workCanvas = created.data.state.rooms.find((r) => r.kind === 'canvas' && (r.section || 'work') === 'work');
  const workDesk = created.data.state.rooms.find((r) => r.kind === 'desk' && (r.section || 'work') === 'work');
  const workFlow = created.data.state.rooms.find((r) => r.kind === 'flow');
  const learnCanvas = created.data.state.rooms.find((r) => r.kind === 'canvas' && r.section === 'learn');
  assert.ok(workCanvas && workDesk && workFlow && learnCanvas, 'studio 模板应同时包含工作区与学习区');

  try {
    const rCreate = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'room.create', args: { kind: 'canvas', name: '第二学习画布', section: 'learn' },
    });
    assert.equal(rCreate.status, 200);
    assert.equal(rCreate.data.result.room.section, 'learn');

    const pv1 = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'item.add',
      args: {
        roomId: workCanvas.id, kind: 'preview', title: '可动原型 A', summary: '测试摘要',
        html: '<!doctype html><html><body><h1 id="t">Hello</h1><script>window.x=1;</script></body></html>',
      },
    });
    assert.equal(pv1.status, 200);
    const pvId = pv1.data.result.item.id;
    assert.ok(pv1.data.result.location.viewUrl.endsWith(`/view/${pid}/${pvId}`));
    const rawRes = await fetch(BASE + pv1.data.result.item.asset);
    assert.equal(rawRes.status, 200);
    assert.equal(rawRes.headers.get('content-security-policy'), 'sandbox allow-scripts');

    const pvUpd = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'item.update', args: { id: pvId, html: '<!doctype html><html><body><h1>v2</h1></body></html>' },
    });
    assert.equal(pvUpd.status, 200);
    assert.equal(pvUpd.data.result.item.assetRev, 2);

    const pv2 = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'item.add',
      args: { roomId: workCanvas.id, kind: 'preview', title: '本地URL原型', url: `${BASE}/api/health` },
    });
    assert.equal(pv2.status, 200);
    assert.equal(pv2.data.result.item.previewMode, 'url');

    const svgRes = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'item.add',
      args: { roomId: learnCanvas.id, kind: 'svg', title: '测试导图', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#eee"/></svg>' },
    });
    assert.equal(svgRes.status, 200);
    const viewPage = await req('GET', `/view/${pid}/${pvId}`);
    assert.equal(viewPage.status, 200);
    assert.ok(viewPage.text.includes('sandbox="allow-scripts"'));

    const noteEsc = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'item.add', args: { roomId: workCanvas.id, kind: 'note', title: '换行测试', text: '第一行\\n第二行' },
    });
    assert.equal(noteEsc.status, 200);
    assert.equal(noteEsc.data.result.item.text, '第一行\n第二行');

    const chk = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'flow.check', args: { roomId: workFlow.id, stageId: workFlow.flow.stages[0].id, done: true },
    });
    assert.equal(chk.status, 200);
    assert.equal(chk.data.result.stage.status, 'done');

    const doc = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'doc.create', args: { roomId: workDesk.id, title: '锁测试', text: '第一段' },
    });
    const docId = doc.data.result.doc.id;
    // v1.2.0（2026-12-25）：Agent 全权限——原仅人动作（doc.setStatus 等）Agent 也 200；锁住后写仍 423
    const lockAgent = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'doc.setStatus', args: { roomId: workDesk.id, docId, status: 'locked' },
    });
    assert.equal(lockAgent.status, 200);
    const lockHuman = await req('POST', `/api/projects/${pid}/action`, {
      action: 'doc.setStatus', args: { roomId: workDesk.id, docId, status: 'locked' },
    });
    assert.equal(lockHuman.status, 200);
    // 使用独立项目验证两个身份入口，避免影响原有反馈数量断言。
    const fixture = await req('POST', '/api/projects', { name: '接口复用回归', template: 'canvas' });
    assert.equal(fixture.status, 201);
    const testPath = `/api/projects/${fixture.data.project.id}`;
    try {
      const post = (channel, action, args) => req('POST', testPath+'/'+channel, { action, args, author:'GuideTest' });
      const canvas = fixture.data.state.rooms.find(r => r.kind === 'canvas');
      const pin = { roomId:canvas.id, text:'接口复核', x:10, y:12 };
      const review = { id:'guide-review', intent:'discuss', notes:[pin] };
      const marks = async () => (await req('GET', testPath+'/state')).data.state.rooms.find(r => r.id === canvas.id).marks;
      assert.equal((await post('agent','review.submit',review)).status,403);
      assert.equal((await marks()).length,0);
      assert.equal((await post('action','review.submit',review)).status,200);
      assert.equal((await post('action','review.submit',review)).status,200);
      assert.equal((await post('action','review.submit',{...review,notes:[{...pin,text:'同一轮改内容'}]})).status,409);
      assert.deepEqual((await marks()).map(m=>m.reviewId),[review.id]);
      assert.equal((await post('agent','mark.create',{...pin,text:'  '})).status,400);
      assert.equal((await post('agent','mark.create',{...pin,itemId:'gone-card'})).status,404);
      const mark = await post('agent','mark.create',pin);
      assert.equal(mark.status,200);
      assert.equal((await marks()).length,2);
      const ref = { markId:mark.data.result.mark.id };
      for (const channel of ['action','agent']) {
        for (const [action,status] of [['mark.resolve','old'],['mark.reopen','open']]) {
          assert.equal((await post(channel,action,ref)).status,200);
          assert.equal((await marks()).find(m=>m.id===ref.markId).status,status);
        }
      }
    } finally {
      await req('DELETE', testPath);
    }
    const lockedHuman = await req('POST', `/api/projects/${pid}/action`, {
      action:'doc.append', args:{roomId:workDesk.id,docId,text:'锁定中不可写'},
    });
    assert.equal(lockedHuman.status,423);
    console.log('   ✓ 评审拒绝代交、重复提交不增批注、同轮冲突 409、双入口关单重开、锁定拒写');
    const append423 = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'doc.append', args: { roomId: workDesk.id, docId, text: '禁止写入' },
    });
    assert.equal(append423.status, 423);

    // ---- A1(2027-01-01):过期 docId 必须 404 且不误写活动文档;缺省语义仅 doc.append 保留 ----
    {
      const mkDoc = async (title, text) => {
        const r = await req('POST', `/api/projects/${pid}/agent`, {
          action: 'doc.create', args: { roomId: workDesk.id, title, text },
        });
        assert.equal(r.status, 200);
        return r.data.result.doc.id;
      };
      const deskOf = async () => {
        const s = await req('GET', `/api/projects/${pid}/state`);
        return s.data.state.rooms.find((r) => r.id === workDesk.id);
      };
      const idA = await mkDoc('甲', '甲原文');
      const idB = await mkDoc('乙', '乙原文');
      const deskPre = await deskOf();
      const bBlockId = deskPre.docs.find((d) => d.id === idB).blocks[0].id; // 乙的真实段落号
      const del = await req('POST', `/api/projects/${pid}/agent`, {
        action: 'doc.delete', args: { roomId: workDesk.id, docId: idA },
      });
      assert.equal(del.status, 200);
      const staleSt = [
        ['doc.append', { docId: idA, text: '只应属于甲' }],
        ['doc.rename', { docId: idA, title: '串改名' }],
        ['doc.setStatus', { docId: idA, status: 'locked' }],
        ['doc.block.update', { docId: idA, blockId: bBlockId, text: '串写' }],
        ['doc.block.delete', { docId: idA, blockId: bBlockId }],
      ];
      for (const [action, extra] of staleSt) {
        const r = await req('POST', `/api/projects/${pid}/agent`, {
          action, args: { roomId: workDesk.id, ...extra },
        });
        assert.equal(r.status, 404, `${action} 用已删编号应 404,实际 ${r.status}: ${JSON.stringify(r.data)}`);
      }
      const deskNow = await deskOf();
      const bNow = deskNow.docs.find((d) => d.id === idB);
      assert.deepEqual(bNow.blocks.map((b) => b.text), ['乙原文'], '乙正文不得被误写');
      assert.equal(bNow.title, '乙', '乙标题不得被串改');
      assert.equal(bNow.status, 'draft', '乙状态不得被串改');
      assert.notEqual(deskNow.activeDocId, idA, 'activeDocId 不应指向已删文档');
      const def = await req('POST', `/api/projects/${pid}/agent`, {
        action: 'doc.append', args: { roomId: workDesk.id, text: '缺省追加' },
      });
      assert.equal(def.status, 200, '不传 docId 的 doc.append 应回退活动文档（目录允许的缺省语义）');
      const desk2 = await deskOf();
      const b2 = desk2.docs.find((d) => d.id === idB);
      assert.ok(b2.blocks.some((b) => b.text === '缺省追加'), '缺省追加应落到当前活动文档');
      console.log('   ✓ A1 过期 docId 404 不误写 + append 缺省语义保留');
    }

    // ---- A2(2027-01-01):单次失败不落盘(三次读一致) + 批次回滚含 project 与素材 ----
    {
      const findItem = (state, iid) => state.rooms.flatMap((r) => r.items || []).find((i) => i.id === iid);
      const note = await req('POST', `/api/projects/${pid}/agent`, {
        action: 'item.add', args: { roomId: workCanvas.id, kind: 'preview', title: '原题', html: '<!doctype html><html><body><h1>原题</h1></body></html>' },
      });
      assert.equal(note.status, 200);
      const nid = note.data.result.item.id;
      const bad = await req('POST', `/api/projects/${pid}/agent`, {
        action: 'item.update', args: { id: nid, title: '错误题', url: '无效网址' },
      });
      assert.equal(bad.status, 400, '无效网址必须 400');
      // ① 失败立即读(内存缓存)
      const rd1 = await req('GET', `/api/projects/${pid}/state`);
      assert.equal(findItem(rd1.data.state, nid).title, '原题', '失败后立即读:内存缓存不得带脏改动');
      // ② 无关新增后读(触发下一次提交)
      await req('POST', `/api/projects/${pid}/agent`, {
        action: 'item.add', args: { roomId: workCanvas.id, kind: 'note', title: '无关便签' },
      });
      const rd2 = await req('GET', `/api/projects/${pid}/state`);
      assert.equal(findItem(rd2.data.state, nid).title, '原题', '无关新增后读:失败改动不得随下一次写盘落盘');
      assert.ok((rd2.data.state.notices || []).some((n) => n.kind === 'error' && /url/.test(n.text || '')), '失败应单独记错误提醒');
      // ③ 磁盘直读(绕过缓存,等价全新进程冷读;仅 CI 隔离目录可直读)
      if (CI_DATA_DIR) {
        const raw = JSON.parse(fs.readFileSync(path.join(CI_DATA_DIR(), 'projects', pid, 'state.json'), 'utf8'));
        assert.equal(findItem(raw, nid).title, '原题', '磁盘直读:不得含失败改动');
      }
      // 样例二:批次改项目名后失败,project 必须随事务回滚
      const projBad = await req('POST', `/api/projects/${pid}/batch`, {
        author: 'A2Test',
        ops: [
          { action: 'project.update', args: { name: '新名' } },
          { action: 'item.add', args: { roomId: workCanvas.id, kind: 'note', text: '$missing' } },
        ],
      });
      assert.equal(projBad.status, 400);
      const rd3 = await req('GET', `/api/projects/${pid}`);
      assert.equal(rd3.data.project.name, '__verify_tmp__', '批次失败后项目名不得残留(回滚须含 project)');
      // 样例三:批次内替换预览后失败,素材文件须随事务清理
      const pv = await req('POST', `/api/projects/${pid}/agent`, {
        action: 'item.add', args: { roomId: workCanvas.id, kind: 'preview', title: '素材样例', html: '<!doctype html><html><body><h1>v1</h1></body></html>' },
      });
      assert.equal(pv.status, 200);
      const pvId = pv.data.result.item.id;
      const pvBad = await req('POST', `/api/projects/${pid}/batch`, {
        author: 'A2Test',
        ops: [
          { action: 'item.update', args: { id: pvId, html: '<!doctype html><html><body><h1>v2</h1></body></html>' } },
          { action: 'item.add', args: { roomId: workCanvas.id, kind: 'note', text: '$missing' } },
        ],
      });
      assert.equal(pvBad.status, 400);
      const rd4 = await req('GET', `/api/projects/${pid}/state`);
      assert.equal(findItem(rd4.data.state, pvId).assetRev, 1, '批次失败后预览版本不得前进');
      if (CI_DATA_DIR) {
        const assetsDir = path.join(CI_DATA_DIR(), 'projects', pid, 'assets');
        const files = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
        const pvFiles = files.filter((f) => f.startsWith('pv_' + pvId));
        assert.equal(pvFiles.length, 1, `批次失败后素材目录应回滚到 1 个预览文件,实际: ${pvFiles.join(',')}`);
      }
      console.log('   ✓ A2 单次失败不落盘(三次读一致) + 批次回滚含 project/素材');
    }

    // ---- A2-03(2027-01-01):批次第二步故意失败——原名/事件/序号/素材字节不变;全局动作拒绝组合;成功只推一次 ----
    {
      const eventsPath = () => path.join(CI_DATA_DIR(), 'projects', pid, 'events.jsonl');
      const readEvents = () => (fs.existsSync(eventsPath()) ? fs.readFileSync(eventsPath(), 'utf8').split('\n').filter(Boolean) : []);
      const before = await req('GET', `/api/projects/${pid}/state`);
      const revBefore = before.data.state.meta.rev;
      const evLinesBefore = CI_DATA_DIR ? readEvents().length : null;
      const assetsBefore = CI_DATA_DIR ? fs.readdirSync(path.join(CI_DATA_DIR(), 'projects', pid, 'assets')).sort().join('|') : null;
      const batchFail = await req('POST', `/api/projects/${pid}/batch`, {
        author: 'A2T3',
        ops: [
          { action: 'project.update', args: { name: '第二步会失败的名字' } },
          { action: 'item.add', args: { roomId: workCanvas.id, kind: 'note', text: '$missing' } },
        ],
      });
      assert.equal(batchFail.status, 400);
      const after = await req('GET', `/api/projects/${pid}/state`);
      assert.equal(after.data.state.meta.rev, revBefore, '批次失败后 rev 不得前进');
      if (CI_DATA_DIR) {
        assert.equal(readEvents().length, evLinesBefore, '批次失败后 events.jsonl 不得新增');
        const assetsAfter = fs.readdirSync(path.join(CI_DATA_DIR(), 'projects', pid, 'assets')).sort().join('|');
        assert.equal(assetsAfter, assetsBefore, '批次失败后素材文件字节级不变(无孤儿文件)');
        assert.ok(!readEvents().some((ln) => ln.includes('第二步会失败的名字')), '失败批次的临时名不得写入事件');
      }
      // 全局副作用动作:批次开头拒绝组合,保留单项入口
      const libBatch = await req('POST', `/api/projects/${pid}/batch`, {
        author: 'A2T3',
        ops: [
          { action: 'library.upsert', args: { items: [{ term: 'A2T3词条', domain: '测试' }] } },
          { action: 'item.add', args: { roomId: workCanvas.id, kind: 'note', text: 'x' } },
        ],
      });
      assert.equal(libBatch.status, 400, 'library.upsert 混入批次应开头拒绝');
      const libSingle = await req('POST', `/api/projects/${pid}/agent`, {
        action: 'library.upsert', args: { items: [{ term: 'A2T3词条', domain: '测试' }] },
      });
      assert.equal(libSingle.status, 200, '单项入口保持可用');
      // 成功批次只推一次:重建基线后跑成功批次,delta 队列里只出现一条 studio.batch
      const revNow = (await req('GET', `/api/projects/${pid}/state`)).data.state.meta.rev;
      const ok = await req('POST', `/api/projects/${pid}/batch`, {
        author: 'A2T3',
        ops: [{ action: 'item.add', args: { roomId: workCanvas.id, kind: 'note', title: '成功批次' } }],
      });
      assert.equal(ok.status, 200);
      const deltas = (await req('GET', `/api/projects/${pid}/delta?sinceRev=${revNow}`)).data;
      const batchPushes = (deltas.items || deltas.deltas || []).filter((d) => d.action === 'studio.batch');
      assert.equal(batchPushes.length, 1, `成功批次应只推一次,实际 ${batchPushes.length}`);
      console.log('   ✓ A2-03 批次失败零副作用(事件/序号/素材) + 全局动作拒绝组合 + 成功只推一次');
    }

    // ---- A2-04(2027-01-01):中断恢复——重启只会得到完整旧版或完整新版;重复恢复无新事件 ----
    if (CI_DATA_DIR) {
      const mkServer = async () => {
        const port = await getFreePort();
        const proc = spawn(process.execPath, [path.join(ROOT, 'server.mjs')], {
          env: { ...process.env, PORT: String(port), STUDIO_DATA: CI_DATA_DIR() },
          stdio: 'ignore',
        });
        await waitForHealth(`http://127.0.0.1:${port}`);
        return { port, proc };
      };
      const reqTo = (port, urlPath) => fetch(`http://127.0.0.1:${port}${urlPath}`).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));
      const waitDead = (proc) => new Promise((r) => { proc.once('exit', r); proc.kill(); setTimeout(r, 1500); });
      const projDir = path.join(CI_DATA_DIR(), 'projects', pid);
      const readLocal = (name) => { try { return JSON.parse(fs.readFileSync(path.join(projDir, name), 'utf8')); } catch { return null; } };
      const writeLocal = (name, obj) => fs.writeFileSync(path.join(projDir, name), JSON.stringify(obj));
      const countEvents = () => { try { return fs.readFileSync(path.join(projDir, 'events.jsonl'), 'utf8').split('\n').filter(Boolean).length; } catch { return 0; } };
      const itemsOf = (state) => state.rooms.flatMap((r) => r.items || []);

      // 场景 a:磁盘旧版 + pending 新版(模拟在写 state 前中断)→ 重启得完整旧版,幽灵事件不出现
      const diskStateA = readLocal('state.json');
      assert.ok(diskStateA, '前置:磁盘 state.json 存在');
      const evBeforeA = countEvents();
      const fakeNew = structuredClone(diskStateA);
      fakeNew.meta.rev += 1;
      const ghostId = itemsOf(diskStateA)[0].id;
      itemsOf(fakeNew).find((i) => i.id === ghostId).title = '中断半新标题';
      writeLocal('commit.pending.json', {
        rev: fakeNew.meta.rev, at: new Date().toISOString(),
        state: fakeNew, project: { ...(readLocal('project.json') || {}), updatedAt: new Date().toISOString() },
        events: [{ seq: 9999, at: new Date().toISOString(), roomId: null, roomName: null, actor: { kind: 'human', name: 'crash' }, action: 'ghost', text: '中断幽灵事件', ref: null }],
      });
      let srv = await mkServer();
      const stA = await reqTo(srv.port, `/api/projects/${pid}/state`);
      await waitDead(srv.proc);
      assert.equal(stA.status, 200);
      const keptA = itemsOf(stA.data.state).find((i) => i.id === ghostId);
      assert.ok(keptA, '场景 a:旧版卡片仍在');
      assert.notEqual(keptA.title, '中断半新标题', '场景 a:旧版完整保留,半新标题不得出现');
      assert.equal(countEvents(), evBeforeA, '场景 a:丢弃 pending 不产生新事件');
      assert.equal(fs.existsSync(path.join(projDir, 'commit.pending.json')), false, '场景 a:pending 已清');

      // 场景 b:state 已落新版 + pending 残留(project 旧 + 事件未落)→ 重启补齐;重复恢复无新事件
      const diskStateB = readLocal('state.json');
      const evBeforeB = countEvents();
      const newSt = structuredClone(diskStateB);
      newSt.meta.rev += 1;
      const recoverId = itemsOf(diskStateB)[0].id;
      itemsOf(newSt).find((i) => i.id === recoverId).title = '恢复后完整新版';
      writeLocal('state.json', newSt); // 模拟 state 已写完、project/事件未写的中断现场
      writeLocal('commit.pending.json', {
        rev: newSt.meta.rev, at: newSt.meta.updatedAt, state: newSt,
        project: { ...(readLocal('project.json') || {}), updatedAt: newSt.meta.updatedAt },
        events: [{ seq: 8888, at: newSt.meta.updatedAt, roomId: null, roomName: null, actor: { kind: 'human', name: 'crash' }, action: 'item.update', text: '恢复后完整新版', ref: recoverId }],
      });
      srv = await mkServer();
      const stB = await reqTo(srv.port, `/api/projects/${pid}/state`);
      const pjB = await reqTo(srv.port, `/api/projects/${pid}`);
      await waitDead(srv.proc);
      assert.equal(itemsOf(stB.data.state).find((i) => i.id === recoverId).title, '恢复后完整新版', '场景 b:完整新版保留');
      assert.equal(pjB.data.project.updatedAt, newSt.meta.updatedAt, '场景 b:project 补齐为新版时间戳');
      const evAfterB = countEvents();
      assert.equal(evAfterB, evBeforeB + 1, '场景 b:事件重放恰好补一次');
      srv = await mkServer(); // 重复恢复:再来一遍加载
      await reqTo(srv.port, `/api/projects/${pid}/state`);
      await waitDead(srv.proc);
      assert.equal(countEvents(), evAfterB, '重复恢复无新事件');
      assert.equal(fs.existsSync(path.join(projDir, 'commit.pending.json')), false, '重复恢复后 pending 已清');
      console.log('   ✓ A2-04 中断恢复:完整旧版/新版二选一 + 重复恢复零新事件');
    }

    // ---- L1(2027-01-01):排版含卡旁批注占地——分组/网格/树/流程 × 0/1/3 条批注,卡片与贴纸交叠面积为零 ----
    {
      const estH = (t) => 46 + Math.ceil(String(t || '').length / 11) * 23;
      const noteH = (it) => { // 与 server estimateNoteH/前端 estNoteH 同源
        if (Number.isFinite(it.h)) return it.h;
        if (it.kind !== 'note') return 280;
        const w = Number(it.w) || 300;
        const perLine = Math.max(8, Math.floor((w - 30) / 13));
        const titleLines = it.title ? Math.ceil(String(it.title).length / Math.max(6, Math.floor((w - 30) / 14))) : 0;
        const textLines = it.text ? String(it.text).split('\n').reduce((s, ln) => s + Math.max(1, Math.ceil(ln.length / perLine)), 0) : 0;
        return Math.round(46 + titleLines * 21 + textLines * 21 + 26);
      };
      const mkL1Note = async (lpid, roomId, title) => {
        const r = await req('POST', `/api/projects/${lpid}/agent`, { action: 'item.add', args: { roomId, kind: 'note', title, text: '排版占地测试卡片' } });
        assert.equal(r.status, 200);
        return r.data.result.item.id;
      };
      const overlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      const stateOf = async (lpid) => (await req('GET', `/api/projects/${lpid}/state`)).data.state;
      const occBoxes = (state, roomId) => {
        const room = state.rooms.find((r) => r.id === roomId);
        const cardBoxes = [], markBoxes = [];
        for (const it of room.items) {
          if (it.deleted) continue;
          const ms = room.marks.filter((m) => m.anchor?.itemId === it.id);
          const stackH = ms.reduce((s, m) => s + estH(m.text) + 8, 0);
          cardBoxes.push({ id: it.id, owner: it.id, x: it.x, y: it.y, w: it.w || 240, h: noteH(it) });
          cardBoxes.push({ id: it.id + '#occ', owner: it.id, x: it.x, y: it.y, w: (it.w || 240) + (ms.length ? 246 : 0), h: Math.max(noteH(it), stackH) });
          let my = it.y;
          for (const m of ms) { markBoxes.push({ id: m.id, owner: it.id, x: it.x + (it.w || 240) + 18, y: my, w: 228, h: estH(m.text) }); my += estH(m.text) + 8; }
        }
        return { room, cardBoxes, markBoxes };
      };
      const assertNoOverlap = (state, roomId, label) => {
        const { cardBoxes, markBoxes } = occBoxes(state, roomId);
        const occs = cardBoxes.filter((b) => b.id.endsWith('#occ'));
        for (let i = 0; i < occs.length; i++) for (let j = i + 1; j < occs.length; j++) {
          const a = overlapArea(occs[i], occs[j]);
          assert.equal(a, 0, `${label}: 占位交叠 ${occs[i].id}×${occs[j].id} 面积 ${a}`);
        }
        for (const mb of markBoxes) for (const cb of cardBoxes) {
          if (cb.owner === mb.owner) continue; // 批注贴着自己的卡排,天然不冲突
          const a = overlapArea(mb, cb);
          assert.equal(a, 0, `${label}: 批注 ${mb.id} 与卡片 ${cb.id} 交叠面积 ${a}`);
        }
      };
      const mkProject = async (name, markCount) => {
        const fresh = await req('POST', '/api/projects', { name, template: 'studio', asAgent: true, author: 'L1' });
        assert.equal(fresh.status, 201);
        const lpid = fresh.data.project.id;
        const lcanvas = fresh.data.state.rooms.find((r) => r.kind === 'canvas');
        const ids = [await mkL1Note(lpid, lcanvas.id, '卡A'), await mkL1Note(lpid, lcanvas.id, '卡B'), await mkL1Note(lpid, lcanvas.id, '卡C')];
        for (const to of [ids[1], ids[2]]) {
          const e = await req('POST', `/api/projects/${lpid}/agent`, { action: 'edge.add', args: { roomId: lcanvas.id, from: ids[0], to } });
          assert.equal(e.status, 200);
        }
        for (let k = 0; k < markCount; k++) {
          const m = await req('POST', `/api/projects/${lpid}/agent`, { action: 'mark.create', args: { roomId: lcanvas.id, itemId: ids[0], text: `第 ${k + 1} 条正式批注,内容长度中等` } });
          assert.equal(m.status, 200);
        }
        return { lpid, lcanvas };
      };
      const P3 = await mkProject('__l1_marks3__', 3);
      const P1 = await mkProject('__l1_marks1__', 1);
      const P0 = await mkProject('__l1_marks0__', 0);
      try {
        for (const mode of ['sections', 'grid', 'tree', 'flow']) {
          const r = await req('POST', `/api/projects/${P3.lpid}/agent`, { action: 'canvas.arrange', args: { roomId: P3.lcanvas.id, mode } });
          assert.equal(r.status, 200, `${mode} 排版应成功`);
          assertNoOverlap(await stateOf(P3.lpid), P3.lcanvas.id, `${mode}×3批注`);
        }
        for (const mode of ['sections', 'grid']) {
          const r = await req('POST', `/api/projects/${P1.lpid}/agent`, { action: 'canvas.arrange', args: { roomId: P1.lcanvas.id, mode } });
          assert.equal(r.status, 200);
          assertNoOverlap(await stateOf(P1.lpid), P1.lcanvas.id, `${mode}×1批注`);
        }
        const r0 = await req('POST', `/api/projects/${P0.lpid}/agent`, { action: 'canvas.arrange', args: { roomId: P0.lcanvas.id, mode: 'tree' } });
        assert.equal(r0.status, 200);
        assertNoOverlap(await stateOf(P0.lpid), P0.lcanvas.id, 'tree×0批注');
        // 批注按实际高度堆叠:同卡批注之间不得重叠(回归 114 固定步进)
        const st3 = await stateOf(P3.lpid);
        const { markBoxes } = occBoxes(st3, P3.lcanvas.id);
        assert.ok(markBoxes.length >= 3, '3 条批注应渲染');
        for (let i = 0; i < markBoxes.length; i++) for (let j = i + 1; j < markBoxes.length; j++) {
          const a = overlapArea(markBoxes[i], markBoxes[j]);
          assert.equal(a, 0, `同卡批注堆叠不得重叠:${markBoxes[i].id}×${markBoxes[j].id} 面积 ${a}`);
        }
        console.log('   ✓ L1 四模式×0/1/3 批注交叠为零 + 批注按实际高度堆叠');
      } finally {
        for (const p of [P3, P1, P0]) await req('DELETE', `/api/projects/${p.lpid}`);
      }
    }

    // ---- L2(2027-01-01):整理保护——preview 零写盘、手工分区不丢、不重复建区、视角保留、版本冲突 409 ----
    {
      const fresh = await req('POST', '/api/projects', { name: '__l2_tmp__', template: 'studio', asAgent: true, author: 'L2' });
      assert.equal(fresh.status, 201);
      const lpid = fresh.data.project.id;
      const lcanvas = fresh.data.state.rooms.find((r) => r.kind === 'canvas');
      try {
        const ids = [];
        for (const t of ['便签一', '便签二']) {
          const r = await req('POST', `/api/projects/${lpid}/agent`, { action: 'item.add', args: { roomId: lcanvas.id, kind: 'note', title: t, text: '内容' } });
          ids.push(r.data.result.item.id);
        }
        const zone = await req('POST', `/api/projects/${lpid}/agent`, { action: 'zone.add', args: { roomId: lcanvas.id, name: '手工分区', itemIds: ids } });
        assert.equal(zone.status, 200);
        await req('POST', `/api/projects/${lpid}/agent`, { action: 'ui.set', args: { cam: { x: 123, y: 321, z: 0.71 } } });
        const st0 = await req('GET', `/api/projects/${lpid}/state`);
        const revBefore = st0.data.state.meta.rev;
        // preview:零写盘、给出移动计划
        const pv = await req('POST', `/api/projects/${lpid}/agent`, { action: 'canvas.arrange', args: { roomId: lcanvas.id, preview: true } });
        assert.equal(pv.status, 200);
        assert.equal(pv.data.result.preview, true);
        assert.ok(Array.isArray(pv.data.result.moves) && pv.data.result.moves.length >= 2, 'preview 给出移动计划');
        const stMid = await req('GET', `/api/projects/${lpid}/state`);
        assert.equal(stMid.data.state.meta.rev, revBefore, 'preview 不得 bump rev');
        if (CI_DATA_DIR) {
          const raw = JSON.parse(fs.readFileSync(path.join(CI_DATA_DIR(), 'projects', lpid, 'state.json'), 'utf8'));
          assert.equal(raw.meta.rev, revBefore, 'preview 零写盘(磁盘直读)');
        }
        // 应用(带 expectedRev 版本核对)
        const apply = await req('POST', `/api/projects/${lpid}/agent`, { action: 'canvas.arrange', args: { roomId: lcanvas.id, expectedRev: revBefore } });
        assert.equal(apply.status, 200);
        const namesOf = (st) => st.rooms.find((r) => r.id === lcanvas.id).zones.map((z) => z.name);
        const st1 = await req('GET', `/api/projects/${lpid}/state`);
        assert.ok(namesOf(st1.data.state).includes('手工分区'), '整理后手工分区不得被替代');
        assert.ok(namesOf(st1.data.state).includes('说明与便签'), '自动分区已生成');
        assert.equal(namesOf(st1.data.state).filter((n) => n === '说明与便签').length, 1, '自动分区不重复');
        // 连续第二次整理
        await req('POST', `/api/projects/${lpid}/agent`, { action: 'canvas.arrange', args: { roomId: lcanvas.id } });
        const st2 = await req('GET', `/api/projects/${lpid}/state`);
        const names2 = namesOf(st2.data.state);
        assert.ok(names2.includes('手工分区'), '第二次整理仍保留手工分区');
        assert.equal(names2.filter((n) => n === '说明与便签').length, 1, '第二次整理不重复建区');
        assert.equal(names2.length, namesOf(st1.data.state).length, '分区总数稳定');
        // autoFit=false 保留用户视角
        await req('POST', `/api/projects/${lpid}/agent`, { action: 'ui.set', args: { cam: { x: 123, y: 321, z: 0.71 } } });
        await req('POST', `/api/projects/${lpid}/agent`, { action: 'canvas.arrange', args: { roomId: lcanvas.id, autoFit: false } });
        const ui3 = (await req('GET', `/api/projects/${lpid}/state`)).data.state.ui;
        assert.deepEqual(ui3.cam, { x: 123, y: 321, z: 0.71 }, 'autoFit=false 必须保留用户视角');
        // 版本冲突:过期 expectedRev → 409
        const conflict = await req('POST', `/api/projects/${lpid}/agent`, { action: 'canvas.arrange', args: { roomId: lcanvas.id, expectedRev: 1 } });
        assert.equal(conflict.status, 409, '过期 expectedRev 应 409 要求重新预览');
        console.log('   ✓ L2 preview 零写盘 + 手工分区保留 + 不重复建区 + 视角保护 + 冲突 409');
      } finally {
        await req('DELETE', `/api/projects/${lpid}`);
      }
    }

    await req('POST', `/api/projects/${pid}/action`, { action: 'item.review', args: { id: pvId, verdict: 'kept' } });
    await req('POST', `/api/projects/${pid}/action`, { action: 'mark.create', args: { roomId: workCanvas.id, itemId: pvId, text: '按钮改成圆角' } });
    const fb = await req('GET', `/api/projects/${pid}/feedback`);
    assert.equal(fb.status, 200);
    assert.equal(fb.data.kept.length, 1);
    assert.equal(fb.data.openMarks.length, 1);
    assert.ok(fb.data.actionableSummary.includes('按钮改成圆角'));

    const br = await req('GET', `/api/projects/${pid}/brief`);
    assert.equal(br.status, 200);
    assert.ok(br.text.includes('工作区产出') && br.text.includes('学习区与架构说明') && br.text.includes('按钮改成圆角'));

    const stAfter = await req('GET', `/api/projects/${pid}/state`);
    assert.equal(stAfter.status, 200);
    const autoAgent = (stAfter.data.state.roster || []).find((a) => /agent/i.test(a.name));
    assert.ok(autoAgent && autoAgent.glyph && autoAgent.doing, '真实 Agent 执行写动作后应自动登记到 roster');

    // 前端防缓存、资源指纹与自动热重载闭环检查
    const lv = await req('GET', '/api/live');
    assert.equal(lv.status, 200);
    assert.ok(typeof lv.data.uiHash === 'string' && lv.data.uiHash.length >= 8, 'live 接口应暴露前端 uiHash 指纹');
    const idxRes = await req('GET', '/');
    assert.equal(idxRes.status, 200);
    assert.ok((idxRes.headers.get('cache-control') || '').includes('no-store'), '首页必须返回 no-store 防缓存头');
    assert.ok(idxRes.text.includes(`/app.js?v=${lv.data.uiHash}`), '首页应注入 app.js 版本指纹');
    assert.ok(idxRes.text.includes(`/styles.css?v=${lv.data.uiHash}`), '首页应注入 styles.css 版本指纹');
    assert.ok(!idxRes.text.includes('demo-toggle'), '线上首页不应存在 demo-toggle');

    // 运行仪表 /api/metrics 验证
    const met = await req('GET', '/api/metrics');
    assert.equal(met.status, 200);
    assert.equal(met.data.ok, true);
    assert.ok(met.data.requests.total >= 5, 'metrics 应统计 HTTP 请求总数');
    assert.ok(met.data.actions.agent >= 1 && met.data.actions.human >= 1, 'metrics 应区分 human 与 agent 动作');
    assert.equal(typeof met.data.requests.p50Ms, 'number');
  } finally {
    await req('DELETE', `/api/projects/${pid}`);
  }
  console.log('   ✓ 协议、Agent 全权限/423、CSP 沙箱、feedback/brief、metrics 全部通过');
}

async function testMcp() {
  console.log('2) MCP stdio 工具链检查...');
  const proc = spawn(process.execPath, [path.join(ROOT, 'mcp.mjs')], {
    env: { ...process.env, STUDIO_URL: BASE },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const lines = [];
  let buf = '';
  proc.stdout.on('data', (c) => {
    buf += c.toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const ln = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
      if (ln) lines.push(JSON.parse(ln));
    }
  });
  const send = (obj) => proc.stdin.write(JSON.stringify(obj) + '\n');
  const waitId = async (id) => {
    const t0 = Date.now();
    while (Date.now() - t0 < 5000) {
      const hit = lines.find((x) => x.id === id);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 30));
    }
    throw new Error('MCP timeout for id ' + id);
  };

  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  const init = await waitId(1);
  assert.equal(init.result.serverInfo.name, 'agent-studio');

  send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  const list = await waitId(2);
  const names = list.result.tools.map((t) => t.name);
  for (const need of ['studio_feedback', 'studio_brief', 'studio_open', 'studio_invoke', 'studio_ui', 'studio_board','studio_team']) {
    assert.ok(names.includes(need), `缺少 MCP 工具 ${need}`);
  }

  // 创建一个临时测试项目确保 --ci 空库下也能真实测试 brief/feedback
  const tmp = await req('POST', '/api/projects', { name: '__mcp_tmp__', template: 'studio', asAgent: true });
  try {
    send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'studio_brief', arguments: { project: tmp.data.project.id } } });
    const br = await waitId(3);
    assert.ok(!br.result.isError && br.result.content[0].text.includes('__mcp_tmp__'));

    send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'studio_feedback', arguments: { project: tmp.data.project.id } } });
    const fb = await waitId(4);
    assert.ok(!fb.result.isError && fb.result.content[0].text.includes('actionableSummary'));
  } finally {
    await req('DELETE', `/api/projects/${tmp.data.project.id}`);
  }

  proc.stdin.end();
  console.log(`   ✓ MCP (${names.length} 工具) 实测通过`);
}

async function testBrowser() {
  console.log('3) 双视口真浏览器与交互验收...');
  const { chromium } = resolvePlaywright();
  const executablePath = resolveBrowserPath();
  if (!executablePath) throw new Error('找不到本地 Edge/Chrome，请设置 BROWSER_PATH');
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const browser = await chromium.launch({ executablePath, headless: true });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-project]');
  if (await page.locator('body.panel-closed').count()) await page.click('#btn-open-panel');
  await page.locator('[data-project]').filter({ hasText: 'agent工作室 · 自举迭代' }).click();
  await page.waitForFunction(() => document.getElementById('brand-name')?.textContent?.includes('agent工作室 · 自举迭代'));
  await page.locator('#room-list-work .lp-item').filter({ hasText: '主画布' }).click();
  await page.waitForSelector('.card.preview[data-id]');
  const canvasProject = await page.evaluate(() => new URLSearchParams(location.hash.slice(1)).get('p'));
  assert.ok(canvasProject, '画布项目应有可重开的地址');
  // 画布工具随项目 ui 状态持久化（别的会话可能留在抓手/连线等工具，非「选择」工具下点卡片不会弹批注、也不会拖卡）；
  // 验收前先显式归位到默认「选择 (V)」，不要依赖上一场会话留下的工具态。
  await page.locator('#toolbar .tb[data-tool="select"]').click();
  await page.waitForTimeout(120);
  await page.waitForTimeout(330);

  // 直接滚轮缩放（不按 Ctrl）
  const zBefore = await page.locator('#zoom-label').textContent();
  await page.mouse.move(720, 420);
  await page.mouse.wheel(0, -180);
  await page.waitForTimeout(150);
  const zAfter = await page.locator('#zoom-label').textContent();
  assert.notEqual(zBefore, zAfter, `直接滚轮应改变缩放 (${zBefore} -> ${zAfter})`);

  // 左键拖空白平移画布
  const tBefore = await page.locator('#world').evaluate((el) => el.style.transform);
  await page.mouse.move(500, 120);
  await page.mouse.down();
  await page.mouse.move(620, 170, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const tAfter = await page.locator('#world').evaluate((el) => el.style.transform);
  assert.notEqual(tBefore, tAfter, '左键拖空白应平移画布');

  // 正式项目无演示开关、无假「工」占位，仅显示真实协作者（如 AG）
  assert.equal(await page.locator('#demo-toggle').count(), 0, '正式顶栏不应出现演示开关');
  const glyphs = await page.locator('#agent-strip .avatar').allTextContents();
  assert.ok(glyphs.includes('AG') && !glyphs.includes('工'), `顶栏协作者应含 AG 且不含假占位工: ${glyphs.join(',')}`);
  await page.locator('#agent-strip .avatar').first().click();
  await page.waitForSelector('#agent-pop:not(.hidden)');
  await page.locator('[data-agent-close]').click();

  // 适应全板并验证红心批注 + 无内部聊天框
  await page.click('#zoom-fit');
  await page.waitForTimeout(350);
  assert.ok((await page.locator('.heart-pill').count()) >= 1, '主画布应显示未处理红心 ♥ 提示');
  await page.screenshot({ path: path.join(SHOT_DIR, 'hero-canvas.png') });

  await page.locator('.card.mark').first().click({ force: true });
  await page.waitForSelector('#popover:not(.hidden)');
  assert.equal(await page.locator('#pop-reply').count(), 0, '批注弹窗不应包含内部聊天输入框');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);

  // preview 卡交互（现行设计「直接操作原型」，见 styles.css 的 #stage[data-tool] 规则）：
  //   · 默认「选择 (V)」工具：遮罩 .pv-shield 隐藏，iframe 直接接收指针事件，原型可直接操作；
  //   · 切到「抓手 (H)」等非选择工具：显示遮罩，iframe 不接收指针事件，拖动预览卡不会误触原型。
  // 旧断言「点击 .pv-shield 进入 .interactive 交互态」已过期：app.js 只在 tool==='select' 时处理卡片按下，
  // 而 select 工具下遮罩按设计隐藏，.interactive 不再由用户路径触发。改为断言这两种工具下的真实表现。
  const pvShield = page.locator('.card.preview .pv-shield').first();
  const pvIframe = page.locator('.card.preview iframe').first();
  assert.equal(await pvShield.isVisible(), false, '选择工具下 preview 遮罩应隐藏（原型直接可操作）');
  assert.equal(await pvIframe.evaluate((el) => getComputedStyle(el).pointerEvents), 'auto', '选择工具下原型 iframe 应直接接收指针事件');

  await page.locator('#toolbar .tb[data-tool="hand"]').click();
  await page.waitForTimeout(120);
  assert.equal(await pvShield.isVisible(), true, '抓手工具下应显示 preview 拖动遮罩');
  assert.equal(await pvIframe.evaluate((el) => getComputedStyle(el).pointerEvents), 'none', '抓手工具下原型 iframe 不应接收指针事件');

  await page.locator('#toolbar .tb[data-tool="select"]').click();
  await page.waitForTimeout(120);
  assert.equal(await pvShield.isVisible(), false, '切回选择工具后遮罩应再次隐藏');

  // 切到工作区「流程台」，确认无 % 且有勾选钮
  await page.locator('#room-list-work .lp-item').filter({ hasText: '流程台' }).click();
  await page.waitForSelector('.stage-chk');
  const flowText = await page.locator('#view-flow').textContent();
  assert.ok(!flowText.includes('%'), '勾选流程台不应出现 % 百分比');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOT_DIR, 'flow-checklist.png') });

  // 切到学习区「讲义与说明」，验证修复后的公式不含 <sub>s</sub> 且截图
  await page.locator('#room-list-learn .lp-item').filter({ hasText: '讲义与说明' }).click();
  await page.waitForSelector('.md-math-block');
  await page.waitForSelector('.md-code-wrap');
  const mathHtml = await page.locator('.md-math-block').first().innerHTML();
  assert.ok(!mathHtml.includes('\\<sub>') && !mathHtml.includes('full<sub>s</sub>'), `公式存在下划线误解析: ${mathHtml}`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOT_DIR, 'learn-desk-math.png') });

  // 切到学习区「架构与导图」，适应全板并截第 4 张横图 learn-mindmap.png
  await page.locator('#room-list-learn .lp-item').filter({ hasText: '架构与导图' }).click();
  await page.waitForSelector('.card.svg[data-id]');
  await page.waitForTimeout(200);
  await page.click('#zoom-fit');
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOT_DIR, 'learn-mindmap.png') });

  // 切回主画布并适应全板
  await page.locator('#room-list-work .lp-item').filter({ hasText: '主画布' }).click();
  await page.waitForSelector('.card.preview[data-id]');
  await page.click('#zoom-fit');

  // 打开交互式教学项目（study 模板），检查独立 /view/ 页及空 Agent 在场状态
  await page.locator('[data-project]').filter({ hasText: '交互式教学与思维导图' }).click();
  await page.waitForFunction(() => document.getElementById('brand-name')?.textContent?.includes('交互式教学与思维导图'));
  await page.waitForSelector('.card.svg[data-id]');
  await page.waitForSelector('#agent-strip .agent-empty');
  await page.locator('#agent-strip .agent-empty').click();
  await page.waitForSelector('#agent-pop:not(.hidden)');
  await page.locator('[data-agent-close]').click();
  const svgId = await page.locator('.card.svg[data-id]').first().getAttribute('data-id');
  const pidStudy = await page.evaluate(() => (location.hash.match(/p=([^&]+)/) || [])[1]);
  const vp2 = await ctx.newPage();
  await vp2.goto(`${BASE}/view/${pidStudy}/${svgId}`, { waitUntil: 'domcontentloaded' });
  await vp2.waitForSelector('#pic');
  assert.ok(await vp2.locator('#pic').isVisible(), '独立全屏视图应加载 SVG 图像');
  await vp2.close();

  // 420x820 窄侧边栏视口验收
  const narrowCtx = await browser.newContext({ viewport: { width: 420, height: 820 } });
  const np = await narrowCtx.newPage();
  np.on('pageerror', (e) => errors.push('narrow pageerror: ' + e.message));
  await np.goto(`${BASE}/#p=${encodeURIComponent(canvasProject)}`, { waitUntil: 'domcontentloaded' });
  await np.waitForSelector('.card.preview[data-id]');
  await np.waitForTimeout(350);
  const hasClosed = await np.evaluate(() => document.body.classList.contains('panel-closed'));
  assert.equal(hasClosed, true, '420px 窄屏应默认收起左侧导航栏');
  const noOverflow = await np.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.equal(noOverflow, true, '420px 窄屏不能出现横向溢出');
  const mmHidden = await np.locator('#minimap-wrap').evaluate((el) => getComputedStyle(el).display === 'none');
  assert.equal(mmHidden, true, '420px 窄屏应隐藏小地图');
  await np.screenshot({ path: path.join(SHOT_DIR, 'narrow-sidebar.png') });

  await browser.close();
  assert.equal(errors.length, 0, '浏览器存在报错: ' + errors.join('; '));
  console.log('   ✓ 1440x900 四横图场景 + 420x820 窄侧栏零溢出全通过');
}

async function main() {
  testRenderMdUnit();
  let child = null;
  let tmpDataDir = null;
  if (IS_CI) CI_DATA_DIR = () => tmpDataDir;
  try {
    if (IS_CI) {
      const port = await getFreePort();
      tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-studio-ci-'));
      BASE = `http://127.0.0.1:${port}`;
      child = spawn(process.execPath, [path.join(ROOT, 'server.mjs')], {
        env: { ...process.env, PORT: String(port), STUDIO_DATA: tmpDataDir },
        stdio: 'ignore',
      });
      await waitForHealth(BASE);
      console.log(`[CI] 已在临时端口 ${port} 拉起隔离服务 (${tmpDataDir})`);
    }
    await testProtocolAndSecurity();
    await testMcp();
    if (!IS_CI) await testBrowser();
    else console.log('3) [CI 模式] 跳过真浏览器 UI 截图验收（本机完整模式可执行 npm run verify）');
    console.log('ALL VERIFICATIONS PASSED.');
  } finally {
    if (child && !child.killed) {
      child.kill();
      await new Promise((r) => setTimeout(r, 200));
    }
    if (tmpDataDir && fs.existsSync(tmpDataDir)) {
      fs.rmSync(tmpDataDir, { recursive: true, force: true });
    }
  }
}

if(process.argv.includes('--review-edge')) await import('./review-edge-test.mjs');
else await main();
