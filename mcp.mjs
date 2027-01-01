#!/usr/bin/env node
// agent工作室 · MCP 服务（stdio，换行分隔 JSON-RPC 2.0）
// 配进 MCP 客户端：{ "mcpServers": { "agent-studio": { "command": "node", "args": ["<绝对路径>/mcp.mjs"] } } }
import fs from 'node:fs';
import {entryText} from './lib/shared-areas.mjs';
import {team, taskRows} from './lib/team.mjs';
import path from 'node:path';
const BASE = process.env.STUDIO_URL || 'http://127.0.0.1:8780';
const AUTHOR = process.env.STUDIO_AUTHOR || 'MCP Agent';

const TOOLS = [
  { name: 'studio_team', description: '同项目双工位共创，用于把任务交给另一工位或认领复核。用精确项目 ID 与已登记工位名；先列待办，收件人 claim 认领、submit 提交证据，派单方 accept 复核结案或 reject 退回。不会启动模型，参数不全时提示缺少项。', inputSchema: { type: 'object', properties: {
    project:{type:'string'}, author:{type:'string'}, op:{type:'string', enum:['list','claim','submit','accept','reject']},
    taskId:{type:'string'}, text:{type:'string'}, ref:{type:'string'}, all:{type:'boolean'}
  }, required:['project','author'] } },
  { name: 'studio_projects', description: '列出工作室全部项目，返回 ID、名称、模板、工作区数与未处理批注数。不确定项目 ID 或想确认有哪些项目时先调它，无需参数；拿到 ID 再传 studio_state 或 studio_brief。', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_templates', description: '列出 6 套项目模板（canvas/review/desk/flow/studio/study）与 3 种房间类型（画布/文档台/流程台）。新建项目或房间前不确定模板怎么选时调它，无需参数。', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_capabilities', description: '列出全部统一动作及参数，是动作协议的唯一查询入口。调用 studio_invoke 或 studio_batch 前先调它核对动作名与参数结构，避免写错字段名被拒；无需参数，返回全部动作及所需参数清单。', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_create_project', description: '新建项目。传 name，template 可选 canvas/review/desk/flow/studio（工作+学习）/study（仅学习），默认 demo:false 不触发假状态机。注意一个主题只建一个固定项目，先 studio_brief entryOnly:true 读须知再建。', inputSchema: { type: 'object', properties: { name: { type: 'string' }, template: { type: 'string' }, description: { type: 'string' } }, required: ['name'] } },
  { name: 'studio_upload', description: '上传本地图片（png/jpg/jpeg/gif/webp/svg，≤12MB）作项目资产，用于给报告或标注附截图。传项目与 file（绝对路径，或 dataUrl），返回 /p/<pid>/assets/… 地址，再传 agent.report/agent.ask 的 shots:[地址]。截图有就附、没有不强求；超限返回 413。', inputSchema: { type: 'object', properties: { project: { type: 'string' }, file: { type: 'string' }, dataUrl: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_state', description: '读项目状态。必传项目（精确 ID 或名称片段），先传 view=summary 取极简摘要省 99% 上下文，再按需选 room/atlas/reports/full；room 视图另传 roomId。读机器可读界面清单请用 studio_ui。', inputSchema: { type: 'object', properties: { project: { type: 'string' }, view: { type: 'string', enum: ['full', 'summary', 'room', 'atlas', 'reports'] }, roomId: { type: 'string' }, compact: { type: 'boolean' } }, required: ['project'] } },
  { name: 'studio_ui', description: '读机器可读屏幕清单，含当前房间、视角、选中项、工作区/学习区摘要与可用控件。要判断界面上有什么、不要靠截图猜时调它，传项目；后续动作参数不确定再查 studio_capabilities。', inputSchema: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_invoke', description: '以 Agent 身份执行单条统一动作。先调 studio_capabilities 核对参数，传项目、action、args、author；支持画布卡/连线/分区/排版、文档、流程台、图谱、提醒、报告与提示词库。≥2 步改用 studio_batch；超 1200 字返回自动转摘要 JSON。', inputSchema: { type: 'object', properties: { project: { type: 'string' }, action: { type: 'string' }, args: { type: 'object' }, author: { type: 'string' } }, required: ['project', 'action'] } },
  { name: 'studio_batch', description: '原子批事务（1–60 步），一次往返、单次落盘、单次 SSE 推送，任一步报错 100% 回滚不留幽灵事件或孤儿文件。传项目与 ops 数组；在某步设 as:"k1" 后可用 "$k1" 引用其产出的 ID，未定义引用 400 fail-fast。', inputSchema: { type: 'object', properties: { project: { type: 'string' }, ops: { type: 'array', items: { type: 'object', properties: { as: { type: 'string' }, action: { type: 'string' }, args: { type: 'object' } }, required: ['action'] } }, author: { type: 'string' } }, required: ['project', 'ops'] } },
  { name: 'studio_report', description: '发布原生声明式活报告（取代裸 HTML 报告）与 100 项交接蓝图。op=list|get|publish|patch|diff|decide|annotate|catalog|preset；catalog 查 game/novel/engineering/collab 各 25 项，preset 生成可发布区块；拍板批注直连 studio_feedback。', inputSchema: { type: 'object', properties: { project: { type: 'string' }, op: { type: 'string', enum: ['list', 'get', 'publish', 'patch', 'diff', 'decide', 'annotate', 'catalog', 'preset'] }, domain: { type: 'string', enum: ['all', 'game', 'novel', 'engineering', 'collab'] }, q: { type: 'string' }, severity: { type: 'string' }, id: { type: 'string' }, reportId: { type: 'string' }, roomId: { type: 'string' }, title: { type: 'string' }, summary: { type: 'string' }, blocks: { type: 'array' }, blockId: { type: 'string' }, block: { type: 'object' }, rowId: { type: 'string' }, verdict: { type: 'string' }, choice: { type: 'string' }, text: { type: 'string' }, note: { type: 'string' }, from: { type: 'number' }, to: { type: 'number' }, placeCard: { type: 'boolean' }, author: { type: 'string' } }, required: ['op'] } },
  { name: 'studio_library', description: '跨项目自增长提示词概念图书馆，附离线可玩小效果。op=list|get|upsert|mark；upsert 可传 items:[...] 或单条词条对象，按中英文/别名去重合并、别名冲突 409、跨进程文件锁防并发丢失。', inputSchema: { type: 'object', properties: { op: { type: 'string', enum: ['list', 'get', 'upsert', 'mark'] }, q: { type: 'string' }, group: { type: 'string' }, mastery: { type: 'string', enum: ['new', 'practicing', 'mastered'] }, id: { type: 'string' }, items: { type: 'array' }, term: { type: 'string' }, en: { type: 'string' }, aliases: { type: 'array' }, oneLiner: { type: 'string' }, everyday: { type: 'string' }, promptTemplate: { type: 'string' }, confusedWith: { type: 'string' }, whenToUse: { type: 'string' }, demoHtml: { type: 'string' }, notes: { type: 'string' }, author: { type: 'string' } }, required: ['op'] } },
  { name: 'studio_feedback', description: '取人类反馈：保留/否决项、未处理批注线程、活报告拍板与批注。传项目，可用 waitSeconds(0-20) 事件长连接唤醒或 sinceRev 增量取，避免忙等轮询。批注处理完用 mark.reply 回结论。', inputSchema: { type: 'object', properties: { waitSeconds: { type: 'integer', minimum: 0, maximum: 20 }, sinceRev: { type: 'integer' }, project: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_brief', description: '给其他 Agent 快速接手的交接速览。传项目；room.create 前传 entryOnly:true 只读项目须知、共用区与生效约定，省上下文；否则返回完整交接信息。', inputSchema: { type: 'object', properties: { project: { type: 'string' },entryOnly:{type:'boolean'} }, required: ['project'] } },
  { name: 'studio_open', description: '复用已有项目与侧边栏，推送导航信号切项目或聚焦卡片。传项目，可选 roomId/itemId/docId；每个里程碑只聚焦一个已验证结果；openView:true 推全屏独立视图，launchBrowser:false 不弹外部浏览器。', inputSchema: { type: 'object', properties: { project: { type: 'string' }, roomId: { type: 'string' }, itemId: { type: 'string' }, docId: { type: 'string' }, openView: { type: 'boolean' }, launchBrowser: { type: 'boolean' }, message: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_export', description: '导出项目交付规格文档（总览、房间、产出、批注台账、未决问题、近期事件），供交接或归档前汇总。传项目，默认只读返回不落盘；确需保存时加 ?save=1 才写入文件。', inputSchema: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_board', description: '看项目默认答案，一次出图加标注清单。显式要求看板时用一次（会切视角），增量结果复用已审阅卡片。传项目，可选 room/zone/maxlen/noShot：切屏、适应全板、Edge 无头白板截图，返回分区/卡片/批注状态摘要与截图路径。', inputSchema: { type: 'object', properties: { project: { type: 'string' }, room: { type: 'string' }, zone: { type: 'string' }, maxlen: { type: 'number' }, noShot: { type: 'boolean' } }, required: ['project'] } },
];

async function http(method, path, body) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error((j && j.error) || `HTTP ${r.status}`);
  return j;
}
const projCache = { at: 0, list: [] };
async function resolve(ref) {
  if (!ref) throw new Error('缺少 project 参数');
  if (/^[a-z0-9][a-z0-9-]{0,48}$/.test(ref) && (Date.now() - projCache.at < 10000) && projCache.list.some((x) => x.id === ref)) {
    return projCache.list.find((x) => x.id === ref);
  }
  const { projects } = await http('GET', '/api/studio');
  const list = projects.filter((p) => !p.error);
  projCache.at = Date.now();
  projCache.list = list;
  let p = list.find((x) => x.id === ref);
  if (!p) { const m = list.filter((x) => (x.name || '').includes(ref)); if (m.length === 1) p = m[0]; else if (m.length > 1) throw new Error(`项目名匹配到多个：${m.map((x) => x.id).join(', ')}`); }
  if (!p) throw new Error(`找不到项目 ${ref}；现有：${list.map((x) => x.id + '(' + x.name + ')').join('、') || '无'}`);
  return p;
}

async function call(name, a = {}) {
  switch (name) {
    case 'studio_projects': {
      const j = await http('GET', '/api/studio');
      return j.projects.map((p) => `${p.id}  ${p.name}  [${p.template}]  工作区 ${p.rooms} · 待处理批注 ${p.openMarks}${p.guide?" · 先读 "+p.guide.file+" (studio_brief entryOnly:true)":""}`).join('\n') || '（还没有项目）';
    }
    case 'studio_templates': {
      const j = await http('GET', '/api/templates');
      return j.templates.map((t) => `${t.id}  ${t.name} — ${t.tagline}（初始：${t.rooms.map((r) => r.name + '[' + r.kind + ']').join(' + ')}）`).join('\n') + '\n工作区类型：' + j.roomKinds.map((k) => `${k.id}(${k.name})`).join(' / ');
    }
    case 'studio_capabilities': {
      const j = await http('GET', '/api/capabilities');
      return j.capabilities.map((c) => `${c.action} — ${c.desc} | 参数 ${Object.keys(c.args || {}).join(',') || '无'}`).join('\n');
    }
    case 'studio_create_project': {
      const j = await http('POST', '/api/projects', { name: a.name, template: a.template || 'canvas', description: a.description || '', asAgent: true, author: AUTHOR });
      return `已创建项目「${j.project.name}」 id=${j.project.id} 模板=${j.project.template} 工作区=${j.state.rooms.map((r) => `${r.name}[${r.section || 'work'}]`).join('、')}\nurl=${j.location?.projectUrl || BASE + '/#p=' + j.project.id}`;
    }
    case 'studio_upload': {
      const p = await resolve(a.project);
      let dataUrl = a.dataUrl;
      if (!dataUrl) {
        if (!a.file) throw new Error('需要 file（本地图片绝对路径）或 dataUrl');
        const ext = path.extname(String(a.file)).toLowerCase();
        const mime = ({ '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' })[ext];
        if (!mime) throw new Error('只支持 png / jpg / jpeg / gif / webp / svg：' + a.file);
        if (!fs.existsSync(String(a.file))) throw new Error('文件不存在：' + a.file);
        dataUrl = 'data:' + mime + ';base64,' + fs.readFileSync(String(a.file)).toString('base64');
      }
      const j = await http('POST', `/api/projects/${p.id}/upload`, { name: a.file ? path.basename(String(a.file)) : 'shot', dataUrl });
      return `✓ 截图已上传：${j.url}（${j.bytes} B）\n附到报告：studio_invoke {project:"${p.id}", action:"agent.report", args:{title:"…", shots:["${j.url}"]}}\n附到标注：studio_invoke {project:"${p.id}", action:"agent.ask", args:{to:"某 Agent", text:"…", shots:["${j.url}"]}}`;
    }
    case 'studio_state': {
      const p = await resolve(a.project);
      const qs = new URLSearchParams();
      if (a.view) qs.set('view', a.view);
      if (a.roomId) qs.set('roomId', a.roomId);
      if (a.compact) qs.set('compact', '1');
      const suffix = qs.toString() ? '?' + qs.toString() : '';
      const j = await http('GET', `/api/projects/${p.id}/state${suffix}`);
      return JSON.stringify(j);
    }
    case 'studio_ui': {
      const p = await resolve(a.project);
      const j = await http('GET', `/api/projects/${p.id}/ui`);
      return JSON.stringify(j);
    }
    case 'studio_invoke': {
      const p = await resolve(a.project);
      const j = await http('POST', `/api/projects/${p.id}/agent`, { action: a.action, args: a.args || {}, author: a.author || AUTHOR });
      const loc = j.result && j.result.location ? `\nlocation: ${JSON.stringify(j.result.location)}` : '';
      const rawRes = JSON.stringify(j.result ?? null);
      const resStr = rawRes.length > 1200
        ? JSON.stringify({ ok: true, truncated: true, totalChars: rawRes.length, keys: j.result && typeof j.result === 'object' ? Object.keys(j.result) : [], preview: rawRes.slice(0, 720) })
        : rawRes;
      return `✓ ${a.action} 已执行${loc}\nresult: ${resStr}`;
    }
    case 'studio_batch': {
      const p = await resolve(a.project);
      const j = await http('POST', `/api/projects/${p.id}/batch`, { ops: a.ops || [], author: a.author || AUTHOR });
      return `✓ studio_batch 完成 ${j.count} 步（${j.elapsedMs}ms，单次落盘 rev=${j.rev}）\nrefs: ${JSON.stringify(j.refs)}`;
    }
    case 'studio_report': {
      const op = a.op || 'list';
      if (op === 'catalog') {
        const qs = new URLSearchParams();
        if (a.domain) qs.set('domain', a.domain);
        if (a.q) qs.set('q', a.q);
        if (a.severity) qs.set('severity', a.severity);
        return JSON.stringify(await http('GET', `/api/handoff-catalog${qs.toString() ? '?' + qs : ''}`), null, 2);
      }
      if (op === 'preset') {
        return JSON.stringify(await http('GET', `/api/handoff-catalog/preset/${encodeURIComponent(a.domain || 'collab')}`), null, 2);
      }
      const p = await resolve(a.project);
      if (op === 'list') return JSON.stringify(await http('GET', `/api/projects/${p.id}/reports`), null, 2);
      if (op === 'get') return JSON.stringify(await http('GET', `/api/projects/${p.id}/reports/${encodeURIComponent(a.reportId || a.id || '')}`), null, 2);
      if (op === 'diff') {
        const qs = new URLSearchParams();
        if (a.from !== undefined && a.from !== null) qs.set('from', String(a.from));
        if (a.to !== undefined && a.to !== null) qs.set('to', String(a.to));
        return JSON.stringify(await http('GET', `/api/projects/${p.id}/reports/${encodeURIComponent(a.reportId || a.id || '')}/diff${qs.toString() ? '?' + qs : ''}`), null, 2);
      }
      const actionMap = { publish: 'report.publish', patch: 'report.patch', decide: 'report.decide', annotate: 'report.annotate' };
      if (!actionMap[op]) throw new Error('未知 report op: ' + op);
      const allowKeys = ['id', 'reportId', 'roomId', 'title', 'summary', 'blocks', 'blockId', 'block', 'rowId', 'verdict', 'choice', 'text', 'note', 'placeCard', 'versionNote'];
      const fwd = {};
      for (const k of allowKeys) if (a[k] !== undefined) fwd[k] = a[k];
      const j = await http('POST', `/api/projects/${p.id}/agent`, { action: actionMap[op], args: fwd, author: a.author || AUTHOR });
      return JSON.stringify(j.result, null, 2);
    }
    case 'studio_library': {
      const op = a.op || 'list';
      if (op === 'list') {
        const qs = new URLSearchParams();
        if (a.q) qs.set('q', a.q);
        if (a.group) qs.set('group', a.group);
        if (a.mastery) qs.set('mastery', a.mastery);
        return JSON.stringify(await http('GET', `/api/library${qs.toString() ? '?' + qs : ''}`), null, 2);
      }
      if (op === 'get') return JSON.stringify(await http('GET', `/api/library/${encodeURIComponent(a.id || '')}`), null, 2);
      if (op === 'upsert') {
        const items = Array.isArray(a.items) && a.items.length
          ? a.items
          : (a.term ? [{
            id: a.id, term: a.term, en: a.en, group: a.group, aliases: a.aliases,
            oneLiner: a.oneLiner, everyday: a.everyday, promptTemplate: a.promptTemplate,
            confusedWith: a.confusedWith, whenToUse: a.whenToUse, demoHtml: a.demoHtml, notes: a.notes,
          }] : []);
        return JSON.stringify(await http('POST', '/api/library/upsert', { items, author: a.author || AUTHOR }), null, 2);
      }
      if (op === 'mark') return JSON.stringify(await http('PATCH', `/api/library/${encodeURIComponent(a.id || '')}`, { mastery: a.mastery, notes: a.notes }), null, 2);
      throw new Error('未知 library op: ' + op);
    }
    case 'studio_feedback': {
      const p = await resolve(a.project);
      const qs = new URLSearchParams();
      if (a.waitSeconds) qs.set('waitSeconds', String(Math.min(20, Math.max(0, Number(a.waitSeconds) || 0))));
      if (a.sinceRev) qs.set('sinceRev', String(Number(a.sinceRev) || 0));
      const j = await http('GET', `/api/projects/${p.id}/feedback${qs.toString() ? '?' + qs : ''}`);
      return JSON.stringify(j, null, 2);
    }
    case 'studio_team':
      return JSON.stringify(await team({base:BASE, args:[a.project,a.op || 'list',a.taskId], flags:a, author:a.author,
        getJson:url=>http('GET',url), postJson:(url,body)=>http('POST',url,body)}));
    case 'studio_brief': {
      const p = await resolve(a.project);
      if(a.entryOnly) return entryText(p);
      const r = await fetch(`${BASE}/api/projects/${p.id}/brief`);
      const summary = await http('GET', '/api/projects/' + p.id + '/state?view=summary');
      const tasks = summary.openTasks || [];
      return ['工作室 ' + BASE + ' · 项目 ' + p.id, '共创任务（studio_team）', ...tasks.length ? tasks.map((t) => `- [${t.stage || 'open'}] ${t.id} · ${t.from || ''} → ${t.to || ''} · ${t.title}`) : ['暂无待办'], '', await r.text()].join('\n');
    }
    case 'studio_open': {
      const p = await resolve(a.project);
      const j = await http('POST', '/api/open', {
        projectId: p.id, roomId: a.roomId, itemId: a.itemId, docId: a.docId,
        openView: !!a.openView, launchBrowser: !!a.launchBrowser, message: a.message || '', author: AUTHOR,
      });
      return `✓ 已打开/定位：${j.url}${j.viewUrl ? '\nviewUrl: ' + j.viewUrl : ''}`+(p.guide?'\n'+entryText(p):'');
    }
    case 'studio_export': {
      const p = await resolve(a.project);
      const r = await fetch(`${BASE}/api/projects/${p.id}/export`);
      return await r.text();
    }
    case 'studio_board': {
      const p = await resolve(a.project);
      const { runBoard } = await import('./scripts/board.mjs');
      const flags = {};
      if (a.room) flags.room = a.room;
      if (a.zone) flags.zone = a.zone;
      if (a.maxlen) flags.maxlen = a.maxlen;
      if (a.noShot) flags['no-shot'] = true;
      const r = await runBoard(p.id, flags, { BASE, AUTHOR });
      return [r.shotNote || '（未截图）', `画面已切到：${r.url}`, '', r.digest].join('\n');
    }
    default: throw new Error('未知工具 ' + name);
  }
}

function send(obj) { process.stdout.write(JSON.stringify(obj) + '\n'); }

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk;
  let idx;
  while ((idx = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
    if (line) handleLine(line);
  }
});
process.stdin.on('end', () => { if (buf.trim()) handleLine(buf.trim()); });

async function handleLine(line) {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (method === 'notifications/initialized' || method === 'notifications/cancelled' || id === undefined) return; // 通知不回
  try {
    if (method === 'initialize') {
      return send({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'agent-studio', version: '2.1.1' } } });
    }
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    if (method === 'tools/call') {
      const { name, arguments: a } = params || {};
      try {
        const text = await call(name, a || {});
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } });
      } catch (e) {
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: '错误：' + e.message }], isError: true } });
      }
    }
    return send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + method } });
  } catch (e) {
    return send({ jsonrpc: '2.0', id, error: { code: -32603, message: e.message || String(e) } });
  }
}
