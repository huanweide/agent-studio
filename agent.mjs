#!/usr/bin/env node
// agent工作室 · 命令行客户端（给 LLM / 终端用）
// 用法：node agent.mjs <命令> ... ；环境变量 STUDIO_URL 可覆盖服务地址（默认 http://127.0.0.1:8780）
import fs from 'node:fs';
import {entryText} from './lib/shared-areas.mjs';
import { team, taskRows, formatTeam } from './lib/team.mjs';
const BASE = process.env.STUDIO_URL || 'http://127.0.0.1:8780';
const AUTHOR = process.env.STUDIO_AUTHOR || 'CLI';

const argv = process.argv.slice(2);
const cmd = argv[0];
const positionals = [];
const flags = {};
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const eq = a.indexOf('=');
    if (eq > 0) flags[a.slice(2, eq)] = a.slice(eq + 1);
    else flags[a.slice(2)] = true;
  } else positionals.push(a);
}

function die(msg) { console.error('✗ ' + msg); process.exit(1); }

async function getJson(path) {
  const r = await fetch(BASE + path, { headers: { Accept: 'application/json' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}
async function postJson(path, body) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || `HTTP ${r.status}`); e.status = r.status; throw e; }
  return j;
}

function parseVal(v) {
  if (v === true) return true;
  try { return JSON.parse(v); } catch { return v; }
}

function fileToDataUrl(f) {
  const ext = String(f).toLowerCase().match(/\.([a-z0-9]+)$/); const ex = ext ? ext[1] : '';
  const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }[ex];
  if (!mime) die('只支持 png / jpg / gif / webp / svg 图片：' + f);
  if (!fs.existsSync(f)) die('图片不存在：' + f);
  return 'data:' + mime + ';base64,' + fs.readFileSync(f).toString('base64');
}
async function uploadShot(p, file) {
  const j = await postJson(`/api/projects/${p.id}/upload`, { name: String(file).split(/[\\/]/).pop(), dataUrl: fileToDataUrl(file) });
  return j.url;
}

async function resolveProject(ref) {
  if (!ref) die('缺少项目（写项目 id 或项目名的一部分）');
  const { projects } = await getJson('/api/studio');
  const list = projects.filter((p) => !p.error);
  let p = list.find((x) => x.id === ref);
  if (!p) { const m = list.filter((x) => (x.name || '').includes(ref)); if (m.length === 1) p = m[0]; else if (m.length > 1) die(`项目名「${ref}」匹配到多个：${m.map((x) => x.id + ' ' + x.name).join(' / ')}，请写 id`); }
  if (!p) die(`找不到项目「${ref}」。现有：${list.map((x) => x.id + '(' + x.name + ')').join('、') || '（无）'}`);
  return p;
}

function printPending(project, state) {
  const count = (state.tasks || []).filter(t => t.status === 'open').length;
  if (!count) return;
  const seat = state.roster?.find(a => a.name === (flags.author || process.env.STUDIO_AUTHOR));
  console.log(`协作待办 ${count} 条 · ${BASE} · 派单不会自动启动 Agent，执行方需主动查收`);
  if (seat) console.log(formatTeam({ base: BASE, project: project.id, name: project.name, author: seat.name, tasks: taskRows(state, seat) }));
  else console.log(`  node agent.mjs team ${project.id} --author=本人工位名`);
}

