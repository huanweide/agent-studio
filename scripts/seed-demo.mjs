// 生成演示数据：node scripts/seed-demo.mjs  （需要服务已在 STUDIO_URL 运行，且 studio-data 里没有这些项目）
// 通过公开 HTTP API 写入（和真实 LLM / 人一样的路径），不直接改文件。
import { renderArt, cardSize } from './art.mjs';

const BASE = process.env.STUDIO_URL || 'http://127.0.0.1:8780';

async function req(method, path, body) {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path} → ${j.error || r.status}`);
  return j;
}
const human = (pid, action, args = {}) => req('POST', `/api/projects/${pid}/action`, { action, args });
const agent = (pid, action, args = {}, author = '小工') => req('POST', `/api/projects/${pid}/agent`, { action, args, author });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function create(name, template, description) {
  const all = (await req('GET', '/api/studio')).projects;
  const old = all.find((p) => p.name === name);
  if (old) { await req('DELETE', `/api/projects/${old.id}`); }
  const j = await req('POST', '/api/projects', { name, template, description });
  await human(j.project.id, 'project.demo', { on: false });
  return { pid: j.project.id, state: j.state };
}
async function upload(pid, svg, name) {
  const dataUrl = 'data:image/svg+xml;base64,' + Buffer.from(svg, 'utf8').toString('base64');
  const j = await req('POST', `/api/projects/${pid}/upload`, { name, dataUrl });
  return j.url;
}

// ---------------------------------------------------------------- 1. 官网着陆页改版（画布）
async function seedWeb() {
  const { pid, state } = await create('官网着陆页改版', 'canvas', '把首页改到能上线：4 版方向选 1，再按批注往下做。');
  const canvas = state.rooms[0];
  await agent(pid, 'agent.update', { add: true, name: '小设', role: '视觉设计', glyph: '设', color: '#7C5CFC', status: 'working', doing: '出 4 版首页方向，等老板挑', progress: 70 }, '小设');
  const titles = [['把复杂的事', '变简单'], ['夜班人的', '效率工具'], ['慢一点', '也没关系'], ['就做一件事', '']];
  const caps = ['方向 A · 暖阳编辑：大标题 + 圆角卡片，信息密度中等', '方向 B · 夜班模式：深色底、单列信息，最克制', '方向 C · 手账风：纸张纹理 + 手写标注', '方向 D · 极简：只留一句话和一个按钮'];
  const ids = [];
  for (let v = 0; v < 4; v++) {
    const svg = renderArt('ui', { seed: 11 + v, variant: v, title: titles[v] });
    const url = await upload(pid, svg, `home-${v + 1}.svg`);
    const j = await agent(pid, 'item.add', { roomId: canvas.id, kind: 'image', x: 60 + v * 336, y: 300, w: 300, h: 250, asset: url, caption: caps[v], ai: true, author: '小设' }, '小设');
    ids.push(j.result.item.id);
  }
  await agent(pid, 'item.add', { roomId: canvas.id, kind: 'note', x: 60, y: 640, w: 380, title: '设计推理', text: '四版都围绕「把复杂的事变简单」。B 信息密度最低，最适合夜班场景；建议先看 2 号。\n风险：D 太素，落地页转化可能撑不住。', ai: true, author: '小设', role: '设计推理' }, '小设');
  // 已处理批注（旧）
  const m1 = await human(pid, 'mark.create', { roomId: canvas.id, itemId: ids[0], text: '把「立即开始」改成「先看看」' });
  await agent(pid, 'mark.reply', { markId: m1.result.mark.id, text: '已改，按钮文案在 2 号里也同步了。' }, '小设');
  await human(pid, 'mark.resolve', { markId: m1.result.mark.id });
  // 未处理批注（新）
  const m2 = await human(pid, 'mark.create', { roomId: canvas.id, itemId: ids[1], text: '选 2 号，标题再大一点；按钮不要红色' });
  await agent(pid, 'mark.reply', { markId: m2.result.mark.id, text: '收到：标题放大一档，主按钮改深灰。20 分钟后给第 2 版。' }, '小设');
  await human(pid, 'project.demo', { on: true });
  console.log('✓ 官网着陆页改版', pid);
}

// ---------------------------------------------------------------- 2. 机器人外观设计（评审板）
async function seedRobot() {
  const { pid, state } = await create('机器人外观设计', 'review', '搬运机器人「小圆」的外观：3 个方向里挑 1 个往下做。');
  const canvas = state.rooms[0];
  await agent(pid, 'agent.update', { add: true, name: '阿机', role: '外观概念', glyph: '机', color: '#E0603C', status: 'working', doing: '画 3 版外观，等老板裁决', progress: 65 }, '阿机');
  const caps = ['方案 A · 矮胖，双手抱箱，重心低', '方案 B · 方盒身子 + 单臂，像小叉车', '方案 C · 细长腿 + 头灯，偏拟人'];
  const ids = [];
  const dim = cardSize('sketch', 220);
  for (let v = 0; v < 3; v++) {
    const svg = renderArt('sketch', { seed: 21 + v * 3, variant: v });
    const url = await upload(pid, svg, `robot-${v + 1}.svg`);
    const j = await agent(pid, 'item.add', { roomId: canvas.id, kind: 'image', x: 70 + v * 262, y: 180, w: 220, h: dim.h, asset: url, caption: caps[v], ai: true, author: '阿机' }, '阿机');
    ids.push(j.result.item.id);
  }
  await agent(pid, 'item.add', { roomId: canvas.id, kind: 'note', x: 70, y: 540, w: 380, title: '设计推理', text: '三个方向都按「搬货机器人」来：矮胖 = 稳，方盒 = 好修，细长腿 = 过门槛方便。\n风险：C 的头灯容易显得像眼睛，太拟人，会像宠物而不是工具。', ai: true, author: '阿机', role: '设计推理' }, '阿机');
  await human(pid, 'item.review', { id: ids[0], verdict: 'kept' });
  const m = await human(pid, 'mark.create', { roomId: canvas.id, itemId: ids[2], text: 'C 太拟人，别让它像宠物；A 和 B 再各出一版细节' });
  await agent(pid, 'mark.reply', { markId: m.result.mark.id, text: '明白：去掉头灯拟人特征；A2 / B2 明早放待审区。' }, '阿机');
  await human(pid, 'project.demo', { on: true });
  console.log('✓ 机器人外观设计', pid);
}

// ---------------------------------------------------------------- 3. 尊途 · 第二卷（全功能工作区）
async function seedNovel() {
  const { pid, state } = await create('尊途 · 第二卷', 'studio', '第 25 章起步：细纲、初稿、校验、入库分四个阶段推进。');
  const canvas = state.rooms.find((r) => r.kind === 'canvas');
  const desk = state.rooms.find((r) => r.kind === 'desk');
  const flowRoom = state.rooms.find((r) => r.kind === 'flow');
  await agent(pid, 'agent.update', { add: true, name: '小写', role: '写作', glyph: '写', color: '#1D9E75', status: 'working', doing: '写第 25 章初稿（40%）', progress: 40 }, '小写');
  await agent(pid, 'item.add', { roomId: canvas.id, kind: 'note', x: 60, y: 270, w: 380, title: '本卷主线', text: '韩青拿「凭证」换真话，一步步把自己签进别人的账本。第一卷埋的「北衙」在这里浮出水面。', ai: true, author: '小写', role: '梗概' }, '小写');
  const d = await agent(pid, 'doc.create', { roomId: desk.id, title: '第 25 章细纲', text: '开篇：韩青在旧城区当铺收到一枚会自己发烫的「凭证」，凭证上写着别人的名字。\n\n中段：他拿凭证去公开市场兑现，发现兑现的不是钱，而是半句真话；买家是「北衙」的账房。\n\n收尾：章末他第一次看到自己的序列印记在凭证背面浮现——有人替他签过名。' }, '小写');
  // 流程：改阶段名 → 人开始 → Agent 上报进度
  const stages = flowRoom.flow.stages;
  const names = ['细纲', '初稿', '通读修', '入库'];
  for (let i = 0; i < stages.length; i++) await agent(pid, 'flow.update', { roomId: flowRoom.id, stageId: stages[i].id, name: names[i], note: ['章纲三段 + 结尾钩子', '正文 2200 字左右', '通读修语感，去掉解释性句子', '锁定进正文库'][i] }, '小写');
  await human(pid, 'flow.start', { roomId: flowRoom.id });
  await agent(pid, 'flow.setProgress', { roomId: flowRoom.id, percent: 100 }, '小写');
  await agent(pid, 'flow.setProgress', { roomId: flowRoom.id, percent: 40 }, '小写');
  await human(pid, 'room.open', { roomId: canvas.id });
  await human(pid, 'project.demo', { on: true });
  console.log('✓ 尊途 · 第二卷', pid, 'doc', d.result.doc.id);
}

const which = process.argv[2];
if (!which || which === 'web') await seedWeb();
if (!which || which === 'robot') await seedRobot();
if (!which || which === 'novel') await seedNovel();
console.log('演示数据完成。打开 ' + BASE);
