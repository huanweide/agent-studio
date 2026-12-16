#!/usr/bin/env node
// agent工作室 · MCP 服务（stdio，换行分隔 JSON-RPC 2.0）
// 配进 MCP 客户端：{ "mcpServers": { "agent-studio": { "command": "node", "args": ["<绝对路径>/mcp.mjs"] } } }
const BASE = process.env.STUDIO_URL || 'http://127.0.0.1:8780';
const AUTHOR = process.env.STUDIO_AUTHOR || 'MCP Agent';

const TOOLS = [
  { name: 'studio_projects', description: '列出工作室里的全部项目（id、名称、模板、工作区数、未处理批注数）。', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_templates', description: '列出 5 个项目模板和 3 种工作区类型（canvas / desk / flow）。', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_capabilities', description: '列出全部动作（action）及参数说明。做任何操作前先读它，或直接尝试 studio_invoke。', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_create_project', description: '新建项目。template: canvas（空白画布）/ review（评审板）/ desk（文档台）/ flow（流程台）/ studio（全功能）。', inputSchema: { type: 'object', properties: { name: { type: 'string' }, template: { type: 'string' }, description: { type: 'string' } }, required: ['name'] } },
  { name: 'studio_state', description: '读某个项目的完整状态（rooms / items / marks / docs / flow / roster / ui）。项目参数可写 id 或名称的一部分。', inputSchema: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_ui', description: '读某个项目当前的机器可读屏幕清单：活动工作区、相机、选中、每区摘要、当前可用控件及其 action+args。不需要看截图。', inputSchema: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'] } },
  { name: 'studio_invoke', description: '以 Agent 身份调用一个动作（加卡、写批注、回复、写文档、报流程进度、改工位等）。人与 Agent 共用同一套动作；仅人可做的动作（关单/重开/锁定文档/开始暂停流程/删工作区）会返回 403。', inputSchema: { type: 'object', properties: { project: { type: 'string' }, action: { type: 'string' }, args: { type: 'object' }, author: { type: 'string' } }, required: ['project', 'action'] } },
  { name: 'studio_export', description: '导出项目的 SPEC-OUT Markdown（概览 / 工作区 / 产出 / 批注台账 / 未决问题 / 最近事件）。', inputSchema: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'] } },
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
async function resolve(ref) {
  if (!ref) throw new Error('缺少 project 参数');
  const { projects } = await http('GET', '/api/studio');
  const list = projects.filter((p) => !p.error);
  let p = list.find((x) => x.id === ref);
  if (!p) { const m = list.filter((x) => (x.name || '').includes(ref)); if (m.length === 1) p = m[0]; else if (m.length > 1) throw new Error(`项目名匹配到多个：${m.map((x) => x.id).join(', ')}`); }
  if (!p) throw new Error(`找不到项目 ${ref}；现有：${list.map((x) => x.id + '(' + x.name + ')').join('、') || '无'}`);
  return p;
}

async function call(name, a = {}) {
  switch (name) {
    case 'studio_projects': {
      const j = await http('GET', '/api/studio');
      return j.projects.map((p) => `${p.id}  ${p.name}  [${p.template}]  工作区 ${p.rooms} · 待处理批注 ${p.openMarks}`).join('\n') || '（还没有项目）';
    }
    case 'studio_templates': {
      const j = await http('GET', '/api/templates');
      return j.templates.map((t) => `${t.id}  ${t.name} — ${t.tagline}（初始：${t.rooms.map((r) => r.name + '[' + r.kind + ']').join(' + ')}）`).join('\n') + '\n工作区类型：' + j.roomKinds.map((k) => `${k.id}(${k.name})`).join(' / ');
    }
    case 'studio_capabilities': {
      const j = await http('GET', '/api/capabilities');
      return j.capabilities.map((c) => `${c.action}${c.actor === 'human' ? ' [仅人]' : ''} — ${c.desc} | 参数 ${Object.keys(c.args || {}).join(',') || '无'}`).join('\n');
    }
    case 'studio_create_project': {
      const j = await http('POST', '/api/projects', { name: a.name, template: a.template || 'canvas', description: a.description || '', asAgent: true, author: AUTHOR });
      return `已创建项目「${j.project.name}」 id=${j.project.id} 模板=${j.project.template} 工作区=${j.state.rooms.map((r) => r.name).join('、')}`;
    }
    case 'studio_state': {
      const p = await resolve(a.project);
      const j = await http('GET', `/api/projects/${p.id}/state`);
      return JSON.stringify({ project: j.project, state: j.state });
    }
    case 'studio_ui': {
      const p = await resolve(a.project);
      const j = await http('GET', `/api/projects/${p.id}/ui`);
      return JSON.stringify(j);
    }
    case 'studio_invoke': {
      const p = await resolve(a.project);
      const j = await http('POST', `/api/projects/${p.id}/agent`, { action: a.action, args: a.args || {}, author: a.author || AUTHOR });
      return `✓ ${a.action} 已执行\nresult: ${JSON.stringify(j.result).slice(0, 1200)}`;
    }
    case 'studio_export': {
      const p = await resolve(a.project);
      const r = await fetch(`${BASE}/api/projects/${p.id}/export`);
      return await r.text();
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
      return send({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'agent-studio', version: '1.0.0' } } });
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
