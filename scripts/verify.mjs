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
    const append423 = await req('POST', `/api/projects/${pid}/agent`, {
      action: 'doc.append', args: { roomId: workDesk.id, docId, text: '禁止写入' },
    });
    assert.equal(append423.status, 423);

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
