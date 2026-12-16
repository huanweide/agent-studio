/* agent工作室 · 前端（原生 JS，无依赖）
   结构：侧边栏（项目 → 工作区 → 当前工作区控件）+ 主区（画布 / 文档台 / 流程台）
   数据：窗口内的 S/PJ 只是服务端 state.json 的镜像；所有动作 POST 到 /api/projects/:id/action */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NS = 'http://www.w3.org/2000/svg';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const KIND_LABEL = { canvas: '画布', desk: '文档台', flow: '流程台' };
  const ST_LABEL = { idle: '待开始', running: '进行中', paused: '已暂停', done: '已完成', pending: '待开始' };
  const TOOL_LABEL = { select: '选择', hand: '抓手', pin: '批注', note: '便签', arrow: '连线' };

  let STUDIO = null;          // { studio, projects:[summary] }
  let TPL = { templates: [], roomKinds: [] };
  let PJ = null, S = null;
  let cam = { x: 0, y: 0, z: 1 }, camReady = false;
  let sel = new Set(), selEdge = null, tool = 'select';
  let panelOpen = localStorage.getItem('studio.panel') !== '0';
  let drag = null, pan = null, marq = null, connectFrom = null, spaceDown = false;
  let comp = null, popId = null, popAt = null, agentPopId = null, drawerOpen = false, modalOpen = false, lbItem = null;
  let lastUiSeq = -1, toastTimer = null, busy = false, deskDraft = '';
  let selectedTpl = 'canvas', selectedKind = 'canvas', selectedColor = '#5B4BD6', modalMd = '';
  const mmState = { sc: 1, ox: 0, oy: 0 };

  const els = {};
  ['sidebar', 'btn-collapse', 'btn-open-panel', 'main', 'stage', 'world', 'zones', 'edges', 'items', 'brand-name', 'brand-stats', 'btn-add-note',
    'agent-strip', 'demo-toggle', 'project-list', 'room-list', 'room-panel', 'btn-new-project', 'btn-new-room', 'btn-export', 'btn-help',
    'toolbar', 'minimap', 'zoom-label', 'zoom-in', 'zoom-out', 'zoom-fit', 'popover', 'composer', 'agent-pop', 'drawer', 'modal', 'modal-body',
    'modal-x', 'lightbox', 'lb-img', 'lb-cap', 'toast', 'marquee', 'file-input', 'view-desk', 'view-flow'].forEach((id) => {
    els[id.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = document.getElementById(id);
  });
  els.minimap = document.getElementById('minimap');

  // ---------------------------------------------------------------- 数据小工具
  const room = (id) => (S ? S.rooms.find((r) => r.id === id) : null);
  const activeRoom = () => (S ? room(S.ui.activeRoom) || S.rooms[0] : null);
  const itemById = (id) => {
    if (!S) return null;
    for (const r of S.rooms) { if (r.kind !== 'canvas') continue; const it = r.items.find((i) => i.id === id); if (it) return it; }
    return null;
  };
  const markById = (id) => {
    if (!S) return null;
    for (const r of S.rooms) { if (r.kind !== 'canvas') continue; const m = r.marks.find((x) => x.id === id); if (m) return m; }
    return null;
  };
  const openMarkCount = (st) => st.rooms.reduce((s, r) => s + (r.kind === 'canvas' ? r.marks.filter((m) => m.status === 'open').length : 0), 0);
  const itemName = (it) => (it ? (it.title || it.caption || (it.text || '').slice(0, 24) || it.id) : '');
  const estNoteH = (it) => {
    const w = Number(it.w) || 300;
    const perLine = Math.max(8, Math.floor((w - 30) / 13));
    const titleLines = it.title ? Math.ceil(String(it.title).length / Math.max(6, Math.floor((w - 30) / 14))) : 0;
    const textLines = it.text ? String(it.text).split('\n').reduce((s, ln) => s + Math.max(1, Math.ceil(ln.length / perLine)), 0) : 0;
    return Math.round(46 + titleLines * 21 + textLines * 21 + 26);
  };
  const itemH = (it) => (Number.isFinite(it.h) ? it.h : it.kind === 'note' ? (it._h || estNoteH(it)) : 280);
  const boxOf = (it) => ({ x: it.x, y: it.y, w: it.w || 240, h: itemH(it) });
  function markPos(mk) {
    if (mk.anchor && mk.anchor.itemId) {
      const it = itemById(mk.anchor.itemId);
      if (!it || it.deleted) return null;
      return { x: it.x + (mk.anchor.dx ?? 8), y: it.y + (mk.anchor.dy ?? 40) };
    }
    return { x: mk.anchor?.x ?? 0, y: mk.anchor?.y ?? 0 };
  }
  const stageRect = () => els.stage.getBoundingClientRect();
  const worldToScreen = (x, y) => { const r = stageRect(); return [r.left + x * cam.z + cam.x, r.top + y * cam.z + cam.y]; };
  const screenToWorld = (sx, sy) => { const r = stageRect(); return [(sx - r.left - cam.x) / cam.z, (sy - r.top - cam.y) / cam.z]; };
  const fmtTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso); if (isNaN(d)) return '';
    const p = (n) => String(n).padStart(2, '0');
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    return (sameDay ? '' : `${d.getMonth() + 1}/${d.getDate()} `) + `${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  // ---------------------------------------------------------------- 通信
  async function api(path, opts = {}) {
    const r = await fetch(path, { cache: 'no-store', ...opts });
    const ct = r.headers.get('content-type') || '';
    const j = ct.includes('json') ? await r.json() : await r.text();
    if (!r.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
    return j;
  }
  async function refreshStudio() {
    try {
      const j = await api('/api/studio');
      STUDIO = { studio: j.studio, projects: j.projects };
    } catch { /* 忽略轮询失败 */ }
  }
  function accept(payload) {
    if (!payload || !payload.state || !payload.project) return;
    PJ = payload.project; S = payload.state;
    if (S.ui.seq !== lastUiSeq) { lastUiSeq = S.ui.seq; applyUiFromState(); }
    render();
  }
  async function act(action, args = {}) {
    if (!PJ) return null;
    try {
      const j = await api(`/api/projects/${PJ.id}/action`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args }) });
      accept(j); return j;
    } catch (e) { toast('操作失败：' + e.message, 3200); return null; }
  }
  let uiSetTimer = null, uiSetPending = {};
  function scheduleUiSet(patch) {
    if (!PJ) return;
    Object.assign(uiSetPending, patch);
    clearTimeout(uiSetTimer);
    uiSetTimer = setTimeout(async () => {
      const body = uiSetPending; uiSetPending = {};
      if (!Object.keys(body).length || !PJ) return;
      try {
        await fetch(`/api/projects/${PJ.id}/action`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'ui.set', args: body }) });
      } catch { /* 忽略 */ }
    }, 280);
  }
  function sendVp() {
    if (!PJ || !els.stage.clientWidth) return;
    scheduleUiSet({ vp: { w: els.stage.clientWidth, h: els.stage.clientHeight } });
  }
  function applyUiFromState() {
    const u = S.ui;
    tool = u.tool || 'select';
    sel = new Set((u.selection || []).filter((id) => itemById(id)));
    if (u.cam && Number.isFinite(u.cam.x)) { cam = { x: u.cam.x, y: u.cam.y, z: u.cam.z }; camReady = true; }
    else camReady = false;
    if (u.openMarkId) {
      const mk = markById(u.openMarkId);
      if (mk) { popId = mk.id; popAt = null; } else { popId = null; els.popover.classList.add('hidden'); }
    } else if (popId) { popId = null; els.popover.classList.add('hidden'); }
  }
  function toast(msg, ms = 2400) {
    els.toast.textContent = msg; els.toast.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => els.toast.classList.add('hidden'), ms);
  }

  // ---------------------------------------------------------------- 弹窗
  function openModal(html) { modalOpen = true; els.modalBody.innerHTML = html; els.modal.classList.remove('hidden'); els.modalBody.scrollTop = 0; }
  function closeModal() { modalOpen = false; els.modal.classList.add('hidden'); }
  function captureInput() {
    const a = document.activeElement;
    if (a && a.id === 'doc-input') return { id: 'doc-input', ss: a.selectionStart, se: a.selectionEnd };
    return null;
  }
  function restoreInput(c) {
    if (!c) return;
    const a = document.getElementById(c.id);
    if (a) { a.focus(); try { a.setSelectionRange(c.ss, c.se) } catch { /* noop */ } }
  }

  // ---------------------------------------------------------------- 渲染
  function render() {
    if (!STUDIO) return;
    if (!PJ || !S) { renderNoProject(); return; }
    const r = activeRoom();
    document.body.className = `mode-${r.kind}` + (panelOpen ? '' : ' panel-closed');
    renderSidebar();
    const focus = captureInput();
    if (r.kind === 'canvas') renderCanvas(r);
    else if (r.kind === 'desk') renderDesk(r);
    else renderFlow(r);
    restoreInput(focus);
  }

  function renderNoProject() {
    document.body.className = 'mode-desk' + (panelOpen ? '' : ' panel-closed');
    els.brandName.textContent = 'agent工作室';
    els.brandStats.textContent = '还没有项目';
    renderSidebar();
    els.viewDesk.innerHTML = `<div class="tv-head"><h1>agent工作室</h1><span class="meta">项目工作空间</span></div>
      <div class="nv-page" style="max-width:720px;margin:0 auto;text-align:center;padding-top:48px">
        <h1 style="font-size:20px">还没有项目</h1>
        <p style="color:#6E6A5E;line-height:1.9;font-size:13.5px;margin:10px 0 20px">工作室的每个项目都是一个独立目录：一块或几块工作区（画布 / 文档台 / 流程台），<br>人和 LLM 读写同一份状态。新建一个项目，选个模板就能开始。</p>
        <button class="btn primary" data-open="new-project" style="padding:10px 20px;font-size:14px">+ 新建项目</button>
      </div>`;
  }

  function renderSidebar() {
    const cur = STUDIO.projects.find((p) => PJ && p.id === PJ.id);
    if (cur && S) { cur.name = PJ.name; cur.color = PJ.color; cur.openMarks = openMarkCount(S); cur.rooms = S.rooms.length; cur.description = PJ.description; cur.template = PJ.template; cur.demo = PJ.demo; }
    els.projectList.innerHTML = STUDIO.projects.length ? STUDIO.projects.map((p) => {
      const on = PJ && p.id === PJ.id;
      return `<div class="proj-row${on ? ' active' : ''}"><button class="lp-item${on ? ' active' : ''}" data-project="${esc(p.id)}" title="${esc(p.description || p.name)}"><span class="dot" style="background:${esc(p.color || '#5B4BD6')}"></span><span class="nm">${esc(p.name || p.id)}</span>${p.openMarks ? `<span class="badge">${p.openMarks}</span>` : ''}</button><button class="prj-more" data-edit-project="${esc(p.id)}" title="项目设置">⋯</button></div>`;
    }).join('') : '<div class="mempty">还没有项目。</div>';
    if (!PJ || !S) { els.roomList.innerHTML = ''; els.roomPanel.innerHTML = ''; return; }
    const act0 = activeRoom();
    els.roomList.innerHTML = S.rooms.map((r) => {
      const ic = { canvas: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="12" height="12" rx="2"/><path d="M9 20h10a2 2 0 002-2V9"/></svg>', desk: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7"/></svg>', flow: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M4 12h10M4 17h13"/><circle cx="18" cy="17" r="2"/></svg>' }[r.kind];
      let badge = '';
      if (r.kind === 'canvas') { const n = r.marks.filter((m) => m.status === 'open').length; if (n) badge = `<span class="badge">${n}</span>`; }
      else if (r.kind === 'desk') badge = `<span class="lp-hint">${r.docs.length}</span>`;
      else { const fl = r.flow; badge = `<span class="lp-hint">${fl.stages.filter((s) => s.status === 'done').length}/${fl.stages.length}</span>`; }
      return `<button class="lp-item${r.id === act0.id ? ' active' : ''}" data-act="room.open" data-args='${JSON.stringify({ roomId: r.id })}'><span class="ricon">${ic}</span><span class="nm">${esc(r.name)}</span>${badge}</button>`;
    }).join('');
    els.roomPanel.innerHTML = renderRoomPanel(act0);
  }

  function renderRoomPanel(r) {
    if (r.kind === 'canvas') {
      const open = r.marks.filter((m) => m.status === 'open');
      const trashN = r.items.filter((i) => i.deleted).length;
      return `<div class="lp-sec"><div class="lp-h">视角 <span class="lp-hint" style="margin-left:auto">点了飞过去</span></div>`
        + `<button class="lp-item zonei" data-act="view.fit">整板（适应全板）</button>`
        + r.zones.map((z) => `<button class="lp-item zonei" data-act="view.focusZone" data-args='${JSON.stringify({ zoneId: z.id })}'>${esc(z.name)}</button>`).join('')
        + `<button class="lp-item zonei" data-act="canvas.arrange">自动整理布局</button></div>`
        + `<div class="lp-sec"><div class="lp-h">待处理批注 <span class="cnt">${open.length}</span></div>`
        + (open.length ? open.map((m) => {
          const it = m.anchor && m.anchor.itemId ? itemById(m.anchor.itemId) : null;
          return `<div class="mrow" data-openmark="${m.id}"><div class="mt">${esc(m.text)}</div><div class="ma">${esc(m.authorName || '')}${it ? ' · 钉在「' + esc(itemName(it)).slice(0, 14) + '」' : ' · 画布便签'}</div></div>`;
        }).join('') : '<div class="mempty">没有欠账，干净。</div>') + '</div>'
        + `<div class="lp-sec"><button class="lp-link" data-open="trash">回收站 <b>${trashN}</b></button></div>`;
    }
    if (r.kind === 'desk') {
      return `<div class="lp-sec"><div class="lp-h">文档 <span class="lp-hint" style="margin-left:auto">${r.docs.length} 篇</span><button class="mini-btn" data-open="new-doc">+ 新建</button></div>`
        + (r.docs.length ? r.docs.map((d) => {
          const chars = d.blocks.reduce((s, b) => s + b.text.length, 0);
          return `<button class="nv-ch${d.id === r.activeDocId ? ' active' : ''}" data-act="doc.select" data-args='${JSON.stringify({ docId: d.id })}'><span class="tt">${esc(d.title)}</span><span class="qstate ${d.status}">${{ draft: '草稿', final: '定稿', locked: '已锁定' }[d.status]}</span><span class="lp-hint">${chars} 字</span></button>`;
        }).join('') : '<div class="mempty">还没有文档。</div>') + '</div>'
        + `<div class="lp-sec"><div class="sb-note">文档是一串有序段落：人在这里追加、定稿、锁定；LLM 用 <code>doc.append</code> / <code>doc.block.update</code> 写入，锁定后写不进。</div></div>`;
    }
    const fl = r.flow;
    const total = fl.stages.length;
    const doneN = fl.stages.filter((s) => s.status === 'done').length;
    const overall = total ? Math.round(fl.stages.reduce((s, x) => s + (x.status === 'done' ? 100 : x.progress || 0), 0) / total) : 0;
    let btns = '';
    if (fl.status === 'running') btns = `<button class="btn danger" data-act="flow.pause">暂停</button><button class="btn primary" data-act="flow.advance">下一阶段</button>`;
    else if (fl.status === 'paused') btns = `<button class="btn primary" data-act="flow.resume">继续</button><button class="btn" data-act="flow.advance">下一阶段</button>`;
    else if (fl.status === 'done') btns = `<button class="btn" data-act="flow.reset" data-confirm="重置全部阶段？">重置</button>`;
    else btns = `<button class="btn primary" data-act="flow.start">开始</button><button class="btn" data-act="flow.reset">重置</button>`;
    return `<div class="lp-sec"><div class="lp-h">流程控制 <span class="lp-hint" style="margin-left:auto">${ST_LABEL[fl.status]} · ${overall}%</span></div>`
      + `<div class="ctl" style="display:flex;gap:6px;padding:2px 6px 8px;flex-wrap:wrap">${btns}</div>`
      + `<div class="lp-h">阶段 <button class="mini-btn" data-open="add-stage">+ 添加</button></div>`
      + (fl.stages.length ? fl.stages.map((s, i) => `<button class="nv-ch" data-stage-scroll="${s.id}"><span class="lp-hint" style="width:16px">${i + 1}</span><span class="tt">${esc(s.name)}</span><span class="qstate ${s.status}">${ST_LABEL[s.status]}${s.status === 'running' || s.status === 'paused' ? ' ' + s.progress + '%' : ''}</span></button>`).join('') : '<div class="mempty">还没有阶段。</div>')
      + '</div><div class="lp-sec"><div class="sb-note">流程不会自己走：进度由人或 LLM 调 <code>flow.setProgress</code> / <code>flow.advance</code> 上报。</div></div>';
  }

  // ---------------------------------------------------------------- 画布渲染
  function applyCam() {
    els.world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`;
    els.zoomLabel.textContent = Math.round(cam.z * 100) + '%';
  }
  function contentBoxLocal(r) {
    const xs = [], ys = [], xe = [], ye = [];
    for (const it of r.items) { if (it.deleted) continue; xs.push(it.x); ys.push(it.y); xe.push(it.x + (it.w || 240)); ye.push(it.y + itemH(it)); }
    for (const m of r.marks) { if (m.anchor && m.anchor.itemId) continue; xs.push(m.anchor.x); ys.push(m.anchor.y); xe.push(m.anchor.x + 210); ye.push(m.anchor.y + 90); }
    if (!xs.length) return { x: 0, y: 0, w: 1200, h: 700 };
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(320, Math.max(...xe) - x), h: Math.max(240, Math.max(...ye) - y) };
  }
  function fitBoxLocal(box, maxZ = 1.05) {
    const sw = els.stage.clientWidth || 1200, sh = els.stage.clientHeight || 800;
    const padL = 24, padR = 24, padT = 70, padB = 96;
    const aw = Math.max(120, sw - padL - padR), ah = Math.max(120, sh - padT - padB);
    const z = clamp(Math.min(aw / Math.max(1, box.w), ah / Math.max(1, box.h)), 0.12, maxZ);
    cam = { z, x: padL + (aw - box.w * z) / 2 - box.x * z, y: padT + (ah - box.h * z) / 2 - box.y * z };
    camReady = true; applyCam(); scheduleUiSet({ cam });
  }
  function fitViewLocal() {
    const r = activeRoom(); if (!r || r.kind !== 'canvas') return;
    fitBoxLocal(contentBoxLocal(r));
  }
  function zoomAt(sx, sy, factor) {
    const r = stageRect();
    const lx = sx - r.left, ly = sy - r.top;
    const z2 = clamp(cam.z * factor, 0.1, 4), k = z2 / cam.z;
    cam.x = lx - (lx - cam.x) * k; cam.y = ly - (ly - cam.y) * k; cam.z = z2;
    applyCam(); scheduleUiSet({ cam });
  }
  function centerOnWorld(wx, wy, z) {
    const r = stageRect();
    cam.z = z || cam.z || 1;
    cam.x = (r.width / 2) - wx * cam.z;
    cam.y = (r.height / 2) - wy * cam.z;
    camReady = true; applyCam(); scheduleUiSet({ cam });
  }

  function renderCanvas(r) {
    if (!camReady) { cam = { x: 0, y: 0, z: 1 }; fitViewLocal(); } else applyCam();
    for (const id of [...sel]) { const it = itemById(id); if (!it || it.deleted) sel.delete(id); }
    const live = r.items.filter((i) => !i.deleted);
    const open = r.marks.filter((m) => m.status === 'open'), old = r.marks.filter((m) => m.status === 'old');
    els.brandName.textContent = PJ.name;
    els.brandStats.textContent = `${live.length} 张卡 · ${open.length} 待处理批注 · ${old.length} 已处理`;
    els.demoToggle.checked = !!PJ.demo;
    els.agentStrip.innerHTML = S.roster.map((a) => `<button class="avatar${a.status === 'working' ? ' working' : ''}" data-agent="${esc(a.id)}" style="background:${esc(a.color || '#7C5CFC')}" title="${esc(a.name)} · ${esc(a.role || '工位')}${a.status === 'working' ? ' · 工作中：' + esc(a.doing || '') : ' · 待命中'}">${esc(a.glyph || a.name.slice(0, 1))}</button>`).join('');
    els.zones.innerHTML = (r.zones || []).map((z) => `<div class="zone" style="left:${z.x}px;top:${z.y}px;width:${z.w}px;height:${z.h}px"><span class="zone-label" data-zone="${esc(z.id)}">${esc(z.name)}</span></div>`).join('');
    renderItems(r);
    renderEdges(r);
    syncToolbar();
    if (popId) { refreshPopover(); els.popover.classList.remove('hidden'); }
    if (agentPopId) renderAgentPop();
    if (drawerOpen) renderDrawer();
    if (lbItem) { const it = itemById(lbItem); if (it && !it.deleted) updateLightbox(it); else closeLightbox(); }
    drawMinimap(r);
  }
  function syncToolbar() {
    $$('#toolbar .tb').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  }
  function renderItems(r) {
    const working = new Set(S.roster.filter((a) => a.status === 'working' && a.itemId).map((a) => a.itemId));
    let html = '';
    for (const it of r.items) {
      if (it.deleted) continue;
      const selCls = sel.has(it.id) ? ' selected' : '';
      const conn = connectFrom === it.id ? ' connect-src' : '';
      const work = working.has(it.id) ? ' working' : '';
      const rej = it.review === 'rejected' ? ' rejected' : '';
      const rv = it.review === 'kept' ? '<span class="rv-badge kept">保留</span>' : it.review === 'rejected' ? '<span class="rv-badge rejected">不行</span>' : '';
      const acts = `<div class="hover-acts"><button data-hover="keep" data-id="${it.id}" title="保留这张">✓ 保留</button><button data-hover="reject" data-id="${it.id}" title="不行">✕ 不行</button><button data-hover="del" data-id="${it.id}" title="移入回收站（可恢复）">删</button></div>`;
      if (it.kind === 'image') {
        const thumb = it.asset
          ? `<img class="thumb" src="${esc(it.asset)}" alt="" draggable="false">`
          : `<div class="thumb ph" style="height:calc(100% - 44px)"><span>无图片（用 U 上传）</span></div>`;
        html += `<div class="card image${selCls}${conn}${work}${rej}" data-id="${it.id}" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h || 300}px">${rv}${acts}${thumb}<div class="cap">${it.ai ? '<span class="spark">✦</span>' : ''}<span>${esc(it.caption || '（无说明）')}</span></div></div>`;
      } else {
        html += `<div class="card note${it.ai ? '' : ' human'}${selCls}${conn}${work}${rej}" data-id="${it.id}" style="left:${it.x}px;top:${it.y}px;width:${it.w || 280}px">${rv}${acts}`
          + `<div class="note-head"><span>${esc(it.title || '便签')}</span><span class="spark">${it.ai ? '✦' : '✎'}</span></div>`
          + `<div class="note-text">${esc(it.text || '')}</div>`
          + `<div class="note-by">${it.ai ? '✦ ' : ''}${esc(it.author || '')}${it.role ? ' · ' + esc(it.role) : ''}</div></div>`;
      }
    }
    for (const mk of r.marks) {
      const p = markPos(mk); if (!p) continue;
      html += `<div class="card mark${mk.status === 'old' ? ' old' : ''}" data-mark="${mk.id}" style="left:${p.x}px;top:${p.y}px" title="点击查看线程 / 回复 / 关单">`
        + `<div class="mark-text">${esc(mk.text)}</div>`
        + `<div class="mark-meta"><span class="who">${esc(mk.authorName || (mk.author === 'human' ? '斯瑞' : 'Agent'))}</span><span class="mf ${mk.status}">${mk.status === 'open' ? '待处理' : '已处理 ✓'}</span></div></div>`;
    }
    els.items.innerHTML = html;
    // 便签高度自适应：量一遍实际高度，供连线 / 小地图用
    requestAnimationFrame(() => {
      const r2 = activeRoom(); if (!r2 || r2.kind !== 'canvas') return;
      let changed = false;
      for (const el of els.items.querySelectorAll('.card.note[data-id]')) {
        const it = itemById(el.dataset.id); if (!it) continue;
        const h = Math.round(el.offsetHeight); if (h && it._h !== h) { it._h = h; changed = true; }
      }
      if (changed) { renderEdges(r2); drawMinimap(r2); }
    });
  }
  function edgePath(a, b) {
    const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const dx = bc.x - ac.x;
    let x1, y1, x2, y2, cx1, cy1, cx2, cy2;
    if (Math.abs(dx) >= 80) {
      if (dx >= 0) { x1 = a.x + a.w; y1 = ac.y; x2 = b.x; y2 = bc.y; } else { x1 = a.x; y1 = ac.y; x2 = b.x + b.w; y2 = bc.y; }
      cx1 = x1 + (x2 - x1) * 0.45; cy1 = y1; cx2 = x2 - (x2 - x1) * 0.45; cy2 = y2;
    } else {
      if (bc.y >= ac.y) { x1 = ac.x; y1 = a.y + a.h; x2 = bc.x; y2 = b.y; } else { x1 = ac.x; y1 = a.y; x2 = bc.x; y2 = b.y + b.h; }
      cx1 = x1; cy1 = y1 + (y2 - y1) * 0.45; cx2 = x2; cy2 = y2 - (y2 - y1) * 0.45;
    }
    return `M${x1.toFixed(1)} ${y1.toFixed(1)} C${cx1.toFixed(1)} ${cy1.toFixed(1)} ${cx2.toFixed(1)} ${cy2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  function renderEdges(r) {
    const vis = new Map(r.items.filter((i) => !i.deleted).map((i) => [i.id, boxOf(i)]));
    let s = '';
    for (const e of r.edges) {
      const a = vis.get(e.from), b = vis.get(e.to); if (!a || !b) continue;
      const d = edgePath(a, b);
      s += `<path class="edge ${e.kind || 'arrow'}${selEdge === e.id ? ' sel' : ''}" d="${d}"/>`;
      s += `<path class="edge-hit" data-edge="${e.id}" d="${d}"/>`;
    }
    els.edges.innerHTML = s;
  }
  function paintSelection() {
    for (const el of els.items.querySelectorAll('.card[data-id]')) el.classList.toggle('selected', sel.has(el.dataset.id));
  }
  function paintConnectSrc() {
    for (const el of els.items.querySelectorAll('.card[data-id]')) el.classList.toggle('connect-src', el.dataset.id === connectFrom);
  }
  function drawMinimap(r) {
    const c = els.minimap; if (!c) return;
    const W = c.width, H = c.height, x = c.getContext('2d');
    x.clearRect(0, 0, W, H);
    const items = r.items.filter((i) => !i.deleted);
    if (!items.length) { x.fillStyle = '#C9C4B7'; x.font = '11px sans-serif'; x.fillText('空画布', 12, 20); return; }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const it of items) { const b = boxOf(it); minX = Math.min(minX, b.x); minY = Math.min(minY, b.y); maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h); }
    for (const mk of r.marks) { const p = markPos(mk); if (!p) continue; minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x + 210); maxY = Math.max(maxY, p.y + 80); }
    const sw = els.stage.clientWidth || 1200, sh = els.stage.clientHeight || 800;
    const vx = -cam.x / cam.z, vy = -cam.y / cam.z, vw = sw / cam.z, vh = sh / cam.z;
    minX = Math.min(minX, vx); minY = Math.min(minY, vy); maxX = Math.max(maxX, vx + vw); maxY = Math.max(maxY, vy + vh);
    const pad = 8, bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
    const sc = Math.min((W - pad * 2) / bw, (H - pad * 2) / bh);
    const ox = pad + ((W - pad * 2) - bw * sc) / 2 - minX * sc, oy = pad + ((H - pad * 2) - bh * sc) / 2 - minY * sc;
    mmState.sc = sc; mmState.ox = ox; mmState.oy = oy;
    for (const it of items) {
      const b = boxOf(it);
      x.fillStyle = it.kind === 'image' ? '#A39D8E' : it.ai ? '#9C93F0' : '#D8C48F';
      x.fillRect(ox + b.x * sc, oy + b.y * sc, Math.max(2, b.w * sc), Math.max(2, b.h * sc));
    }
    for (const mk of r.marks) { const p = markPos(mk); if (!p) continue; x.fillStyle = mk.status === 'open' ? '#E8608A' : '#D9BBC5'; x.fillRect(ox + p.x * sc, oy + p.y * sc, Math.max(2, 210 * sc), 4); }
    x.strokeStyle = '#6C63D9'; x.lineWidth = 1.2; x.strokeRect(ox + vx * sc, oy + vy * sc, vw * sc, vh * sc);
  }
  function minimapNav(e) {
    const r = els.minimap.getBoundingClientRect();
    const mx = (e.clientX - r.left) * (els.minimap.width / r.width), my = (e.clientY - r.top) * (els.minimap.height / r.height);
    const wx = (mx - mmState.ox) / (mmState.sc || 1), wy = (my - mmState.oy) / (mmState.sc || 1);
    const st = stageRect();
    cam.x = st.width / 2 - wx * cam.z; cam.y = st.height / 2 - wy * cam.z;
    applyCam(); scheduleUiSet({ cam });
  }

  // ---------------------------------------------------------------- 批注气泡
  function positionAt(el, sx, sy) {
    el.style.left = '0px'; el.style.top = '0px';
    const w = el.offsetWidth || 324, h = el.offsetHeight || 200;
    const minX = panelOpen ? 280 : 16;
    let x = sx + 14; if (x + w > window.innerWidth - 14) x = sx - w - 14;
    x = Math.max(minX, Math.min(x, window.innerWidth - w - 14));
    let y = Math.max(62, Math.min(sy - 12, window.innerHeight - h - 70));
    el.style.left = x + 'px'; el.style.top = y + 'px';
  }
  function closePopoverLocal() { popId = null; popAt = null; els.popover.classList.add('hidden'); }
  function closePopover() { closePopoverLocal(); scheduleUiSet({ openMarkId: null }); }
  function openPopover(id, at) {
    const mk = markById(id); if (!mk) return;
    popId = id;
    if (at) popAt = [at[0], at[1]]; else popAt = null;
    refreshPopover();
    els.popover.classList.remove('hidden');
    let sx, sy;
    const p = markPos(mk);
    if (popAt) { sx = popAt[0]; sy = popAt[1]; }
    else if (p) { const sc = worldToScreen(p.x + 215, p.y + 30); sx = sc[0]; sy = sc[1]; }
    else { sx = window.innerWidth / 2; sy = window.innerHeight / 2; }
    positionAt(els.popover, sx, sy);
    scheduleUiSet({ openMarkId: id });
  }
  function refreshPopover() {
    const mk = markById(popId); if (!mk) { closePopoverLocal(); return; }
    const ta = $('#pop-reply'); const keepFocus = ta && document.activeElement === ta; const keepVal = keepFocus ? ta.value : '';
    const it = mk.anchor && mk.anchor.itemId ? itemById(mk.anchor.itemId) : null;
    const anchorTxt = it ? `钉在「${esc(itemName(it)).slice(0, 30)}」` : '贴在画布空白处的便签';
    const reps = mk.replies.map((r) => `<div class="rep${r.author === 'human' ? ' me' : ''}"><b>${esc(r.authorName || (r.author === 'human' ? '斯瑞' : 'Agent'))}${r.author === 'human' ? '（你）' : ''} · ${fmtTime(r.at)}</b>${esc(r.text)}</div>`).join('');
    const hasAgentReply = mk.replies.some((r) => r.author === 'agent');
    els.popover.innerHTML = `<div class="pop-h"><span class="pop-who">${esc(mk.authorName || '')}</span><span class="pop-st ${mk.status}">${mk.status === 'open' ? '待处理' : '已处理'}</span><span style="color:#A39D8E;font-size:11px">${fmtTime(mk.createdAt)}</span><button class="pop-x" data-pop="close" title="关闭">×</button></div>`
      + `<div class="pop-text">${esc(mk.text)}</div><div class="pop-anchor">${anchorTxt}</div>`
      + (reps ? `<div class="pop-replies">${reps}</div>` : '')
      + (mk.status === 'open' ? `<div class="pop-input"><textarea class="pi" id="pop-reply" placeholder="回复…（Enter 发送，Shift+Enter 换行）"></textarea><button class="btn primary" data-pop="send">发送</button></div>` : '')
      + `<div class="pop-acts">${mk.status === 'open' ? `<button class="btn ok" data-pop="resolve">✓ 标记已处理</button><span class="pop-hint">${hasAgentReply ? '已回复，等你确认关单' : '等 Agent 接单 / 补充'}</span>` : `<button class="btn" data-pop="reopen">重新打开</button><span class="pop-hint">已关单 · 仍可查看</span>`}</div>`;
    if (keepFocus) { const t2 = $('#pop-reply'); if (t2) { t2.value = keepVal; t2.focus(); t2.setSelectionRange(keepVal.length, keepVal.length); } }
  }
  async function sendReply() {
    const ta = $('#pop-reply'); if (!ta || !popId || busy) return;
    const text = ta.value.trim(); if (!text) { ta.focus(); return; }
    busy = true;
    try { await act('mark.reply', { markId: popId, text }); }
    finally { busy = false; }
  }
  async function handlePop(what) {
    if (what === 'close') { closePopover(); return; }
    if (what === 'send') { sendReply(); return; }
    if (what === 'resolve' && popId) { await act('mark.resolve', { markId: popId }); return; }
    if (what === 'reopen' && popId) { await act('mark.reopen', { markId: popId }); return; }
  }

  // ---------------------------------------------------------------- 便签 / 批注编辑器
  function hideComposer() { comp = null; els.composer.classList.add('hidden'); }
  function openComposer(c) {
    if (popId) closePopover();
    comp = c;
    const forTxt = c.type === 'pin' ? (itemById(c.itemId) ? itemName(itemById(c.itemId)) : '') : '画布空白处';
    els.composer.innerHTML = `<div class="cmp-h"><span class="tag ${c.type === 'pin' ? '' : 'note'}">${c.type === 'pin' ? '批注' : '便签'}</span><span class="for">${esc(forTxt).slice(0, 26)}</span></div>`
      + `<textarea id="cmp-ta" placeholder="写下你的意见…（Ctrl+Enter 发送）"></textarea>`
      + `<div class="cmp-foot"><span class="hint">${c.type === 'pin' ? '钉在这张卡下方' : '贴在画布上'} · 演示开启时会自动回复</span><button class="btn ghost" data-cmp="cancel">取消</button><button class="btn primary" data-cmp="ok">贴上</button></div>`;
    els.composer.classList.remove('hidden');
    let sx = window.innerWidth / 2, sy = window.innerHeight / 2;
    if (c.type === 'pin' && c.itemId) {
      const it = itemById(c.itemId);
      if (it) { const b = boxOf(it); const p = worldToScreen(it.x + Math.min(b.w, 200), it.y + 40); sx = p[0]; sy = p[1]; }
    } else if (c.world) { const p = worldToScreen(c.world.x, c.world.y); sx = p[0]; sy = p[1]; }
    positionAt(els.composer, sx, sy);
    const ta = $('#cmp-ta'); if (ta) ta.focus();
  }
  async function submitComposer() {
    if (!comp || busy) return;
    const ta = $('#cmp-ta'); const text = (ta ? ta.value : '').trim();
    if (!text) { if (ta) ta.focus(); return; }
    busy = true;
    const c = comp;
    try {
      if (c.type === 'pin') await act('mark.create', { text, itemId: c.itemId });
      else await act('mark.create', { text, x: Math.round(c.world.x - 8), y: Math.round(c.world.y - 10) });
      hideComposer();
      await act('tool.set', { tool: 'select' });
      const demo = PJ && PJ.demo;
      toast(demo ? '已贴上，演示 Agent 马上接单' : '已贴上');
    } finally { busy = false; }
  }

  // ---------------------------------------------------------------- 工位 / 回收站 / 灯箱
  function renderAgentPop() {
    const a = S.roster.find((x) => x.id === agentPopId) || S.roster[0];
    if (!a) { closeAgentPop(); return; }
    els.agentPop.innerHTML = `<div class="ap-top"><span class="ap-av" style="background:${esc(a.color || '#7C5CFC')}">${esc(a.glyph || '工')}</span><div><div class="ap-name">${esc(a.name)}</div><div class="ap-role">${esc(a.role || '工位')}</div></div><span class="ap-st ${a.status === 'working' ? 'working' : ''}">${a.status === 'working' ? '工作中' : '待命中'}</span></div>`
      + `<div class="ap-doing">${a.doing ? esc(a.doing) : '现在没有在做的事。'}</div>`
      + (a.progress ? `<div class="ap-bar"><i style="width:${clamp(a.progress, 0, 100)}%"></i></div>` : '')
      + `<div style="display:flex;gap:6px;margin-top:10px">${a.itemId && itemById(a.itemId) ? `<button class="btn" data-focus-item="${esc(a.itemId)}">定位到它在看的卡</button>` : ''}<button class="btn ghost" data-agent-close="1">关闭</button></div>`
      + `<div class="ap-note">工位状态由 Agent 调 <code>agent.update</code> 上报（status / doing / itemId）；人点开只是查看。</div>`;
    els.agentPop.classList.remove('hidden');
  }
  function closeAgentPop() { agentPopId = null; els.agentPop.classList.add('hidden'); }
  function renderDrawer() {
    const r = activeRoom(); if (!r || r.kind !== 'canvas') return;
    const dead = r.items.filter((i) => i.deleted);
    els.drawer.innerHTML = `<div class="dr-h">回收站 <span class="lp-hint" style="font-weight:400">${dead.length} 张</span><button class="pop-x" data-open="trash">×</button></div>`
      + (dead.length ? dead.map((it) => `<div class="trash-row"><div class="th">${it.kind === 'image' && it.asset ? `<img src="${esc(it.asset)}" alt="">` : (it.kind === 'image' ? '图' : '便签')}</div><div class="tr-t">${esc(itemName(it))}</div><button class="btn" data-restore="${it.id}">恢复</button></div>`).join('') : '<div class="trash-empty">回收站是空的。</div>');
  }
  function toggleTrash() {
    drawerOpen = !drawerOpen;
    if (drawerOpen) { renderDrawer(); els.drawer.classList.remove('hidden'); } else els.drawer.classList.add('hidden');
  }
  function closeDrawer() { drawerOpen = false; els.drawer.classList.add('hidden'); }
  function openLightbox(id) {
    const it = itemById(id); if (!it) return;
    lbItem = id; updateLightbox(it); els.lightbox.classList.remove('hidden');
  }
  function updateLightbox(it) { els.lbImg.src = it.asset || ''; els.lbCap.textContent = it.caption || itName(it) || ''; }
  function closeLightbox() { lbItem = null; els.lightbox.classList.add('hidden'); els.lbImg.src = ''; }
  const itName = itemName;

  // ---------------------------------------------------------------- 文档台 / 流程台渲染
  function renderDesk(r) {
    els.brandName.textContent = PJ.name;
    const doc = r.docs.find((d) => d.id === r.activeDocId) || r.docs[0];
    els.brandStats.textContent = `${r.name} · ${r.docs.length} 篇文档`;
    if (!doc) {
      els.viewDesk.innerHTML = `<div class="tv-head"><h1>${esc(r.name)}</h1><span class="meta">文档台</span></div>
        <div class="nv-page" style="max-width:760px;margin:0 auto"><div class="nv-empty">还没有文档。<br>点左下「新建文档」，或让 LLM 调 <code>doc.create {title, text}</code>。</div></div>`;
      return;
    }
    const chars = doc.blocks.reduce((s, b) => s + b.text.length, 0);
    const locked = doc.status === 'locked';
    const stLabel = { draft: '草稿', final: '定稿', locked: '已锁定' }[doc.status] || doc.status;
    els.viewDesk.innerHTML = `<div class="tv-head"><h1>${esc(r.name)}</h1><span class="meta">文档台 · ${r.docs.length} 篇</span></div>
      <div class="desk-wrap"><div class="nv-page">
        <h1>${esc(doc.title)}</h1>
        <div class="sub"><span>${doc.blocks.length} 段 · ${chars} 字</span><span class="qstate ${doc.status}">${stLabel}</span><span>更新于 ${fmtTime(doc.updatedAt)}</span></div>
        <div class="body">${doc.blocks.length ? doc.blocks.map((b) => `<p>${esc(b.text)}</p>`).join('') : '<div class="nv-empty">空文档，从下面追加第一段。</div>'}</div>
        <div class="append">
          <textarea id="doc-input" placeholder="${locked ? '已锁定，先解锁再写' : '写一段，追加到文末（空行分段；Ctrl+Enter 发送）'}" ${locked ? 'disabled' : ''}>${esc(deskDraft)}</textarea>
          <div class="append-row">
            <span class="hint">${locked ? '已锁定：追加 / 改写 / 改名都会被服务端拒绝（423）' : '空行分段；人或 LLM 写的都进同一串段落'}</span>
            ${doc.status === 'draft' ? `<button class="btn" data-act="doc.setStatus" data-args='${JSON.stringify({ docId: doc.id, status: 'final' })}'>定稿</button>` : ''}
            ${locked ? `<button class="btn" data-act="doc.setStatus" data-args='${JSON.stringify({ docId: doc.id, status: 'draft' })}'>解锁</button>` : `<button class="btn" data-act="doc.setStatus" data-args='${JSON.stringify({ docId: doc.id, status: 'locked' })}' data-confirm="锁定后本文档将拒绝一切写入，确定？">锁定</button>`}
            <button class="btn primary" data-doc-append="1" ${locked ? 'disabled' : ''}>追加段落</button>
          </div>
          ${locked ? '<div class="lock-note">🔒 已锁定：LLM 的 doc.append / doc.block.update / doc.rename 都会返回 423，直到解锁。</div>' : ''}
        </div>
      </div>
      <div>
        <div class="panel"><h3>这份工作区怎么用</h3><p>文档 = 标题 + 有序段落。人在这里追加、定稿、锁定；LLM 通过 <code>doc.append</code>、<code>doc.block.update</code> 写同一份文档。</p><p>「锁定」是给已经验收的稿子上锁：锁定后任何写入都会被服务端拒绝。</p></div>
        <div class="panel" style="margin-top:12px"><h3>文档列表</h3>${r.docs.map((d) => `<button class="nv-ch${d.id === doc.id ? ' active' : ''}" data-act="doc.select" data-args='${JSON.stringify({ docId: d.id })}'><span class="tt">${esc(d.title)}</span><span class="qstate ${d.status}">${{ draft: '草稿', final: '定稿', locked: '已锁定' }[d.status]}</span></button>`).join('')}</div>
      </div></div>`;
  }
  async function docAppend(docId) {
    const ta = $('#doc-input'); if (!ta) return;
    const text = ta.value.trim(); if (!text) { ta.focus(); return; }
    const doc = activeRoom().docs.find((d) => d.id === docId);
    if (doc && doc.status === 'locked') { toast('文档已锁定，先解锁'); return; }
    deskDraft = text;
    const j = await act('doc.append', { docId, text });
    if (j) { deskDraft = ''; }
  }

  function renderFlow(r) {
    const fl = r.flow;
    const total = fl.stages.length, doneN = fl.stages.filter((s) => s.status === 'done').length;
    const overall = total ? Math.round(fl.stages.reduce((s, x) => s + (x.status === 'done' ? 100 : x.progress || 0), 0) / total) : 0;
    els.brandName.textContent = PJ.name;
    els.brandStats.textContent = `${r.name} · ${ST_LABEL[fl.status]} · ${doneN}/${total} 阶段`;
    let btns = '';
    if (fl.status === 'running') btns = `<button class="btn danger" data-act="flow.pause">暂停</button><button class="btn primary" data-act="flow.advance">下一阶段</button>`;
    else if (fl.status === 'paused') btns = `<button class="btn primary" data-act="flow.resume">继续</button><button class="btn" data-act="flow.advance">下一阶段</button>`;
    else if (fl.status === 'done') btns = `<button class="btn" data-act="flow.reset" data-confirm="重置全部阶段？">重置</button>`;
    else btns = `<button class="btn primary" data-act="flow.start">开始</button><button class="btn" data-act="flow.reset">重置</button>`;
    els.viewFlow.innerHTML = `<div class="tv-head"><h1>${esc(r.name)}</h1><span class="meta">流程台 · ${total} 个阶段 · ${doneN} 已完成</span></div>
      <div class="flow-wrap">
        <div class="panel" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;padding:12px 14px">
          <span class="qstate ${fl.status}">${ST_LABEL[fl.status]}</span>
          <div class="bar" style="flex:1;min-width:140px;height:8px;border-radius:999px;background:#E4E0D4;overflow:hidden"><i style="display:block;height:100%;width:${overall}%;background:#5B4BD6;border-radius:999px"></i></div>
          <span class="lp-hint">总进度 ${overall}%</span>
          <span style="display:flex;gap:6px">${btns}</span>
        </div>
        ${fl.stages.length ? fl.stages.map((s, i) => `<div class="stage-card ${s.status}" id="stage-${s.id}">
            <span class="stage-no">${s.status === 'done' ? '✓' : i + 1}</span>
            <div class="stage-body"><b>${esc(s.name)}</b>${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}<div class="stage-prog"><i style="width:${s.status === 'done' ? 100 : clamp(s.progress || 0, 0, 100)}%"></i></div></div>
            <div class="stage-r"><span class="qstate ${s.status}">${ST_LABEL[s.status]}${s.status === 'running' || s.status === 'paused' ? ' ' + (s.progress || 0) + '%' : ''}</span></div>
          </div>`).join('') : `<div class="panel flow-empty">还没有阶段。点侧栏「+ 添加」，或让 LLM 调 <code>flow.add {name, note}</code>。</div>`}
        <div class="panel" style="margin-top:14px"><h3>流程不会自己走</h3><p>进度只由显式调用推进：人或 LLM 调 <code>flow.setProgress {percent}</code>（到 100 自动完成并启动下一阶段）或 <code>flow.advance</code>；人这边只能开始 / 暂停 / 继续 / 重置。这样「谁做到哪一步、卡在哪」永远和真实状态一致。</p></div>
      </div>`;
  }
  function scrollToStage(id) {
    const el = document.getElementById('stage-' + id); if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.style.transition = 'box-shadow .2s'; el.style.boxShadow = '0 0 0 3px rgba(91,75,214,.35)';
    setTimeout(() => { el.style.boxShadow = ''; }, 900);
  }

  // ---------------------------------------------------------------- 项目切换 / 设置 / 弹窗
  async function switchProject(pid) {
    if (PJ && pid === PJ.id) return;
    try {
      const j = await api(`/api/projects/${pid}/state`);
      PJ = j.project; S = j.state; lastUiSeq = S.ui.seq;
      sel = new Set(); selEdge = null; connectFrom = null; popId = null; popAt = null; agentPopId = null; lbItem = null; deskDraft = '';
      closePopoverLocal(); hideComposer(); closeAgentPop(); closeLightbox(); closeDrawer();
      tool = S.ui.tool || 'select';
      if (S.ui.cam && Number.isFinite(S.ui.cam.x)) { cam = { x: S.ui.cam.x, y: S.ui.cam.y, z: S.ui.cam.z }; camReady = true; } else camReady = false;
      localStorage.setItem('studio.pid', pid);
      history.replaceState(null, '', '#' + pid);
      render();
      sendVp();
    } catch (e) { toast('打开项目失败：' + e.message); }
  }
  function openNewProject() {
    if (!TPL.templates.length) { toast('模板还没加载好'); return; }
    selectedTpl = TPL.templates[0].id;
    openModal(`<h2>新建项目</h2><p class="lead">选一个模板作为起点。模板只决定「初始建哪几个工作区 + 什么骨架内容」，之后用什么都行。</p>
      <div class="form-row"><label>项目名称</label><input type="text" id="np-name" placeholder="例如：官网着陆页改版" autofocus></div>
      <div class="form-row"><label>模板（5 选 1）</label><div class="tpl-grid" id="np-tpls">${TPL.templates.map((t, i) => `<button type="button" class="tpl-card${i === 0 ? ' on' : ''}" data-mact="tpl" data-tpl="${t.id}"><b><span class="t-dot" style="background:${t.color}"></span>${esc(t.name)}</b><span class="t-tag">${esc(t.tagline)}</span><span class="t-rooms">${esc((t.rooms || []).map((x) => x.name).join(' + '))}</span></button>`).join('')}</div></div>
      <div class="form-row"><label>简介（可选）</label><textarea id="np-desc" placeholder="一句话说清这个项目要产出什么"></textarea></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn primary" data-mact="create-project">创建并进入</button></div>`);
    const inp = $('#np-name'); if (inp) inp.focus();
  }
  function openNewRoom() {
    if (!PJ) { toast('先新建或进入一个项目'); return; }
    selectedKind = 'canvas';
    openModal(`<h2>新建工作区</h2><p class="lead">工作区是项目里的一块地方；同一个项目里可以有多个，各干各的。</p>
      <div class="form-row"><label>类型</label><div class="tpl-grid">${TPL.roomKinds.map((k, i) => `<button type="button" class="tpl-card${i === 0 ? ' on' : ''}" data-mact="kind" data-kind="${k.id}"><b><span class="t-dot" style="background:${k.id === 'canvas' ? '#5B4BD6' : k.id === 'desk' ? '#1D9E75' : '#C2501F'}"></span>${esc(k.name)}</b><span class="t-tag">${esc(k.tagline)}</span></button>`).join('')}</div></div>
      <div class="form-row"><label>名称（可留空）</label><input type="text" id="nr-name" placeholder="例如：第二块画布 / 需求文档 / 发布流程"></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn primary" data-mact="create-room">创建工作区</button></div>`);
  }
  function openProjectSettings(pid) {
    const p = STUDIO.projects.find((x) => x.id === pid); if (!p) return;
    selectedColor = p.color || '#5B4BD6';
    const colors = ['#5B4BD6', '#D6336C', '#1D9E75', '#C2501F', '#B8860B', '#2F6FEB', '#7A5C3E', '#3B372E'];
    openModal(`<h2>项目设置</h2>
      <div class="form-row"><label>名称</label><input type="text" id="ep-name" value="${esc(p.name || '')}"></div>
      <div class="form-row"><label>简介</label><textarea id="ep-desc">${esc(p.description || '')}</textarea></div>
      <div class="form-row"><label>颜色</label><div class="color-row">${colors.map((c) => `<button type="button" class="color-dot${c === selectedColor ? ' on' : ''}" data-mact="color" data-color="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div></div>
      <p class="lead" style="font-size:12px">项目 id <code>${esc(p.id)}</code> · 模板 ${esc(p.template || '')} · 目录 <code>studio-data/projects/${esc(p.id)}/</code></p>
      <div class="modal-acts"><button class="btn danger" data-mact="delete-project" data-pid="${esc(p.id)}" style="margin-right:auto">删除项目</button><button class="btn ghost" data-mact="cancel">取消</button><button class="btn primary" data-mact="save-project" data-pid="${esc(p.id)}">保存</button></div>`);
  }
  function openNewDoc() {
    if (!PJ) return;
    openModal(`<h2>新建文档</h2>
      <div class="form-row"><label>标题</label><input type="text" id="nd-title" placeholder="例如：改版说明" autofocus></div>
      <div class="form-row"><label>开头（可选，空行分段）</label><textarea id="nd-text"></textarea></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn primary" data-mact="create-doc">创建</button></div>`);
  }
  function openAddStage() {
    if (!PJ) return;
    openModal(`<h2>添加流程阶段</h2>
      <div class="form-row"><label>阶段名</label><input type="text" id="ns-name" placeholder="例如：素材收集" autofocus></div>
      <div class="form-row"><label>备注（可选）</label><input type="text" id="ns-note" placeholder="这个阶段要交什么"></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn primary" data-mact="add-stage">添加</button></div>`);
  }
  async function handleModalAct(action, el) {
    if (action === 'cancel') { closeModal(); return; }
    if (action === 'tpl') {
      selectedTpl = el.dataset.tpl;
      $$('#np-tpls .tpl-card').forEach((c) => c.classList.toggle('on', c.dataset.tpl === selectedTpl));
      return;
    }
    if (action === 'kind') {
      selectedKind = el.dataset.kind;
      $$('[data-mact="kind"]').forEach((c) => c.classList.toggle('on', c.dataset.kind === selectedKind));
      return;
    }
    if (action === 'color') {
      selectedColor = el.dataset.color;
      $$('.color-dot').forEach((c) => c.classList.toggle('on', c.dataset.color === selectedColor));
      return;
    }
    if (action === 'create-project') {
      const name = ($('#np-name') || {}).value || '';
      const description = ($('#np-desc') || {}).value || '';
      if (!name.trim()) { toast('请填写项目名称'); ($('#np-name') || {}).focus?.(); return; }
      try {
        const j = await api('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, template: selectedTpl, description }) });
        closeModal();
        await refreshStudio();
        if (STUDIO.projects.some((p) => p.id === j.project.id)) { PJ = null; await switchProject(j.project.id); }
        else { PJ = j.project; S = j.state; lastUiSeq = S.ui.seq; camReady = false; render(); }
        toast(`项目「${j.project.name}」已创建`);
      } catch (e) { toast('创建失败：' + e.message, 3200); }
      return;
    }
    if (action === 'create-room') {
      const name = ($('#nr-name') || {}).value || '';
      closeModal();
      await act('room.create', { kind: selectedKind, name: name.trim() });
      return;
    }
    if (action === 'save-project') {
      const name = ($('#ep-name') || {}).value || '';
      const description = ($('#ep-desc') || {}).value || '';
      if (!name.trim()) { toast('项目名不能为空'); return; }
      const pid = el.dataset.pid;
      try {
        await api(`/api/projects/${pid}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, description, color: selectedColor }) });
        closeModal(); await refreshStudio();
        if (PJ && PJ.id === pid) { const j = await api(`/api/projects/${pid}/state`); PJ = j.project; S = j.state; }
        render(); toast('已保存');
      } catch (e) { toast('保存失败：' + e.message); }
      return;
    }
    if (action === 'delete-project') {
      const pid = el.dataset.pid; const p = STUDIO.projects.find((x) => x.id === pid);
      if (!confirm(`删除项目「${p ? p.name : pid}」？\n整个项目目录会移进 studio-data/trash/，不会立刻销毁。`)) return;
      try {
        await api(`/api/projects/${pid}`, { method: 'DELETE' });
        closeModal();
        const wasCur = PJ && PJ.id === pid;
        if (wasCur) { PJ = null; S = null; }
        await refreshStudio();
        if (wasCur) {
          if (STUDIO.projects.length) await switchProject(STUDIO.projects[0].id);
          else render();
        } else render();
        toast('项目已移入 trash/');
      } catch (e) { toast('删除失败：' + e.message); }
      return;
    }
    if (action === 'create-doc') {
      const title = ($('#nd-title') || {}).value || ''; const text = ($('#nd-text') || {}).value || '';
      if (!title.trim()) { toast('请填写文档标题'); return; }
      closeModal(); deskDraft = '';
      await act('doc.create', { title: title.trim(), text });
      return;
    }
    if (action === 'add-stage') {
      const name = ($('#ns-name') || {}).value || ''; const note = ($('#ns-note') || {}).value || '';
      if (!name.trim()) { toast('请填写阶段名'); return; }
      closeModal();
      await act('flow.add', { name: name.trim(), note: note.trim() });
      return;
    }
    if (action === 'export-download') {
      const blob = new Blob([modalMd], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `SPEC-OUT-${PJ.id}.md`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000); return;
    }
    if (action === 'export-copy') {
      try { await navigator.clipboard.writeText(modalMd); toast('已复制'); } catch { toast('复制失败，请手动选中'); }
      return;
    }
  }

  // ---------------------------------------------------------------- 导出 / 帮助
  async function showExport() {
    if (!PJ) { toast('先进入一个项目'); return; }
    try {
      modalMd = await api(`/api/projects/${PJ.id}/export`, { headers: { Accept: 'text/markdown' } });
      openModal(`<h2>SPEC-OUT · ${esc(PJ.name)}</h2><p class="lead">从当前项目状态实时生成：概览 / 工作区 / 各工作区产出 / 批注台账 / 未决问题 / 最近事件。服务端同时写了一份到 <code>studio-data/projects/${esc(PJ.id)}/exports/SPEC-OUT-${esc(PJ.id)}.md</code>。</p>
        <div class="btnrow"><button class="btn primary" data-mact="export-download">下载 .md</button><button class="btn" data-mact="export-copy">复制全文</button><span class="lp-hint">${modalMd.length} 字符</span></div>
        <pre class="md">${esc(modalMd)}</pre>`);
    } catch (e) { toast('导出失败：' + e.message); }
  }
  function showHelp() {
    openModal(`<h2>运行说明</h2>
      <p class="lead">agent工作室：一个人 + 若干 LLM 共用的项目工作空间。不是聊天室，是"同一份磁盘状态，多个读写入口"。</p>
      <h3>整体形式</h3>
      <ul>
        <li><b>左侧栏</b>：项目列表（一级导航）→ 当前项目的工作区列表（二级）→ 当前工作区的控件与待处理批注（三级）。收起后主区左上角「›」展开。</li>
        <li><b>三个工作区类型</b>：<b>画布</b>（无限画布：图卡 / 便签 / 说明卡 / 连线 / 批注）、<b>文档台</b>（文档 = 有序段落，可追加 / 定稿 / 锁定）、<b>流程台</b>（阶段队列 + 进度，进度只由显式调用上报）。</li>
        <li><b>新建项目</b>：左上「项目 + 新建」→ 填名称选模板（空白画布 / 评审板 / 文档台 / 流程台 / 全功能工作区）。项目 = <code>studio-data/projects/&lt;id&gt;/</code> 一个目录。</li>
      </ul>
      <h3>画布快捷键</h3>
      <ul>
        <li><span class="kbd">V</span> 选择 · <span class="kbd">H</span> 抓手 · <span class="kbd">C</span> 批注（点一张卡）· <span class="kbd">N</span> 便签（点空白）· <span class="kbd">A</span> 连线（点两张卡）· <span class="kbd">U</span> 上传图片</li>
        <li>滚轮平移 · <code>Ctrl</code>+滚轮缩放 · 空格+拖平移 · <code>0</code>/<code>F</code> 适应全板 · <code>Del</code> 软删选中/连线 · <code>Esc</code> 取消</li>
        <li>卡片悬停右上角：<b>✓ 保留</b> / <b>✕ 不行</b> / <b>删</b>（删=软删，回收站可恢复）。双击图卡看大图。</li>
        <li>点粉色批注卡 → 线程气泡：看回复、回复（Enter）、<b>✓ 标记已处理</b>（open → old）/ 重新打开。Agent 回复不会自动关单。</li>
      </ul>
      <h3>人和 LLM 怎么共用同一份数据</h3>
      <p>每个动作（按钮点击 / 工具调用）都是一条 <code>action</code>：人 → <code>POST /api/projects/&lt;id&gt;/action</code>，Agent → <code>POST /api/projects/&lt;id&gt;/agent</code>，走同一个 <code>invoke()</code>，只是事件里记的 <code>actor</code> 不同。仅人可做的动作（关单 / 重开 / 文档锁定 / 流程开始暂停重置 / 删工作区）Agent 调会 403。</p>
      <h3>给 LLM 的三份清单（不用截图）</h3>
      <pre>node agent.mjs caps                      # 全部动作 + 参数（或 GET /api/capabilities）
node agent.mjs ui &lt;项目&gt;                  # 当前屏幕：活动工作区、相机、选中、每区摘要、可用控件（或 GET /api/projects/:id/ui）
node agent.mjs do &lt;项目&gt; item.add --kind=note --title=说明 --text=...   # 以 Agent 身份调动作</pre>
      <p>MCP：<code>mcp.mjs</code>（stdio）暴露 <code>studio_projects / studio_templates / studio_capabilities / studio_state / studio_ui / studio_invoke / studio_create_project / studio_export</code> 8 个工具。</p>
      <h3>数据存在哪</h3>
      <pre>studio-data/
  studio.json                      全局：名称、拥有者、项目 id 列表
  projects/&lt;pid&gt;/
    project.json                   项目元数据（名称 / 模板 / 简介 / 颜色 / 演示开关）
    state.json                     项目内容与 UI 状态（唯一内容真相）
    events.jsonl                   只追加的事件流水
    assets/                        上传 / 写入的图片
    exports/                       导出的 SPEC-OUT-*.md
  trash/                           被删项目的整目录备份</pre>
      <p>写入是原子写（临时文件 + rename）。要备份，直接复制 <code>studio-data/</code>。</p>
      <h3>边界</h3>
      <ul>
        <li>没有内置大模型、没有生图；「演示 Agent」只会在新批注后自动回复 + 加一张说明卡。</li>
        <li>流程不会自动推进；文档只支持段落级写入（没有富文本 / 行内编辑）。</li>
        <li>单机单人 + Agent：<code>state.ui</code> 是单例，无多人光标、无 CRDT、无全局撤销。</li>
      </ul>`);
  }
  function handleOpen(what) {
    if (what === 'new-project') openNewProject();
    else if (what === 'new-room') openNewRoom();
    else if (what === 'trash') { if (drawerOpen) closeDrawer(); else toggleTrash(); }
    else if (what === 'new-doc') openNewDoc();
    else if (what === 'add-stage') openAddStage();
  }

  // ---------------------------------------------------------------- 聚焦批注 / 批量动作
  async function focusMark(markId) {
    const mk = markById(markId); if (!mk) return;
    const roomOf = S.rooms.find((x) => x.kind === 'canvas' && x.marks.some((m) => m.id === markId));
    if (roomOf && roomOf.id !== activeRoom().id) await act('room.open', { roomId: roomOf.id });
    if (mk.anchor && mk.anchor.itemId) {
      const j = await act('view.focus', { itemId: mk.anchor.itemId });
      if (!j) return;
    } else {
      centerOnWorld(mk.anchor.x + 105, mk.anchor.y + 45, Math.max(cam.z, 0.9));
    }
    openPopover(markId, null);
  }
  async function handleHoverAction(h, id) {
    if (h === 'keep') await act('item.review', { id, verdict: 'kept' });
    else if (h === 'reject') await act('item.review', { id, verdict: 'rejected' });
    else if (h === 'del') await act('item.delete', { id });
  }
  async function runActEl(el) {
    if (el.disabled) return;
    if (el.dataset.confirm && !confirm(el.dataset.confirm)) return;
    let args = {};
    if (el.dataset.args) { try { args = JSON.parse(el.dataset.args); } catch { /* 坏参数当空 */ } }
    const action = el.dataset.act;
    if (action === 'doc.select') deskDraft = '';
    await act(action, args);
  }
  async function onFilePicked() {
    const f = els.fileInput.files && els.fileInput.files[0]; if (!f) return;
    try {
      const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(f); });
      if (!PJ) { toast('先进入一个项目'); return; }
      const up = await api(`/api/projects/${PJ.id}/upload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, dataUrl }) });
      const dim = await new Promise((res) => { const img = new Image(); img.onload = () => res({ w: img.naturalWidth || 240, h: img.naturalHeight || 300 }); img.onerror = () => res({ w: 240, h: 300 }); img.src = up.url; });
      const w = 240, h = clamp(Math.round(w * dim.h / Math.max(1, dim.w)), 120, 620);
      const r = stageRect();
      const cx = (r.width / 2 - cam.x) / cam.z, cy = (r.height / 2 - cam.y) / cam.z;
      await act('item.add', { kind: 'image', x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h, asset: up.url, caption: f.name.replace(/\.[a-z0-9]+$/i, '') });
      toast('图片已放入画布');
    } catch (e) { toast('上传失败：' + e.message, 3200); }
    finally { els.fileInput.value = ''; }
  }

  // ---------------------------------------------------------------- 交互：画布指针
  function startPan(e) {
    pan = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y };
    els.stage.classList.add('grabbing');
  }
  function onDown(e) {
    const r = activeRoom(); if (!r || r.kind !== 'canvas') return;
    if (e.target.closest('.hover-acts')) return;
    if (e.target.closest('#toolbar, #zoombar, #minimap-wrap')) return;
    if (e.button === 1 || tool === 'hand' || spaceDown) { if (e.button === 0 || e.button === 1) { startPan(e); e.preventDefault(); } return; }
    if (e.button !== 0) return;
    const w = screenToWorld(e.clientX, e.clientY);
    // 点线：选中
    const edgeEl = e.target.closest('[data-edge]');
    if (edgeEl && tool === 'select') { selEdge = (selEdge === edgeEl.dataset.edge) ? null : edgeEl.dataset.edge; renderEdges(r); return; }
    const markEl = e.target.closest('.card.mark');
    if (markEl && tool === 'select') { openPopover(markEl.dataset.mark, [e.clientX, e.clientY]); return; }
    const itemEl = e.target.closest('.card[data-id]');
    if (tool === 'pin') {
      if (itemEl) { openComposer({ type: 'pin', itemId: itemEl.dataset.id }); e.preventDefault(); }
      return;
    }
    if (tool === 'note') {
      // 点卡上就钉卡，点空白就贴空白
      if (itemEl) openComposer({ type: 'pin', itemId: itemEl.dataset.id });
      else openComposer({ type: 'note', world: { x: w[0], y: w[1] } });
      e.preventDefault(); return;
    }
    if (tool === 'arrow') {
      if (!itemEl) { if (connectFrom) { connectFrom = null; paintConnectSrc(); } return; }
      const id = itemEl.dataset.id;
      if (!connectFrom) { connectFrom = id; paintConnectSrc(); toast('再点另一张卡完成连线'); }
      else if (connectFrom === id) { connectFrom = null; paintConnectSrc(); toast('已取消连线'); }
      else { const from = connectFrom; connectFrom = null; paintConnectSrc(); act('edge.add', { from, to: id }).then(() => act('tool.set', { tool: 'select' })); toast('连好了'); }
      return;
    }
    // select 工具
    if (tool !== 'select') return;
    if (itemEl) {
      const id = itemEl.dataset.id;
      selEdge = null; renderEdges(r);
      if (e.shiftKey) {
        if (sel.has(id)) sel.delete(id); else sel.add(id);
        paintSelection(); scheduleUiSet({ selection: [...sel] }); return;
      }
      const wasSelected = sel.has(id);
      if (!wasSelected) { sel = new Set([id]); paintSelection(); scheduleUiSet({ selection: [...sel] }); }
      drag = { type: 'items', clientX: e.clientX, clientY: e.clientY, ids: [...sel], orig: {}, moved: false, collapseTo: (wasSelected && sel.size > 1) ? id : null };
      for (const sid of drag.ids) { const it = itemById(sid); if (it) drag.orig[sid] = { x: it.x, y: it.y }; }
      return;
    }
    // 空白：取消选中 + 框选
    if (sel.size) { sel.clear(); paintSelection(); scheduleUiSet({ selection: [] }); }
    selEdge = null; renderEdges(r);
    marq = { sx: e.clientX, sy: e.clientY, additive: e.shiftKey, w: 0, h: 0 };
  }
  function onMove(e) {
    if (pan) { cam.x = pan.cx + (e.clientX - pan.sx); cam.y = pan.cy + (e.clientY - pan.sy); applyCam(); return; }
    if (drag && drag.type === 'items') {
      const dx = (e.clientX - drag.clientX) / cam.z, dy = (e.clientY - drag.clientY) / cam.z;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
      if (!drag.moved) return;
      for (const id of drag.ids) {
        const el = els.items.querySelector(`.card[data-id="${id}"]`); const o = drag.orig[id]; if (!el || !o) continue;
        el.style.left = Math.round(o.x + dx) + 'px'; el.style.top = Math.round(o.y + dy) + 'px';
      }
      return;
    }
    if (marq) {
      marq.x = e.clientX; marq.y = e.clientY;
      const x = Math.min(marq.sx, e.clientX), y = Math.min(marq.sy, e.clientY), w = Math.abs(e.clientX - marq.sx), h = Math.abs(e.clientY - marq.sy);
      els.marquee.style.left = x + 'px'; els.marquee.style.top = y + 'px'; els.marquee.style.width = w + 'px'; els.marquee.style.height = h + 'px';
      els.marquee.classList.remove('hidden');
    }
  }
  async function onUp(e) {
    if (pan) { pan = null; els.stage.classList.remove('grabbing'); scheduleUiSet({ cam }); return; }
    if (drag && drag.type === 'items') {
      const d = drag; drag = null;
      if (!d.moved) { if (d.collapseTo) { sel = new Set([d.collapseTo]); paintSelection(); scheduleUiSet({ selection: [...sel] }); } return; }
      const dx = (e.clientX - d.clientX) / cam.z, dy = (e.clientY - d.clientY) / cam.z;
      const updates = [];
      for (const id of d.ids) { const o = d.orig[id]; if (!o) continue; const nx = Math.round(o.x + dx), ny = Math.round(o.y + dy); if (nx !== o.x || ny !== o.y) updates.push({ id, x: nx, y: ny }); }
      for (const u of updates) await act('item.update', u);
      scheduleUiSet({ selection: [...sel] });
      return;
    }
    if (marq) {
      const m = marq; marq = null; els.marquee.classList.add('hidden');
      if (Math.abs(e.clientX - m.sx) < 4 && Math.abs(e.clientY - m.sy) < 4) return;
      const r = activeRoom(); if (!r) return;
      const p1 = screenToWorld(Math.min(m.sx, e.clientX), Math.min(m.sy, e.clientY));
      const p2 = screenToWorld(Math.max(m.sx, e.clientX), Math.max(m.sy, e.clientY));
      const hit = new Set(m.additive ? sel : []);
      for (const it of r.items) {
        if (it.deleted) continue; const b = boxOf(it);
        if (b.x < p2[0] && b.x + b.w > p1[0] && b.y < p2[1] && b.y + b.h > p1[1]) hit.add(it.id);
      }
      sel = hit; paintSelection(); scheduleUiSet({ selection: [...sel] });
    }
  }

  // ---------------------------------------------------------------- 事件绑定
  function setToolLocal(t) {
    if (t === 'image') { els.fileInput.value = ''; els.fileInput.click(); return; }
    if (t === tool) return;
    act('tool.set', { tool: t });
  }
  function bind() {
    // 侧栏
    els.btnCollapse.addEventListener('click', () => { panelOpen = false; document.body.classList.add('panel-closed'); try { localStorage.setItem('studio.panel', '0'); } catch {} sendVp(); });
    els.btnOpenPanel.addEventListener('click', () => { panelOpen = true; document.body.classList.remove('panel-closed'); try { localStorage.setItem('studio.panel', '1'); } catch {} sendVp(); });
    els.btnNewProject.addEventListener('click', openNewProject);
    els.btnNewRoom.addEventListener('click', openNewRoom);
    els.btnExport.addEventListener('click', showExport);
    els.btnHelp.addEventListener('click', showHelp);
    els.modalX.addEventListener('click', closeModal);
    els.modal.addEventListener('pointerdown', (e) => { if (e.target === els.modal) closeModal(); });
    els.lightbox.addEventListener('click', closeLightbox);
    els.demoToggle.addEventListener('change', async () => {
      const on = els.demoToggle.checked;
      const j = await act('project.demo', { on });
      if (j) toast(on ? '演示 Agent 已开启：新批注会自动回复 + 加说明卡' : '演示 Agent 已关闭：批注留给真实 LLM（HTTP / CLI / MCP）');
    });
    els.btnAddNote.addEventListener('click', () => {
      const r = activeRoom(); if (!r || r.kind !== 'canvas') return;
      const st = stageRect(); const w = screenToWorld(st.left + st.width / 2, st.top + st.height / 2);
      openComposer({ type: 'note', world: { x: w[0], y: w[1] } });
    });
    // 工具条
    $$('#toolbar .tb').forEach((b) => b.addEventListener('click', () => setToolLocal(b.dataset.tool)));
    // 缩放
    $('#zoom-in').addEventListener('click', () => zoomAt(stageRect().left + stageRect().width / 2, stageRect().top + stageRect().height / 2, 1.2));
    $('#zoom-out').addEventListener('click', () => zoomAt(stageRect().left + stageRect().width / 2, stageRect().top + stageRect().height / 2, 1 / 1.2));
    $('#zoom-fit').addEventListener('click', () => act('view.fit', {}));
    // 小地图
    let mmDrag = false;
    els.minimap.addEventListener('pointerdown', (e) => { mmDrag = true; minimapNav(e); e.preventDefault(); });
    window.addEventListener('pointermove', (e) => { if (mmDrag) minimapNav(e); });
    window.addEventListener('pointerup', () => { if (mmDrag) { mmDrag = false; scheduleUiSet({ cam }); } });
    // 画布指针
    els.stage.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    els.stage.addEventListener('dblclick', (e) => {
      const it = e.target.closest('.card.image[data-id]'); if (it) openLightbox(it.dataset.id);
    });
    els.stage.addEventListener('wheel', (e) => {
      if (!activeRoom() || activeRoom().kind !== 'canvas') return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0018));
      else { cam.x -= e.deltaX; cam.y -= e.deltaY; applyCam(); scheduleUiSet({ cam }); }
    }, { passive: false });
    els.fileInput.addEventListener('change', onFilePicked);
    // 键盘
    window.addEventListener('keydown', (e) => {
      const t = e.target; const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (typing) {
        if (e.key === 'Escape') { if (comp) hideComposer(); else if (modalOpen) closeModal(); else t.blur(); return; }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          if (t.id === 'cmp-ta') { e.preventDefault(); submitComposer(); }
          else if (t.id === 'doc-input') { e.preventDefault(); const doc = activeRoom().docs.find((d) => d.id === activeRoom().activeDocId); if (doc) docAppend(doc.id); }
          else if (t.id === 'pop-reply') { e.preventDefault(); sendReply(); }
        } else if (e.key === 'Enter' && !e.shiftKey && t.id === 'pop-reply') { e.preventDefault(); sendReply(); }
        return;
      }
      if (modalOpen) { if (e.key === 'Escape') closeModal(); return; }
      const r = activeRoom(); const onCanvas = r && r.kind === 'canvas';
      if (onCanvas) {
        const k = e.key.toLowerCase();
        const map = { v: 'select', h: 'hand', c: 'pin', n: 'note', a: 'arrow', u: 'image' };
        if (map[k]) { e.preventDefault(); setToolLocal(map[k]); return; }
        if (e.key === '0' || k === 'f') { e.preventDefault(); act('view.fit', {}); return; }
        if (e.key === '+' || e.key === '=') { zoomAt(stageRect().left + stageRect().width / 2, stageRect().top + stageRect().height / 2, 1.15); return; }
        if (e.key === '-') { zoomAt(stageRect().left + stageRect().width / 2, stageRect().top + stageRect().height / 2, 1 / 1.15); return; }
        if (e.key === ' ') { spaceDown = true; e.preventDefault(); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          if (selEdge) { const id = selEdge; selEdge = null; act('edge.delete', { id }); return; }
          if (sel.size) { const ids = [...sel]; (async () => { for (const id of ids) await act('item.delete', { id }); })(); }
          return;
        }
      }
      if (e.key === 'Escape') {
        if (comp) hideComposer();
        else if (popId) closePopover();
        else if (connectFrom) { connectFrom = null; paintConnectSrc(); }
        else if (onCanvas && tool !== 'select') setToolLocal('select');
        else if (sel.size) { sel.clear(); paintSelection(); scheduleUiSet({ selection: [] }); }
      }
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') { spaceDown = false; if (!pan) els.stage.classList.remove('grabbing'); } });
    window.addEventListener('resize', () => { applyCam(); sendVp(); });
    // 输入跟踪
    document.addEventListener('input', (e) => { if (e.target && e.target.id === 'doc-input') deskDraft = e.target.value; });
    // 点击委托
    document.addEventListener('click', (e) => {
      const t = e.target;
      const hb = t.closest('[data-hover]'); if (hb) { handleHoverAction(hb.dataset.hover, hb.dataset.id); return; }
      const popBtn = t.closest('[data-pop]'); if (popBtn) { handlePop(popBtn.dataset.pop); return; }
      const cmpBtn = t.closest('[data-cmp]'); if (cmpBtn) { if (cmpBtn.dataset.cmp === 'ok') submitComposer(); else hideComposer(); return; }
      const docApp = t.closest('[data-doc-append]'); if (docApp) { const doc = activeRoom().docs.find((d) => d.id === activeRoom().activeDocId); if (doc) docAppend(doc.id); return; }
      const mact = t.closest('[data-mact]'); if (mact) { handleModalAct(mact.dataset.mact, mact); return; }
      const open = t.closest('[data-open]'); if (open) { handleOpen(open.dataset.open); return; }
      const ed = t.closest('[data-edit-project]'); if (ed) { openProjectSettings(ed.dataset.editProject); return; }
      const proj = t.closest('[data-project]'); if (proj) { if (PJ && proj.dataset.project === PJ.id) return; closeDrawer(); switchProject(proj.dataset.project); return; }
      const om = t.closest('[data-openmark]'); if (om) { focusMark(om.dataset.openmark); return; }
      const rs = t.closest('[data-restore]'); if (rs) { act('item.restore', { id: rs.dataset.restore }); return; }
      const stg = t.closest('[data-stage-scroll]'); if (stg) { scrollToStage(stg.dataset.stageScroll); return; }
      const ag = t.closest('[data-agent]'); if (ag) { agentPopId = ag.dataset.agent; renderAgentPop(); return; }
      const agc = t.closest('[data-agent-close]'); if (agc) { closeAgentPop(); return; }
      const fi = t.closest('[data-focus-item]'); if (fi) { closeAgentPop(); act('view.focus', { itemId: fi.dataset.focusItem }); return; }
      const zl = t.closest('.zone-label'); if (zl) { act('view.focusZone', { zoneId: zl.dataset.zone }); return; }
      const da = t.closest('[data-act]'); if (da) { runActEl(da); return; }
    });
  }

  // ---------------------------------------------------------------- 轮询 / 启动
  async function poll() {
    if (!PJ || !S || drag || marq || pan) return;
    try {
      const j = await api(`/api/projects/${PJ.id}/state`);
      if (j.state.meta.rev !== S.meta.rev || j.state.ui.seq !== lastUiSeq || j.project.updatedAt !== PJ.updatedAt) {
        const seqChanged = j.state.ui.seq !== lastUiSeq || j.state.ui.activeRoom !== S.ui.activeRoom;
        PJ = j.project; S = j.state;
        if (seqChanged) { lastUiSeq = S.ui.seq; applyUiFromState(); }
        render();
      }
    } catch { /* 服务重启空窗 */ }
  }
  async function boot() {
    if (!panelOpen) document.body.classList.add('panel-closed');
    bind();
    try {
      const [s, t] = await Promise.all([api('/api/studio'), api('/api/templates')]);
      STUDIO = { studio: s.studio, projects: s.projects };
      TPL = t;
    } catch (e) {
      document.body.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font-size:14px;color:#6E6A5E;background:#EFEDE6">连不上服务（8780）——在 agent-studio 目录跑 <code style="margin:0 4px">node server.mjs</code> 再刷新</div>`;
      return;
    }
    const want = (location.hash || '').replace('#', '') || localStorage.getItem('studio.pid') || (STUDIO.projects[0] && STUDIO.projects[0].id);
    if (want && STUDIO.projects.some((p) => p.id === want)) { PJ = null; await switchProject(want); }
    else if (STUDIO.projects.length) { PJ = null; await switchProject(STUDIO.projects[0].id); }
    else { PJ = null; S = null; render(); }
    setInterval(poll, 900);
    setInterval(async () => { await refreshStudio(); if (!PJ || !S) render(); }, 5000);
  }
  boot();
})();
