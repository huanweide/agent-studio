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

// ---------------------------------------------------------------- 3. 尊途 · AI小说工作台（全功能工作区 + 学习区）
function novelStyleHtml(variant) {
  const styles = [
    {
      name: '风格 A · 暗金宣纸',
      bg: '#191612', card: '#221E18', text: '#E9DFCA', muted: '#A3947A', accent: '#D4A853', font: 'Georgia, "Songti SC", serif',
      tag: '夜间沉浸 · 线装书感',
    },
    {
      name: '风格 B · 现代极简白',
      bg: '#F8F7F4', card: '#FFFFFF', text: '#1F1D17', muted: '#7A7467', accent: '#5B4BD6', font: '-apple-system, "PingFang SC", sans-serif',
      tag: '高对比 · 长文清晰',
    },
    {
      name: '风格 C · 终端档案',
      bg: '#0E1418', card: '#141D24', text: '#C8E1DF', muted: '#6D8B8E', accent: '#2DD4BF', font: 'ui-monospace, Consolas, monospace',
      tag: '硬核卷宗 · 序列编号',
    },
  ][variant];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box}html,body{margin:0;height:100%;font-family:${styles.font};background:${styles.bg};color:${styles.text}}
    .wrap{padding:14px;display:flex;flex-direction:column;height:100%;gap:10px}
    .top{display:flex;align-items:center;justify-content:space-between;font-size:11px;color:${styles.muted}}
    .pill{padding:2px 8px;border-radius:999px;border:1px solid ${styles.accent};color:${styles.accent};font-size:10px}
    .reader{flex:1;background:${styles.card};border-radius:10px;padding:12px 14px;overflow:auto;border:1px solid rgba(128,128,128,.16)}
    h3{margin:0 0 8px;font-size:15px;color:${styles.accent}}
    p{margin:0 0 8px;font-size:12.5px;line-height:1.75}
    .bar{display:flex;gap:6px;align-items:center}
    button{border:1px solid rgba(128,128,128,.3);background:transparent;color:${styles.text};padding:4px 9px;border-radius:6px;font-size:11px;cursor:pointer}
    button.on,button:hover{background:${styles.accent};color:#111;border-color:${styles.accent};font-weight:600}
  </style></head><body><div class="wrap">
    <div class="top"><span>${styles.name}</span><span class="pill">${styles.tag}</span></div>
    <div class="reader" id="rd">
      <h3 id="ch-t">第 25 章 · 凭证</h3>
      <p id="ch-b">韩青把那枚发烫的铜牌按在柜台上，账房先生只看了一眼序列号，就把灯芯拨暗了三分。</p>
      <p>「这东西在北衙早就销户了。」柜台里飘出一句，「谁替你签的名？」</p>
    </div>
    <div class="bar">
      <button class="on" onclick="setCh(0,this)">第 25 章</button>
      <button onclick="setCh(1,this)">第 26 章</button>
      <button onclick="toggleSize(this)" style="margin-left:auto">字号 A+</button>
    </div>
  </div><script>
    const chs=[
      ['第 25 章 · 凭证','韩青把那枚发烫的铜牌按在柜台上，账房先生只看了一眼序列号，就把灯芯拨暗了三分。'],
      ['第 26 章 · 账房','他沿着石阶往下走，每多走一步，手里的凭证就沉一分——像是把整座旧城区的债都压进掌心。']
    ];
    let big=false;
    function setCh(i,b){document.getElementById('ch-t').textContent=chs[i][0];document.getElementById('ch-b').textContent=chs[i][1];document.querySelectorAll('.bar button').forEach((x,idx)=>{if(idx<2)x.classList.toggle('on',x===b);});}
    function toggleSize(b){big=!big;document.getElementById('rd').style.fontSize=big?'15px':'12.5px';b.classList.toggle('on',big);}
  </script></body></html>`;
}

const NOVEL_ARCH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 420" width="880" height="420">
  <rect width="880" height="420" rx="14" fill="#FCFBFA"/>
  <g font-family="-apple-system,Segoe UI,PingFang SC,Microsoft YaHei,sans-serif">
    <text x="28" y="36" font-size="16" font-weight="700" fill="#1F1D17">AI 小说工作台 · 多 Agent 协作与风格决策闭环</text>
    <text x="28" y="56" font-size="11.5" fill="#7D7768">工作区出 3 套可动原型 → 人勾选/批注 → studio_feedback 编译成结构化改动单 → 新 Agent 读 brief 立刻接手</text>
    <rect x="28" y="90" width="180" height="86" rx="10" fill="#EEF4FF" stroke="#93C5FD"/>
    <text x="42" y="116" font-size="13" font-weight="600" fill="#1E40AF">1. 设计 Agent (小设)</text>
    <text x="42" y="138" font-size="11" fill="#3B5998">调用 item.add kind=preview</text>
    <text x="42" y="156" font-size="11" fill="#3B5998">同屏摆出 3 套可动风格卡</text>
    <path d="M210 133 L252 133" stroke="#64748B" stroke-width="1.8" fill="none"/>
    <rect x="254" y="90" width="190" height="86" rx="10" fill="#FFF1F2" stroke="#FDA4AF"/>
    <text x="268" y="116" font-size="13" font-weight="600" fill="#9F1239">2. 斯瑞在画布裁决</text>
    <text x="268" y="138" font-size="11" fill="#881337">点卡交互试手感 / 新窗口看</text>
    <text x="268" y="156" font-size="11" fill="#881337">点 ✓保留 / ✕不行 + 写批注</text>
    <path d="M446 133 L488 133" stroke="#64748B" stroke-width="1.8" fill="none"/>
    <rect x="490" y="90" width="180" height="86" rx="10" fill="#ECFDF5" stroke="#6EE7B7"/>
    <text x="504" y="116" font-size="13" font-weight="600" fill="#065F46">3. studio_feedback</text>
    <text x="504" y="138" font-size="11" fill="#047857">自动汇总 kept/rejected</text>
    <text x="504" y="156" font-size="11" fill="#047857">附带待处理批注 + 源码路径</text>
    <path d="M672 133 L704 133" stroke="#64748B" stroke-width="1.8" fill="none"/>
    <rect x="706" y="90" width="146" height="86" rx="10" fill="#F3E8FF" stroke="#C084FC"/>
    <text x="720" y="116" font-size="13" font-weight="600" fill="#6B21A8">4. 迭代 v2</text>
    <text x="720" y="138" font-size="11" fill="#7E22CE">anchorId 自动连线</text>
    <text x="720" y="156" font-size="11" fill="#7E22CE">派生新版本并汇报</text>
    <rect x="28" y="220" width="824" height="165" rx="12" fill="#F8F7F3" stroke="#DED9CC"/>
    <text x="46" y="248" font-size="13" font-weight="600" fill="#1F1D17">为什么新接手的 Agent 不会懵？</text>
    <text x="46" y="274" font-size="12" fill="#4A463B">• 工作区（Work）只放资源与状态：前端原型卡、正文章节文档、阶段进度表。</text>
    <text x="46" y="298" font-size="12" fill="#4A463B">• 学习区（Learn）只放原理与地图：架构思维导图 SVG、设计取舍讲义、公式推导。</text>
    <text x="46" y="322" font-size="12" fill="#4A463B">• 调一次 GET /api/projects/:pid/brief（或点左下「Agent 速览」复制），就能把两个区一次交接给下一位 Agent。</text>
    <text x="46" y="352" font-size="11.5" fill="#2F6FEB">提示：在画布里直接滚轮可缩放，点击本导图右上角「全屏 ↗」可进独立缩放窗口。</text>
  </g>
</svg>`;

async function seedNovel() {
  const { pid, state } = await create('尊途 · AI小说工作台', 'studio', '小说站前端风格选型 + 第 25 章正文推进 + 学习区架构交接。');
  const workCanvas = state.rooms.find((r) => r.kind === 'canvas' && (r.section || 'work') === 'work');
  const workDesk = state.rooms.find((r) => r.kind === 'desk' && (r.section || 'work') === 'work');
  const flowRoom = state.rooms.find((r) => r.kind === 'flow');
  const learnCanvas = state.rooms.find((r) => r.kind === 'canvas' && r.section === 'learn');
  const learnDesk = state.rooms.find((r) => r.kind === 'desk' && r.section === 'learn');

  await agent(pid, 'agent.update', { add: true, name: '小设', role: '前端风格', glyph: '设', color: '#7C5CFC', status: 'working', doing: '出了 3 版可交互阅读器风格，等老板挑', progress: 75 }, '小设');
  const summaries = [
    '暗金宣纸风，Georgia 衬线体，适合长篇夜间沉浸阅读',
    '现代极简白底，高对比紫accent，清晰轻快',
    '终端档案风，等宽字体与青色高亮，偏冷硬赛博卷宗',
  ];
  const titles = ['风格 A · 暗金宣纸（可交互）', '风格 B · 现代极简白（可交互）', '风格 C · 终端档案（可交互）'];
  const pvIds = [];
  for (let i = 0; i < 3; i++) {
    const r = await agent(pid, 'item.add', {
      roomId: workCanvas.id, kind: 'preview', x: 60 + i * 410, y: 210, w: 380, h: 270,
      title: titles[i], summary: summaries[i], html: novelStyleHtml(i), ai: true, author: '小设',
    }, '小设');
    pvIds.push(r.result.item.id);
  }
  await human(pid, 'item.review', { id: pvIds[0], verdict: 'kept' });
  await human(pid, 'item.review', { id: pvIds[2], verdict: 'rejected' });
  await human(pid, 'mark.create', { roomId: workCanvas.id, itemId: pvIds[0], text: '定风格 A！把章节切换栏再做薄一点，增加目录抽屉入口' });

  // 工作区文档台
  const d = await agent(pid, 'doc.create', { roomId: workDesk.id, title: '第 25 章细纲', text: '开篇：韩青在旧城区当铺收到一枚会自己发烫的「凭证」，凭证上写着别人的名字。\n\n中段：他拿凭证去公开市场兑现，发现兑现的不是钱，而是半句真话；买家是「北衙」的账房。\n\n收尾：章末他第一次看到自己的序列印记在凭证背面浮现——有人替他签过名。' }, '小写');
  // 流程台
  const stages = flowRoom.flow.stages;
  const names = ['定前端风格', '第 25 章初稿', '通读修语感', '入库发布'];
  for (let i = 0; i < stages.length; i++) await agent(pid, 'flow.update', { roomId: flowRoom.id, stageId: stages[i].id, name: names[i], note: ['3 版可动原型挑 1', '正文 2200 字左右', '去掉解释性句子', '锁定进正文库'][i] }, '小工');
  await human(pid, 'flow.start', { roomId: flowRoom.id });
  await agent(pid, 'flow.setProgress', { roomId: flowRoom.id, percent: 100 }, '小设');
  await agent(pid, 'flow.setProgress', { roomId: flowRoom.id, percent: 45 }, '小工');

  // 学习区：SVG 架构导图 + 讲义
  await agent(pid, 'item.add', {
    roomId: learnCanvas.id, kind: 'svg', x: 60, y: 200, w: 720, h: 360,
    title: '多 Agent 协作与反馈闭环架构图', summary: '解释工作区产出如何通过 feedback/brief 交接给下一个 Agent', svg: NOVEL_ARCH_SVG, ai: true, author: '小工',
  }, '小工');
  await agent(pid, 'doc.create', {
    roomId: learnDesk.id, title: '如何给未知前端挑选风格（附阅读排版公式）',
    text: '## 1. 为什么先看可动原型再定代码\n\n让 Agent 直接改真实工程，常常因为「你心里想要的感觉」和「它以为的极简」对不上而反复返工。先在工作区画布并排摆出 **3 个可点击的沙箱原型**，点 ✓ 保留 / ✕ 不行 + 批注，Agent 读 `studio_feedback` 就能一次改准。\n\n## 2. 小说阅读页的最佳行宽公式\n\n中文长文阅读的舒适每行字数满足：\n\n$$L_{opt} = \\frac{W_{content}}{S_{font}} \\in [32, 42]$$\n\n| 参数 | 建议值 | 作用 |\n|---|---|---|\n| 字号 | `17px - 19px` | 减轻长篇视觉疲劳 |\n| 行高 | `1.85` | 给上下行留出呼吸空间 |\n| 最大容器宽 | `680px` | 控制视线扫视跨度 |\n\n```js\n// 读结构化反馈包的 MCP 调用示例\nstudio_feedback({ project: "尊途 · AI小说工作台" });\n```',
  }, '小工');

  await human(pid, 'room.open', { roomId: workCanvas.id });
  await human(pid, 'project.demo', { on: false });
  console.log('✓ 尊途 · AI小说工作台', pid, 'doc', d.result.doc.id);
}

// ---------------------------------------------------------------- 4. 交互式教学与思维导图（纯学习区）
const STUDY_INTERACTIVE_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}html,body{margin:0;height:100%;font-family:-apple-system,"PingFang SC",sans-serif;background:#F7F8FC;color:#1E293B}
  .box{padding:14px;display:flex;flex-direction:column;height:100%;gap:10px}
  .hd{display:flex;justify-content:space-between;align-items:center}
  .hd b{font-size:13.5px;color:#1D4ED8}
  .ctl{display:flex;gap:12px;align-items:center;font-size:12px;background:#fff;padding:8px 10px;border-radius:8px;border:1px solid #E2E8F0}
  canvas{flex:1;width:100%;background:#fff;border-radius:10px;border:1px solid #E2E8F0;display:block}
</style></head><body><div class="box">
  <div class="hd"><b>交互式演示：正态分布曲线 N(μ, σ²)</b><span id="info" style="font-size:11.5px;color:#64748B">μ=0.0, σ=1.0</span></div>
  <div class="ctl">
    <label>均值 μ <input id="mu" type="range" min="-2.5" max="2.5" step="0.1" value="0"></label>
    <label>标准差 σ <input id="sg" type="range" min="0.4" max="2.2" step="0.1" value="1"></label>
  </div>
  <canvas id="cv" width="460" height="200"></canvas>
</div><script>
  const cv=document.getElementById('cv'),ctx=cv.getContext('2d'),mu=document.getElementById('mu'),sg=document.getElementById('sg'),info=document.getElementById('info');
  function draw(){
    const m=+mu.value,s=+sg.value;
    info.textContent='μ='+m.toFixed(1)+', σ='+s.toFixed(1);
    const W=cv.width,H=cv.height;ctx.clearRect(0,0,W,H);
    ctx.strokeStyle='#E2E8F0';ctx.beginPath();ctx.moveTo(20,H-24);ctx.lineTo(W-20,H-24);ctx.stroke();
    ctx.strokeStyle='#2563EB';ctx.lineWidth=2.5;ctx.beginPath();
    for(let px=20;px<=W-20;px++){
      const x=(px-W/2)/45;
      const y=Math.exp(-0.5*Math.pow((x-m)/s,2))/(s*Math.sqrt(2*Math.PI));
      const py=H-24-y*260;
      if(px===20)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    }
    ctx.stroke();
  }
  mu.oninput=draw;sg.oninput=draw;draw();
</script></body></html>`;

const STUDY_MINDMAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 420" width="820" height="420">
  <rect width="820" height="420" rx="14" fill="#FCFBFA"/>
  <g font-family="-apple-system,Segoe UI,PingFang SC,sans-serif">
    <rect x="40" y="170" width="160" height="72" rx="12" fill="#1D4ED8"/>
    <text x="120" y="202" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">概率论核心</text>
    <text x="120" y="224" text-anchor="middle" font-size="11" fill="#DBEAFE">从直观现象到公式</text>
    <path d="M200 206 C240 206 240 90 290 90" stroke="#94A3B8" stroke-width="1.8" fill="none"/>
    <path d="M200 206 C240 206 240 206 290 206" stroke="#94A3B8" stroke-width="1.8" fill="none"/>
    <path d="M200 206 C240 206 240 322 290 322" stroke="#94A3B8" stroke-width="1.8" fill="none"/>
    <rect x="290" y="54" width="210" height="72" rx="10" fill="#EEF2FF" stroke="#A5B4FC"/>
    <text x="306" y="82" font-size="13" font-weight="600" fill="#3730A3">① 期望 E[X] = 重心</text>
    <text x="306" y="106" font-size="11.5" fill="#4338CA">把所有可能结果按概率加权平均</text>
    <rect x="290" y="170" width="210" height="72" rx="10" fill="#ECFDF5" stroke="#6EE7B7"/>
    <text x="306" y="198" font-size="13" font-weight="600" fill="#065F46">② 方差 Var(X) = 离散程度</text>
    <text x="306" y="222" font-size="11.5" fill="#047857">偏离重心有多远：σ 越大越扁平</text>
    <rect x="290" y="286" width="210" height="72" rx="10" fill="#FFF7ED" stroke="#FDBA74"/>
    <text x="306" y="314" font-size="13" font-weight="600" fill="#9A3412">③ 正态分布 N(μ, σ²)</text>
    <text x="306" y="338" font-size="11.5" fill="#C2410C">μ 决定中心在哪，σ 决定胖瘦</text>
    <rect x="540" y="120" width="240" height="172" rx="12" fill="#F8FAFC" stroke="#CBD5E1"/>
    <text x="558" y="150" font-size="13" font-weight="600" fill="#0F172A">怎么在这里顺便学？</text>
    <text x="558" y="180" font-size="11.5" fill="#334155">1. 左边切到交互卡，直接拖滑块</text>
    <text x="558" y="204" font-size="11.5" fill="#334155">2. 不懂的节点直接点 💬 写批注追问</text>
    <text x="558" y="228" font-size="11.5" fill="#334155">3. 右侧讲义台看公式推导和内嵌图</text>
    <text x="558" y="262" font-size="11.5" fill="#2563EB">提示：按 1 恢复 100%，按 0 适应全板</text>
  </g>
</svg>`;

async function seedStudy() {
  const { pid, state } = await create('交互式教学与思维导图', 'study', '演示如何用学习区放 Gemini 交互 HTML 讲题、SVG 思维导图和数学讲义。');
  const canvas = state.rooms.find((r) => r.kind === 'canvas');
  const desk = state.rooms.find((r) => r.kind === 'desk');
  await agent(pid, 'item.add', {
    roomId: canvas.id, kind: 'preview', x: 60, y: 200, w: 500, h: 340,
    title: '交互式函数演示：正态分布滑块', summary: '可实时拖动均值 μ 与标准差 σ 观察钟形曲线变化',
    html: STUDY_INTERACTIVE_HTML, ai: true, author: '讲解助手',
  }, '讲解助手');
  await agent(pid, 'item.add', {
    roomId: canvas.id, kind: 'svg', x: 600, y: 200, w: 560, h: 340,
    title: '概率论核心思维导图', summary: '期望、方差、正态分布直觉关联图',
    svg: STUDY_MINDMAP_SVG, ai: true, author: '讲解助手',
  }, '讲解助手');
  await agent(pid, 'doc.create', {
    roomId: desk.id, title: '第一讲 · 正态分布直觉与公式推导',
    text: '## 为什么钟形曲线长这样？\n\n正态分布的概率密度函数为：\n\n$$f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}$$\n\n- **均值 $\\mu$**：决定曲线中心位置。\n- **标准差 $\\sigma$**：决定曲线胖瘦；$\\sigma$ 越小，数据越集中，峰值越高。\n\n```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 110" width="420" height="110"><rect width="420" height="110" rx="8" fill="#F8FAFC"/><line x1="20" y1="88" x2="400" y2="88" stroke="#94A3B8"/><path d="M 40 86 Q 140 86 210 22 Q 280 86 380 86" fill="none" stroke="#2563EB" stroke-width="2.5"/><text x="210" y="104" text-anchor="middle" font-size="11" fill="#475569">峰值位于 x = μ，面积恒等于 1</text></svg>\n```',
  }, '讲解助手');
  await human(pid, 'project.demo', { on: false });
  console.log('✓ 交互式教学与思维导图', pid);
}

const which = process.argv[2];
if (!which || which === 'web') await seedWeb();
if (!which || which === 'robot') await seedRobot();
if (!which || which === 'novel') await seedNovel();
if (!which || which === 'study') await seedStudy();
console.log('演示数据完成。打开 ' + BASE);