function printSummaryState(j, ref) {
  const st = j.state, p = j.project;
  console.log(`══ ${p.name}  [${p.id}]  模板 ${p.template}  rev ${st.meta.rev}`);
  if (p.description) console.log(`   ${p.description}`);
  console.log(`   demoAgent=${p.demo ? '开' : '关'} · 工作区 ${st.rooms.length} 个 · 工位 ${st.roster.length} 个 · 当前工作区 ${st.ui.activeRoom}`);
  for (const r of st.rooms) {
    let s = '';
    if (r.kind === 'canvas') s = `${r.items.filter((i) => !i.deleted).length} 张卡 · ${r.marks.filter((m) => m.status === 'open').length} 待处理 / ${r.marks.filter((m) => m.status === 'old').length} 已处理 · ${r.edges.length} 连线 · 回收站 ${r.items.filter((i) => i.deleted).length}`;
    else if (r.kind === 'desk') s = `${r.docs.length} 篇文档：${r.docs.map((d) => `《${d.title}》[${d.status}]`).join(' ') || '（空）'}`;
    else {
      const done = r.flow.stages.filter((x) => x.status === 'done').length;
      s = `流程 [${r.flow.status}] ${done}/${r.flow.stages.length} · ${r.flow.stages.map((x) => `${x.status === 'done' ? '✓' : '○'}${x.name}`).join(' → ') || '（无阶段）'}`;
    }
    console.log(`   ${r.id === st.ui.activeRoom ? '▶' : ' '} ${r.id}  ${r.kind.padEnd(6)} ${r.name}  —  ${s}`);
  }
  const open = [];
  for (const r of st.rooms) if (r.kind === 'canvas') for (const m of r.marks) if (m.status === 'open') open.push(`[${r.name}] ${m.id} 「${m.text}」`);
  console.log(`   未处理批注：${open.length ? '' : '无'}`);
  for (const o of open) console.log('     - ' + o);
  for (const a of st.roster) console.log(`   工位 ${a.id} ${a.name}（${a.role || '—'}）${a.status}${a.doing ? '：' + a.doing : ''}`);
  console.log(`   UI: tool=${st.ui.tool} activeRoom=${st.ui.activeRoom} seq=${st.ui.seq}`);
}

function printCanvas(j, roomArg) {
  const st = j.state;
  let r = null;
  if (roomArg) r = st.rooms.find((x) => x.id === roomArg || x.name.includes(roomArg) || x.kind === roomArg);
  if (!r) r = st.rooms.find((x) => x.id === st.ui.activeRoom && x.kind === 'canvas') || st.rooms.find((x) => x.kind === 'canvas');
  if (!r) die('项目里没有画布工作区');
  console.log(`══ 画布 ${r.name} [${r.id}]  ${r.items.filter((i) => !i.deleted).length} 张卡 · ${r.marks.filter((m) => m.status === 'open').length} 待处理批注`);
  for (const i of r.items) {
    if (i.deleted) continue;
    const mark = i.review === 'kept' ? '[保留]' : i.review === 'rejected' ? '[不行]' : '';
    const t = i.kind === 'image' ? (i.caption || '图卡') : `${i.title || '便签'}：${(i.text || '').replace(/\n/g, ' ⏎ ').slice(0, 80)}`;
    console.log(`  ${i.id}  ${i.kind.padEnd(5)} @${i.x},${i.y} ${i.w || ''}x${i.h || 'auto'}  ${mark}${i.ai ? '✦' : ''}${t}  — ${i.author || ''}${i.role ? '·' + i.role : ''}`);
  }
  if (r.edges.length) console.log('  连线：' + r.edges.map((e) => `${e.id}:${e.from}→${e.to}(${e.kind})`).join('  '));
  for (const m of r.marks) {
    const a = m.anchor && m.anchor.itemId ? '锚:' + m.anchor.itemId : `@${m.anchor.x},${m.anchor.y}`;
    console.log(`  批注 ${m.id} [${m.status}] ${a} 「${m.text.replace(/\n/g, ' ').slice(0, 70)}」 ${m.authorName}${m.replies.length ? ` · ${m.replies.length} 条回复` : ''}`);
  }
  for (const it of r.items.filter((i) => i.deleted)) console.log(`  回收站 ${it.id} ${it.kind === 'image' ? it.caption || '图卡' : it.title || '便签'}`);
}

