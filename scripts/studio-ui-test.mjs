// agent工作室 · v1.4.0/v1.4.1 前端验收（隔离数据目录 + 真浏览器）
// 覆盖：工位卡（名字/正在做啥/进度/产出数）、顶栏在场条、作者归属（卡片/可选标记）、
//       产出总览（作者分组/筛选/搜索/定位）、侧栏「空间」分段融合与项目脉搏、
//       成果免确认（无待确认）+ 仅「请主人决断」才亮红点/提示音。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function resolvePlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_PATH,
    'playwright-core',
    path.join(os.homedir(), 'node_modules', 'playwright-core', 'index.js'),
  ].filter(Boolean);
  for (const c of candidates) { try { return require(c); } catch { /* next */ } }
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-ui-v140-'));
process.env.STUDIO_DATA = tmp;
process.env.STUDIO_TEST_ONLY = '1';
delete process.env.STUDIO_CODEX_ROOT;
delete process.env.STUDIO_SIDEBAR;

const { server } = await import('../server.mjs');
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

async function json(method, urlPath, body) {
  const r = await fetch(base + urlPath, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${urlPath} → ${r.status}: ${JSON.stringify(j)}`);
  return j;
}
const agentAct = (pid, action, args, author) => json('POST', `/api/projects/${pid}/agent`, { action, args, author });

const pw = resolvePlaywright();
const exe = resolveBrowserPath();
if (!exe) throw new Error('找不到本地 Edge/Chrome，请设置 BROWSER_PATH');
const SHOT_DIR = process.env.STUDIO_UI_SHOT_DIR || '';
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

const browser = await pw.chromium.launch({ executablePath: exe, headless: true });
// 使用独立页面，避免前一项的面板状态和快捷键焦点影响下一项。
async function testContinuity(){
  const fixture=await json('POST','/api/projects',{name:'操作往返',template:'studio'});
  const id=fixture.project.id;
  const url=base+'/#p='+id;
  const act=(action,args)=>agentAct(id,action,args,'演示工位');
  const state=async()=>(await json('GET','/api/projects/'+id+'/state')).state;
  const rooms=fixture.state.rooms;
  const canvas=rooms.find(r=>r.kind==='canvas'&&r.section==='work');
  const flow=rooms.find(r=>r.kind==='flow');
  const desk=rooms.find(r=>r.kind==='desk'&&r.section==='learn');
  const doc=desk.docs[0] || (await act('doc.create',{roomId:desk.id,title:'受力',text:'示范'})).result.doc;
  const p=await browser.newPage({viewport:{width:1024,height:768}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  try{
    const item=(await act('item.add',{roomId:canvas.id,kind:'note',text:'原稿',title:'原卡',x:120,y:180})).result.item;
    const mark=(await act('mark.create',{roomId:canvas.id,itemId:item.id,text:'核对单位'})).result.mark;
    await act('room.open',{roomId:canvas.id});
    await act('view.focus',{itemId:item.id});
    await p.goto(url,{waitUntil:'domcontentloaded'});
    const sticker=p.locator('[data-mark="'+mark.id+'"]').first();
    await sticker.click();
    await p.locator('[data-pop="review"]').click();
    await p.locator('#review-panel[open] [data-review-origin]').waitFor();
    const submitted=await state();
    const round=submitted.reviews.at(-1);
    assert.equal(round.sourceMarkId,mark.id);
    assert.equal(round.intent,'discuss');
    assert.equal(submitted.rooms.find(r=>r.id===canvas.id).marks.length,1);
    await p.locator('[data-review-origin]').first().click();
    await p.locator('#popover:not(.hidden) [data-pop="review"]').waitFor();
    await p.locator('[data-pop="review"]').click();
    await p.locator('#review-panel[open]').waitFor();
    assert.equal((await state()).reviews.length,1);
    await p.keyboard.press('Escape');
    const claim={id:round.id,session:'ui-case'};
    await act('review.claim',claim);
    await act('review.propose',{...claim,text:'补上单位'});
    await p.reload();
    await sticker.click();
    await p.locator('[data-pop="review"]').click();
    await p.getByRole('button',{name:'同意执行',exact:true}).click();
    await p.locator('#review-panel').getByText(/已授权/).first().waitFor();
    await act('review.claim',claim);
    await act('review.deliver',{...claim,text:'已改第一版'});
    await p.reload();
    await sticker.click();
    await p.locator('[data-pop="review"]').click();
    p.once('dialog',dialog=>dialog.accept('数值也要核对'));
    await p.getByRole('button',{name:'退回',exact:true}).click();
    await p.locator('#review-panel').getByText(/数值也要核对/).first().waitFor();
    assert.equal((await state()).reviews[0].history[0].delivery,'已改第一版');
    await p.keyboard.press('Escape');
    const unit=(await act('learn.open',{roomId:desk.id,docId:doc.id,original:'原话',reframe:'表达',principle:'关键原理',question:'如何核对单位？'})).result.unit;
    await p.reload({waitUntil:'domcontentloaded'});
    p.once('dialog',dialog=>dialog.accept());
    await p.locator('#learn-require').click();
    await p.locator('#learn-require').waitFor({state:'detached'});
    assert.equal((await state()).learningRequired,true);
    await act('room.open',{roomId:flow.id});
    await p.reload({waitUntil:'domcontentloaded'});
    const stage=p.locator('.stage-chk').first();
    const first=(await state()).rooms.find(r=>r.id===flow.id).flow.stages[0];
    await stage.click();
    await p.getByRole('button',{name:'去练习',exact:true}).click();
    await p.locator('#learn-answer textarea').fill('先换算到相同单位再比较');
    await p.locator('#learn-answer button').click();
    await p.locator('#learn-auto').waitFor();
    const attempt=(await state()).lessons.at(-1).attempts.at(-1);
    await act('learn.grade',{id:unit.id,attemptId:attempt.id,pass:true,evidence:'相同单位',feedback:'已核对'});
    await p.reload();
    await p.locator('.learn-box.passed').waitFor();
    await p.getByRole('button',{name:'回流程',exact:true}).click();
    await stage.waitFor();
    await p.waitForFunction(()=>document.querySelector('.stage-chk')===document.activeElement,null,{timeout:3000});
    assert.equal(await stage.evaluate(el=>el===document.activeElement),true,'焦点应回到原流程步骤');
    const returned=await state();
    assert.equal(returned.rooms.find(r=>r.id===flow.id).flow.stages[0].status,first.status);
    assert.ok(!returned.lessons.at(-1).usedAt,'返回不得自动勾选');
    await stage.click();
    await p.waitForFunction(()=>document.querySelector('.stage-chk.done'));
    assert.ok((await state()).lessons.at(-1).usedAt,'已开启持续学习，手动打勾应消耗本轮通过记录');
    await act('room.open',{roomId:canvas.id});
    await p.reload({waitUntil:'domcontentloaded'});
    await p.click('#ar-open');
    await p.click('#ar-open-helper');
    const command='给演示工位发任务：检查控件';
    await p.locator('#cp-input').fill(command);
    await p.locator('#cp-input').press('Enter');
    await p.getByRole('button',{name:'去练习',exact:true}).click();
    await p.getByRole('button',{name:'回助手',exact:true}).click();
    await p.locator('#cp-input').waitFor();
    assert.equal(await p.inputValue('#cp-input'),command);
    assert.equal((await state()).tasks?.length||0,0,'返回助手不得代为派单');
    await p.click('#cp-hide');
    await act('room.open',{roomId:flow.id});
    const other=await json('POST','/api/projects',{name:'切换对照',template:'canvas'});
    await p.reload({waitUntil:'domcontentloaded'});
    await stage.waitFor();
    await p.click('#btn-open-panel');
    await p.locator('[data-project="'+other.project.id+'"]').first().click();
    await p.waitForFunction(pid=>window.StudioCmdKHooks.getContext().pid===pid,other.project.id,{timeout:3000});
    assert.equal(await p.locator('#practice-nav').isVisible(),false);
    await p.locator('[data-project="'+id+'"]').first().click();
    await stage.waitFor();
    assert.equal(await p.evaluate(()=>window.StudioCmdKHooks.getContext().pid),id);
    // 在已打开的标签页送达一次新版指纹，必须发生真实导航并恢复原项目。
    const prior=await p.evaluate(()=>performance.timeOrigin);
    await p.route('**/api/live',async route=>{
      const response=await route.fetch();
      const signal=await response.json();
      await route.fulfill({response,json:{...signal,uiHash:'next-build'}});
    },{times:1});
    await p.waitForFunction(old=>performance.timeOrigin!==old,prior,{timeout:11500});
    await stage.waitFor();
    assert.equal(await p.evaluate(()=>window.StudioCmdKHooks.getContext().pid),id);
    assert.deepEqual(errors,[]);
    console.log('PASS 批注转评审、原卡定位、退回留证、练习返回不自动推进');
  }finally{await p.close()}
}
let failed = null;
try {
  await testContinuity();
  const created = await json('POST', '/api/projects', { name: '工位与产出测试', template: 'canvas' });
  const pid = created.project.id;
  const canvas = created.state.rooms.find((r) => r.kind === 'canvas');
  assert.ok(canvas, 'canvas 模板应带画布');
  const desk = (await agentAct(pid, 'room.create', { kind: 'desk', section: 'work', name: '文档台' }, '千漓')).result.room;
  await agentAct(pid, 'room.open', { roomId: canvas.id }, '青砖');

  // 工位：青砖、千漓（doing/进度在播种最后再设，避免后续动作的 touchRoster 覆盖）
  await agentAct(pid, 'agent.update', { add: true, name: '青砖', role: '城镇前端', glyph: '砖', color: '#1D9E75' }, '青砖');
  await agentAct(pid, 'agent.update', { add: true, name: '千漓', role: '听雨楼后端', glyph: '漓', color: '#5B4BD6' }, '千漓');

  // 产出：青砖 2 张便签；千漓 1 张便签 + 1 个交互原型 + 1 篇文档
  const a1 = (await agentAct(pid, 'item.add', { roomId: canvas.id, kind: 'note', title: '按钮回执 v3', text: '所有按钮点击都有可见回执', author: '青砖' }, '青砖')).result.item;
  assert.notEqual(a1.review, 'pending', '成果默认不应是待确认');
  const a2 = (await agentAct(pid, 'item.add', { roomId: canvas.id, kind: 'note', title: '待办：庭院入口', text: '庭院与地牢共用一套入口状态', author: '青砖' }, '青砖')).result.item;
  const b1 = (await agentAct(pid, 'item.add', { roomId: canvas.id, kind: 'note', title: '语义切景后端', text: '文本说到听雨楼就切背景与在场名单', author: '千漓' }, '千漓')).result.item;
  await agentAct(pid, 'item.add', { roomId: canvas.id, kind: 'preview', title: '听雨楼原型', html: '<!doctype html><body style="font-family:sans-serif"><b>听雨楼大厅</b></body>', author: '千漓' }, '千漓');
  const doc = (await agentAct(pid, 'doc.create', { roomId: desk.id, title: '听雨楼·后院手册', text: '后院是教习与调教的地方。', author: '千漓' }, '千漓')).result.doc;
  assert.equal(doc.author, '千漓', 'doc.create 应落 author');

  // 确认归属：千漓把青砖的按钮回执标记「保留」→ reviewBy=千漓
  const rv = (await agentAct(pid, 'item.review', { id: a1.id, verdict: 'kept' }, '千漓')).result.item;
  assert.equal(rv.reviewBy, '千漓', 'item.review 应记录确认人 reviewBy');
  // 青砖提交成果报告
  await agentAct(pid, 'agent.report', { name: '青砖', title: '城镇按钮回执已交', summary: '按钮可按性与延展性全部落地', points: ['按钮带可见回执', '新增院槽'], itemId: a1.id }, '青砖');
  // 请你确认：青砖 → 千漓（普通 Agent 标注，不触发红点/音效）
  await agentAct(pid, 'agent.ask', { from: '青砖', to: '千漓', text: '庭院入口按钮归谁加？', ref: a1.id }, '青砖');
  // 请主人决断：青砖 → 主人（to:'主人' → 红点+提示音）
  await agentAct(pid, 'agent.ask', { from: '青砖', to: '主人', text: '庭院入口要不要并入地牢菜单？' }, '青砖');
  await agentAct(pid, 'room.open', { roomId: canvas.id }, '青砖');
  // 架构图谱（v1.6.0）：青砖/千漓各 1 张功能卡，同牵一块代码块 → 共享点；千漓在卡片下留通讯
  const atF1 = (await agentAct(pid, 'atlas.node', { kind: 'feature', title: '按钮回执', summary: '按钮点下去必须有可见回执', status: 'doing' }, '青砖')).result.node;
  const atF2 = (await agentAct(pid, 'atlas.node', { kind: 'feature', title: '入口守卡', summary: '庭院入口共用一套场景状态', status: 'doing' }, '千漓')).result.node;
  const atC = (await agentAct(pid, 'atlas.node', { kind: 'code', title: '按钮回执组件', path: 'src/ui/receipt.ts', lines: '12-48', role: '按钮点击后的可见回执', code: 'export function receipt(el){ el.classList.add("ok"); }', points: ['回执 180ms 消失'] }, '青砖')).result.node;
  await agentAct(pid, 'atlas.link', { from: atF1.id, to: atC.id }, '青砖');
  const atL2 = await agentAct(pid, 'atlas.link', { from: atF2.id, to: atC.id }, '千漓');
  assert.equal(atL2.result.shared.length, 1, '两张功能卡同牵一块代码块应记共享点');
  const atM = (await agentAct(pid, 'atlas.node', { kind: 'mock', title: '回执条 · 前端构想', summary: '点按钮浮出绿色回执条', html: '<!doctype html><button id="b">点我</button><div id="r">回执</div><script>document.getElementById("b").onclick=()=>document.getElementById("r").textContent="已回执";</script>', points: ['点按钮 → 回执条'] }, '青砖')).result.node;
  await agentAct(pid, 'atlas.link', { from: atF1.id, to: atM.id }, '青砖');
  const atMsg = await agentAct(pid, 'agent.msg', { to: '青砖', ref: atC.id, text: '我只改 receipt() 函数，外壳样式归你' }, '千漓');
  assert.equal(atMsg.result.message.ref, atC.id);
  // 最后设在线状态（doing/进度/守卡）——必须放在所有动作之后，避免 touchRoster 覆盖 doing
  await agentAct(pid, 'agent.update', { name: '青砖', status: 'working', doing: '接 TownSandbox 的按钮回执', progress: 72, roomId: canvas.id, itemId: a1.id }, '青砖');
  await agentAct(pid, 'agent.update', { name: '千漓', status: 'working', doing: '写听雨楼场景与语义切景', progress: 40, roomId: canvas.id }, '千漓');

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(`${base}/#p=${pid}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#agent-strip .agent-chip');
  await page.waitForSelector('#outputs-panel', { state: 'attached' });
  await page.waitForTimeout(500);

  // 1) 顶栏在场条：头像仍只放 glyph（兼容），旁边 chip 显示名字 + 正在做啥
  assert.equal(await page.locator('#agent-strip .agent-chip').count(), 2, '应有 2 个在场 chip');
  const names = await page.locator('#agent-strip .agent-chip .ac-name').allTextContents();
  assert.deepEqual(names.sort(), ['千漓', '青砖'].sort(), '在场条应显示名字');
  const doingStrip = await page.locator('#agent-strip .agent-chip .ac-doing').allTextContents();
  assert.ok(doingStrip.some((t) => t.includes('按钮回执')), '在场条应显示正在做啥');
  assert.deepEqual((await page.locator('#agent-strip .avatar').allTextContents()).sort(), ['砖', '漓'].sort(), '.avatar 仍只放 glyph');

  // 2) 右侧工位卡：默认左右侧栏均收起，验证默认态后再点开验证工位与架构融合
  assert.ok(await page.evaluate(() => document.body.classList.contains('panel-closed') && document.body.classList.contains('rail-closed')), '默认打开左右侧栏均收起');
  await page.click('#btn-open-panel');
  await page.click('#ar-open');
  await page.waitForSelector('#agent-rail .ar-station');
  assert.equal(await page.locator('#agent-rail .ar-station').count(), 2, '右栏应有 2 张工位卡');
  const qzCard = page.locator('#agent-rail .ar-station').filter({ hasText: '青砖' });
  assert.ok((await qzCard.locator('.ar-doing-box').first().textContent()).includes('按钮回执'), '工位卡显示正在做');
  assert.ok((await qzCard.locator('.ar-st-prog, .ar-prog').textContent()).includes('72%'), '工位卡显示进度 72%');
  assert.ok((await qzCard.locator('.ar-tags').textContent()).includes('产出 2'), '青砖产出数应为 2');
  assert.ok((await qzCard.locator('.ar-acts').textContent()).includes('详情'), '工位卡显示精简主按钮');
  // 请你确认：普通 Agent 标注卡显示双方头像 + 名字
  const ask = page.locator('#agent-rail .ar-ask:not(.owner)').filter({ hasText: '青砖' }).first();
  assert.ok((await ask.textContent()).includes('青砖') && (await ask.textContent()).includes('千漓'), '请你确认卡显示双方名字');
  assert.equal(await ask.locator('.ar-who .by-av').count(), 2, '请你确认卡显示双方头像');
  // 待主人决断：红点 + 标题 ● + 脉冲「待决断」+ 主人卡
  await page.waitForSelector('#owner-dot', { state: 'attached' });
  await page.waitForFunction(() => !(document.getElementById('owner-dot')?.classList.contains('hidden')), null, { timeout: 5000 });
  assert.equal((await page.locator('#owner-dot').textContent()).trim(), '1', '红点数字应有 1 件待决断');
  assert.ok((await page.title()).startsWith('● (1) '), '有决断时标题应带红点前缀，实际=' + (await page.title()));
  const pulseCell2 = page.locator('#sb-pulse .pl-cell').nth(1);
  assert.ok((await pulseCell2.textContent()).includes('待抉择'), '脉搏第二格应为待抉择');
  assert.ok((await pulseCell2.textContent()).includes('1'), '待决断数应为 1');
  assert.equal(await page.locator('#agent-rail .ar-ask.owner').count(), 1, '应显示 1 张主人决断卡');
  const ownerTxt = await page.locator('#agent-rail .ar-ask.owner').first().textContent();
  assert.ok(ownerTxt.includes('待你决断') && ownerTxt.includes('庭院入口要不要并入地牢菜单'), '主人决断卡带「待你决断」标记与内容');
  assert.ok(await page.locator('#ar-open').evaluate((el) => el.classList.contains('has-decision')), '协作按钮应有红点态');

  // 3) 卡片署名 + 确认人
  const noteBy = await page.locator('#items .card.note .note-by').allTextContents();
  assert.ok(noteBy.some((t) => t.includes('青砖')) && noteBy.some((t) => t.includes('千漓')), '便签卡显示各自作者');
  const nameOf = await page.locator('#items .card.note .note-by').allTextContents();
  assert.ok(nameOf.every((t) => !/^✦\s*$/.test(t.trim())), '作者行不应为空');
  await page.waitForSelector('#items .card.preview .card-by');
  assert.ok((await page.locator('#items .card.preview .pv-head .card-by').first().textContent()).includes('千漓'), '交互原型卡头显示作者');
  assert.ok((await page.locator('#items .rv-badge.kept').first().textContent()).includes('千漓'), '保留徽章显示确认人 千漓');

  // 3b) 新到达的「请主人决断」→ 红点增至 2 且触发提醒（fresh>=1）
  const askResp = await agentAct(pid, 'agent.ask', { from: '千漓', to: 'owner', text: '听雨楼后门要不要加锁？' }, '千漓');
  assert.equal(askResp.result.ask.to, 'owner', 'to:owner 应落 owner');
  await page.waitForFunction(() => (document.getElementById('owner-dot')?.textContent || '').trim() === '2', null, { timeout: 6000 });
  const alertInfo = await page.evaluate(() => window.__studioOwnerAlert || null);
  assert.ok(alertInfo && alertInfo.fresh >= 1, '新决断到达应触发提醒标记：' + JSON.stringify(alertInfo));
  assert.ok((await page.title()).startsWith('● (2) '), '标题红点计数应更新为 2');
  // 在界面上确认一条主人决断 → 红点回落 1
  await page.locator('#agent-rail .ar-ask.owner [data-ar-confirm]').first().click();
  await page.waitForFunction(() => (document.getElementById('owner-dot')?.textContent || '').trim() === '1', null, { timeout: 6000 });

  // 4) 侧栏融合：项目脉搏 + 空间分段
  assert.equal(await page.locator('#sb-pulse .pl-cell').count(), 3, '项目脉搏 3 格（产出/待抉择/开工）');
  assert.equal((await page.locator('#sb-pulse .pl-cell').first().locator('b').textContent()).trim(), '6', '产出数应为 6（模板说明 1 + 4 卡 + 1 文档）');
  assert.equal(await page.locator('#space-tabs .lp-tab').count(), 3, '空间分段 3 个（全部/工作区/学习区）');
  assert.ok((await page.locator('#room-list-work .lp-item .lt-tag').first().textContent()).trim().length > 0, '空间行带类型标签');
  const groups = page.locator('.lp-space .lp-group');
  assert.equal(await groups.count(), 2, '保留工作/学习两个分组');
  await page.locator('#space-tabs .lp-tab', { hasText: '学习区' }).click();
  assert.ok(await page.locator('.lp-group[data-group="work"]').evaluate((el) => el.classList.contains('hidden')), '选学习区隐藏工作分组');
  assert.ok(await page.locator('.lp-group[data-group="learn"]').evaluate((el) => !el.classList.contains('hidden')), '选学习区显示学习分组');
  await page.locator('#space-tabs .lp-tab', { hasText: '工作区' }).click();
  assert.ok(await page.locator('.lp-group[data-group="learn"]').evaluate((el) => el.classList.contains('hidden')), '选工作区隐藏学习分组');
  await page.locator('#space-tabs .lp-tab', { hasText: '全部' }).click();
  assert.ok(await page.locator('.lp-group[data-group="work"]').evaluate((el) => !el.classList.contains('hidden')), '回全部显示工作分组');
  assert.ok(await page.locator('.lp-group[data-group="learn"]').evaluate((el) => !el.classList.contains('hidden')), '回全部显示学习分组');
  if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'ui-v140-main.png') });

  // 5) 产出总览：作者分组 / 筛选 / 搜索 / 确认人 / 定位
  await page.click('#btn-outputs');
  await page.waitForSelector('#outputs-panel:not(.hidden)');
  await page.waitForSelector('#out-list .out-row');
  assert.equal(await page.locator('#out-list .out-group').count(), 3, '产出总览按作者分 3 组（工作室/千漓/青砖）');
  assert.equal(await page.locator('#out-list .out-row').count(), 6, '产出总览 6 条（模板说明 1 + 4 卡 + 1 文档）');
  assert.ok((await page.locator('#out-sub').textContent()).includes('6 件产出'), '总览副标题显示总数');
  assert.ok(!(await page.locator('#outputs-panel').textContent()).includes('待确认'), '产出总览不应再出现「待确认」');
  assert.deepEqual(await page.locator('#out-review option').evaluateAll((els) => els.map((e) => e.value)), ['all', 'none', 'kept', 'rejected'], '确认筛选应为 全部/未标记/已保留/已否定');
  const qzAu = page.locator('#out-authors .out-au').filter({ hasText: '青砖' });
  await qzAu.click();
  await page.waitForTimeout(120);
  assert.equal(await page.locator('#out-list .out-row').count(), 2, '按青砖筛选应 2 条');
  assert.ok((await page.locator('#out-list').textContent()).includes('按钮回执 v3'), '筛选后含青砖产出');
  assert.ok(!(await page.locator('#out-list').textContent()).includes('听雨楼原型'), '筛选后不含千漓产出');
  // 叠加文档类型 → 青砖没有文档，应显示空态
  await page.selectOption('#out-kind', 'doc');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#out-list .out-row').count(), 0, '青砖+文档应为空');
  assert.equal(await page.locator('#out-list .out-empty').count(), 1, '空态提示');
  await page.locator('[data-out-reset]').click();
  await page.waitForSelector('#out-list .out-row');
  assert.equal(await page.locator('#out-list .out-row').count(), 6, '清除筛选回到 6 条');
  // 作者=全部 + 类型=文档 → 1 条带作者 千漓
  await page.selectOption('#out-kind', 'doc');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#out-list .out-row').count(), 1, '文档类型应 1 条');
  assert.ok((await page.locator('#out-list .out-row').textContent()).includes('听雨楼·后院手册'), '文档标题');
  assert.ok((await page.locator('#out-list .out-row').textContent()).includes('千漓'), '文档署名千漓');
  await page.selectOption('#out-kind', 'all');
  // 搜索：后院手册 → 1 条
  await page.fill('#out-search', '后院手册');
  await page.waitForTimeout(120);
  assert.equal(await page.locator('#out-list .out-row').count(), 1, '搜索命中 1 条');
  await page.fill('#out-search', '');
  await page.waitForTimeout(120);
  // 已确认保留筛选：1 条且显示确认人 千漓
  await page.selectOption('#out-review', 'kept');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#out-list .out-row').count(), 1, 'kept 应 1 条');
  assert.ok((await page.locator('#out-list .out-rv.kept').textContent()).includes('千漓'), '总览显示确认人 千漓');
  await page.selectOption('#out-review', 'all');
  await page.waitForTimeout(120);
  if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'ui-v140-outputs.png') });
  // 定位：点第一条产出的定位按钮 → 面板关、跳到对应空间
  const firstLoc = page.locator('#out-list .out-loc').first();
  await firstLoc.click();
  await page.waitForFunction(() => document.getElementById('outputs-panel')?.classList.contains('hidden'), null, { timeout: 5000 });
  await page.waitForTimeout(400);

  // 6) 工位详情：报告 + 它做的产出归属
  await page.locator('#agent-rail .ar-station .ar-av').filter({ hasText: '砖' }).click();
  await page.waitForSelector('#agent-rail .ar-rep-head');
  assert.ok((await page.locator('#agent-rail .ar-rep-title').textContent()).includes('城镇按钮回执已交'), '报告标题');
  assert.ok((await page.locator('#agent-rail .rr-qual').textContent()).trim().length > 0, '工位详情显示定性结论');
  assert.ok((await page.locator('#agent-rail .out-rail').textContent()).includes('按钮回执 v3'), '归属产出标题');
  await page.locator('#agent-rail [data-ar-back]').click();

  // 7) 工位弹窗：名字 + 正在做啥 + 产出/已保留/报告
  await page.locator('#agent-strip .agent-chip').filter({ hasText: '青砖' }).locator('.avatar').click();
  await page.waitForSelector('#agent-pop:not(.hidden)');
  const popText = await page.locator('#agent-pop').textContent();
  assert.ok(popText.includes('青砖') && popText.includes('接 TownSandbox 的按钮回执'), '弹窗显示名字与正在做');
  assert.equal(await page.locator('#agent-pop .ap-stats .ap-stat').count(), 3, '弹窗 3 个统计按钮');
  await page.locator('#agent-pop [data-agent-close]').click();
  if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'ui-v140-rail.png') });

  // 8) 架构图谱浮层（v1.6.0）：三栏卡片 + 连线 + 点开才看细节
  await page.click('#btn-atlas');
  await page.waitForSelector('#atlas-panel:not(.hidden)');
  await page.waitForSelector('#atlas-cols .atlas-card');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#atlas-cols .atlas-card').count(), 6, '图谱卡片：2 工位 + 2 功能 + 1 代码块 + 1 构想');
  assert.equal(await page.locator('#atlas-cols .atlas-card.shared').count(), 1, '共享代码块应 1 张');
  assert.ok((await page.locator('#atlas-links path').count()) >= 5, '图谱应有连线（工位→功能 / 功能→落地卡）');
  assert.ok((await page.locator('#atlas-stats').textContent()).includes('共享点'), '统计条显示共享点');
  // 点共享代码块 → 详情：路径:行段、代码片段、共享提醒、卡片下通讯
  await page.locator(`#atlas-cols .atlas-card[data-atlas-node="${atC.id}"]`).click();
  await page.waitForSelector('#atlas-side .as-codepath');
  const sideTxt = await page.locator('#atlas-side').textContent();
  assert.ok(sideTxt.includes('src/ui/receipt.ts:12-48'), '详情显示完整路径与行段');
  assert.ok(sideTxt.includes('export function receipt'), '详情显示代码片段');
  assert.ok(sideTxt.includes('共享代码块'), '详情显示共享提醒');
  assert.ok(sideTxt.includes('我只改 receipt() 函数'), '详情显示卡片下的通讯');
  // 点构想卡 → 详情里是可交互 iframe（沙箱）
  await page.locator(`#atlas-cols .atlas-card[data-atlas-node="${atM.id}"]`).click();
  await page.waitForSelector('#atlas-side iframe.as-live');
  assert.ok(((await page.locator('#atlas-side .as-live').getAttribute('sandbox')) || '').includes('allow-scripts'), '构想卡在沙箱 iframe 中直接交互');
  // 点工位卡 → 详情切到该 Agent（分类/工作树/功能卡/报告折叠）
  await page.locator('#atlas-cols .atlas-card.at-agent[data-atlas-agent]').first().click();
  await page.waitForSelector('#atlas-side .as-head');
  assert.ok((await page.locator('#atlas-side').textContent()).includes('工作树路径'), '工位详情显示工作树');
  await page.click('#atlas-close');
  await page.waitForFunction(() => document.getElementById('atlas-panel')?.classList.contains('hidden'), null, { timeout: 3000 });

  // 提示词概念图书馆行为回归：搜索别名命中 + srcdoc 直渲互动效果 + 中文关联标签（禁裸 tm_ ID）
  // L3 后先收两侧面板保证宽中区（次级工具不折叠），行为回归聚焦图书馆本身
  await page.evaluate(() => document.body.classList.add('panel-closed', 'rail-closed'));
  await page.waitForTimeout(280);
  await page.click('#btn-library');
  await page.waitForSelector('#library-panel:not(.hidden) #lib-search');
  await page.fill('#lib-search', '毛玻璃');
  await page.waitForFunction(() => (document.getElementById('lib-list')?.textContent || '').includes('玻璃态'), null, { timeout: 4000 });
  await page.locator('#lib-list .lib-row').first().click();
  await page.waitForSelector('#lib-demo-frame');
  const libCheck = await page.evaluate(() => {
    const fr = document.getElementById('lib-demo-frame');
    const links = document.querySelector('.lib-links')?.textContent || '';
    return { hasSrcdoc: !!(fr && fr.getAttribute('srcdoc') && fr.getAttribute('srcdoc').includes('玻璃态')), links };
  });
  assert.ok(libCheck.hasSrcdoc, '图书馆互动小效果必须用 srcdoc 直渲且含「玻璃态」内容');
  assert.ok(libCheck.links.includes('悬浮态') && !libCheck.links.includes('tm_'), `相关概念应显示中文名而非原始 ID，实际：${libCheck.links}`);
  await page.click('#lib-close');
  await page.waitForFunction(() => document.getElementById('library-panel')?.classList.contains('hidden'), null, { timeout: 3000 });

  // v2.1 行为回归：活报告工作台入口与弹窗已按需求移除，暗色主题切换不报错
  assert.equal(await page.locator('#btn-reports').count(), 0, '活报告工作台入口应已移除');
  assert.equal(await page.locator('#report-panel').count(), 0, '活报告工作台弹窗应已移除');

  // F1（2027-01-01）回归：快捷键不再被已移除面板劫持 + 命令面板无死命令 + Esc 逐层关闭
  await page.evaluate(() => document.body.classList.remove('panel-closed')); // 需要侧栏点画布空间
  await page.waitForTimeout(280);
  await page.locator('#room-list-work .lp-item').first().click();
  await page.waitForTimeout(450);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('c');
  await page.waitForTimeout(320);
  assert.equal(await page.evaluate(() => document.querySelector('#toolbar .tb.active')?.dataset.tool), 'pin', '画布空闲按 C 应切到批注(pin)——旧面板不得再拦截键盘');
  await page.keyboard.press('h');
  await page.waitForTimeout(320);
  assert.equal(await page.evaluate(() => document.querySelector('#toolbar .tb.active')?.dataset.tool), 'hand', '按 H 应切到抓手');
  await page.keyboard.press('v');
  await page.waitForTimeout(320);
  assert.equal(await page.evaluate(() => document.querySelector('#toolbar .tb.active')?.dataset.tool), 'select', '按 V 应回到选择');
  await page.keyboard.press('Control+z'); // 撤销重做不再被拦：无命令栈时静默，不应有报错
  await page.waitForTimeout(150);
  await page.keyboard.press('Control+k');
  await page.waitForSelector('#cmdk-panel:not(.hidden)', { timeout: 3000 });
  await page.fill('#cmdk-inp', '活报告工作台');
  await page.waitForTimeout(200);
  assert.ok((await page.locator('#cmdk-list').textContent()).includes('没有匹配结果'), '旧「活报告工作台」命令应已下线');
  await page.fill('#cmdk-inp', '交接蓝图');
  await page.waitForTimeout(200);
  assert.ok((await page.locator('#cmdk-list').textContent()).includes('没有匹配结果'), '未接通的「交接蓝图」命令应隐藏，不留空命令');
  await page.fill('#cmdk-inp', '提示词概念图书馆');
  await page.waitForTimeout(200);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#library-panel:not(.hidden)', { timeout: 3000 });
  await page.fill('#lib-search', '玻璃');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('library-panel')?.classList.contains('hidden'), null, { timeout: 3000 });
  assert.ok(true, '搜索命中的提示词库命令可打开，Esc（输入框内）可关闭');

  // A3（2027-01-01）回归：旧响应迟到不回跳 / 同版本提醒仍显示 / 项目不串状态
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('library-panel')?.classList.contains('hidden'), null, { timeout: 3000 });
  const revs0 = await page.evaluate(() => window.StudioDebug.revs());
  assert.ok(revs0.rev > 0, '基线 rev 已建立');
  const snapOld = await page.evaluate(() => window.StudioDebug.snapshot()); // 旧版本快照
  await page.keyboard.press('c'); // 真实动作推 rev
  await page.waitForTimeout(350);
  const revs1 = await page.evaluate(() => window.StudioDebug.revs());
  assert.equal(revs1.rev, revs0.rev + 1, '动作后 rev 前进');
  const staleOk = await page.evaluate((old) => window.StudioDebug.acceptState(old), snapOld);
  assert.equal(staleOk, false, '旧 rev 响应应被统一接收层丢弃');
  assert.equal((await page.evaluate(() => window.StudioDebug.revs())).rev, revs1.rev, '旧响应不得回跳 rev');
  const sameOk = await page.evaluate((old) => {
    const p = structuredClone(old);
    p.state.notices = [{ id: 'nt_test', to: '本人', kind: 'error', action: 'test', text: '同版本新提醒', at: new Date().toISOString(), read: false }, ...(p.state.notices || [])];
    return window.StudioDebug.acceptState(p);
  }, await page.evaluate(() => window.StudioDebug.snapshot()));
  assert.equal(sameOk, true, '同版本回包应被应用（新提醒仍能显示）');
  assert.ok((await page.evaluate(() => (window.StudioDebug.snapshot().state.notices || []).some((n) => n.text === '同版本新提醒'))), '同版本提醒落地');
  // 项目核对：乙项目 payload 不覆盖甲状态
  const crossOk = await page.evaluate(() => {
    const p = structuredClone(window.StudioDebug.snapshot());
    p.project.id = 'other-project';
    return window.StudioDebug.acceptState(p, { force: true });
  });
  assert.equal(crossOk, false, '跨项目 payload 不得覆盖当前会话');

  // L1（2027-01-01）回归：适应全板后卡旁批注在视口内（全览含批注，不被裁掉）
  await page.evaluate(async () => {
    const pid = (location.hash.match(/p=([^&]+)/) || [])[1];
    const r = await fetch(`/api/projects/${pid}/state`).then((x) => x.json());
    const canvas = r.state.rooms.find((rm) => rm.kind === 'canvas');
    const card = canvas.items.find((i) => !i.deleted);
    await fetch(`/api/projects/${pid}/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'mark.create', args: { roomId: canvas.id, itemId: card.id, text: 'L1 全览含批注回归,文本长度中等用来估算高度' } }) });
  });
  await page.waitForTimeout(900);
  await page.click('#zoom-fit');
  await page.waitForTimeout(450);
  const markInViewport = await page.evaluate(() => {
    const el = document.querySelector('#world .card.mark');
    if (!el) return 'no-mark';
    const r = el.getBoundingClientRect();
    const s = document.getElementById('stage').getBoundingClientRect();
    return r.left >= s.left - 8 && r.right <= s.right + 8 && r.top >= s.top - 8 && r.bottom <= s.bottom + 8;
  });
  assert.equal(markInViewport, true, '适应全板后批注应在视口内');

  // L3（2027-01-01）回归：1024×768 双栏（左栏+工位）下点「产出」必须命中产出按钮并打开面板（中区驱动折叠）
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(350);
  if (await page.evaluate(() => document.body.classList.contains('rail-closed'))) await page.click('#ar-open');
  await page.waitForTimeout(350);
  const midWidth = await page.evaluate(() => document.getElementById('main').clientWidth);
  assert.ok(midWidth < 640, `1024 双栏中区应小于 640（实际 ${midWidth}），产出按钮应仍在顶栏可见`);
  const hit = await page.evaluate(() => {
    const b = document.getElementById('btn-outputs').getBoundingClientRect();
    const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return el ? (el.closest('#btn-outputs') ? 'outputs' : `${el.tagName}.${String(el.className).slice(0, 20)}`) : 'none';
  });
  assert.equal(hit, 'outputs', `1024 双栏下点产出中心应命中产出按钮,实际命中: ${hit}`);
  await page.click('#btn-outputs');
  await page.waitForSelector('#outputs-panel:not(.hidden)', { timeout: 3000 });
  await page.click('#out-close');
  await page.waitForFunction(() => document.getElementById('outputs-panel')?.classList.contains('hidden'), null, { timeout: 3000 });
  // 抽屉：窄屏打开侧栏后 Esc 关闭,焦点回触发按钮
  await page.setViewportSize({ width: 720, height: 820 });
  await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('btn-open-panel')?.click());
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => document.body.classList.contains('panel-closed')), 'Esc 应关闭窄屏抽屉');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'btn-open-panel', '抽屉关闭后焦点回原按钮');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(250);

  await page.evaluate(() => document.documentElement.classList.add('theme-dark'));
  await page.waitForTimeout(150);
  await page.evaluate(() => document.documentElement.classList.remove('theme-dark'));

  assert.deepEqual(errors, [], '页面不应有 JS 报错：' + errors.join('; '));
  console.log('PASS studio-ui-test: 在场条 / 工位卡 / 署名 / 产出总览 / 报告归属 / 空间融合 / 架构图谱 / 提示词图书馆 / 活报告工作台已移除 / 暗色切换');
} catch (e) {
  failed = e;
  console.error('FAIL studio-ui-test:', e.stack || e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise((res) => server.close(res));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Windows 偶发占用 */ }
}
if (failed) process.exit(1);
