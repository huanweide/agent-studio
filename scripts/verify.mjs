// 自动化端到端验收脚本：协议/安全 + MCP stdio + 双视口 Playwright 真浏览器检查
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/Administrator/node_modules/playwright-core/index.js');

const BASE = process.env.STUDIO_URL || 'http://127.0.0.1:8780';
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SHOT_DIR = path.resolve('docs/screenshots');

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

async function testProtocolAndSecurity() {
  console.log('1) 协议、权限与沙箱安全检查...');
  const h = await req('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.equal(h.data.ok, true);

  // 创建临时测试项目（studio 模板含 work + learn，且默认 demo === false）
  const created = await req('POST', '/api/projects', {
    name: '__verify_tmp__', template: 'studio', description: '自动化回归临时项目', asAgent: true, author: 'Verifier',
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.project.demo, false, '新建项目应默认关闭 demo 状态机');
  const pid = created.data.project.id;
  const workCanvas = created.data.state.rooms.find((r) => r.kind === 'canvas' && (r.section || 'work') === 'work');
  const workDesk = created.data.state.rooms.find((r) => r.kind === 'desk' && (r.section || 'work') === 'work');
  const workFlow = created.data.state.rooms.find((r) => r.kind === 'flow');
  const learnCanvas = created.data.state.rooms.find((r) => r.kind === 'canvas' && r.section === 'learn');
  assert.ok(workCanvas && workDesk && workFlow && learnCanvas, 'studio 模板应同时包含工作区与学习区');

  try {
    // 兼容无 section 的旧房间自动归类
    const rCreate = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'room.create', args: { kind: 'canvas', name: '第二学习画布', section: 'learn' },
    });
    assert.equal(rCreate.status, 200);
    assert.equal(rCreate.data.result.room.section, 'learn');

    // preview HTML 模式 + 更新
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

    // preview URL 模式
    const pv2 = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'item.add',
      args: { roomId: workCanvas.id, kind: 'preview', title: '本地URL原型', url: 'http://127.0.0.1:8780/api/health' },
    });
    assert.equal(pv2.status, 200);
    assert.equal(pv2.data.result.item.previewMode, 'url');

    // svg 模式 + 独立全屏页 /view/
    const svgRes = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'item.add',
      args: { roomId: learnCanvas.id, kind: 'svg', title: '测试导图', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#eee"/></svg>' },
    });
    assert.equal(svgRes.status, 200);
    const viewPage = await req('GET', `/view/${pid}/${pvId}`);
    assert.equal(viewPage.status, 200);
    assert.ok(viewPage.text.includes('sandbox="allow-scripts"'));

    // normText 兼容字面 \\n，flow.check 允许 Agent 直接打勾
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

    // 403 仅人动作拦截 & 423 文档锁定拦截
    const doc = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'doc.create', args: { roomId: workDesk.id, title: '锁测试', text: '第一段' },
    });
    const docId = doc.data.result.doc.id;
    const lock403 = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'doc.setStatus', args: { roomId: workDesk.id, docId, status: 'locked' },
    });
    assert.equal(lock403.status, 403);
    const lockHuman = await req('POST', `/api/projects/${pid}/action`, {
      action: 'doc.setStatus', args: { roomId: workDesk.id, docId, status: 'locked' },
    });
    assert.equal(lockHuman.status, 200);
    const append423 = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'doc.append', args: { roomId: workDesk.id, docId, text: '禁止写入' },
    });
    assert.equal(append423.status, 423);

    // 评审 + 批注 → feedback & brief 验证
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
  } finally {
    await req('DELETE', `/api/projects/${pid}`);
  }
  console.log('   ✓ 协议、403/423、CSP 沙箱、feedback/brief 全部通过');
}

async function testMcp() {
  console.log('2) MCP stdio 工具链检查...');
  const proc = spawn('node', ['mcp.mjs'], { stdio: ['pipe', 'pipe', 'pipe'] });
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
  assert.ok(init.result.serverInfo.name === 'agent-studio');

  send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  const list = await waitId(2);
  const names = list.result.tools.map((t) => t.name);
  for (const need of ['studio_feedback', 'studio_brief', 'studio_open', 'studio_invoke', 'studio_ui']) {
    assert.ok(names.includes(need), `缺少 MCP 工具 ${need}`);
  }

  send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'studio_brief', arguments: { project: '尊途 · AI小说工作台' } } });
  const br = await waitId(3);
  assert.ok(!br.result.isError && br.result.content[0].text.includes('尊途 · AI小说工作台'));

  send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'studio_feedback', arguments: { project: '尊途 · AI小说工作台' } } });
  const fb = await waitId(4);
  assert.ok(!fb.result.isError && fb.result.content[0].text.includes('actionableSummary'));

  proc.stdin.end();
  console.log(`   ✓ MCP (${names.length} 工具) 实测通过`);
}