async function main() {
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    console.log(`agent工作室 CLI · 服务 ${BASE}

  doctor                                   环境、文件、服务健康与错误自检
  metrics                                  运行仪表盘（QPS/延迟分位/人机动作数/最近错误）
  projects                                 列出项目
  enter <项目>                             开工前先看须知、职责区与共同约定
  templates                                列出项目模板（6 个）
  new "名称" --template=review [--desc=…]  新建项目（模板：canvas / review / desk / flow / studio / study）
  state <项目> [--json]                    项目摘要
  team <项目ID> [list] --author=工位 [--all] [--json]  收件箱与复核队列（不会启动 Agent）
  team <项目ID> claim|submit|accept|reject <任务ID> --author=工位 --text=说明 [--ref=卡片ID]
  ui <项目> [--json]                       机器可读屏幕清单（活动工作区 / 相机 / 选中 / 可用控件）
  caps [--json]                            能力目录（全部动作 + 参数）
  canvas <项目> [工作区]                   画布摘要（卡片坐标 / 连线 / 批注）
  marks <项目> [工作区]                    未处理批注
  context <项目> <批注id>                  只取锚点小簇（锚点卡 + 批注线程 + 邻居）
  feedback <项目> [--json]                 人机裁决汇总（保留 / 否决 / 未处理批注 / 行动清单）
  brief <项目> [--json]                    项目速览（供其他 Agent 一眼接手工作区与学习区）
  open <项目> [--room=id] [--item=id] [--view] [--browser]  替用户切换/聚焦或打开新窗口
  do <项目> <action> [--k=v ...] [--htmlFile=..] [--svgFile=..] [--shots=a.png,b.png] [--json]  以 Agent 身份调动作
  shot <项目> --file=截图.png              上传截图附件 → 返回 /p/<pid>/assets/… 地址（给 agent.report / agent.ask 的 --shots 用）
  watch <项目> [秒=20] [--types=a,b]       等新事件
  export <项目>                            打印 SPEC-OUT Markdown
  board <项目> [--room=id] [--zone=分区名] [--out=..png] [--no-shot] [--width=1440] [--height=900]
                                           ★给用户看板一条龙：切屏 + 适应全板 + 白板截图 + 标注清单（默认展示只发这两样；10 秒内出结果）
  bg <项目> (--file=图片.png|.gif [--fit=cover|contain|tile] [--dim=0.15] | --url=https://… | --clear)
                                           画布背景换成图片/动图 GIF（传到项目 assets 再设）；--clear 恢复纸色点阵

  环境变量：STUDIO_URL（默认 ${BASE}） · STUDIO_AUTHOR（默认 ${AUTHOR}）`);
    return;
  }
  if (cmd === 'doctor') {
    const checks = [];
    const major = Number(process.versions.node.split('.')[0]);
    checks.push({ name: 'Node >= 18', ok: major >= 18, detail: process.version });
    const reqFiles = ['server.mjs', 'mcp.mjs', 'agent.mjs', 'lib/capabilities.mjs', 'public/render-md.js', 'skills/agent-studio/SKILL.md'];
    const missing = reqFiles.filter((f) => !fs.existsSync(new URL('./' + f, import.meta.url)));
    checks.push({ name: '核心文件完整', ok: missing.length === 0, detail: missing.length ? '缺失: ' + missing.join(', ') : `${reqFiles.length} 个文件就绪` });
    try {
      const h = await getJson('/api/health');
      checks.push({ name: 'HTTP 服务存活', ok: !!h.ok, detail: `v${h.version} @ ${BASE} (${h.projects} 项目)` });
      const m = await getJson('/api/metrics');
      checks.push({ name: '运行仪表与错误率', ok: (m.requests?.byStatus?.['5xx'] || 0) === 0, detail: `req=${m.requests?.total || 0}, 5xx=${m.requests?.byStatus?.['5xx'] || 0}, p95=${m.requests?.p95Ms ?? 0}ms` });
      const st = await getJson('/api/studio');
      const broken = (st.projects || []).filter((p) => p.error);
      checks.push({ name: '项目存储健康', ok: broken.length === 0, detail: broken.length ? `${broken.length} 个损坏: ${broken.map((x) => x.id).join(',')}` : `${(st.projects || []).length} 个项目正常` });
    } catch (e) {
      checks.push({ name: 'HTTP 服务存活', ok: false, detail: `${BASE} 不可达：${e.message}` });
    }
    const allOk = checks.every((c) => c.ok);
    if (flags.json) {
      console.log(JSON.stringify({ ok: allOk, checks }, null, 2));
      process.exitCode = allOk ? 0 : 1;
      return;
    }
    console.log(`══ agent工作室 Doctor · ${BASE}`);
    for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.name.padEnd(16)} ${c.detail}`);
    process.exitCode = allOk ? 0 : 1;
    return;
  }
  if (cmd === 'metrics') {
    const m = await getJson('/api/metrics');
    if (flags.json) return console.log(JSON.stringify(m, null, 2));
    console.log(`══ agent工作室 运行仪表 · v${m.version}  uptime=${m.uptimeSec}s`);
    console.log(`   项目 ${m.projects} 个 · 未处理批注 ${m.openMarks} 条 · 启动于 ${m.startedAt}`);
    console.log(`   请求总计 ${m.requests.total}  (2xx=${m.requests.byStatus['2xx']} 3xx=${m.requests.byStatus['3xx']} 4xx=${m.requests.byStatus['4xx']} 5xx=${m.requests.byStatus['5xx']})`);
    console.log(`   延迟统计 p50=${m.requests.p50Ms}ms · p95=${m.requests.p95Ms}ms · max=${m.requests.maxMs}ms · avg=${m.requests.avgMs}ms`);
    console.log(`   动作总线 total=${m.actions.total}  (human=${m.actions.human}, agent=${m.actions.agent})`);
    if (m.actions.topActions?.length) console.log('   高频动作：' + m.actions.topActions.map((x) => `${x.action}(${x.count})`).join(' · '));
    if (m.recentErrors?.length) {
      console.log(`   最近错误 (${m.recentErrors.length}，详见 ${m.errorLogPath})：`);
      for (const e of m.recentErrors.slice(-5)) console.log(`     [${e.status}] ${e.method} ${e.path} — ${e.message}`);
    } else {
      console.log('   最近错误：无');
    }
    return;
  }
  if (cmd === 'projects') {
    const { projects } = await getJson('/api/studio');
    if (flags.json) return console.log(JSON.stringify(projects, null, 2));
    if (!projects.length) return console.log('（还没有项目。用 node agent.mjs new "名称" --template=studio 新建）');
    for (const p of projects) console.log(`${p.id.padEnd(24)} ${p.name}  [${p.template}]  工作区${p.rooms}  待处理批注${p.openMarks}${p.error ? '  ERROR ' + p.error : ''}`);
    return;
  }
  if (cmd === 'templates') {
    const j = await getJson('/api/templates');
    if (flags.json) return console.log(JSON.stringify(j, null, 2));
    for (const t of j.templates) console.log(`${t.id.padEnd(8)} ${t.name} — ${t.tagline}\n         初始工作区：${t.rooms.map((r) => r.name + '[' + r.kind + ']').join(' + ')}`);
    console.log('\n工作区类型：' + j.roomKinds.map((k) => `${k.id}（${k.name}：${k.tagline}）`).join('；'));
    return;
  }
  if (cmd === 'caps') {
    const j = await getJson('/api/capabilities');
    if (flags.json) return console.log(JSON.stringify(j, null, 2));
    let group = '';
    for (const c of j.capabilities) {
      if (c.group !== group) { group = c.group; console.log('\n【' + group + '】'); }
      console.log(`  ${c.action.padEnd(20)} ${c.actor === 'human' ? '[已开放]' : '        '} ${c.desc}\n     参数：${Object.keys(c.args || {}).map((k) => k + ':' + c.args[k]).join('  ') || '（无）'}`);
    }
    console.log(`\n工具：${j.tools.join(' / ')}`);
    return;
  }
  if (cmd === 'new') {
    const name = positionals[0];
    if (!name) die('用法：node agent.mjs new "项目名" --template=canvas|review|desk|flow|studio');
    const j = await postJson('/api/projects', { name, template: flags.template || 'canvas', description: flags.desc || flags.description || '', asAgent: true, author: AUTHOR });
    if (flags.json) return console.log(JSON.stringify(j, null, 2));
    console.log(`已创建项目「${j.project.name}」 id=${j.project.id} 模板=${j.project.template} 工作区=${j.state.rooms.map((r) => r.name).join('、')}`);
    return;
  }
  if (cmd === 'team') {
    const result = await team({ base: BASE, args: positionals, flags, author: flags.author || process.env.STUDIO_AUTHOR, getJson, postJson });
    return console.log(flags.json ? JSON.stringify(result, null, 2) : formatTeam(result));
  }
  if (cmd === 'enter') {
    const {id,name,description,guide,areas,joint,pending}=await resolveProject(positionals[0]);
    const info={id,name,description,guide,areas,joint,pending};
    return console.log(flags.json ? JSON.stringify(info,null,2) : entryText(info));
  }
  if (cmd === 'state') {
    const p = await resolveProject(positionals[0]);
    const j = await getJson(`/api/projects/${p.id}/state`);
    if (flags.json) return console.log(JSON.stringify(j, null, 2));
    printSummaryState(j, positionals[0]);
    printPending(p, j.state);
    return;
  }
  if (cmd === 'ui') {
    const p = await resolveProject(positionals[0]);
    const j = await getJson(`/api/projects/${p.id}/ui`);
    if (flags.json) return console.log(JSON.stringify(j, null, 2));
    console.log(`══ 屏幕清单 · ${j.project.name} [${j.project.id}]`);
    console.log(`当前工作区：${j.activeRoom} · 工具：${j.ui.tool} · 选中：${(j.ui.selection || []).join(',') || '无'} · 相机：${j.ui.cam ? `${Math.round(j.ui.cam.x)},${Math.round(j.ui.cam.y)} ${Math.round(j.ui.cam.z * 100)}%` : '（自适应）'} · seq=${j.ui.seq}`);
    console.log('工作区：');
    for (const r of j.rooms) {
      let s = '';
      if (r.kind === 'canvas') s = `${r.items.length} 卡 · ${r.marks.filter((m) => m.status === 'open').length} 待处理 · zones: ${(r.zones || []).map((z) => z.name).join('/') || '无'}`;
      else if (r.kind === 'desk') s = `${r.docs.length} 篇：${r.docs.map((d) => d.title + '[' + d.status + ' ' + d.chars + '字]').join(' ')}`;
      else s = `流程 ${r.flow.status}：${r.flow.stages.map((x) => `${x.status === 'done' ? '✓' : '○'}${x.name}`).join(' → ')}`;
      console.log(`  ${r.active ? '▶' : ' '} ${r.id} ${r.kind.padEnd(6)} ${r.name} — ${s}`);
    }
    console.log('当前可用控件：');
    for (const c of j.controls) console.log(`  ${c.action} ${JSON.stringify(c.args || {})}  ${c.label}${c.active ? '（高亮）' : ''}  @${c.where}`);
    console.log('提示：' + j.htm_rule);
    return;
  }
  if (cmd === 'canvas') {
    const p = await resolveProject(positionals[0]);
    const j = await getJson(`/api/projects/${p.id}/state`);
    if (flags.json) return console.log(JSON.stringify(j.state.rooms.filter((r) => r.kind === 'canvas'), null, 2));
    printCanvas(j, positionals[1]);
    return;
  }
  if (cmd === 'marks') {
    const p = await resolveProject(positionals[0]);
    const j = await getJson(`/api/projects/${p.id}/state`);
    const rooms = j.state.rooms.filter((r) => r.kind === 'canvas');
    let any = false;
    for (const r of rooms) {
      if (positionals[1] && !(r.id === positionals[1] || r.name.includes(positionals[1]))) continue;
      for (const m of r.marks.filter((x) => x.status === 'open')) {
        any = true;
        const it = m.anchor && m.anchor.itemId ? r.items.find((i) => i.id === m.anchor.itemId) : null;
        console.log(`${m.id}  [${r.name}]  锚：${it ? '「' + (it.title || it.caption || it.id) + '」' : '画布空白'}  ${m.authorName} ${m.createdAt.slice(5, 16).replace('T', ' ')}\n   「${m.text.replace(/\n/g, ' ')}」${m.replies.length ? `\n   回复 ${m.replies.length} 条：` + m.replies.map((x) => x.authorName + '：' + x.text.slice(0, 30)).join(' | ') : ''}`);
      }
    }
    if (!any) console.log('没有未处理批注。');
    return;
  }
  if (cmd === 'context') {
    const p = await resolveProject(positionals[0]);
    const markId = positionals[1];
    if (!markId) die('用法：node agent.mjs context <项目> <批注id>');
    const j = await getJson(`/api/projects/${p.id}/state`);
    const st = j.state;
    let r = null, mk = null;
    for (const x of st.rooms) { if (x.kind !== 'canvas') continue; const m = x.marks.find((mm) => mm.id === markId); if (m) { r = x; mk = m; break; } }
    if (!mk) die('找不到批注 ' + markId);
    const anchor = mk.anchor && mk.anchor.itemId ? r.items.find((i) => i.id === mk.anchor.itemId) : null;
    const ids = new Set(anchor ? [anchor.id] : []);
    const edges = anchor ? r.edges.filter((e) => e.from === anchor.id || e.to === anchor.id) : [];
    for (const e of edges) { ids.add(e.from); ids.add(e.to); }
    const out = {
      project: { id: j.project.id, name: j.project.name },
      room: { id: r.id, name: r.name },
      mark: { id: mk.id, text: mk.text, status: mk.status, author: mk.authorName, createdAt: mk.createdAt, replies: mk.replies },
      anchor: anchor ? { id: anchor.id, kind: anchor.kind, title: anchor.title, text: anchor.text, caption: anchor.caption, ai: !!anchor.ai, author: anchor.author, review: anchor.review, asset: anchor.asset } : null,
      anchorPosition: mk.anchor,
      neighbors: [...ids].filter((id) => !anchor || id !== anchor.id).map((id) => { const it = r.items.find((i) => i.id === id); return it ? { id: it.id, kind: it.kind, title: it.title || it.caption || (it.text || '').slice(0, 60), ai: !!it.ai, review: it.review } : null; }).filter(Boolean),
      edges: edges.map((e) => ({ id: e.id, from: e.from, to: e.to, kind: e.kind })),
      roomOpenMarks: r.marks.filter((m) => m.status === 'open').map((m) => m.id),
    };
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  if (cmd === 'shot') {
    const p = await resolveProject(positionals[0]);
    const f = flags.file || flags.path || positionals[1];
    if (!f && !flags.dataUrl) die('用法：node agent.mjs shot <项目> --file=截图.png（支持 png/jpg/gif/webp/svg，≤12MB）');
    const j = await postJson(`/api/projects/${p.id}/upload`, { name: f ? String(f).split(/[\\/]/).pop() : 'shot.png', dataUrl: fileToDataUrl(f) });
    if (flags.json) return console.log(JSON.stringify(j, null, 2));
    console.log(`✓ 截图已上传：${j.url}  (${j.bytes} B)`);
    console.log(`  附到报告：node agent.mjs do ${p.id} agent.report --title="…" --shots=${j.url}`);
    console.log(`  附到标注：node agent.mjs do ${p.id} agent.ask --to=某Agent --text="…" --shots=${j.url}`);
    return;
  }
  if (cmd === 'do') {
    const p = await resolveProject(positionals[0]);
    const action = positionals[1];
    if (!action) die('用法：node agent.mjs do <项目> <action> [--k=v ...]');
    const args = {};
    for (const [k, v] of Object.entries(flags)) {
      if (k === 'json' || k === 'author') continue;
      if (k === 'htmlFile') { args.html = fs.readFileSync(String(v), 'utf8'); continue; }
      if (k === 'svgFile') { args.svg = fs.readFileSync(String(v), 'utf8'); continue; }
      if (k === 'shot' || k === 'shots') {
        const items = String(v).split(',').map((x) => x.trim()).filter(Boolean);
        const urls = [];
        for (const it of items) urls.push(/^\/p\//.test(it) ? it : await uploadShot(p, it));
        args.shots = urls;
        continue;
      }
      args[k] = parseVal(v);
    }
    try {
      const j = await postJson(`/api/projects/${p.id}/agent`, { action, args, author: flags.author || AUTHOR });
      if (flags.json) return console.log(JSON.stringify(j, null, 2));
      console.log(`✓ ${action} 已执行  rev=${j.state.meta.rev}`);
      if (j.result && Object.keys(j.result).length) {
        const r = j.result;
        if (r.item) console.log(`  item ${r.item.id} (${r.item.kind}) @${r.item.x},${r.item.y}  ${r.item.title || r.item.caption || ''}`);
        else if (r.mark) console.log(`  mark ${r.mark.id} [${r.mark.status}] ${r.mark.text.slice(0, 40)}`);
        else if (r.doc) console.log(`  doc ${r.doc.id} 《${r.doc.title}》 ${r.doc.blocks.length} 段`);
        else if (r.stage) console.log(`  stage ${r.stage.id} ${r.stage.name} [${r.stage.status} ${r.stage.progress}%]`);
        else if (r.agent) console.log(`  agent ${r.agent.id} ${r.agent.name} ${r.agent.status}`);
        else if (r.room) console.log(`  room ${r.room.id} ${r.room.kind} [${r.room.section || 'work'}] ${r.room.name}`);
        else console.log('  ' + JSON.stringify(r).slice(0, 300));
        if (r.location) console.log(`  位置：${r.location.viewUrl || r.location.itemUrl || r.location.roomUrl || r.location.projectUrl}${r.location.filePath ? '  文件：' + r.location.filePath : ''}`);
      }
    } catch (e) { die(e.message + (e.status === 403 ? '（403：该动作被拒绝）' : '')); }
    return;
  }
  if (cmd === 'feedback') {
    const p = await resolveProject(positionals[0]);
    const j = await getJson(`/api/projects/${p.id}/feedback`);
    if (flags.json) return console.log(JSON.stringify(j, null, 2));
    console.log(`══ 反馈汇总 · ${j.project.name} [${j.project.id}]`);
    console.log(j.actionableSummary);
    return;
  }
  if (cmd === 'brief') {
    const p = await resolveProject(positionals[0]);
    if (flags.json) {
      const j = await getJson(`/api/projects/${p.id}/brief?format=json`);
      return console.log(JSON.stringify(j, null, 2));
    }
    const r = await fetch(`${BASE}/api/projects/${p.id}/brief`);
    const t = await r.text();
    if (!r.ok) die('获取速览失败 HTTP ' + r.status);
    console.log(t);
    try { printPending(p, (await getJson(`/api/projects/${p.id}/state`)).state); }
    catch (err) { console.error('未能核对协作待办：' + err.message); }
    return;
  }
  if (cmd === 'open') {
    const p = await resolveProject(positionals[0]);
    const j = await postJson('/api/open', {
      projectId: p.id,
      roomId: flags.room || undefined,
      itemId: flags.item || undefined,
      docId: flags.doc || undefined,
      openView: !!flags.view,
      launchBrowser: !!flags.browser,
      message: flags.msg || flags.message || '',
      author: flags.author || AUTHOR,
    });
    if (flags.json) return console.log(JSON.stringify(j, null, 2));
    console.log(`✓ 已推送导航信号：${j.url}${j.viewUrl ? '\n  独立视图：' + j.viewUrl : ''}`);
    return;
  }
  if (cmd === 'watch') {
    const p = await resolveProject(positionals[0]);
    const secs = Number(positionals[1] || 20);
    const types = flags.types ? String(flags.types).split(',') : null;
    let since = 0;
    try { const ev = await getJson(`/api/projects/${p.id}/events?since=0`); since = ev.lastSeq || 0; } catch (e) { die(e.message); }
    console.log(`watch ${p.name} [${p.id}] ${secs}s，基线 seq=${since}，等新事件…（Ctrl+C 退出）`);
    const start = Date.now();
    while (Date.now() - start < secs * 1000) {
      await new Promise((r) => setTimeout(r, 700));
      try {
        const ev = await getJson(`/api/projects/${p.id}/events?since=${since}`);
        for (const e of ev.events) {
          since = Math.max(since, e.seq);
          if (types && !types.includes(e.action)) continue;
          const who = e.actor.kind === 'human' ? '人' : 'Agent';
          console.log(`[${e.at.slice(11, 19)}] #${e.seq} ${who} ${e.actor.name} ${e.action}：${e.text}${e.roomName ? '（' + e.roomName + '）' : ''}`);
        }
      } catch (e) { console.error('（轮询失败：' + e.message + '）'); }
    }
    console.log('（watch 结束）');
    return;
  }
  if (cmd === 'board') {
    try {
      const { runBoard } = await import('./scripts/board.mjs');
      const r = await runBoard(positionals[0], flags, { BASE, AUTHOR });
      if (flags.json) return console.log(JSON.stringify(r, null, 2));
      console.log(r.shotNote || '（未截图）');
      console.log(`画面已切到：${r.url}`);
      console.log('');
      console.log(r.digest);
      return;
    } catch (e) { die(e.message || String(e)); }
  }
  if (cmd === 'bg') {
    try {
      const p = await resolveProject(positionals[0]);
      const sendBg = async (args) => {
        const r = await fetch(`${BASE}/api/projects/${p.id}/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'project.background', args, author: AUTHOR }) });
        return r.json();
      };
      if (flags.clear) {
        const j = await sendBg({ clear: true });
        if (!j.ok) die('失败：' + (j.error || ''));
        console.log('画布背景已清除（恢复纸色点阵）');
        return;
      }
      let asset = '';
      if (flags.file) {
        const fsMod = await import('node:fs');
        const pathMod = await import('node:path');
        const fp = pathMod.resolve(String(flags.file));
        const buf = fsMod.readFileSync(fp);
        const ext = pathMod.extname(fp).toLowerCase();
        const mime = ext === '.gif' ? 'image/gif' : ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.svg' ? 'image/svg+xml' : 'image/jpeg';
        const upRes = await fetch(`${BASE}/api/projects/${p.id}/upload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: pathMod.basename(fp), dataUrl: `data:${mime};base64,${buf.toString('base64')}` }) });
        const up = await upRes.json();
        if (!up.ok) die('上传失败：' + (up.error || ''));
        asset = up.url;
      }
      const args = { fit: flags.fit || 'cover', dim: flags.dim !== undefined ? Number(flags.dim) : 0 };
      if (asset) args.asset = asset; else if (flags.url) args.url = String(flags.url); else die('要给 --file=<本地图片/动图>，或 --url=<https 外链>，或 --clear');
      const j = await sendBg(args);
      if (!j.ok) die('失败：' + (j.error || ''));
      console.log(`画布背景已设为：${args.asset || args.url}（fit=${args.fit}，dim=${args.dim}；支持 GIF 动图，浏览器里自动播放）`);
      return;
    } catch (e) { die(e.message || String(e)); }
  }
  if (cmd === 'export') {
    const p = await resolveProject(positionals[0]);
    const r = await fetch(`${BASE}/api/projects/${p.id}/export`);
    const t = await r.text();
    if (!r.ok) die('导出失败 HTTP ' + r.status);
    console.log(t);
    return;
  }
  die(`未知命令 ${cmd}，试试 node agent.mjs help`);
}

main().catch((e) => die(e.message || String(e)));
