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
  { name: 'studio_team', description: '同项目双工位共创。用精确项目 ID 和已登记的工位名。先 list 查看，收件人 claim 认领、submit 提交证据，派单方 accept 复核结案或 reject 退回。不会启动模型。', inputSchema: { type: 'object', properties: {
    project:{type:'string'}, author:{type:'string'}, op:{type:'string', enum:['list','claim','submit','accept','reject']},
    taskId:{type:'string'}, text:{type:'string'}, ref:{type:'string'}, all:{type:'boolean'}
  }, required:['project','author'] } },
  { name: 'studio_projects', description: 'List all projects in agent-studio (id, name, template, room count, open mark count).', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_templates', description: 'List the 6 project templates and 3 room types (canvas / desk / flow).', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_capabilities', description: 'List all unified actions and their arguments. Read this before invoking actions.', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_create_project', description: 'Create a new project. template: canvas / review / desk / flow / studio (work+learn) / study (learn only).', inputSchema: { type: 'object', properties: { name: { type: 'string' }, template: { type: 'string' }, description: { type: 'string' } }, required: ['name'] } },
  { name: 'studio_upload', description: 'Upload a local image (png/jpg/jpeg/gif/webp/svg, <=12MB) as a project asset for screenshot attachments. Pass file = absolute local path (or dataUrl). Returns the asset url (/p/<pid>/assets/...); attach it with studio_invoke agent.report {shots:[url]} / agent.ask {shots:[url]} when you have a screenshot — optional, never required; the rail shows it as a thumbnail.', inputSchema: { type: 'object', properties: { project: { type: 'string' }, file: { type: 'string' }, dataUrl: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_state', description: 'Read project state. Pass view=summary (tiny, recommended first) | room | atlas | reports | full. Accepts project id or partial name.', inputSchema: { type: 'object', properties: { project: { type: 'string' }, view: { type: 'string', enum: ['full', 'summary', 'room', 'atlas', 'reports'] }, roomId: { type: 'string' }, compact: { type: 'boolean' } }, required: ['project'] } },
  { name: 'studio_ui', description: 'Read machine-readable screen manifest: active room, camera, selection, room summaries (work/learn), and available controls.', inputSchema: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_invoke', description: 'Invoke a single unified action as an Agent (call studio_capabilities first for args). For 2+ ops use studio_batch instead. Supports canvas items/edges/zones/arrange, docs, checklist flow, atlas, notices, learning gate, reports (report.*), and prompt library (library.*).', inputSchema: { type: 'object', properties: { project: { type: 'string' }, action: { type: 'string' }, args: { type: 'object' }, author: { type: 'string' } }, required: ['project', 'action'] } },
  { name: 'studio_batch', description: 'Atomic transactional batch (1-60 ops): single HTTP round-trip, single disk write, single SSE push, full rollback on error. Set "as":"k1" on an op to reference its created ID later as "$k1".', inputSchema: { type: 'object', properties: { project: { type: 'string' }, ops: { type: 'array', items: { type: 'object', properties: { as: { type: 'string' }, action: { type: 'string' }, args: { type: 'object' } }, required: ['action'] } }, author: { type: 'string' } }, required: ['project', 'ops'] } },
  { name: 'studio_report', description: 'Declarative Living Report (replaces raw HTML reports). op=list|get|publish|patch|diff|decide|annotate|catalog|preset. catalog queries the 100-item handoff checklist (game/novel/engineering/collab); preset builds ready-to-publish report blocks.', inputSchema: { type: 'object', properties: { project: { type: 'string' }, op: { type: 'string', enum: ['list', 'get', 'publish', 'patch', 'diff', 'decide', 'annotate', 'catalog', 'preset'] }, domain: { type: 'string', enum: ['all', 'game', 'novel', 'engineering', 'collab'] }, q: { type: 'string' }, severity: { type: 'string' }, id: { type: 'string' }, reportId: { type: 'string' }, roomId: { type: 'string' }, title: { type: 'string' }, summary: { type: 'string' }, blocks: { type: 'array' }, blockId: { type: 'string' }, block: { type: 'object' }, rowId: { type: 'string' }, verdict: { type: 'string' }, choice: { type: 'string' }, text: { type: 'string' }, note: { type: 'string' }, from: { type: 'number' }, to: { type: 'number' }, placeCard: { type: 'boolean' }, author: { type: 'string' } }, required: ['op'] } },
  { name: 'studio_library', description: 'Cross-project self-growing Prompt Concept Library (with interactive offline mini-demos). op=list|get|upsert|mark. upsert accepts either items:[...] or a single term object.', inputSchema: { type: 'object', properties: { op: { type: 'string', enum: ['list', 'get', 'upsert', 'mark'] }, q: { type: 'string' }, group: { type: 'string' }, mastery: { type: 'string', enum: ['new', 'practicing', 'mastered'] }, id: { type: 'string' }, items: { type: 'array' }, term: { type: 'string' }, en: { type: 'string' }, aliases: { type: 'array' }, oneLiner: { type: 'string' }, everyday: { type: 'string' }, promptTemplate: { type: 'string' }, confusedWith: { type: 'string' }, whenToUse: { type: 'string' }, demoHtml: { type: 'string' }, notes: { type: 'string' }, author: { type: 'string' } }, required: ['op'] } },
  { name: 'studio_feedback', description: 'Fetch human feedback (kept/rejected items, open marks, reviews, living report decisions & annotations). Supports event-driven waitSeconds (0-20) and sinceRev without polling.', inputSchema: { type: 'object', properties: { waitSeconds: { type: 'integer', minimum: 0, maximum: 20 }, sinceRev: { type: 'integer' }, project: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_brief', description: 'Before room.create, use entryOnly to read project guide, shared areas and active agreements. Otherwise get full handoff.', inputSchema: { type: 'object', properties: { project: { type: 'string' },entryOnly:{type:'boolean'} }, required: ['project'] } },
  { name: 'studio_open', description: 'Reuse the existing project and sidebar. Once per meaningful milestone focus a tested result or comparison, not progress logs; set openView=true for standalone view link, launchBrowser=true to open OS browser.', inputSchema: { type: 'object', properties: { project: { type: 'string' }, roomId: { type: 'string' }, itemId: { type: 'string' }, docId: { type: 'string' }, openView: { type: 'boolean' }, launchBrowser: { type: 'boolean' }, message: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_export', description: 'Export project SPEC-OUT Markdown (overview, rooms, outputs, mark ledger, open issues, recent events).', inputSchema: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_board', description: 'On explicit board requests use once (changes viewpoint); for incremental results reuse the reviewed card. One-command showcase for the user: focus the project room, fit the board, take a whiteboard screenshot (headless Edge via playwright-core) and return the annotation digest (zones, cards with kept/rejected/reply status, open marks). Default answer to "show me the project" is this digest + the screenshot path.', inputSchema: { type: 'object', properties: { project: { type: 'string' }, room: { type: 'string' }, zone: { type: 'string' }, maxlen: { type: 'number' }, noShot: { type: 'boolean' } }, required: ['project'] } },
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
      return send({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'agent-studio', version: '2.1.0' } } });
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