async function testBrowser() {
  console.log('3) 双视口真浏览器与交互验收...');
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const browser = await chromium.launch({ executablePath: EDGE_PATH, headless: true });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  // 打开真实自举项目 agent-0l28（含拓扑连线、分区、风格原型、红心批注、勾选流程台、学习区）
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-project]');
  await page.locator('[data-project]').filter({ hasText: 'agent工作室 · 自举迭代' }).click();
  await page.waitForFunction(() => document.getElementById('brand-name')?.textContent?.includes('agent工作室 · 自举迭代'));
  await page.locator('#room-list-work .lp-item').filter({ hasText: '主画布' }).click();
  await page.waitForSelector('.card.preview[data-id]');
  await page.waitForTimeout(450);

  // 验证自由模式常开：直接滚轮缩放（不按 Ctrl）
  const zBefore = await page.locator('#zoom-label').textContent();
  await page.mouse.move(720, 420);
  await page.mouse.wheel(0, -180);
  await page.waitForTimeout(150);
  const zAfter = await page.locator('#zoom-label').textContent();
  assert.notEqual(zBefore, zAfter, `直接滚轮应改变缩放 (${zBefore} -> ${zAfter})`);

  // 验证自由模式常开：左键拖空白平移画布
  const tBefore = await page.locator('#world').evaluate((el) => el.style.transform);
  await page.mouse.move(500, 120);
  await page.mouse.down();
  await page.mouse.move(620, 170, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const tAfter = await page.locator('#world').evaluate((el) => el.style.transform);
  assert.notEqual(tBefore, tAfter, '左键拖空白应平移画布');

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

  // 验证点击 preview 卡进入交互，按 Esc 退出
  await page.locator('.card.preview .pv-shield').first().click({ force: true });
  await page.waitForTimeout(120);
  assert.equal(await page.locator('.card.preview.interactive').count(), 1, '点击 preview 遮罩应进入交互态');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
  assert.equal(await page.locator('.card.preview.interactive').count(), 0, '按 Esc 应退出交互态');

  // 切到工作区「流程台」，确认无 % 且有勾选钮，并截图 flow-checklist.png
  await page.locator('#room-list-work .lp-item').filter({ hasText: '流程台' }).click();
  await page.waitForSelector('.stage-chk');
  const flowText = await page.locator('#view-flow').textContent();
  assert.ok(!flowText.includes('%'), '勾选流程台不应出现 % 百分比');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOT_DIR, 'flow-checklist.png') });

  // 切到学习区「讲义与说明」，检查表格、代码块与修复后的公式（不含 \<sub>）并截图 learn-desk-math.png
  await page.locator('#room-list-learn .lp-item').filter({ hasText: '讲义与说明' }).click();
  await page.waitForSelector('.md-math-block');
  await page.waitForSelector('.md-code-wrap');
  const mathHtml = await page.locator('.md-math-block').first().innerHTML();
  assert.ok(!mathHtml.includes('\\<sub>'), `公式不应出现 \\<sub> 误解析: ${mathHtml}`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOT_DIR, 'learn-desk-math.png') });

  // 切回主画布并适应全板，保持干净停留状态
  await page.locator('#room-list-work .lp-item').filter({ hasText: '主画布' }).click();
  await page.waitForSelector('.card.preview[data-id]');
  await page.click('#zoom-fit');

  // 打开交互式教学项目（study 模板），检查独立 /view/ 页
  await page.locator('[data-project]').filter({ hasText: '交互式教学与思维导图' }).click();
  await page.waitForSelector('.card.svg[data-id]');
  const svgId = await page.locator('.card.svg[data-id]').first().getAttribute('data-id');
  const pidStudy = await page.evaluate(() => (location.hash.match(/p=([^&]+)/) || [])[1]);
  const vp2 = await ctx.newPage();
  await vp2.goto(`${BASE}/view/${pidStudy}/${svgId}`, { waitUntil: 'domcontentloaded' });
  await vp2.waitForSelector('#pic');
  assert.ok(await vp2.locator('#pic').isVisible(), '独立全屏视图应加载 SVG 图像');
  await vp2.close();

  // 420x820 窄侧边栏视口验收（切到 agent-0l28 截窄屏图）
  const narrowCtx = await browser.newContext({ viewport: { width: 420, height: 820 } });
  const np = await narrowCtx.newPage();
  np.on('pageerror', (e) => errors.push('narrow pageerror: ' + e.message));
  await np.goto(`${BASE}/#p=agent-0l28`, { waitUntil: 'domcontentloaded' });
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
  console.log('   ✓ 1440x900 自由缩放/平移/交互锁/学习讲义 + 420x820 窄侧栏零溢出全通过');
}

await testProtocolAndSecurity();
await testMcp();
await testBrowser();
console.log('ALL VERIFICATIONS PASSED.');
