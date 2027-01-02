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
  let cameraMode='fit';
  let cam = { x: 0, y: 0, z: 1 }, camReady = false;
  let sel = new Set(), selEdge = null, tool = 'select';
  const storedPanel = (() => { try { return localStorage.getItem('studio.panel.v2'); } catch { return null; } })();
  let panelOpen = storedPanel === '1';
  let drag = null, pan = null, marq = null, connectFrom = null, spaceDown = false, interactiveItemId = null;
  let comp = null, popId = null, popAt = null, agentPopId = null, drawerOpen = false, drawerMode = 'closed', modalOpen = false, lbItem = null;
  let railClosed = (() => { try { return localStorage.getItem('studio.rail.v2') !== '1'; } catch { return true; } })();
  let railView = null, railCat = 'all';
  let trashMode = false, trashHot = false;
  let lastUiSeq = -1, lastNavSeq = -1, bootedUiHash = null, reloadingUi = false, toastTimer = null, busy = false, deskDraft = '';
  let selectedTpl = 'canvas', selectedKind = 'canvas', selectedSection = 'work', selectedColor = '#5B4BD6', modalMd = '';
  // 空间融合筛选（localStorage 记住）+ 产出总览筛选
  let spaceFilter = (() => { try { return localStorage.getItem('studio.space') || 'all'; } catch { return 'all'; } })();
  if (!['all', 'work', 'learn'].includes(spaceFilter)) spaceFilter = 'all';
  let outputsOpen = false, outAuthor = 'all', outKind = 'all', outReview = 'all', outQuery = '';
  let atlasOpen = false, atlasSel = null;
  let mmOpen = false, mmZoom = 1, mmPan = { x: 0, y: 0 }, mmDrag = null, mmCollapsed = new Set();
  const mmState = { sc: 1, ox: 0, oy: 0 };

  const els = {};
  ['sidebar', 'sb-backdrop', 'btn-collapse', 'btn-open-panel', 'main', 'stage', 'world', 'zones', 'edges', 'items', 'brand-name', 'brand-stats', 'btn-add-note',
    'agent-strip', 'project-list', 'room-list-work', 'room-list-learn', 'room-panel', 'btn-new-project', 'btn-new-work-room', 'btn-new-learn-room', 'btn-brief', 'btn-export', 'btn-help',
    'toolbar', 'minimap', 'zoom-label', 'zoom-in', 'zoom-out', 'zoom-one', 'zoom-fit', 'nav-banner', 'popover', 'composer', 'agent-pop', 'drawer', 'modal', 'modal-body',
    'agent-rail', 'ar-body', 'ar-count', 'ar-collapse', 'ar-open', 'ar-open-helper',
    'modal-x', 'lightbox', 'lb-img', 'lb-cap', 'lb-close', 'lb-prev', 'lb-next', 'toast', 'marquee', 'file-input', 'view-desk', 'view-flow', 'btn-trash', 'trash-bar', 'ctx-menu',
    'sb-pulse', 'open-panel-out-dot', 'btn-new-space-room', 'space-tabs', 'btn-theme', 'btn-owner-av', 'sb-owner-img', 'btn-mindmap', 'mindmap-panel', 'mm-sub', 'mm-stage', 'mm-canvas', 'mm-links', 'mm-nodes', 'mm-close', 'mm-expand', 'mm-collapse', 'mm-zout', 'mm-zval', 'mm-zin', 'mm-zfit', 'btn-atlas', 'btn-atlas-n', 'atlas-panel', 'atlas-close', 'atlas-sub', 'atlas-stats', 'atlas-stage', 'atlas-links', 'atlas-cols', 'atlas-side', 'btn-outputs', 'btn-outputs-n', 'outputs-panel', 'out-close', 'out-sub', 'out-search', 'out-kind', 'out-review', 'out-count', 'out-authors', 'out-list'].forEach((id) => {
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
  // L1（2027-01-01）：批注高度估算与 server 同公式——多条长批注按实际高度堆叠，不再固定 114
  const estMarkH = (t) => 46 + Math.ceil(String(t || '').length / 11) * 23;
  const markStackOffset = (room, mk) => {
    const sibs = room.marks.filter((m) => m.anchor?.itemId === mk.anchor?.itemId);
    const k = sibs.findIndex((m) => m.id === mk.id);
    return sibs.slice(0, Math.max(0, k)).reduce((s, m) => s + estMarkH(m.text) + 8, 0);
  };
  const itemH = (it) => (Number.isFinite(it.h) ? it.h : it.kind === 'note' ? (it._h || estNoteH(it)) : 280);
  const boxOf = (it) => ({ x: it.x, y: it.y, w: it.w || 240, h: itemH(it) });
  function markPos(mk) {
    if (mk.anchor && mk.anchor.itemId) {
      const it = itemById(mk.anchor.itemId);
      if (!it || it.deleted) return null;
      return {x:it.x+(it.w||240)+18,y:it.y+markStackOffset(activeRoom(),mk)};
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

  // ---------------------------------------------------------------- 产出 / 作者归属
  const KIND_OUT_LABEL = { note: '便签', image: '图片', preview: '交互页面', svg: '思维导图', doc: '文档' };
  const OUT_REVIEW_LABEL = { none: '未标记', kept: '已保留', rejected: '已否定' };
  const DOC_STATUS_LABEL = { draft: '草稿', final: '定稿', locked: '已锁定' };
  function rosterByName(name) { return ((S && S.roster) || []).find((a) => a.name === name) || null; }
  function hashColor(name) {
    const palette = ['#5B4BD6', '#1D9E75', '#C2501F', '#B8860B', '#2F6FEB', '#D6336C', '#7A5C3E', '#3B7A8C'];
    let h = 0; for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return palette[h % palette.length];
  }
  function authorColor(name) { const a = rosterByName(name); return a ? (a.color || '#5B4BD6') : hashColor(name); }
  function authorGlyph(name) { const a = rosterByName(name); return (a && a.glyph) || String(name || '?').slice(0, 1); }
  // ---------------- 16 张可爱工位圆形头像（Agent 自动分配，人类/工位可随时切换）
  const AVATAR_NAMES = [
    '青砚·架构','白猫·前端','赤狐·算法','萌兔·测试',
    '极客熊·后端','玄武·运维','飞羽·文档','萌趣·创意',
    '柴犬·协作','熊猫·数据','考拉·调试','企鹅·存储',
    '灵猴·研发','织梦兽·体验','仓鼠·执行','小蜜蜂·调度'
  ];
  const AVATAR_POOL = AVATAR_NAMES.map((label, i) => ({ url: `/avatars/${String(i + 1).padStart(2, '0')}.png`, label }));
  function ownerAvatarUrl() {
    try { return localStorage.getItem('studio.ownerAvatar') || '/avatars/09.png'; } catch { return '/avatars/09.png'; }
  }
  function hashAvatarUrl(name) {
    let h = 0; for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_POOL[h % AVATAR_POOL.length].url;
  }
  function agentAvatarUrl(a) {
    if (a && a.avatar) return a.avatar;
    return hashAvatarUrl(a ? a.name : '');
  }
  function isHumanName(name) {
    const owner = (STUDIO && STUDIO.studio && STUDIO.studio.owner) || '';
    return name === '本人' || name === '我' || name === '主人' || (owner && name === owner);
  }
  function avatarUrlForName(name) {
    const a = rosterByName(name);
    if (a) return agentAvatarUrl(a);
    if (isHumanName(name)) return ownerAvatarUrl();
    return hashAvatarUrl(name);
  }
  function applyTheme(t) {
    const dark = t === 'dark';
    document.documentElement.classList.toggle('theme-dark', dark);
    if (els.btnTheme) {
      els.btnTheme.textContent = dark ? '☀️' : '🌙';
      els.btnTheme.title = dark ? '切回暖纸浅色风格' : '切换为深空黑青风格';
    }
    try { localStorage.setItem('studio.theme', dark ? 'dark' : 'light'); } catch { /* 忽略 */ }
  }
  function initTheme() {
    let saved = 'light';
    try { saved = localStorage.getItem('studio.theme') || 'light'; } catch { /* 忽略 */ }
    applyTheme(saved);
  }
  function openAvatarPicker(targetAgentId = null) {
    const cur = targetAgentId
      ? agentAvatarUrl(((S && S.roster) || []).find((x) => x.id === targetAgentId))
      : ownerAvatarUrl();
    const whoLabel = targetAgentId
      ? (((S && S.roster) || []).find((x) => x.id === targetAgentId)?.name || '工位')
      : '我（主人）';
    openModal(`<h2>切换头像 · ${esc(whoLabel)}</h2>
      <p class="lead">从 16 个 AI 工位头像里挑一个（点击立即生效）。</p>
      <div class="av-pick-grid">${AVATAR_POOL.map((av) =>
        `<button type="button" class="av-pick-item${av.url === cur ? ' on' : ''}" data-pick-av="${esc(av.url)}" data-pick-target="${esc(targetAgentId || '')}">
          <img src="${esc(av.url)}" alt="${esc(av.label)}" loading="lazy">
          <span>${esc(av.label)}</span>
        </button>`).join('')}</div>`);
    $$('[data-pick-av]', els.modalBody).forEach((b) => {
      b.onclick = async () => {
        const url = b.dataset.pickAv;
        const tid = b.dataset.pickTarget;
        closeModal();
        if (tid) {
          await act('agent.update', { id: tid, avatar: url });
          toast('已更换工位头像');
        } else {
          try { localStorage.setItem('studio.ownerAvatar', url); } catch { /* 忽略 */ }
          if (els.sbOwnerImg) els.sbOwnerImg.src = url;
          render();
          toast('已更换我的头像');
        }
      };
    });
  }
  function authorAvatar(name, cls = '') {
    const n = String(name || '未记名');
    const url = avatarUrlForName(n);
    return `<span class="by-av av-photo ${cls}" style="background:${esc(authorColor(n))}" title="产出者：${esc(n)}"><img src="${esc(url)}" alt="${esc(n)}" loading="lazy"></span>`;
  }
  // 产出总览：画布卡片（便签/图片/交互页/导图）+ 文档台文档；作者取 item.author（旧数据兜底），确认人取 reviewBy
  function collectOutputs() {
    if (!S) return [];
    const out = [];
    for (const r of S.rooms) {
      if (r.kind === 'canvas') {
        for (const it of r.items) {
          if (it.deleted) continue;
          const author = it.author || (it.by === 'human' ? '我' : '未记名');
          out.push({
            id: it.id, roomId: r.id, roomName: r.name, kind: it.kind,
            title: itemName(it), text: String(it.text || it.caption || '').replace(/\s+/g, ' ').slice(0, 120),
            author, by: it.by || (it.ai ? 'agent' : 'human'), ai: !!it.ai,
            review: it.review === 'kept' || it.review === 'rejected' ? it.review : 'none', reviewBy: it.reviewBy || '', reviewAt: it.reviewAt || '',
            at: it.createdAt || '', locatable: true,
          });
        }
      } else if (r.kind === 'desk') {
        for (const d of r.docs) {
          const author = d.author || '未记名';
          out.push({
            id: d.id, roomId: r.id, roomName: r.name, kind: 'doc',
            title: d.title, text: `${d.blocks.length} 段 · ${d.blocks.reduce((s, b) => s + b.text.length, 0)} 字`,
            author, by: d.by || 'agent', ai: false,
            docStatus: d.status || 'draft', review: 'none',
            reviewBy: '', reviewAt: d.updatedAt || '', at: d.updatedAt || d.createdAt || '', locatable: false,
          });
        }
      }
    }
    out.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    return out;
  }
  function outputsByAuthor(name) { return collectOutputs().filter((o) => o.author === name); }
  function agentStats(name) {
    const outs = outputsByAuthor(name);
    const reports = ((S && S.roster) || []).filter((a) => a.name === name && a.report).length;
    return { outputs: outs.length, kept: outs.filter((o) => o.review === 'kept').length, rejected: outs.filter((o) => o.review === 'rejected').length, reports };
  }
  function outReviewChip(o, short = false) {
    if (o.kind === 'doc') {
      const ds = o.docStatus || 'draft';
      const label = DOC_STATUS_LABEL[ds] || ds;
      return `<span class="out-rv ${esc(ds)}" title="文档状态：${esc(label)}">${esc(label)}</span>`;
    }
    if (o.review !== 'kept' && o.review !== 'rejected') return '';
    const label = OUT_REVIEW_LABEL[o.review] || o.review;
    const who = o.reviewBy ? (short ? '·' + o.reviewBy : ' · ' + o.reviewBy) : '';
    return `<span class="out-rv ${esc(o.review)}" title="可选标记：${esc(label)}${o.reviewBy ? '（' + esc(o.reviewBy) + ' 标记）' : ''}${o.reviewAt ? ' ' + fmtTime(o.reviewAt) : ''}">${esc(label)}${esc(who)}</span>`;
  }
  function outRowHtml(o, compact = false) {
    const kind = KIND_OUT_LABEL[o.kind] || o.kind;
    return `<div class="out-row${compact ? ' compact' : ''}" data-out-id="${esc(o.id)}">
      <span class="out-kind ${esc(o.kind)}">${esc(kind)}</span>
      <div class="out-main">
        <div class="out-rowtitle" title="${esc(o.title)}">${esc(o.title || '（未命名）')}</div>
        <div class="out-subline">${authorAvatar(o.author, 'xs')}<span class="out-author">${esc(o.author)}</span>${o.ai ? '<span class="out-ai">AI</span>' : ''}<span class="out-dot">·</span><span class="out-room">${esc(o.roomName)}</span>${o.text ? `<span class="out-snip">${esc(o.text)}</span>` : ''}</div>
      </div>
      ${outReviewChip(o, compact)}
      ${o.locatable ? `<button class="ar-btn out-loc" data-out-focus="${esc(o.id)}">定位</button>` : ''}
    </div>`;
  }

  // ---------------------------------------------------------------- 通信
  async function api(path, opts = {}) {
    const r = await fetch(path, { cache: 'no-store', ...opts });
    const ct = r.headers.get('content-type') || '';
    const j = ct.includes('json') ? await r.json() : await r.text();
    if (!r.ok) {
      // v1.5.0：工作室的 409/错误回执带 explain（为什么）/ hint（怎么办）/ noticeId（落在右栏的提醒）
      const err = new Error((j && j.error) || ('HTTP ' + r.status));
      err.status = r.status;
      if (j && typeof j === 'object') { err.explain = j.explain || ''; err.hint = j.hint || ''; err.noticeId = j.noticeId || ''; err.practice=j.practice; }
      throw err;
    }
    return j;
  }
  async function refreshStudio() {
    try {
      const j = await api('/api/studio');
      STUDIO = { studio: j.studio, projects: j.projects };
      if (j.liveNav) {
        if (lastNavSeq === -1) lastNavSeq = j.liveNav.seq || 0;
        else if ((j.liveNav.seq || 0) > lastNavSeq) {
          lastNavSeq = j.liveNav.seq;
          handleLiveNav(j.liveNav);
        }
      }
    } catch { /* 忽略轮询失败 */ }
  }
  async function handleLiveNav(nav) {
    if (!nav || !nav.projectId) return;
    if (!PJ || PJ.id !== nav.projectId) {
      PJ = null;
      await switchProject(nav.projectId);
    } else {
      await poll(true);
    }
    if (nav.openViewUrl) showNavBanner(nav.message || 'Agent 为你打开了独立预览视图', nav.openViewUrl);
    else if (nav.message) toast(nav.message, 3000);
  }
  function showNavBanner(msg, url) {
    if (!els.navBanner) return;
    els.navBanner.innerHTML = `<span class="nb-msg">${esc(msg)}</span><a class="btn primary" href="${esc(url)}" target="_blank" rel="noopener" style="text-decoration:none">打开新窗口 ↗</a><button class="pop-x" data-nav-close="1" title="关闭">×</button>`;
    els.navBanner.classList.remove('hidden');
  }
  // A3（2027-01-01）：切换、动作回复、定时刷新、实时通知统一走 acceptState——
  // 先核对项目与本次会话，再按数据版本处理：旧 rev 不覆盖新 rev；同版本仍可应用（新提醒/界面序号）；
  // force 用于显式重建基线（切换项目、SSE 重连、服务重启恢复旧存档）。
  function acceptState(payload, { force = false } = {}) {
    if (!payload || !payload.state || !payload.project) return false;
    if (PJ && payload.project.id !== PJ.id) return false; // 甲乙项目不串状态
    const rev = payload.state.meta?.rev || 0;
    const curRev = S?.meta?.rev || 0;
    if (!force && PJ && S && rev < curRev) return false; // 旧响应迟到：不得回跳
    PJ = payload.project; S = payload.state;
    if (S.ui.seq !== lastUiSeq) { lastUiSeq = S.ui.seq; applyUiFromState(); }
    return true;
  }
  function accept(payload) { return acceptState(payload); }
  // v2.0 撤销/重做命令栈 + SSE 流句柄 + 视口剔除
  const undoStack = [];
  const redoStack = [];
  let sseSource = null;
  let ssePid = null;
  let cullRaf = 0;

  function captureUndo(action, args) {
    if (!S || !PJ) return null;
    if (action === 'canvas.arrange') {
      // L2：整体排版可撤销——记录所有卡片排版前坐标,undo 批量恢复
      const room = activeRoom();
      if (!room || room.kind !== 'canvas') return null;
      const ops = room.items.filter((i) => !i.deleted).map((i) => ({ action: 'item.update', args: { id: i.id, x: i.x, y: i.y } }));
      if (!ops.length) return null;
      return { label: '整体排版', undo: { ops }, redo: { action, args: { ...args } } };
    }
    if (action === 'item.update' && args.id) {
      const it = itemById(args.id);
      if (!it) return null;
      const undoArgs = { id: it.id };
      const fields = ['x', 'y', 'w', 'h', 'title', 'text', 'summary', 'caption', 'color', 'compact', 'pill'];
      let hasDiff = false;
      for (const f of fields) {
        if (Object.hasOwn(args, f)) {
          undoArgs[f] = it[f];
          hasDiff = true;
        }
      }
      if (!hasDiff) return null;
      return {
        label: `修改「${it.title || it.id}」`,
        undo: { action: 'item.update', args: undoArgs },
        redo: { action, args: { ...args } },
      };
    }
    if (action === 'item.delete' && args.id) {
      return { label: '删除卡片', undo: { action: 'item.restore', args: { id: args.id } }, redo: { action: 'item.delete', args: { id: args.id } } };
    }
    if (action === 'item.restore' && args.id) {
      return { label: '恢复卡片', undo: { action: 'item.delete', args: { id: args.id } }, redo: { action: 'item.restore', args: { id: args.id } } };
    }
    return null;
  }

  async function runUndo() {
    const entry = undoStack[undoStack.length - 1];
    if (!entry || !PJ) { toast('没有可撤销的操作'); return; }
    // L2:支持批量 ops(整体排版撤销)
    const steps = entry.undo.ops || [entry.undo];
    for (const stp of steps) { const res = await act(stp.action, stp.args, { fromUndo: true }); if (!res) return; }
    undoStack.pop();
    redoStack.push(entry);
    toast('↺ 已撤销：' + entry.label, 1800);
  }
  async function runRedo() {
    const entry = redoStack[redoStack.length - 1];
    if (!entry || !PJ) { toast('没有可重做的操作'); return; }
    const steps = entry.redo.ops || [entry.redo];
    for (const stp of steps) { const res = await act(stp.action, stp.args, { fromUndo: true }); if (!res) return; }
    redoStack.pop();
    undoStack.push(entry);
    toast('↻ 已重做：' + entry.label, 1800);
  }
  // L2(2027-01-01):整理先预览——显示移动计划/分区/视角影响,应用才落盘;409 提示重新预览
  async function previewArrange() {
    const r = activeRoom();
    if (!r || r.kind !== 'canvas') return toast('请先打开一个画布工作区');
    let p;
    try {
      const j = await api(`/api/projects/${PJ.id}/action`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'canvas.arrange', args: { roomId: r.id, preview: true } }) });
      if (!j?.ok) return;
      p = j.result;
    } catch (e) { return toast('预览失败：' + e.message); }
    openModal(`<h2>整理预览（${p.mode} 模式）</h2>
      <p class="lead">将移动 <b>${p.moves.length}</b> 张卡片 · ${p.zones?.length ? `生成/更新 ${p.zones.length} 个自动分区（手工分区保留）` : '不生成分区'} · ${p.cam ? '视角将自动适应全板' : '保留当前视角'}</p>
      <p class="lead" style="color:var(--muted)">应用后可 Ctrl+Z 撤销。若他人改动画布会要求重新预览。</p>
      <div style="display:flex;gap:8px;margin-top:10px">
        <button id="arr-apply" class="lp-item zonei" style="flex:1;justify-content:center">应用整理</button>
        <button id="arr-cancel" class="lp-item zonei" style="flex:1;justify-content:center">取消</button>
      </div>`);
    document.getElementById('arr-cancel').onclick = closeModal;
    document.getElementById('arr-apply').onclick = async () => {
      closeModal();
      const res = await act('canvas.arrange', { roomId: r.id, expectedRev: S.meta.rev });
      if (res) toast('✓ 已按预览整理');
    };
  }

  async function act(action, args = {}, opts = {}) {
    if (!PJ) return null;
    const rec = !opts.fromUndo ? captureUndo(action, args) : null;
    const target=PJ.id, ticket=switchSeq, origin=activeRoom()?.id;
    try {
      const j = await api(`/api/projects/${target}/action`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args }) });
      if(PJ?.id!==target || ticket!==switchSeq)return null;
      if (rec) { undoStack.push(rec); if (undoStack.length > 50) undoStack.shift(); redoStack.length = 0; }
      // A3：动作回包按版本接收——迟到旧回包不回跳界面（result 语义仍返回给调用方）
      if (acceptState(j)) render();
      return j;
    } catch (e) {
      if(PJ?.id!==target || ticket!==switchSeq)return null;
      if(e.practice && origin===activeRoom()?.id){
        practiceNav.offer(e.practice,{stageId:args.stageId,rail:action==='agent.taskDone'});
        poll(true);
        return null;
      }
      const tip = e.hint || e.explain || '';
      toast('操作失败：' + e.message + (tip ? '｜' + tip : ''), 4600);
      poll(true); // 失败动作已落工作室提醒（notice），刷新一次让右栏马上看到
      return null;
    }
  }
  const pendingViews=new Map(),viewWrites=new Map();
  let switchSeq=0;
  function flushView(pid){
    const pending=pendingViews.get(pid);
    if(!pending)return viewWrites.get(pid);
    clearTimeout(pending.timer);pendingViews.delete(pid);
    const write=Promise.resolve(viewWrites.get(pid)).then(()=>api('/api/projects/'+pid+'/action',{
      method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'ui.set',args:pending.patch})
    })).catch(()=>toast('视角保存失败，请检查服务')).finally(()=>{if(viewWrites.get(pid)===write)viewWrites.delete(pid)});
    viewWrites.set(pid,write);return write;
  }
  function scheduleUiSet(patch){
    if(!PJ)return;
    if(patch.cam){
      cameraMode=patch.cameraMode||'manual';
      patch.cameraMode=cameraMode;
    }
    const pid=PJ.id,entry=pendingViews.get(pid)||{patch:{}};
    Object.assign(entry.patch,structuredClone(patch));
    clearTimeout(entry.timer);entry.timer=setTimeout(()=>flushView(pid),220);
    pendingViews.set(pid,entry);
  }
  addEventListener('pagehide',()=>{for(const pid of pendingViews.keys())flushView(pid)});
  function sendVp() {
    if (!PJ || !els.stage.clientWidth) return;
    scheduleUiSet({ vp: { w: els.stage.clientWidth, h: els.stage.clientHeight } });
  }
  function applyUiFromState() {
    const u = S.ui;
    cameraMode=u.cam ? u.cameraMode||'manual' : 'fit';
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
  window.StudioToast = toast;

  // ---------------------------------------------------------------- 弹窗
  function openModal(html) { modalOpen = true; els.modalBody.innerHTML = html; els.modal.classList.remove('hidden'); els.modalBody.scrollTop = 0; }
  function closeModal() { modalOpen = false; els.modal.classList.add('hidden'); }
  // F1（2027-01-01）：弹窗可见性统一判定——元素不存在（已移除的旧面板）一律视为关闭，缺失不得再劫持快捷键
  function panelHidden(id) {
    const el = document.getElementById(id);
    return !el || el.classList.contains('hidden');
  }
  function captureInput() {
    const a = document.activeElement;
    if (a?.matches('.stage-chk')) return {stage:a.closest('.stage-card').id};
    if (a && a.id === 'doc-input') return { id: 'doc-input', ss: a.selectionStart, se: a.selectionEnd };
    return null;
  }
  function restoreInput(c) {
    if (!c) return;
    if (c.stage) return document.getElementById(c.stage)?.querySelector('.stage-chk')?.focus({preventScroll:true});
    const a = document.getElementById(c.id);
    if (a) { a.focus(); try { a.setSelectionRange(c.ss, c.se) } catch { /* noop */ } }
  }

  // 画布背景：项目 meta.background（图片/动图 gif；外链 url 或本地上传 asset）。GIF 交给 CSS 背景自己动。
  function applyCanvasBg() {
    const el = els.stage; if (!el) return;
    const bg = S && S.meta && S.meta.background;
    const src = bg && (bg.url || bg.asset);
    if (!src) {
      el.style.backgroundImage = ''; el.style.backgroundSize = ''; el.style.backgroundRepeat = ''; el.style.backgroundPosition = '';
      el.classList.remove('has-bg');
      return;
    }
    const dim = Math.min(0.85, Math.max(0, Number(bg.dim) || 0));
    const fit = bg.fit === 'contain' || bg.fit === 'tile' ? bg.fit : 'cover';
    const layers = [];
    if (dim > 0) layers.push(`linear-gradient(rgba(239,237,230,${dim}),rgba(239,237,230,${dim}))`);
    layers.push(`url("${String(src).replace(/"/g, '%22')}")`);
    el.classList.add('has-bg');
    el.style.backgroundImage = layers.join(', ');
    el.style.backgroundSize = fit === 'tile' ? 'auto' : fit;
    el.style.backgroundRepeat = fit === 'tile' ? 'repeat' : 'no-repeat';
    el.style.backgroundPosition = 'center center';
  }
  // ---------------------------------------------------------------- 待决断：模型需要主人拍板（红点 + 提示音）
  let decBooted = false;
  const decNotified = new Set();
  function ownerDecisions() {
    if (!S) return [];
    const asks = (S.asks || []).filter((q) => q.status === 'open' && q.to === 'owner')
      .map((q) => ({ kind: 'ask', id: q.id, text: `「${q.fromName || 'Agent'}」请你决断：${q.text || ''}` }));
    const reviews = (S.reviews || []).filter((r) => r.status === 'proposed' || r.status === 'delivered')
      .map((r) => ({ kind: 'review', id: r.id, text: r.status === 'proposed' ? '模型提交了方案，等你同意执行' : '模型交付了成果，等你验收通过' }));
    return [...asks, ...reviews];
  }
  function ownerAlertBeep() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!window.__studioAudio) window.__studioAudio = new AC();
      const ctx = window.__studioAudio;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      [[880, 0], [1174.7, 0.14]].forEach(([f, dt]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, now + dt);
        g.gain.exponentialRampToValueAtTime(0.12, now + dt + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dt + 0.16);
        o.connect(g); g.connect(ctx.destination);
        o.start(now + dt); o.stop(now + dt + 0.18);
      });
    } catch { /* 浏览器拦截自动播放时只留红点 */ }
  }
  function updateOwnerAlert() {
    const list = ownerDecisions();
    const n = list.length;
    const dot = document.getElementById('owner-dot');
    if (dot) { dot.textContent = n ? String(n) : ''; dot.classList.toggle('hidden', !n); }
    if (els.arOpen) {
      els.arOpen.classList.toggle('has-decision', n > 0);
      els.arOpen.title = n ? `协作 Agent 栏 · ${n} 件待你决断` : '展开协作 Agent 栏';
    }
    document.title = (n ? `● (${n}) ` : '') + (PJ ? PJ.name + ' · ' : '') + 'agent studio';
    if (!n) { decNotified.clear(); return; }
    if (!decBooted) { decBooted = true; list.forEach((d) => decNotified.add(d.id)); return; }
    const fresh = list.filter((d) => !decNotified.has(d.id));
    if (fresh.length) {
      ownerAlertBeep();
      window.__studioOwnerAlert = { count: n, fresh: fresh.length, at: Date.now(), text: fresh[0].text };
      toast(`模型请你决断：${String(fresh[0].text || '').slice(0, 48)}`, 4500);
      // 当前助手已在展示交付回执，保留红点和提示音，不切走用户所在的面板。
      if (railClosed && !document.documentElement.classList.contains('assistant-open')) toggleRail(true);
      if (railView) { railView = null; renderRail(); }
    }
    list.forEach((d) => decNotified.add(d.id));
  }

  // ---------------------------------------------------------------- 渲染
  const practiceNav=window.createPracticeNav({
    context:()=>PJ&&S&&activeRoom()?{id:PJ.id,state:S,room:activeRoom()}:null,
    act,toast,showRail:()=>toggleRail(true),showAssistant:dock=>{
      if(dock) document.getElementById('dock-btn')?.click();
      else if(!document.documentElement.classList.contains('assistant-open'))cpOpen.click();
    },
    focusStage:id=>{
      const button=document.getElementById('stage-'+id)?.querySelector('.stage-chk');
      if(!button)return toast('原步骤已移除');
      scrollToStage(id);
      button.focus({preventScroll:true});
    }
  });
  function render() {
    practiceNav.render();
    refreshReview();
    if (!STUDIO) return;
    if (!PJ || !S) { renderNoProject(); return; }
    const r = activeRoom();
    document.body.className = `mode-${r.kind}` + (panelOpen ? '' : ' panel-closed') + (trashMode ? ' trash-mode' : '') + (railClosed ? ' rail-closed' : '');
    applyCanvasBg();
    renderSidebar();
    renderAgentStrip();
    renderRail();
    const focus = captureInput();
    if (r.kind === 'canvas') renderCanvas(r);
    else if (r.kind === 'desk') renderDesk(r);
    else renderFlow(r);
    restoreInput(focus);
    renderTrashBar();
    refreshOutputsChrome();
    updateOwnerAlert();
    if (outputsOpen) renderOutputsPanel();
    if (atlasOpen) { if (!PJ || !S) closeAtlasPanel(); else renderAtlasPanel(); }
    if (mmOpen) { if (!PJ || !S) closeMindmap(); else renderMindmap(); }
  }

  function refreshOutputsChrome() {
    if (!els.btnOutputsN) return;
    const outs = S ? collectOutputs() : [];
    els.btnOutputsN.textContent = outs.length ? String(outs.length) : '';
    els.btnOutputsN.classList.toggle('out-badge-green', outs.length > 0);
    if (els.openPanelOutDot) {
      els.openPanelOutDot.textContent = outs.length ? String(outs.length) : '';
      els.openPanelOutDot.classList.toggle('hidden', !outs.length);
    }
    if (els.btnOutputs) els.btnOutputs.classList.remove('has-new');
    if (els.btnAtlasN) {
      const nodes = (S && S.atlas && Array.isArray(S.atlas.nodes)) ? S.atlas.nodes : [];
      els.btnAtlasN.textContent = nodes.length ? String(nodes.length) : '';
    }
    const repBadge = document.getElementById('btn-reports-n');
    if (repBadge) {
      const rps = (S && Array.isArray(S.reports)) ? S.reports : [];
      repBadge.textContent = rps.length ? String(rps.length) : '';
    }
  }

  function renderNoProject() {
    if (atlasOpen) closeAtlasPanel();
    if (mmOpen) closeMindmap();
    document.body.className = 'mode-desk' + (panelOpen ? '' : ' panel-closed') + (railClosed ? ' rail-closed' : '');
    els.brandName.textContent = 'agent studio';
    els.brandStats.textContent = '还没有项目';
    renderSidebar();
    els.agentStrip.innerHTML = '';
    if (els.btnOutputsN) els.btnOutputsN.textContent = '';
    if (els.btnOutputs) els.btnOutputs.classList.remove('has-new');
    updateOwnerAlert();
    renderRail();
    els.viewDesk.innerHTML = `<div class="tv-head"><h1>agent工作室</h1><span class="meta">项目工作空间</span></div>
      <div class="nv-page" style="max-width:720px;margin:0 auto;text-align:center;padding-top:48px">
        <h1 style="font-size:20px">还没有项目</h1>
        <p style="color:#6E6A5E;line-height:1.9;font-size:13.5px;margin:10px 0 20px">工作室的每个项目都是一个独立目录：一块或几块工作区（画布 / 文档台 / 流程台），<br>人和 LLM 读写同一份状态。新建一个项目，选个模板就能开始。</p>
        <button class="btn primary" data-open="new-project" style="padding:10px 20px;font-size:14px">+ 新建项目</button>
      </div>`;
  }

  function renderPulse() {
    if (!els.sbPulse) return;
    if (!PJ || !S) { els.sbPulse.innerHTML = ''; els.sbPulse.classList.add('hidden'); return; }
    els.sbPulse.classList.remove('hidden');
    const outs = collectOutputs();
    const ownerDec = ownerDecisions().length;
    const list = S.roster || [];
    const working = list.filter((a) => a.status === 'working').length;
    els.sbPulse.innerHTML = `<button class="pl-cell out-green" data-open-outputs="1" title="查看本项目全部产出"><b>${outs.length}</b><span>产出</span></button>`
      + `<button class="pl-cell warn${ownerDec ? ' on' : ''}" data-open-owner="1" title="需要你拍板抉择的事项（红点提醒）"><b>${ownerDec}</b><span>待抉择</span></button>`
      + `<div class="pl-cell${working ? ' live' : ''}" title="开工中 / 在岗工位"><b>${working}<i>/${list.length}</i></b><span>开工</span></div>`;
  }

  const entryGuide = () => STUDIO.projects.find(p=>p.id===PJ?.id)?.guide;
  function guideHtml(open=false) {
    const g=entryGuide();
    if(!g)return '';
    return '<details class="area-guide" '+(open?'open':'')+'><summary>开发须知 · 先读</summary><div>'+esc(g.text.replace(/^#.*\n/,''))+'</div><small>'+esc(g.file)+'</small></details>';
  }
  function jointHtml(job) {
    return '<div class="area-job"><b>'+esc(job.topic)+'</b>'+(job.agreement?'<div>约定 · '+esc(job.agreement)+'</div>':'')+
      job.members.map(x=>'<div>'+esc(x.name)+' · '+esc(x.area)+' · '+esc(x.part)+(x.need?' <strong>待 '+esc(x.need)+'</strong>':'')+'</div>').join('')+'</div>';
  }
  function renderSidebar() {
    const cur = STUDIO.projects.find((p) => PJ && p.id === PJ.id);
    if (cur && S) { cur.name = PJ.name; cur.color = PJ.color; cur.openMarks = openMarkCount(S); cur.rooms = S.rooms.length; cur.description = PJ.description; cur.template = PJ.template; cur.demo = PJ.demo; }
    els.projectList.innerHTML = STUDIO.projects.length ? Array.from(STUDIO.projects.reduce((groups,p)=>{
      const prefix=p.name?.split(/\s+·\s+/);
      const key=prefix?.length>1?prefix[0]:p.id;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(p);
      return groups;
    },new Map()),([name,list])=>{
      const rows=list.map(p=>{
      const on = PJ && p.id === PJ.id;
      return `<div class="proj-row${on ? ' active' : ''}"><button class="lp-item${on ? ' active' : ''}" data-project="${esc(p.id)}" title="${esc(p.description || p.name)}"><span class="dot" style="background:${esc(p.color || '#5B4BD6')}"></span><span class="nm">${esc(p.name || p.id)}</span>${p.openMarks ? `<span class="badge">${p.openMarks}</span>` : ''}</button><button class="prj-more" data-edit-project="${esc(p.id)}" title="项目设置">⋯</button></div>`;
      }).join('');
      return list.length===1?rows:'<details '+(list.some(p=>p.id===PJ?.id)?'open':'')+'><summary>'+esc(name)+' · '+list.length+'</summary>'+rows+'</details>';
    }).join('') : '<div class="mempty">还没有项目。</div>';
    renderPulse();
    $$('.lp-tab', els.spaceTabs || document).forEach((b) => b.classList.toggle('on', b.dataset.space === spaceFilter));
    for (const g of (els.sidebar ? els.sidebar.querySelectorAll('.lp-space .lp-group') : [])) g.classList.toggle('hidden', spaceFilter !== 'all' && g.dataset.group !== spaceFilter);
    if (!PJ || !S) { els.roomListWork.innerHTML = ''; els.roomListLearn.innerHTML = ''; els.roomPanel.innerHTML = ''; return; }
    const act0 = activeRoom();
    const areas=PJ.areas||[];
    els.btnNewSpaceRoom.textContent=areas.length&&spaceFilter!=='learn'?'协作':'+ 新建';
    els.btnNewSpaceRoom.title=areas.length&&spaceFilter!=='learn'?'加入共同事项或登记分工':'新建空间';
    const renderRoomBtn = (r) => {
      const ic = { canvas: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="12" height="12" rx="2"/><path d="M9 20h10a2 2 0 002-2V9"/></svg>', desk: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7"/></svg>', flow: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M4 12h10M4 17h13"/><circle cx="18" cy="17" r="2"/></svg>' }[r.kind];
      const tag = { canvas: '画布', desk: '文档', flow: '流程' }[r.kind];
      let badge = '', tip = '';
      if (r.kind === 'canvas') {
        const liveN = r.items.filter((i) => !i.deleted).length;
        const n = r.marks.filter((m) => m.status === 'open').length;
        tip = `产出画布 · ${liveN} 张产出${n ? ' · ' + n + ' 条待处理批注' : ''}`;
        if (n) badge = `<span class="badge">${n}</span>`;
        else badge = `<span class="lp-hint">${liveN}</span>`;
      } else if (r.kind === 'desk') {
        tip = `文档台 · ${r.docs.length} 篇文档`;
        badge = `<span class="lp-hint">${r.docs.length}</span>`;
      } else {
        const fl = r.flow;
        tip = `流程台 · ${fl.stages.filter((s) => s.status === 'done').length}/${fl.stages.length} 阶段完成`;
        badge = `<span class="lp-hint">${fl.stages.filter((s) => s.status === 'done').length}/${fl.stages.length}</span>`;
      }
      return `<button class="lp-item room-item${r.id === act0.id ? ' active' : ''}" data-act="room.open" data-args='${JSON.stringify({ roomId: r.id })}' title="${esc(tip)}"><span class="ricon">${ic}</span><span class="nm">${esc(r.name)}</span><span class="lt-tag ${r.kind}">${tag}</span>${badge}</button>`;
    };
    const workRooms = S.rooms.filter((r) => (r.section || 'work') !== 'learn');
    const learnRooms = S.rooms.filter((r) => r.section === 'learn');
    if (areas.length) {
      const old=workRooms.filter(r=>!areas.some(a=>a.roomId===r.id));
      const wasOpen=els.roomListWork.querySelector('.area-archive')?.open;
      const guideOpen=els.roomListWork.querySelector('.area-guide')?.open;
      els.roomListWork.innerHTML=guideHtml(guideOpen)+areas.map(a=>{
        const room=workRooms.find(r=>r.id===a.roomId);
        return room?renderRoomBtn(room)+(S.joint||[]).filter(t=>t.roomId===room.id).map(jointHtml).join(''):'';
      }).join('')+(old.length?'<details class="area-archive" '+(wasOpen||old.some(r=>r.id===act0.id)?'open':'')+'><summary>历史资料 · '+old.length+'</summary>'+old.map(renderRoomBtn).join('')+'</details>':'');
    } else els.roomListWork.innerHTML = workRooms.length ? workRooms.map(renderRoomBtn).join('') : '<div class="mempty">暂无工作区 · 点空间右上「+ 新建」</div>';
    els.roomListLearn.innerHTML = learnRooms.length ? learnRooms.map(renderRoomBtn).join('') : '<div class="mempty">暂无学习区 · 点空间右上「+ 新建」</div>';
    els.roomPanel.innerHTML = renderRoomPanel(act0);
  }

  function renderRoomPanel(r) {
    if (r.kind === 'canvas') {
      const open = r.marks.filter((m) => m.status === 'open');
      const trashN = r.items.filter((i) => i.deleted).length;
      return `<div class="lp-sec"><div class="lp-h">视角</div>`
        + `<button class="lp-item zonei" data-act="view.fit" title="缩放适应整张画布">整板</button>`
        + r.zones.map((z) => `<button class="lp-item zonei" data-act="view.focusZone" data-args='${JSON.stringify({ zoneId: z.id })}' title="飞到该分区">${esc(z.name)}</button>`).join('')
        + `<button class="lp-item zonei" id="btn-arrange" title="先预览移动计划再应用;手工分区与视角可保护">整理布局</button></div>`
        + `<details class="sb-fold-marks"><summary>顺手留的批注 <span>${open.length}</span></summary>`
        + (open.length ? open.map((m) => {
          const it = m.anchor && m.anchor.itemId ? itemById(m.anchor.itemId) : null;
          return `<div class="mrow" data-openmark="${m.id}"><div class="mt">${esc(m.text)}</div><div class="ma">${esc(m.authorName || '')}${it ? ' · 钉在「' + esc(itemName(it)).slice(0, 14) + '」' : ' · 画布便签'}</div></div>`;
        }).join('') : '<div class="mempty">暂无批注记录。</div>') + '</details>'
        + `<div class="lp-sec"><button class="lp-link" data-open="trash">回收站 <b>${trashN}</b></button></div>`;
    }
    if (r.kind === 'desk') {
      return `<div class="lp-sec"><div class="lp-h">文档 <span class="lp-hint" style="margin-left:auto">${r.docs.length} 篇</span><button class="mini-btn" data-open="new-doc">+ 新建</button></div>`
        + (r.docs.length ? r.docs.map((d) => {
          const chars = d.blocks.reduce((s, b) => s + b.text.length, 0);
          return `<button class="nv-ch${d.id === r.activeDocId ? ' active' : ''}" data-act="doc.select" data-args='${JSON.stringify({ docId: d.id })}'><span class="tt">${esc(d.title)}</span><span class="qstate ${d.status}">${{ draft: '草稿', final: '定稿', locked: '已锁定' }[d.status]}</span><span class="lp-hint">${chars} 字</span></button>`;
        }).join('') : '<div class="mempty">还没有文档。</div>') + '</div>';
    }
    const fl = r.flow;
    const total = fl.stages.length;
    const doneN = fl.stages.filter((s) => s.status === 'done').length;
    return `<div class="lp-sec"><div class="lp-h">阶段 <span class="lp-hint" style="margin-left:auto">${doneN}/${total}</span><button class="mini-btn" data-open="add-stage">+ 添加</button></div>`
      + (fl.stages.length ? fl.stages.map((s, i) => `<button class="nv-ch" data-stage-scroll="${s.id}"><span class="lp-hint" style="width:16px">${s.status === 'done' ? '✓' : (i + 1)}</span><span class="tt">${esc(s.name)}</span><span class="qstate ${s.status}">${ST_LABEL[s.status]}</span></button>`).join('') : '<div class="mempty">还没有阶段。</div>')
      + `<div class="ctl" style="display:flex;gap:6px;padding:8px 6px 2px"><button class="btn" data-act="flow.reset" data-confirm="重置全部阶段？">重置</button></div>`
      + '</div>';
  }

  // ---------------------------------------------------------------- 画布渲染
  // v2.0 视口剔除：超过 40 张卡时隐藏视口外（+400px 缓冲）DOM，保持拖动缩放 60fps
  function scheduleViewportCull() {
    if (cullRaf) return;
    cullRaf = requestAnimationFrame(() => {
      cullRaf = 0;
      const r = activeRoom();
      if (!r || r.kind !== 'canvas' || !els.items || !els.stage) return;
      const cards = els.items.querySelectorAll(':scope > .card[data-id]');
      if (cards.length <= 40) {
        for (const el of cards) if (el.dataset.culled) { el.style.display = ''; delete el.dataset.culled; }
        return;
      }
      const sw = els.stage.clientWidth || 1200, sh = els.stage.clientHeight || 800;
      const pad = 400 / Math.max(0.15, cam.z);
      const minX = (-cam.x) / cam.z - pad, minY = (-cam.y) / cam.z - pad;
      const maxX = (sw - cam.x) / cam.z + pad, maxY = (sh - cam.y) / cam.z + pad;
      const map = new Map((r.items || []).map((x) => [x.id, x]));
      const dragIds = drag?.ids ? new Set(drag.ids) : null;
      for (const el of cards) {
        const it = map.get(el.dataset.id);
        if (!it) continue;
        const w = it.w || 240, h = it._h || it.h || 180;
        const inView = !(it.x + w < minX || it.x > maxX || it.y + h < minY || it.y > maxY);
        const keep = inView || sel.has(it.id) || (dragIds && dragIds.has(it.id)) || connectFrom === it.id || interactiveItemId === it.id;
        if (!keep) {
          if (!el.dataset.culled) { el.style.display = 'none'; el.dataset.culled = '1'; }
        } else if (el.dataset.culled) {
          el.style.display = ''; delete el.dataset.culled;
        }
      }
    });
  }

  function applyCam() {
    els.world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`;
    els.zoomLabel.textContent = Math.round(cam.z * 100) + '%';
    scheduleViewportCull();
  }
  function contentBoxLocal(r) {
    const xs = [], ys = [], xe = [], ye = [];
    const tmBox = computeTreeMeta(r);
    for (const it of r.items) { if (it.deleted || tmBox.hidden.has(it.id)) continue; xs.push(it.x); ys.push(it.y); xe.push(it.x + (it.w || 240)); ye.push(it.y + itemH(it)); }
    // L1：全览含挂在卡上的可见批注（右侧 246，按实际高度堆叠）
    const byItem = new Map();
    for (const m of r.marks) { if (!m.anchor?.itemId) continue; if (!byItem.has(m.anchor.itemId)) byItem.set(m.anchor.itemId, []); byItem.get(m.anchor.itemId).push(m); }
    for (const [itemId, ms] of byItem) {
      const it = r.items.find((i) => i.id === itemId);
      if (!it || it.deleted || tmBox.hidden.has(it.id)) continue;
      let my = it.y;
      for (const m of ms) { const mh = estMarkH(m.text); const mx = it.x + (it.w || 240) + 18; xs.push(mx); ys.push(my); xe.push(mx + 228); ye.push(my + mh); my += mh + 8; }
    }
    for (const m of r.marks) { if (m.anchor && m.anchor.itemId) continue; xs.push(m.anchor.x); ys.push(m.anchor.y); xe.push(m.anchor.x + 210); ye.push(m.anchor.y + 90); }
    if (!xs.length) return { x: 0, y: 0, w: 1200, h: 700 };
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(320, Math.max(...xe) - x), h: Math.max(240, Math.max(...ye) - y) };
  }
  function fitBoxLocal(box, maxZ = 1.05, mode='focus') {
    const sw = els.stage.clientWidth || 1200, sh = els.stage.clientHeight || 800;
    const padL = 20, padR = 20, padT = sw<600?110:70, padB = sw<600?130:104;
    const aw = Math.max(120, sw - padL - padR), ah = Math.max(120, sh - padT - padB);
    const z = clamp(Math.min(aw / Math.max(1, box.w), ah / Math.max(1, box.h)), 0.12, maxZ);
    cam = { z, x: padL + (aw - box.w * z) / 2 - box.x * z, y: padT + (ah - box.h * z) / 2 - box.y * z };
    camReady = true; applyCam(); scheduleUiSet({ cam, cameraMode:mode });
  }
  function fitViewLocal() {
    const r = activeRoom(); if (!r || r.kind !== 'canvas') return;
    fitBoxLocal(contentBoxLocal(r),1.05,'fit');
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

  function renderAgentStrip() {
    if (!S || !els.agentStrip) return;
    const list = S.roster || [];
    if (!list.length) {
      els.agentStrip.innerHTML = '<button class="agent-empty" data-agent-empty="1" title="点击查看如何让 MCP / CLI Agent 接入本项目"><span class="ae-dot"></span><span>等待 Agent 接入</span></button>';
      return;
    }
    const MAX_STRIP = 2;
    const shown = list.slice(0, MAX_STRIP);
    const rest = list.length - shown.length;
    const moreBtn = rest > 0 ? `<button type="button" class="agent-more-pill" id="btn-agent-strip-more" title="查看全部 ${list.length} 位协作者">+${rest}</button>` : '';
    els.agentStrip.innerHTML = shown.map((a) => {
      const working = a.status === 'working';
      const dis = a.status === 'disabled';
      const doing = a.doing || (dis ? '已停用' : working ? '开工中…' : '待命，等任务');
      const tip = `${a.name} · ${a.role || '协作 Agent'}\n${dis ? '已停用' : working ? '工作中' : '待命'}：${a.doing || '—'}`;
      return `<div class="agent-chip${working ? ' working' : ''}${dis ? ' disabled' : ''}" title="${esc(tip)}">
        <button class="avatar av-photo${working ? ' working' : ''}" data-agent="${esc(a.id)}" style="background:${esc(a.color || '#0F766E')}" aria-label="${esc(a.name)}"><img src="${esc(agentAvatarUrl(a))}" alt="" class="av-img"><span class="av-glyph-sr">${esc(a.glyph || a.name.slice(0, 1))}</span></button>
        <button class="ac-meta" data-agent="${esc(a.id)}" type="button">
          <span class="ac-name">${esc(a.name)}</span>
          <span class="ac-doing">${esc(doing)}</span>
        </button>
      </div>`;
    }).join('') + moreBtn;
    document.getElementById('btn-agent-strip-more')?.addEventListener('click', () => {
      railClosed = false; document.body.classList.remove('rail-closed');
      try { localStorage.setItem('studio.rail.v2', '1'); } catch { /* ignore */ }
    });
  }

  // ---------------------------------------------------------------- 右侧 · 协作 Agent 栏
  function railMe() { return (STUDIO && STUDIO.studio && STUDIO.studio.owner) || '我'; }
  function closeAssistantPanel() {
    try { localStorage.setItem('assistant-open-v2', 'false'); } catch { /* 忽略 */ }
    document.documentElement.classList.remove('assistant-open');
    sendVp();
  }
  function toggleRail(open) {
    railClosed = open === undefined ? !railClosed : !open;
    try { localStorage.setItem('studio.rail.v2', railClosed ? '0' : '1'); } catch { /* 忽略 */ }
    document.body.classList.toggle('rail-closed', railClosed);
    if (!railClosed) { closeAssistantPanel(); renderRail(); }
    sendVp();
  }
  function agentCat(a) { return String((a && a.category) || '通用').trim() || '通用'; }
  function worktreeText(a) {
    const wt = (a && a.worktree) || {};
    const paths = Array.isArray(wt.paths) ? wt.paths : [];
    const rooms = (Array.isArray(wt.rooms) ? wt.rooms : []).map((id) => { const r = S && S.rooms.find((x) => x.id === id); return r ? r.name : id; });
    const parts = [];
    if (paths.length) parts.push(paths.join('、'));
    if (rooms.length) parts.push('工作区 ' + rooms.join('、'));
    return parts.join(' · ');
  }
  function noticeHtml(n) {
    const k = n.kind === 'handoff' ? '对接' : n.kind === 'conflict' ? '冲突' : n.kind === 'scope' ? '越界' : n.kind === 'share' ? '共享' : '报错';
    const src = n.from || '工作室';
    const dst = n.to === 'all' ? '全体' : (n.to || '—');
    const cnt = Number(n.count) > 1 ? `<span class="nt-cnt">×${Number(n.count)}</span>` : '';
    return `<div class="ar-notice ${esc(n.kind || 'error')}">
      <div class="ar-notice-top"><span class="nt-kind">${k}</span><b>${esc(src)} → ${esc(dst)}</b>${cnt}<span class="ar-ask-t">${fmtTime(n.createdAt)}</span></div>
      <div class="ar-notice-text">${esc(n.text || '')}</div>
      ${n.explain ? `<div class="ar-notice-hint">原因：${esc(n.explain)}</div>` : ''}
      ${n.hint ? `<div class="ar-notice-hint">建议：${esc(n.hint)}</div>` : ''}
      <div class="ar-ask-acts"><button class="ar-btn" data-notice-ack="${esc(n.id)}">知道了</button></div>
    </div>`;
  }
  function handoffCardHtml(h) {
    return `<div class="ar-handoff-card" data-handoff="${esc(h.id)}">
      <div class="ar-ask-top"><b>${esc(h.fromName)}</b><span class="ar-arrow">→</span><b>${esc(h.toName)}</b><span class="ar-owner-tag pending">待确认</span><span class="ar-ask-t">${fmtTime(h.at)}</span></div>
      <div class="ar-ask-tx">${h.note ? esc(h.note) : '工作已即时交接，接手方已转入工作中'}</div>
      <div class="ar-ask-acts"><button class="ar-btn ok" data-handoff-ack="${esc(h.id)}" data-accept="1">✓ 确认接手</button><button class="ar-btn" data-handoff-ack="${esc(h.id)}" data-accept="0">退回</button></div>
    </div>`;
  }
  function askCardHtml(q) {
    const done = q.status !== 'open';
    const fromName = q.fromName || '助手';
    const toName = q.toName || '';
    const isOwner = q.to === 'owner';
    return `<div class="ar-ask${done ? ' done' : ''}${isOwner ? ' owner' : ''}">
      <div class="ar-ask-top"><span class="ar-who">${authorAvatar(fromName, 'xs')}<b>${esc(fromName)}</b></span><span class="ar-arrow">→</span><span class="ar-who">${isOwner ? `<span class="by-av xs owner-av" title="需要主人决断">主</span><b>${esc(toName || '主人')}</b>` : toName === '*' ? '<span class="ar-all">全体</span>' : `${authorAvatar(toName, 'xs')}<b>${esc(toName)}</b>`}</span>${(!done && isOwner) ? '<span class="ar-owner-tag">待你决断</span>' : ''}<span class="ar-ask-t">${fmtTime(q.createdAt)}</span></div>
      <div class="ar-ask-tx">${esc(q.text)}</div>
      ${(q.shots && q.shots.length) ? `<div class="ar-shots sm">${q.shots.map((s, i) => `<button class="ar-shot" data-shot="${esc(s)}" title="查看大图"><img src="${esc(s)}" alt="截图 ${i + 1}" loading="lazy"></button>`).join('')}</div>` : ''}
      ${q.ref ? `<button class="ar-link" data-focus-item="${esc(q.ref)}">定位关联卡 →</button>` : ''}
      ${done
        ? `<div class="ar-ask-done">${q.status === 'confirmed' ? '✓ 已确认' : q.status === 'rejected' ? '✕ 已否决' : '已关闭'}${q.repliedBy ? ' · ' + esc(q.repliedBy) : ''}${q.reply ? '：' + esc(q.reply) : ''}</div>`
        : `<div class="ar-ask-acts"><button class="ar-btn ok" data-ar-confirm="${esc(q.id)}">✓ 确认</button><button class="ar-btn" data-ar-reply="${esc(q.id)}">附一句回复</button></div>`}
    </div>`;
  }
  function taskCardHtml(t, options = {}) {
    // 与 lib/team.mjs 的工位和任务 ID 同时匹配，忽略其他人的同名消息。
    const prefix = '[复核 ' + t.id + '] ';
    const check = (S.asks || []).findLast(a => a.from === t.to && a.to === t.fromId && a.text.startsWith(prefix));
    const claim = (S.messages || []).findLast(m => m.from === t.toName && m.to === t.fromName && m.text.startsWith('[认领 ' + t.id + '] '));
    const stage = t.status !== 'open' ? (t.status === 'done' ? '已结案' : '已关闭')
      : check?.status === 'open' ? '待复核' : check?.status === 'confirmed' ? '待结案'
      : check?.status === 'rejected' ? '已退回' : claim ? '已认领' : '待认领';
    const ref = t.ref || check?.ref || claim?.ref;
    const evidence = check?.text.slice(prefix.length) || t.reply;
    if (options.readOnly) return {stage, ref, evidence, reply:check?.reply};
    return `<div class="ar-ask" data-team-stage="${stage}">
      <div class="ar-ask-top"><b>${stage}</b><span class="ar-ask-t">${esc(t.id)}</span></div>
      <div class="ar-ask-tx">${esc(t.fromName || '助手')} → ${esc(t.toName)} · ${esc(t.text)}</div>
      ${evidence ? '<div class="ar-ask-tx"><b>交付</b> '+esc(evidence)+'</div>' : ''}
      ${check?.reply ? '<div class="ar-ask-tx"><b>复核</b> '+esc(check.reply)+'</div>' : ''}
      <div class="ar-ask-acts">${!claim && !check && t.status === 'open' ? '<button class="ar-btn ok" data-ar-taskdone="'+esc(t.id)+'">✓ 完成</button>' : ''}
        ${ref ? `<button class="ar-btn" data-focus-item="${esc(ref)}">定位关联卡</button>` : ''}</div>
    </div>`;
  }
  function renderRail() {
    if (!els.arBody) return;
    const list = (S && S.roster) || [];
    const asks = (S && S.asks) || [];
    const tasks = (S && S.tasks) || [];
    const recentTasks = tasks.filter(t => t.status === 'done').slice(-3).reverse();
    const openTasks = tasks.filter((t) => t.status === 'open');
    const openAsks = asks.filter((q) => q.status === 'open');
    const ownerAsks = openAsks.filter((q) => q.to === 'owner');
    const otherAsks = openAsks.filter((q) => q.to !== 'owner');
    const doneAsks = asks.filter((q) => q.status !== 'open').slice(-3).reverse();
    const doneCount = asks.length - openAsks.length;
    const workingN = list.filter((a) => a.status === 'working').length;
    const outsN = S ? collectOutputs().length : 0;
    const ownerDecN = ownerDecisions().length;
    const cats = Array.from(new Set(list.map(agentCat)));
    if (railCat !== 'all' && !cats.includes(railCat)) railCat = 'all';
    const shownList = railCat === 'all' ? list : list.filter((a) => agentCat(a) === railCat);
    const pendingHf = ((S && S.handoffs) || []).filter((h) => h.status === 'pending').slice().reverse();
    const noticeUnread = ((S && S.notices) || []).filter((n) => !n.read);
    const noticeList = noticeUnread.slice(-5).reverse();
    els.arCount.textContent = list.length ? `${list.length} 位${workingN ? ' · ' + workingN + ' 开工' : ''}${pendingHf.length ? ' · ' + pendingHf.length + ' 待对接确认' : ''}${ownerDecN ? ' · ' + ownerDecN + ' 待你决断' : ''}${openTasks.length ? ' · ' + openTasks.length + ' 任务' : ''}` : '';
    if (!PJ) { els.arBody.innerHTML = '<div class="ar-empty">先进入一个项目，右侧会列出它的协作 Agent。</div>'; return; }
    if (railView) { renderRailReport(railView); return; }
    const { nodes: atNodes, links: atLinks } = atlasData();
    const atShared = atlasSharedMap(atNodes, atLinks);
    const item = (a) => {
      const working = a.status === 'working';
      const dis = a.status === 'disabled';
      const mine = openAsks.filter((q) => q.to === a.id || q.to === '*');
      const mineTasks = openTasks.filter((t) => t.to === a.id || t.to === '*');
      const st = agentStats(a.name);
      const myFeats = atNodes.filter((n) => n.kind === 'feature' && n.owner === a.name);
      let mySharedN = 0;
      for (const own of atShared.values()) if (own.includes(a.name)) mySharedN++;
      const prog = Number.isFinite(Number(a.progress)) ? clamp(Math.round(Number(a.progress)), 0, 100) : 0;
      const whereItemRaw = a.itemId ? itemById(a.itemId) : null;
      const whereItem = whereItemRaw && !whereItemRaw.deleted ? whereItemRaw : null;
      const whereRoom = a.roomId ? room(a.roomId) : null;
      const locLabel = whereItem ? `守卡「${itemName(whereItem).slice(0, 12)}」` : whereRoom ? `在「${whereRoom.name}」` : '';
      return `<div class="ar-item ar-station${working ? ' working' : ''}${dis ? ' disabled' : ''}">
        <div class="ar-st-top">
          <button class="ar-av av-photo${working ? ' working' : ''}" data-ar-open="${esc(a.id)}" style="background:${esc(a.color || '#0F766E')}" title="点击查看成果"><img src="${esc(agentAvatarUrl(a))}" alt="${esc(a.name)}" class="av-img"><span class="av-glyph-sr">${esc(a.glyph || a.name.slice(0, 1))}</span></button>
          <div class="ar-mid">
            <div class="ar-line1"><b>${esc(a.name)}</b><span class="ar-cat">${esc(agentCat(a))}</span></div>
            <div class="ar-st-sub">${working ? '<span class="st-live"></span>工作中' : dis ? '已停用' : '待命'}${a.role ? ' · ' + esc(a.role) : ''}</div>
          </div>
          <span class="ar-st-pill${working ? ' working' : dis ? ' disabled' : ''}">${working ? '开工' : dis ? '停用' : '待命'}</span>
        </div>
        <div class="ar-doing-box${working ? ' live' : ''}">
          <span class="adb-tx" title="${esc(a.doing || '')}">${esc(a.doing || (dis ? '已停用，可随时启用' : '待命中，等下一步任务'))}</span>
        </div>
        ${(working || prog > 0) ? `<div class="ar-prog" title="进度 ${prog}%"><i style="width:${prog}%"></i><span>${prog}%</span></div>` : ''}
        ${worktreeText(a) ? `<div class="ar-wt" title="工作树：只在这块区域制作，别人不能覆盖"><span class="ar-wt-k">负责</span><span class="ar-wt-v">${esc(worktreeText(a))}</span></div>` : ''}
        <div class="ar-tags">
          <button class="ar-tag rep" data-open-outputs="1" data-out-author="${esc(a.name)}" title="查看它做的全部产出">产出 ${st.outputs}</button>
          ${mySharedN ? `<button class="ar-tag warn" data-ar-atlas="${esc(a.id)}" title="有共享文件需与别的 Agent 对齐">共享冲突 ${mySharedN}</button>` : ''}
          ${whereItem ? `<button class="ar-tag link" data-focus-item="${esc(whereItem.id)}" title="${esc(locLabel)}">定位卡片</button>` : ''}
          ${mine.length ? `<span class="ar-tag ask">待回应 ${mine.length}</span>` : ''}
          ${mineTasks.length ? `<span class="ar-tag task">任务 ${mineTasks.length}</span>` : ''}
        </div>
        <div class="ar-acts">
          <button class="ar-btn primary" data-ar-open="${esc(a.id)}" title="查看该工位定性、产出截图与详情">详情</button>
          <details class="ar-more">
            <summary class="ar-btn" title="更多工位操作">更多 ▾</summary>
            <div class="ar-more-menu">
              <button type="button" data-ar-handoff="${esc(a.id)}">交接</button>
              <button type="button" data-ar-toggle="${esc(a.id)}" data-ar-dis="${dis ? '1' : '0'}">${dis ? '启用' : '停用'}</button>
              <button type="button" class="danger" data-ar-leave="${esc(a.id)}">移除工位</button>
            </div>
          </details>
        </div>
      </div>`;
    };
    const internalCount = recentTasks.length + otherAsks.length + doneAsks.length + openTasks.length + pendingHf.length;
    els.arBody.innerHTML = `${ownerAsks.length ? `<section class="ar-asks"><div class="ar-owner-box"><div class="ar-owner-h"><span class="owner-dot-inline"></span>需要你拍板 · ${ownerAsks.length}</div>${ownerAsks.map(askCardHtml).join('')}</div></section>` : ''}
      <section class="ar-list">
        ${cats.length > 1 ? `<div class="ar-cats"><button class="ar-cat-chip${railCat === 'all' ? ' on' : ''}" data-rail-cat="all">全部 ${list.length}</button>${cats.map((c) => `<button class="ar-cat-chip${railCat === c ? ' on' : ''}" data-rail-cat="${esc(c)}">${esc(c)} ${list.filter((a) => agentCat(a) === c).length}</button>`).join('')}</div>` : ''}
        ${list.length ? (shownList.length ? shownList.map(item).join('') : '<div class="ar-empty">该分类下暂无工位。</div>') : '<div class="ar-empty">当前没有在岗工位（干干净净）。有新 Agent 接入时会出现在这里。</div>'}
      </section>
      <details class="ar-fold"${internalCount ? '' : ''}>
        <summary><span>Agent 间沟通与记录</span><span class="ar-fold-n">${internalCount}${openTasks.length ? ' · ' + openTasks.length + ' 任务' : ''}${pendingHf.length ? ' · ' + pendingHf.length + ' 待对接' : ''}</span></summary>
        <div class="ar-fold-body">
          ${pendingHf.length ? `<div class="ar-sec-h">待确认对接</div>${pendingHf.map(handoffCardHtml).join('')}` : ''}
          ${otherAsks.length ? `<div class="ar-sec-h">Agent 互问（不打扰你）</div>${otherAsks.map(askCardHtml).join('')}` : ''}
          ${openTasks.length ? `<div class="ar-sec-h">派的任务</div>${openTasks.map(taskCardHtml).join('')}` : ''}
          ${recentTasks.length ? `<div class="ar-sec-h">最近结案</div>${recentTasks.map(taskCardHtml).join('')}` : ''}
          ${doneAsks.length ? `<div class="ar-sec-h">已处理（最近 ${doneAsks.length} 条）</div>${doneAsks.map(askCardHtml).join('')}` : ''}
          ${!internalCount ? '<div class="ar-empty">暂无 Agent 内部沟通记录。</div>' : ''}
          <div class="ar-fold-acts">
            <button class="ar-newask" data-ar-asknew="1">＋ 给 Agent 发提醒</button>
            ${doneCount ? `<button class="ar-clean" data-ar-clean="1">清理已处理 ×${doneCount}</button>` : ''}
          </div>
        </div>
      </details>
      <details class="ar-fold${noticeUnread.length ? ' has-warn' : ''}">
        <summary><span>系统提醒与报错日志</span><span class="ar-fold-n">${noticeUnread.length ? noticeUnread.length + ' 条未读' : '干净'}</span></summary>
        <div class="ar-fold-body">
          ${noticeUnread.length ? `<div class="ar-fold-acts"><button class="ar-btn" data-notice-ack-all="1">全部标记已读（清掉）</button></div>${noticeList.map(noticeHtml).join('')}` : '<div class="ar-empty">没有未读报错或提醒。</div>'}
        </div>
      </details>`;
  }
  function renderRailReport(id) {
    const a = ((S && S.roster) || []).find((x) => x.id === id);
    if (!a) { railView = null; renderRail(); return; }
    const asks = (S.asks || []).filter((q) => q.to === a.id || q.from === a.id || (q.to === '*' && q.from !== a.id));
    const tasks = ((S && S.tasks) || []).filter((t) => t.status === 'open' && (t.to === a.id || t.fromId === a.id || t.to === '*'));
    const rep = a.report;
    const st = agentStats(a.name);
    const myOuts = outputsByAuthor(a.name);
    const prog = Number.isFinite(Number(a.progress)) ? clamp(Math.round(Number(a.progress)), 0, 100) : 0;
    const pinnedShots = [];
    if (rep && Array.isArray(rep.shots)) {
      rep.shots.forEach((s, i) => pinnedShots.push({ url: s, label: `报告截图 ${i + 1}`, sub: fmtTime(rep.at) }));
    }
    for (const o of myOuts) {
      if ((o.kind === 'image' || o.kind === 'svg') && o.asset) {
        pinnedShots.push({ url: o.asset, label: o.title || (o.kind === 'svg' ? '思维导图' : '图片'), sub: o.roomName || '' });
      }
    }
    const qualTxt = rep && rep.summary ? rep.summary : (a.doing || `${agentCat(a)}岗，暂未填写阶段结论。`);
    els.arBody.innerHTML = `<button class="ar-back" data-ar-back="1">‹ 返回工位</button>
      <div class="ar-rep-head">
        <button type="button" class="ar-av lg av-photo${a.status === 'working' ? ' working' : ''}" data-pick-agent-av="${esc(a.id)}" style="background:${esc(a.color || '#0F766E')}" title="点击更换头像"><img src="${esc(agentAvatarUrl(a))}" alt="${esc(a.name)}" class="av-img"></button>
        <div class="ar-rep-who"><div class="ar-nm">${esc(a.name)} <span class="ar-cat">${esc(agentCat(a))}</span></div><div class="ar-role">${esc(a.role || '协作工位')}${a.lastAt ? ' · ' + relTime(a.lastAt) : ''}</div></div>
        <span class="ar-st-pill${a.status === 'working' ? ' working' : a.status === 'disabled' ? ' disabled' : ''}">${a.status === 'working' ? '工作中' : a.status === 'disabled' ? '已停用' : '待命'}</span>
      </div>
      <div class="rr-qual"><p>${esc(qualTxt)}</p></div>
      ${(a.status === 'working' || prog > 0) ? `<div class="ar-prog"><i style="width:${prog}%"></i><span>${prog}%</span></div>` : ''}
      ${worktreeText(a) ? `<div class="ar-wt wt-box" title="负责路径与工作区"><span class="ar-wt-v">${esc(worktreeText(a))}</span></div>` : ''}
      ${a.handoff ? `<div class="ar-handoff">${a.handoff.status === 'returned' ? '已退回' : a.handoff.status === 'pending' ? '待确认' : '已交接'} → ${esc(a.handoff.toName)} · ${fmtTime(a.handoff.at)}</div>` : ''}
      <div class="ar-sec-h">截图定格 <span class="ar-sec-n">${pinnedShots.length}</span></div>
      ${pinnedShots.length
        ? `<div class="rr-gallery">${pinnedShots.map((s) => `<button type="button" class="rr-shot" data-shot="${esc(s.url)}" title="点击放大：${esc(s.label)}"><img src="${esc(s.url)}" alt="${esc(s.label)}" loading="lazy"><span>${esc(s.label)}</span></button>`).join('')}</div>`
        : '<div class="ar-empty">暂无截图</div>'}
      <div class="ar-sec-h">产出 <span class="ar-sec-n">${myOuts.length}</span>${myOuts.length > 6 ? `<button class="ar-mini" data-open-outputs="1" data-out-author="${esc(a.name)}">全部</button>` : ''}</div>
      ${myOuts.length ? `<div class="out-rail">${myOuts.slice(0, 6).map((o) => outRowHtml(o, true)).join('')}</div>` : '<div class="ar-empty">暂无产出</div>'}
      ${rep ? `<div class="ar-sec-h">报告</div><div class="ar-rep">
          <div class="ar-rep-title">${esc(rep.title)}</div>
          <div class="ar-rep-at">${fmtTime(rep.at)}</div>
          ${(rep.points && rep.points.length) ? `<ul class="ar-rep-pts">${rep.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
        </div>` : ''}
      <details class="ar-fold"><summary><span>沟通与任务</span><span class="ar-fold-n">${asks.length + tasks.length}</span></summary><div class="ar-fold-body">
        ${asks.length ? asks.map(askCardHtml).join('') : ''}
        ${tasks.length ? tasks.map(taskCardHtml).join('') : ''}
        ${(!asks.length && !tasks.length) ? '<div class="ar-empty">暂无</div>' : ''}
      </div></details>
      <div class="ar-acts foot">
        <button class="ar-btn" data-ar-handoff="${esc(a.id)}">交接</button>
        <button class="ar-btn danger" data-ar-leave="${esc(a.id)}">移除工位</button>
      </div>`;
  }
  // ---------------------------------------------------------------- 架构图谱（v1.6.0：谁 → 功能 → 代码块 / 可交互构想 / 实拍对照）
  // 表面只露字段（短路径、一句话、缩略图、负责人），点开卡片才看代码块位置与片段、可交互 HTML、对照大图与差异、通讯记录。
  const ATLAS_KL = { feature: '功能', code: '代码块', mock: '前端构想', result: '实拍对照' };
  const ATLAS_KI = { feature: '◆', code: '〈/〉', mock: '◧', result: '▣' };
  const ATLAS_FS = { idea: '构想', doing: '开发中', done: '已落地', compare: '对照中' };
  const ATLAS_CH = { new: '新建', edit: '修改', ref: '参考' };
  const ATLAS_VD = { aligned: '已对齐', diff: '有差异', pending: '待对照' };
  let atlasStageState = null;
  function atlasData() {
    const at = (S && S.atlas) || {};
    const nodes = Array.isArray(at.nodes) ? at.nodes : [];
    const links = Array.isArray(at.links) ? at.links : [];
    return { nodes, links, byId: new Map(nodes.map((n) => [n.id, n])) };
  }
  function shortAtlasPath(p, keep) {
    const s = String(p || '').replace(/\\/g, '/').trim();
    if (s.length <= (keep || 30)) return s;
    const parts = s.split('/'); let out = parts[parts.length - 1];
    for (let i = parts.length - 2; i >= 0; i--) { const nx = parts[i] + '/' + out; if (nx.length > (keep || 30)) break; out = nx; }
    return out.length < s.length ? '…/' + out : out;
  }
  function atlasOwnersMap(nodes, links) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const disabled = new Set(((S && S.roster) || []).filter((a) => a.status === 'disabled').map((a) => a.name));
    const map = new Map();
    const add = (id, nm) => { const name = String(nm || '').trim(); if (!name || disabled.has(name)) return; if (!map.has(id)) map.set(id, []); if (!map.get(id).includes(name)) map.get(id).push(name); };
    for (const n of nodes) add(n.id, n.owner);
    for (const l of links) { if (l.rel === 'depends') continue; const f = byId.get(l.from), t = byId.get(l.to); if (f && t && f.kind === 'feature') add(t.id, f.owner); }
    return map;
  }
  function atlasSharedMap(nodes, links) {
    const om = atlasOwnersMap(nodes, links); const out = new Map();
    for (const n of nodes) { const own = om.get(n.id) || []; if (own.length >= 2) out.set(n.id, own); }
    return out;
  }
  function atlasMsgs() { return Array.isArray(S && S.messages) ? S.messages : []; }
  function atlasMsgHtml(m, withRef) {
    return `<div class="at-msg"><div class="at-msg-h">${authorAvatar(m.from, 'xs')}<b>${esc(m.from)}</b><i>→</i><b>${esc(m.to)}</b>${withRef && m.ref ? `<span class="at-msg-ref">#${esc(m.ref)}</span>` : ''}<em>${esc(fmtTime(m.at))}</em></div><div class="at-msg-t">${esc(m.text)}</div></div>`;
  }
  function atlasReportDetails(a) {
    if (!a || !a.report) return '<div class="as-empty">该 Agent 还没交成果报告（旧格式报告可选，图谱卡片才是主角）。</div>';
    const r = a.report;
    return `<details class="at-report"><summary><span>成果报告 · ${esc(r.title)}</span><em>点开</em></summary><div class="at-report-b">${r.summary ? `<p>${esc(r.summary)}</p>` : ''}${(r.points && r.points.length) ? `<ul>${r.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}${(r.shots && r.shots.length) ? `<div class="as-shots">${r.shots.map((s, i) => `<img src="${esc(s)}" alt="报告截图 ${i + 1}" data-atlas-shot="${esc(s)}" loading="lazy">`).join('')}</div>` : ''}</div></details>`;
  }
  function atlasAgentCardHtml(a, feats, msgsN) {
    const prog = Number.isFinite(Number(a.progress)) ? clamp(Math.round(Number(a.progress)), 0, 100) : 0;
    const stTxt = a.status === 'working' ? '开工中' : a.status === 'disabled' ? '已停用' : '待命';
    const sel = atlasSel === 'agent:' + a.id;
    return `<div class="atlas-card at-agent${sel ? ' sel' : ''}" data-atlas-sel="agent:${esc(a.id)}" data-atlas-agent="${esc(a.id)}" style="--ac:${esc(a.color || authorColor(a.name))}">
      <div class="at-agent-h"><span class="at-av">${esc(a.glyph || a.name.slice(0, 1))}</span><div class="at-agent-t"><b>${esc(a.name)}</b><span class="at-cat">${esc(agentCat(a))}</span></div></div>
      <div class="at-doing">${a.doing ? esc(a.doing) : '（还没写正在做啥）'}</div>
      ${(a.status === 'working' || prog > 0) ? `<div class="at-prog"><i style="width:${prog}%;background:${esc(a.color || '#5B4BD6')}"></i><span>${prog}%</span></div>` : ''}
      <div class="at-agent-f"><span class="at-mini-pill">${stTxt}</span><span class="at-mini">功能 ${feats.length}</span>${msgsN ? `<span class="at-mini v">通讯 ×${msgsN}</span>` : ''}</div>
    </div>`;
  }
  function atlasFeatureCardHtml(n, kids, shared) {
    const own = n.owner || '';
    const sel = atlasSel === 'node:' + n.id;
    const kc = { code: 0, mock: 0, result: 0 };
    for (const k of kids || []) kc[k.kind] = (kc[k.kind] || 0) + 1;
    return `<div class="atlas-card at-feature${sel ? ' sel' : ''}${shared ? ' shared' : ''}" data-atlas-sel="node:${esc(n.id)}" data-atlas-node="${esc(n.id)}" data-atlas-owner="${esc(own)}" style="--ac:${esc(authorColor(own))}">
      <div class="at-fh"><span class="at-kind k-feature">${ATLAS_KI.feature} 功能</span><span class="at-pill f-${esc(n.status || 'doing')}">${esc(ATLAS_FS[n.status] || n.status || '')}</span></div>
      <div class="at-title">${esc(n.title)}</div>
      <div class="at-sum">${esc(n.summary || '')}</div>
      <div class="at-chips">${own ? `${authorAvatar(own, 'xs')}<span class="at-own">${esc(own)}</span>` : '<span class="at-own muted">未指定负责人</span>'}
        ${kc.code ? `<span class="at-chip c-code">〈/〉${kc.code}</span>` : ''}${kc.mock ? `<span class="at-chip c-mock">◧${kc.mock}</span>` : ''}${kc.result ? `<span class="at-chip c-result">▣${kc.result}</span>` : ''}</div>
      ${shared ? `<div class="at-share-line">共享功能 · ${esc(shared.join(' ⇄ '))}</div>` : ''}
    </div>`;
  }
  function atlasCodeCardHtml(n, shared) {
    const sel = atlasSel === 'node:' + n.id;
    const owners = shared || (n.owner ? [n.owner] : []);
    return `<div class="atlas-card at-code${sel ? ' sel' : ''}${shared ? ' shared' : ''}" data-atlas-sel="node:${esc(n.id)}" data-atlas-node="${esc(n.id)}">
      <div class="at-ch"><span class="at-kind k-code">${ATLAS_KI.code} 代码块</span><span class="at-change ${esc(n.change || 'edit')}">${esc(ATLAS_CH[n.change] || n.change || '修改')}</span><span class="at-owns">${owners.map((o) => authorAvatar(o, 'xs')).join('')}</span></div>
      <div class="at-code-path" title="${esc(n.path || '')}">${esc(shortAtlasPath(n.path || '', 30))}</div>
      <div class="at-role">${esc(n.role || '')}</div>
      <div class="at-card-f">${shared ? '<span class="at-share-tag">共享 · 待分工</span>' : '<span class="at-hint">点开看代码块</span>'}${n.points && n.points.length ? `<span class="at-mini">${n.points.length} 个改动点</span>` : ''}</div>
    </div>`;
  }
  function atlasMockCardHtml(n, shared) {
    const sel = atlasSel === 'node:' + n.id;
    return `<div class="atlas-card at-mock${sel ? ' sel' : ''}${shared ? ' shared' : ''}" data-atlas-sel="node:${esc(n.id)}" data-atlas-node="${esc(n.id)}">
      <div class="at-thumb">${n.html ? `<iframe class="at-mini-frame" sandbox="allow-scripts" tabindex="-1" aria-hidden="true" srcdoc="${esc(n.html)}"></iframe>` : '<span class="at-thumb-ph">无 HTML</span>'}</div>
      <div class="at-ch"><span class="at-kind k-mock">${ATLAS_KI.mock} 前端构想</span><span class="at-mini v">可交互 HTML</span></div>
      <div class="at-title sm">${esc(n.title)}</div>
      ${shared ? `<div class="at-share-line">共享 · ${esc(shared.join(' ⇄ '))}</div>` : ''}
    </div>`;
  }
  function atlasResultCardHtml(n, shared) {
    const sel = atlasSel === 'node:' + n.id;
    const vd = n.verdict || 'pending';
    return `<div class="atlas-card at-result${sel ? ' sel' : ''}${shared ? ' shared' : ''}" data-atlas-sel="node:${esc(n.id)}" data-atlas-node="${esc(n.id)}">
      <div class="at-cmp">
        <div class="at-cmp-cell">${n.asset ? `<img src="${esc(n.asset)}" alt="构想图" loading="lazy">` : '<span class="at-thumb-ph">构想图</span>'}<i>构想</i></div>
        <div class="at-cmp-cell">${n.actual ? `<img src="${esc(n.actual)}" alt="实拍图" loading="lazy">` : '<span class="at-thumb-ph">实拍</span>'}<i>实拍</i></div>
      </div>
      <div class="at-ch"><span class="at-kind k-result">${ATLAS_KI.result} 对照</span><span class="at-verdict ${esc(vd)}">${esc(ATLAS_VD[vd] || vd)}</span></div>
      <div class="at-title sm">${esc(n.title)}</div>
      ${shared ? `<div class="at-share-line">共享 · ${esc(shared.join(' ⇄ '))}</div>` : ''}
    </div>`;
  }
  function openAtlasPanel() {
    if (!PJ || !S) { toast('先进入一个项目'); return; }
    atlasOpen = true;
    els.atlasPanel?.classList.remove('hidden');
    renderAtlasPanel({ layout: true });
  }
  // ---------------------------------------------------------------- 学校式大字思维导图查看器（直接读画布真实卡片与连线）
  const MM_COLORS = ['#0F766E', '#1D4ED8', '#B45309', '#15803D', '#6D28D9', '#BE123C'];
  function openMindmap() {
    if (!PJ || !S) { toast('先进入一个项目'); return; }
    const r = activeRoom();
    if (!r || r.kind !== 'canvas') { toast('当前空间不是画布，请先切换到主画布或导图画布'); return; }
    mmOpen = true;
    els.mindmapPanel?.classList.remove('hidden');
    renderMindmap(true);
  }
  function closeMindmap() {
    mmOpen = false;
    els.mindmapPanel?.classList.add('hidden');
  }
  function buildMindmapForest(r) {
    const live = (r.items || []).filter((i) => !i.deleted);
    const byId = new Map(live.map((i) => [i.id, i]));
    const kids = new Map();
    const indeg = new Map();
    for (const it of live) { kids.set(it.id, []); indeg.set(it.id, 0); }
    for (const e of r.edges || []) {
      if (!byId.has(e.from) || !byId.has(e.to) || e.from === e.to) continue;
      if (!kids.get(e.from).includes(e.to)) {
        kids.get(e.from).push(e.to);
        indeg.set(e.to, (indeg.get(e.to) || 0) + 1);
      }
    }
    const roots = live.filter((i) => (indeg.get(i.id) || 0) === 0);
    const seen = new Set();
    const mk = (id, depth, branchIdx) => {
      if (seen.has(id)) return null;
      seen.add(id);
      const it = byId.get(id);
      if (!it) return null;
      const children = [];
      const rawKids = kids.get(id) || [];
      if (!mmCollapsed.has(id)) {
        rawKids.forEach((kid, idx) => {
          const b = depth === 0 ? idx % MM_COLORS.length : branchIdx;
          const node = mk(kid, depth + 1, b);
          if (node) children.push(node);
        });
      }
      const isHandoff = Array.isArray(it.tags) && it.tags.includes('handoff');
      const shortSum = it.summary ? String(it.summary) : (it.kind === 'note' ? String(it.text || '').replace(/\s+/g, ' ').slice(0, 26) : '');
      return {
        id: it.id, item: it, title: itemName(it), summary: shortSum,
        kind: isHandoff ? 'handoff' : it.kind,
        depth, branchIdx, rawKidCount: rawKids.length, collapsed: mmCollapsed.has(id), children,
      };
    };
    const forest = [];
    if (roots.length === 1) {
      const only = mk(roots[0].id, 0, 0);
      if (only) forest.push(only);
    } else if (roots.length > 1) {
      const vKids = [];
      roots.forEach((rt, idx) => { const n = mk(rt.id, 1, idx % MM_COLORS.length); if (n) vKids.push(n); });
      forest.push({ id: '__root__', item: null, title: PJ.name, summary: `${live.length} 张卡片`, kind: 'root', depth: 0, branchIdx: 0, rawKidCount: vKids.length, collapsed: false, children: vKids });
    }
    return { forest, total: live.length };
  }
  function fitMindmap() {
    if (!els.mmStage || !els.mmCanvas) return;
    const w = parseFloat(els.mmCanvas.style.width) || 600;
    const h = parseFloat(els.mmCanvas.style.height) || 400;
    const sw = Math.max(300, els.mmStage.clientWidth - 48);
    const sh = Math.max(240, els.mmStage.clientHeight - 48);
    mmZoom = clamp(Math.min(sw / w, sh / h), 0.2, 1.35);
    mmPan = { x: (els.mmStage.clientWidth - w * mmZoom) / 2, y: (els.mmStage.clientHeight - h * mmZoom) / 2 };
    applyMmZoom();
  }
  function zoomMindmapAt(factor, cx, cy) {
    if (!els.mmStage) return;
    const r = els.mmStage.getBoundingClientRect();
    const px = cx !== undefined ? cx - r.left : r.width / 2;
    const py = cy !== undefined ? cy - r.top : r.height / 2;
    const next = clamp(mmZoom * factor, 0.2, 2.4);
    mmPan.x = px - (px - mmPan.x) * (next / mmZoom);
    mmPan.y = py - (py - mmPan.y) * (next / mmZoom);
    mmZoom = next;
    applyMmZoom();
  }
  function applyMmZoom() {
    if (els.mmCanvas) els.mmCanvas.style.transform = `translate(${mmPan.x.toFixed(1)}px, ${mmPan.y.toFixed(1)}px) scale(${mmZoom.toFixed(3)})`;
    if (els.mmZval) els.mmZval.textContent = Math.round(mmZoom * 100) + '%';
  }
  function renderMindmap(autoFit = false) {
    const r = activeRoom();
    if (!mmOpen || !r || r.kind !== 'canvas' || !els.mmNodes || !els.mmLinks) return;
    const { forest, total } = buildMindmapForest(r);
    if (els.mmSub) els.mmSub.textContent = `${PJ.name} · ${r.name} · ${total} 卡`;
    if (!forest.length) {
      els.mmNodes.innerHTML = `<div class="mm-empty">当前画布还没有卡片。<br>先添加便签并用箭头连起来，这里就会自动生成清晰的学校式思维导图。</div>`;
      els.mmLinks.innerHTML = '';
      els.mmCanvas.style.width = '520px'; els.mmCanvas.style.height = '240px';
      return;
    }
    // 紧凑分层树坐标（一屏完整看清，像学校思维导图一样利落）
    const ROW_H = 68, COL_GAP = 328, PAD_X = 28, PAD_Y = 28;
    const pos = [];
    const links = [];
    let leafRow = 0;
    const layout = (node, depth) => {
      let cy;
      if (!node.children.length) {
        cy = PAD_Y + leafRow * ROW_H + 30;
        leafRow++;
      } else {
        const cys = node.children.map((ch) => layout(ch, depth + 1));
        cy = (cys[0] + cys[cys.length - 1]) / 2;
      }
      const x = PAD_X + depth * COL_GAP;
      const w = depth === 0 ? 276 : 282;
      pos.push({ node, x, y: cy, w });
      for (const ch of node.children) links.push({ from: node, to: ch });
      return cy;
    };
    const root = forest[0];
    layout(root, 0);
    const maxDepth = Math.max(...pos.map((p) => p.node.depth));
    const W = PAD_X * 2 + (maxDepth + 1) * COL_GAP - 40;
    const H = Math.max(240, PAD_Y * 2 + Math.max(1, leafRow) * ROW_H);
    const byPos = new Map(pos.map((p) => [p.node.id, p]));
    els.mmCanvas.style.width = W + 'px';
    els.mmCanvas.style.height = H + 'px';
    els.mmLinks.setAttribute('viewBox', `0 0 ${W} ${H}`);
    els.mmLinks.style.width = W + 'px'; els.mmLinks.style.height = H + 'px';
    els.mmLinks.innerHTML = links.map(({ from, to }) => {
      const a = byPos.get(from.id), b = byPos.get(to.id);
      const x1 = a.x + a.w, y1 = a.y, x2 = b.x, y2 = b.y;
      const cx = (x1 + x2) / 2;
      const col = MM_COLORS[to.branchIdx % MM_COLORS.length];
      return `<path d="M${x1},${y1} C${cx},${y1} ${cx},${y2} ${x2},${y2}" fill="none" stroke="${col}" stroke-width="${from.depth === 0 ? 3.2 : 2.2}" stroke-linecap="round" opacity=".82"/>`;
    }).join('');
    const kindLbl = { handoff: '交接', preview: '交互', svg: '导图', image: '图' };
    els.mmNodes.innerHTML = pos.map(({ node, x, y, w }) => {
      const col = MM_COLORS[node.branchIdx % MM_COLORS.length];
      const tag = kindLbl[node.kind] ? `<span class="mm-tag">${kindLbl[node.kind]}</span>` : '';
      const toggle = node.rawKidCount > 0 && node.id !== '__root__'
        ? `<button type="button" class="mm-tg" data-mm-toggle="${esc(node.id)}" title="${node.collapsed ? '展开分支' : '收起分支'}" style="color:${col}">${node.collapsed ? '▸' : '▾'}</button>`
        : '';
      const style = node.depth === 0 ? `left:${x}px;top:${y}px;width:${w}px;` : `left:${x}px;top:${y}px;width:${w}px;border-color:${col};`;
      return `<div class="mm-node depth-${Math.min(3, node.depth)}${node.kind === 'handoff' ? ' is-handoff' : ''}${node.kind === 'preview' ? ' is-preview' : ''}" style="${style}" data-mm-jump="${esc(node.id)}">
        <div class="mm-txt"><div class="mm-nt">${renderInlineTex(node.title)}</div>${node.summary && node.depth <= 2 ? `<div class="mm-ns">${renderInlineTex(node.summary)}</div>` : ''}</div>
        ${tag}${toggle}
      </div>`;
    }).join('');
    if (autoFit) requestAnimationFrame(fitMindmap); else applyMmZoom();
  }
  function closeAtlasPanel() {
    atlasOpen = false;
    els.atlasPanel?.classList.add('hidden');
    if (els.atlasLinks) els.atlasLinks.innerHTML = '';
  }
  function selectAtlas(sel) {
    if (!sel) return;
    atlasSel = sel;
    if (!atlasOpen) return;
    $$('.atlas-card', els.atlasCols).forEach((el) => { const key = el.dataset.atlasAgent ? 'agent:' + el.dataset.atlasAgent : 'node:' + el.dataset.atlasNode; el.classList.toggle('sel', key === sel); });
    renderAtlasSide();
    const hit = els.atlasCols.querySelector(`.atlas-card[data-atlas-sel="${sel.replace(/"/g, '\\"')}"]`);
    if (hit && hit.scrollIntoView) { try { hit.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* 忽略 */ } }
  }
  function renderAtlasPanel() {
    if (!atlasOpen || !S || !PJ || !els.atlasCols) return;
    const { nodes, links, byId } = atlasData();
    const shared = atlasSharedMap(nodes, links);
    const feats = nodes.filter((n) => n.kind === 'feature');
    const arts = nodes.filter((n) => n.kind !== 'feature');
    const roster = S.roster || [];
    if (!atlasSel || (String(atlasSel).startsWith('node:') && !byId.has(atlasSel.slice(5))) || (String(atlasSel).startsWith('agent:') && !roster.some((a) => 'agent:' + a.id === atlasSel))) {
      atlasSel = feats.length ? 'node:' + feats[0].id : (nodes.length ? 'node:' + nodes[0].id : (roster.length ? 'agent:' + roster[0].id : null));
    }
    const nC = arts.filter((n) => n.kind === 'code').length, nM = arts.filter((n) => n.kind === 'mock').length, nR = arts.filter((n) => n.kind === 'result').length;
    if (els.atlasSub) els.atlasSub.textContent = `《${PJ.name}》· 先看骨架与连线，点卡片才看代码 / 构想 / 对照细节`;
    if (els.atlasStats) els.atlasStats.innerHTML =
      `<span class="as-stat"><i class="dot f"></i>功能 <b>${feats.length}</b><em>构想 ${feats.filter((n) => n.status === 'idea').length} · 开发 ${feats.filter((n) => n.status === 'doing' || n.status === 'compare').length} · 落地 ${feats.filter((n) => n.status === 'done').length}</em></span>`
      + `<span class="as-stat"><i class="dot c"></i>代码块 <b>${nC}</b>${nC ? `<em>新建 ${arts.filter((n) => n.kind === 'code' && n.change === 'new').length} · 修改 ${arts.filter((n) => n.kind === 'code' && n.change === 'edit').length}</em>` : ''}</span>`
      + `<span class="as-stat"><i class="dot m"></i>前端构想 <b>${nM}</b></span>`
      + `<span class="as-stat"><i class="dot r"></i>实拍对照 <b>${nR}</b>${nR ? `<em>对齐 ${arts.filter((n) => n.kind === 'result' && n.verdict === 'aligned').length} · 差异 ${arts.filter((n) => n.kind === 'result' && n.verdict === 'diff').length}</em>` : ''}</span>`
      + `<span class="as-stat${shared.size ? ' hot' : ''}"><i class="dot s"></i>共享点 <b>${shared.size}</b></span>`
      + `<span class="as-stat"><i class="dot v"></i>通讯 <b>${atlasMsgs().length}</b></span>`;
    if (!nodes.length) {
      els.atlasCols.innerHTML = `<div class="atlas-empty"><b>架构图谱还是空的。</b><br>你可以让 Agent 先把功能、代码位置、可交互构想和实拍对照挂进来，再连成脑图；卡片表面只留大白话短句，点开右侧才看代码片段和细节。</div>`;
      els.atlasLinks.innerHTML = '';
      renderAtlasSide();
      return;
    }
    const agents = roster.length ? roster : Array.from(new Set(nodes.map((n) => n.owner).filter(Boolean))).map((name) => ({ id: 'x_' + name, name, category: '通用', status: 'idle' }));
    const kidsOf = new Map();
    for (const l of links) { if (!kidsOf.has(l.from)) kidsOf.set(l.from, []); kidsOf.get(l.from).push(l.to); }
    const featOrder = feats.slice().sort((a, b) => {
      const ia = agents.findIndex((x) => x.name === a.owner), ib = agents.findIndex((x) => x.name === b.owner);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    });
    const artOrder = []; const seenArt = new Set();
    for (const f of featOrder) for (const k of kidsOf.get(f.id) || []) { const t = byId.get(k); if (t && t.kind !== 'feature' && !seenArt.has(t.id)) { seenArt.add(t.id); artOrder.push(t.id); } }
    for (const a of arts) if (!seenArt.has(a.id)) { seenArt.add(a.id); artOrder.push(a.id); }
    const msgs = atlasMsgs();
    const msgPairs = new Map();
    for (const m of msgs) { if (!m.from || !m.to || m.to === '主人' || m.to === '*') continue; const k = [m.from, m.to].sort().join('|'); msgPairs.set(k, (msgPairs.get(k) || 0) + 1); }
    const agentMsgs = (a) => msgs.filter((m) => m.from === a.name || m.to === a.name).length;
    els.atlasCols.innerHTML = `
      <div class="atlas-col atlas-c-agents" data-col="agents"><div class="atlas-col-h">谁 · 工位</div>${agents.map((a) => atlasAgentCardHtml(a, featOrder.filter((f) => f.owner === a.name), agentMsgs(a))).join('')}</div>
      <div class="atlas-col atlas-c-features" data-col="features"><div class="atlas-col-h">要干的功能 <em>一张卡 = 一句话</em></div>${featOrder.map((f) => atlasFeatureCardHtml(f, (kidsOf.get(f.id) || []).map((id) => byId.get(id)).filter((x) => x && x.kind !== 'feature'), shared.get(f.id) || null)).join('')}${featOrder.length ? '' : '<div class="atlas-empty sm">还没有功能卡</div>'}</div>
      <div class="atlas-col atlas-c-arts" data-col="arts"><div class="atlas-col-h">怎么落地 · 点开看细节 <em>代码块 / 可交互构想 / 实拍对照</em></div>${artOrder.map((id) => { const n = byId.get(id); return n.kind === 'code' ? atlasCodeCardHtml(n, shared.get(n.id) || null) : n.kind === 'mock' ? atlasMockCardHtml(n, shared.get(n.id) || null) : atlasResultCardHtml(n, shared.get(n.id) || null); }).join('')}${artOrder.length ? '' : '<div class="atlas-empty sm">还没有代码块 / 构想 / 对照卡</div>'}</div>`;
    atlasStageState = { featOrder: featOrder.map((f) => f.id), featOwner: Object.fromEntries(featOrder.map((f) => [f.id, f.owner || ''])), artOrder, kidsOf, kinds: Object.fromEntries(nodes.map((n) => [n.id, n.kind])), agents: agents.map((a) => ({ id: a.id, name: a.name, color: a.color || authorColor(a.name) })), pairKeys: Array.from(msgPairs.keys()).filter((k) => { const [x, y] = k.split('|'); return agents.some((a) => a.name === x) && agents.some((a) => a.name === y); }), msgPairs, links };
    renderAtlasSide();
    requestAnimationFrame(() => { if (atlasOpen) layoutAtlas(); });
    setTimeout(() => { if (atlasOpen) layoutAtlas(); }, 90);
  }
  function renderAtlasSide() {
    if (!els.atlasSide || !S) return;
    const { nodes, links, byId } = atlasData();
    const shared = atlasSharedMap(nodes, links);
    const msgs = atlasMsgs();
    const sid = String(atlasSel || '');
    const ownersChips = (names) => `<div class="as-owners">${names.map((nm) => `<button class="as-own" data-atlas-agent="${esc(rosterByName(nm) ? rosterByName(nm).id : '')}" title="看 ${esc(nm)} 工位"><span class="by-av xs" style="background:${esc(authorColor(nm))}">${esc(authorGlyph(nm))}</span><b>${esc(nm)}</b></button>`).join('')}</div>`;
    const frow = (f) => `<button class="as-item" data-atlas-goto="node:${esc(f.id)}"><span class="as-ico k-feature">${ATLAS_KI.feature}</span><b>${esc(f.title)}</b><em>${esc(ATLAS_FS[f.status] || '')}</em></button>`;
    const orow = (o) => `<button class="as-item" data-atlas-goto="node:${esc(o.id)}"><span class="as-ico k-${esc(o.kind)}">${ATLAS_KI[o.kind] || '·'}</span><b>${esc(o.title)}</b><em>${o.kind === 'code' ? esc(ATLAS_CH[o.change] || '') : o.kind === 'result' ? esc(ATLAS_VD[o.verdict] || '') : '可交互'}</em></button>`;
    const pointsHtml = (pts, label) => (pts && pts.length ? `<div class="as-sec-h">${label} <span>${pts.length}</span></div><ul class="as-points">${pts.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '');
    const threadHtml = (n, list) => `<div class="as-sec-h">卡片下的协作通讯 <span>${list.length}</span></div>${list.length ? list.slice(-10).map((m) => atlasMsgHtml(m)).join('') : `<div class="as-empty">还没有通讯。用 <code>agent.msg {to:"协作方", ref:"${esc(n.id)}", text:"我改…你改…"}</code> 挂到这张卡。</div>`}`;
    const shareWarn = (label, n, own) => `<div class="as-share-warn"><b>${label} · 共享 ${own.length} 人</b><span>${own.map(esc).join(' ⇄ ')} 都牵到它：先 <code>agent.msg {ref:"${esc(n.id)}"}</code> 对齐各自改哪一段再动手。</span></div>`;
    const nodeFoot = (n) => `<div class="as-foot">${n.owner ? `<button class="btn" data-atlas-agent="${esc(rosterByName(n.owner) ? rosterByName(n.owner).id : '')}">看负责人 ${esc(n.owner)}</button>` : ''}<button class="btn ghost" data-open-outputs="1" data-out-author="${esc(n.owner || 'all')}">看项目产出</button></div>`;

    if (sid.startsWith('agent:')) {
      const a = ((S && S.roster) || []).find((x) => x.id === sid.slice(6));
      if (!a) { els.atlasSide.innerHTML = '<div class="as-empty">找不到这个工位。</div>'; return; }
      const feats = nodes.filter((n) => n.kind === 'feature' && n.owner === a.name);
      const mine = msgs.filter((m) => m.from === a.name || m.to === a.name).slice(-8);
      const wt = (a.worktree && Array.isArray(a.worktree.paths)) ? a.worktree.paths : [];
      const wtRooms = ((a.worktree && a.worktree.rooms) || []).map((rid) => { const rr = (S.rooms || []).find((r) => r.id === rid); return rr ? rr.name : rid; });
      els.atlasSide.innerHTML = `
        <div class="as-head"><span class="at-av lg" style="background:${esc(a.color || authorColor(a.name))}">${esc(a.glyph || a.name.slice(0, 1))}</span><div class="as-head-t"><b>${esc(a.name)}</b><span class="at-cat">${esc(agentCat(a))}</span><em>${esc(a.role || '协作 Agent')}</em></div><button class="ghost-ic" data-atlas-side-close title="收起详情">×</button></div>
        <div class="as-doing">${a.doing ? esc(a.doing) : '还没写正在做啥（agent.update {doing}）'}</div>
        <div class="as-kv"><span>工作树路径</span><code>${wt.length ? wt.map(esc).join('<br>') : '—'}</code></div>
        <div class="as-kv"><span>工作区</span><code>${wtRooms.length ? wtRooms.map(esc).join('、') : '—'}</code></div>
        <div class="as-sec-h">它的功能卡 <span>${feats.length}</span></div>
        ${feats.length ? feats.map(frow).join('') : '<div class="as-empty">还没建功能卡。让它在开工时用 <code>atlas.node {kind:"feature", title, summary}</code> 挂一张。</div>'}
        <div class="as-sec-h">与它相关的通讯 <span>${mine.length}</span></div>
        ${mine.length ? mine.map((m) => atlasMsgHtml(m)).join('') : `<div class="as-empty">暂无通讯。协作时用 <code>agent.msg {from:"${esc(a.name)}", to:"…", ref:"卡片id", text:"我改…你改…"}</code>。</div>`}
        <div class="as-sec-h">成果报告（折叠）</div>${atlasReportDetails(a)}
        <div class="as-foot"><button class="btn" data-open-outputs="1" data-out-author="${esc(a.name)}">看它的产出</button></div>`;
      return;
    }
    const n = sid.startsWith('node:') ? byId.get(sid.slice(5)) : null;
    if (!n) { els.atlasSide.innerHTML = '<div class="as-empty">点左侧任何一张卡片，这里显示细节（代码位置与片段 / 可交互构想 / 实拍对照 / 卡片下的通讯）。</div>'; return; }
    const shareOwn = shared.get(n.id) || [];
    const ownNames = shareOwn.length ? shareOwn : (n.owner ? [n.owner] : []);
    const refMsgs = msgs.filter((m) => m.ref === n.id);
    const parents = links.filter((l) => l.to === n.id && byId.get(l.from) && byId.get(l.from).kind === 'feature').map((l) => byId.get(l.from));
    const kindTag = `<span class="at-kind k-${esc(n.kind)}">${ATLAS_KI[n.kind]} ${esc(ATLAS_KL[n.kind] || n.kind)}</span>`;
    let body = '';
    if (n.kind === 'feature') {
      const kids = (links.filter((l) => l.from === n.id).map((l) => byId.get(l.to))).filter((x) => x && x.kind !== 'feature');
      body = `${ownNames.length ? ownersChips(ownNames) : ''}${shareOwn.length ? shareWarn('共享功能', n, shareOwn) : ''}
        ${pointsHtml(n.points, '验收点')}
        <div class="as-sec-h">牵到的落地卡 <span>${kids.length}</span></div>
        ${kids.length ? kids.map(orow).join('') : '<div class="as-empty">还没连线：<code>atlas.link {from:"' + esc(n.id) + '", to: 代码块/构想/对照 id}</code></div>'}
        ${threadHtml(n, refMsgs)}
        ${atlasReportDetails(rosterByName(n.owner))}
        ${nodeFoot(n)}`;
    } else if (n.kind === 'code') {
      const pathTxt = `${n.path || ''}${n.lines ? ':' + n.lines : ''}`;
      body = `${ownNames.length ? ownersChips(ownNames) : ''}
        <div class="as-codepath"><code>${esc(pathTxt)}</code><button class="at-copy" data-atlas-copy="${esc(pathTxt)}">复制</button></div>
        ${n.role ? `<div class="as-role">${esc(n.role)}</div>` : ''}
        ${shareOwn.length ? shareWarn('共享代码块', n, shareOwn) : ''}
        ${n.code ? `<div class="as-sec-h">代码片段 <span>${esc(n.lang || 'code')}</span></div><pre class="as-pre"><code>${esc(n.code)}</code></pre>` : '<div class="as-empty">没附代码片段：卡片只给了位置和职责，要细节让负责 Agent 用 <code>atlas.node {id</code> + <code>code:"…"}</code> 补上。</div>'}
        ${pointsHtml(n.points, '改动点')}
        <div class="as-sec-h">它实现的功能 <span>${parents.length}</span></div>
        ${parents.length ? parents.map(frow).join('') : '<div class="as-empty">还没有功能卡牵到它。</div>'}
        ${threadHtml(n, refMsgs)}
        ${nodeFoot(n)}`;
    } else if (n.kind === 'mock') {
      body = `${ownNames.length ? ownersChips(ownNames) : ''}
        <div class="as-sec-h">可交互构想 <span>沙箱里直接点 / 拖 / 切换</span></div>
        <iframe class="as-live" sandbox="allow-scripts" title="${esc(n.title)}" srcdoc="${esc(n.html || '')}"></iframe>
        ${pointsHtml(n.points, '设计要点')}
        <div class="as-sec-h">它服务的功能 <span>${parents.length}</span></div>
        ${parents.length ? parents.map(frow).join('') : '<div class="as-empty">还没有功能卡牵到它。</div>'}
        ${threadHtml(n, refMsgs)}
        ${nodeFoot(n)}`;
    } else {
      body = `${ownNames.length ? ownersChips(ownNames) : ''}
        <div class="as-cmp2">
          <figure><img src="${esc(n.asset || '')}" alt="构想图" data-atlas-shot="${esc(n.asset || '')}" loading="lazy"><figcaption>构想图（设计口径）</figcaption></figure>
          <figure><img src="${esc(n.actual || '')}" alt="实际产品实拍" data-atlas-shot="${esc(n.actual || '')}" loading="lazy"><figcaption>实际产品实拍</figcaption></figure>
        </div>
        ${pointsHtml(n.points, '差异点')}
        <div class="as-sec-h">它对照的功能 <span>${parents.length}</span></div>
        ${parents.length ? parents.map(frow).join('') : '<div class="as-empty">还没有功能卡牵到它。</div>'}
        ${threadHtml(n, refMsgs)}
        ${nodeFoot(n)}`;
    }
    els.atlasSide.innerHTML = `<div class="as-kindrow">${kindTag}${n.kind === 'feature' ? `<span class="at-pill f-${esc(n.status || 'doing')}">${esc(ATLAS_FS[n.status] || n.status || '')}</span>` : ''}${n.kind === 'code' ? `<span class="at-change ${esc(n.change || 'edit')}">${esc(ATLAS_CH[n.change] || n.change || '修改')}</span>` : ''}${n.kind === 'result' ? `<span class="at-verdict ${esc(n.verdict || 'pending')}">${esc(ATLAS_VD[n.verdict || 'pending'] || n.verdict)}</span>` : ''}<button class="ghost-ic" data-atlas-side-close title="收起详情">×</button></div>
      <div class="as-title">${esc(n.title)}</div>${n.summary ? `<p class="as-sum">${esc(n.summary)}</p>` : ''}${body}`;
  }
  function layoutAtlas() {
    if (!atlasOpen || !els.atlasStage || !els.atlasCols) return;
    const stage = els.atlasStage, cols = els.atlasCols, svg = els.atlasLinks;
    const colA = cols.querySelector('[data-col="agents"]'), colF = cols.querySelector('[data-col="features"]'), colR = cols.querySelector('[data-col="arts"]');
    if (!colA || !colF || !colR) return;
    const st = atlasStageState;
    const cardsOf = (c) => Array.from(c.querySelectorAll(':scope > .atlas-card'));
    const headH = (c) => { const h = c.querySelector('.atlas-col-h'); return h ? h.offsetHeight + 6 : 0; };
    const aCards = cardsOf(colA), fCards = cardsOf(colF), rCards = cardsOf(colR);
    for (const c of [colA, colF, colR]) { c.style.height = ''; cardsOf(c).forEach((el) => { el.style.position = ''; el.style.top = ''; el.style.left = ''; el.style.right = ''; }); }
    const gap = 10;
    const ha = headH(colA), hf = headH(colF), hr = headH(colR);
    const aH = aCards.map((e) => e.offsetHeight), fH = fCards.map((e) => e.offsetHeight), rH = rCards.map((e) => e.offsetHeight);
    const rPos = new Map(); let y = hr;
    rCards.forEach((el, i) => { rPos.set(el, y); y += rH[i] + gap; });
    const rBottom = y;
    const resolve = (hs, desired, start) => {
      const out = [];
      for (let i = 0; i < hs.length; i++) {
        let top = desired[i] == null ? (i ? out[i - 1] + hs[i - 1] + gap : start) : desired[i];
        if (i) top = Math.max(top, out[i - 1] + hs[i - 1] + gap);
        out.push(Math.max(start, top));
      }
      return out;
    };
    // 功能：对齐到其子卡中心
    const fDesired = fCards.map((el) => {
      const fid = el.dataset.atlasNode;
      const kids = ((st && st.kidsOf.get(fid)) || []).map((id) => rCards.find((x) => x.dataset.atlasNode === id)).filter(Boolean);
      if (!kids.length) return null;
      const cs = kids.map((k) => rPos.get(k) + k.offsetHeight / 2);
      return cs.reduce((a, b) => a + b, 0) / cs.length - el.offsetHeight / 2;
    });
    const fTops = resolve(fH, fDesired, hf);
    const fPos = new Map(); fCards.forEach((el, i) => fPos.set(el, fTops[i]));
    // 工位：对齐到自己功能卡中心
    const aDesired = aCards.map((el) => {
      const name = (st && st.agents.find((a) => a.id === el.dataset.atlasAgent) || {}).name;
      const fs = fCards.filter((f) => st && st.featOwner[f.dataset.atlasNode] === name);
      if (!fs.length) return null;
      const cs = fs.map((f) => fPos.get(f) + f.offsetHeight / 2);
      return cs.reduce((a, b) => a + b, 0) / cs.length - el.offsetHeight / 2;
    });
    const aTops = resolve(aH, aDesired, ha);
    const aPos = new Map(); aCards.forEach((el, i) => aPos.set(el, aTops[i]));
    // apply absolute
    const apply = (c, cards, pos) => {
      let bottom = 0;
      cards.forEach((el) => { const t = pos.get(el); el.style.position = 'absolute'; el.style.top = t + 'px'; el.style.left = '0'; el.style.right = '0'; bottom = Math.max(bottom, t + el.offsetHeight); });
      c.style.height = Math.max(bottom + 8, 40) + 'px';
    };
    apply(colR, rCards, rPos); apply(colF, fCards, fPos); apply(colA, aCards, aPos);
    // 坐标（相对 stage 内容坐标）
    const stRect = stage.getBoundingClientRect();
    const boxOf = (el, col, top) => {
      const cr = col.getBoundingClientRect();
      const left = cr.left - stRect.left + stage.scrollLeft;
      return { l: left, r: left + el.offsetWidth, cx: left + el.offsetWidth / 2, top: cr.top - stRect.top + stage.scrollTop + top, bottom: cr.top - stRect.top + stage.scrollTop + top + el.offsetHeight, cy: cr.top - stRect.top + stage.scrollTop + top + el.offsetHeight / 2 };
    };
    const aBox = new Map(), fBox = new Map(), rBox = new Map();
    aCards.forEach((el, i) => aBox.set(el.dataset.atlasAgent, boxOf(el, colA, aTops[i])));
    fCards.forEach((el, i) => fBox.set(el.dataset.atlasNode, boxOf(el, colF, fTops[i])));
    rCards.forEach((el, i) => rBox.set(el.dataset.atlasNode, boxOf(el, colR, rPos.get(el))));
    const W = Math.max(stage.clientWidth, cols.scrollWidth, 400), H = Math.max(colA.offsetHeight + ha, colF.offsetHeight + hf, colR.offsetHeight + hr, 120);
    const paths = [];
    const bez = (x1, y1, x2, y2, k) => { const dx = Math.max(24, Math.abs(x2 - x1) * (k || 0.45)); return `M${x1.toFixed(1)},${y1.toFixed(1)} C${(x1 + dx).toFixed(1)},${y1.toFixed(1)} ${(x2 - dx).toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`; };
    // agent → feature
    if (st) for (const fid of st.featOrder) {
      const fb = fBox.get(fid); if (!fb) continue;
      const owner = st.featOwner[fid];
      const ag = st.agents.find((a) => a.name === owner);
      const ab = ag ? aBox.get(ag.id) : null; if (!ab) continue;
      paths.push(`<path d="${bez(ab.r, ab.cy, fb.l, fb.cy, 0.4)}" fill="none" stroke="${esc(ag.color)}" stroke-width="1.5" opacity=".5"/>`);
    }
    // feature → artifact
    const kindColor = { code: '#2F6FEB', mock: '#B85C8A', result: '#1D9E75' };
    if (st) for (const fid of st.featOrder) {
      const fb = fBox.get(fid); if (!fb) continue;
      for (const kid of (st.kidsOf.get(fid) || [])) {
        const rb = rBox.get(kid); if (!rb) continue;
        const target = st.links && st.links.find((l) => l.from === fid && l.to === kid);
        const col = kindColor[(st.kinds && st.kinds[kid]) || 'code'] || '#7A7568';
        paths.push(`<path d="${bez(fb.r, fb.cy, rb.l, rb.cy, 0.42)}" fill="none" stroke="${col}" stroke-width="1.8" opacity=".75"/>`);
        paths.push(`<circle cx="${fb.r.toFixed(1)}" cy="${fb.cy.toFixed(1)}" r="2.6" fill="${col}"/>`);
      }
    }
    // feature → feature (depends)
    if (st) for (const l of st.links || []) {
      if (l.rel !== 'depends') continue;
      const a = fBox.get(l.from), b = fBox.get(l.to); if (!a || !b) continue;
      paths.push(`<path d="${bez(a.r, a.cy, b.r, b.cy, 0.25)}" fill="none" stroke="#9A9484" stroke-width="1.3" stroke-dasharray="4 3" opacity=".8"/>`);
    }
    // agent ↔ agent 通讯（左缘虚线弧）+ 标签
    if (st) for (const key of st.pairKeys) {
      const [n1, n2] = key.split('|');
      const a1 = st.agents.find((x) => x.name === n1), a2 = st.agents.find((x) => x.name === n2);
      const b1 = a1 ? aBox.get(a1.id) : null, b2 = a2 ? aBox.get(a2.id) : null; if (!b1 || !b2) continue;
      const bx = Math.min(b1.l, b2.l) - 22;
      const y1 = Math.min(b1.cy, b2.cy), y2 = Math.max(b1.cy, b2.cy);
      paths.push(`<path d="M${b1.l.toFixed(1)},${b1.cy.toFixed(1)} C${bx.toFixed(1)},${b1.cy.toFixed(1)} ${bx.toFixed(1)},${b2.cy.toFixed(1)} ${b2.l.toFixed(1)},${b2.cy.toFixed(1)}" fill="none" stroke="#7C5CFC" stroke-width="1.5" stroke-dasharray="4 3" opacity=".8"/>`);
      paths.push(`<text class="at-lbl" x="${(bx - 2).toFixed(1)}" y="${((y1 + y2) / 2).toFixed(1)}" text-anchor="end" fill="#6C5CE7">通讯 ×${st.msgPairs.get(key) || 0}</text>`);
    }
    if (svg) {
      svg.setAttribute('width', W); svg.setAttribute('height', H);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.style.width = W + 'px'; svg.style.height = H + 'px';
      svg.innerHTML = paths.join('');
    }
  }
  // ---------------------------------------------------------------- 产出总览面板（谁做的、确认了没、多了能筛）
  function openOutputsPanel(opts = {}) {
    if (!PJ || !S) { toast('先进入一个项目'); return; }
    if (opts.author !== undefined) outAuthor = opts.author || 'all';
    if (opts.review !== undefined) outReview = ['all', 'none', 'kept', 'rejected'].includes(opts.review) ? opts.review : 'all';
    if (opts.kind !== undefined) outKind = opts.kind || 'all';
    outputsOpen = true;
    if (els.outSearch) els.outSearch.value = outQuery;
    if (els.outKind) els.outKind.value = outKind;
    if (els.outReview) els.outReview.value = outReview;
    els.outputsPanel?.classList.remove('hidden');
    renderOutputsPanel();
  }
  function closeOutputsPanel() {
    outputsOpen = false;
    els.outputsPanel?.classList.add('hidden');
  }
  function filteredOutputs() {
    const q = outQuery.trim().toLowerCase();
    return collectOutputs().filter((o) => {
      if (outAuthor !== 'all' && o.author !== outAuthor) return false;
      if (outKind !== 'all' && o.kind !== outKind) return false;
      if (outReview !== 'all' && o.review !== outReview) return false;
      if (q) { const hay = `${o.title} ${o.author} ${o.text} ${o.roomName}`.toLowerCase(); if (!hay.includes(q)) return false; }
      return true;
    });
  }
  function renderOutputsPanel() {
    if (!outputsOpen || !S) return;
    const all = collectOutputs();
    const list = filteredOutputs();
    const counts = new Map();
    for (const o of all) counts.set(o.author, (counts.get(o.author) || 0) + 1);
    const authors = Array.from(counts.keys()).sort((a, b) => counts.get(b) - counts.get(a));
    if (els.outSub) els.outSub.textContent = `《${PJ.name}》· ${all.length} 件产出 · ${authors.length} 位作者 · 成果即交付，不必等确认`;
    if (els.outCount) els.outCount.textContent = `显示 ${list.length} / ${all.length}`;
    if (els.outAuthors) {
      els.outAuthors.innerHTML = `<button class="out-au${outAuthor === 'all' ? ' on' : ''}" data-out-filter="all">全部 <b>${all.length}</b></button>`
        + authors.map((nm) => `<button class="out-au${outAuthor === nm ? ' on' : ''}" data-out-filter="${esc(nm)}" title="只看「${esc(nm)}」的产出">${authorAvatar(nm, 'xs')}<span>${esc(nm)}</span><b>${counts.get(nm)}</b></button>`).join('');
    }
    if (!els.outList) return;
    if (!all.length) { els.outList.innerHTML = '<div class="out-empty">这个项目还没有产出。Agent 用 item.add / doc.create 产出时带 author 就会自动归属到这里。</div>'; return; }
    if (!list.length) { els.outList.innerHTML = '<div class="out-empty">没有符合筛选的产出。<button class="out-reset" data-out-reset="1">清除筛选</button></div>'; return; }
    const groups = new Map();
    for (const o of list) { if (!groups.has(o.author)) groups.set(o.author, []); groups.get(o.author).push(o); }
    els.outList.innerHTML = Array.from(groups.entries()).map(([nm, rows]) => {
      const r = rosterByName(nm);
      return `<div class="out-group">
        <div class="out-ghead">${authorAvatar(nm)}<b>${esc(nm)}</b><span class="out-gn">${rows.length} 件产出</span>${r ? `<span class="out-grole">${esc(r.role || '协作 Agent')} · ${r.status === 'working' ? '开工中' : r.status === 'disabled' ? '已停用' : '待命'}</span>` : '<span class="out-grole">产出署名</span>'}</div>
        ${rows.map((o) => outRowHtml(o)).join('')}
      </div>`;
    }).join('');
  }
  async function focusOutput(id) {
    const o = collectOutputs().find((x) => x.id === id);
    if (!o) { toast('找不到这件产出（可能已被清理）'); return; }
    closeOutputsPanel();
    if (o.kind === 'doc') {
      await act('room.open', { roomId: o.roomId });
      await act('doc.select', { docId: o.id });
    } else {
      if (!activeRoom() || activeRoom().id !== o.roomId) await act('room.open', { roomId: o.roomId });
      await act('view.focus', { itemId: o.id });
    }
  }
  function openHandoffModal(id) {
    const list = (S && S.roster) || [];
    const a = list.find((x) => x.id === id);
    if (!a) return;
    const others = list.filter((x) => x.id !== id);
    if (!others.length) { toast('没有其他 Agent 可接手；先让对方接入本项目'); return; }
    openModal(`<h2>交接「${esc(a.name)}」的工位</h2><p class="lead">选接手 Agent 并写一句交接备注；交接后对方转「工作中」，${esc(a.name)} 转「待命」并留下交接记录。</p>
      <div class="form-row"><label>交给</label><select id="ar-handoff-to">${others.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}${x.role ? ' · ' + esc(x.role) : ''}</option>`).join('')}</select></div>
      <div class="form-row"><label>交接备注</label><input id="ar-note" placeholder="例如：接口已对齐，剩下的联调交给下一位"></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn primary" data-mact="ar-handoff-go" data-from="${esc(id)}">交接工位</button></div>`);
  }
  function openAskModal(toId) {
    const list = (S && S.roster) || [];
    if (!list.length) { toast('当前项目还没有 Agent 工位，先让 Agent 接入'); return; }
    const opts = list.map((a) => `<option value="${esc(a.id)}"${a.id === toId ? ' selected' : ''}>${esc(a.name)}</option>`).join('')
      + `<option value="*"${toId === '*' ? ' selected' : ''}>全体 Agent</option>`;
    openModal(`<h2>给工位发提醒</h2><p class="lead">给某位工位或全体留一条提醒；需要你拍板决断的事才会亮红点。</p>
      <div class="form-row"><label>发给</label><select id="ar-to">${opts}</select></div>
      <div class="form-row"><label>提醒内容</label><textarea id="ar-ask-text" rows="3" placeholder="例如：把导出按钮先对齐好再合并"></textarea></div>
      <div class="form-row"><label>截图（可选，有就附，最多 3 张）</label><input id="ar-ask-shots" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn primary" data-mact="ar-ask-go">发送</button></div>`);
    setTimeout(() => { const t = $('#ar-ask-text'); if (t) t.focus(); }, 30);
  }
  function openReplyModal(askId) {
    const q = ((S && S.asks) || []).find((x) => x.id === askId);
    if (!q) return;
    openModal(`<h2>处理提醒</h2><p class="lead">${esc(q.fromName)} → ${esc(q.toName)}：${esc(q.text)}</p>
      <div class="form-row"><label>回复（可留空直接确认）</label><textarea id="ar-reply-text" rows="2" placeholder="例如：已核对，按这个方案走"></textarea></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn danger" data-mact="ar-reject-go" data-ask="${esc(askId)}">否决</button><button class="btn primary" data-mact="ar-confirm-go" data-ask="${esc(askId)}">确认</button></div>`);
  }
  function askLeaveAgent(id) {
    const a = ((S && S.roster) || []).find((x) => x.id === id);
    if (!a) return;
    openModal(`<h2>退出并删除工位「${esc(a.name)}」</h2>
      <p class="lead">对话结束或完工后删掉工位，画布保持干净。默认会在你最后一张产出卡旁留一张黄底「交接便签」，方便新对话直接接手。</p>
      <div class="form-row"><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input id="ar-leave-ho" type="checkbox" checked style="width:auto"> 在画布末尾留一张「交接便签」</label></div>
      <div class="form-row"><label>交接备注（给下一个 Agent 看，可留空）</label><textarea id="ar-leave-note" rows="3" placeholder="例如：已完成拖拽交互，下一步接后端校验"></textarea></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn danger" data-mact="ar-leave-go" data-id="${esc(id)}">确认退场</button></div>`);
    setTimeout(() => { const t = $('#ar-leave-note'); if (t) t.focus(); }, 30);
  }
  async function uploadShotFile(file) {
    const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('读取图片失败')); fr.readAsDataURL(file); });
    const j = await api(`/api/projects/${PJ.id}/upload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: file.name || 'shot.png', dataUrl }) });
    return j.url;
  }
  function showShot(url) {
    if (!els.lightbox || !els.lbImg) return;
    lbItem = null; lbGallery = null;
    if (els.lbPrev) els.lbPrev.classList.add('hidden');
    if (els.lbNext) els.lbNext.classList.add('hidden');
    els.lbImg.src = url; els.lbImg.alt = '截图大图';
    if (els.lbCap) els.lbCap.textContent = '';
    els.lightbox.classList.remove('hidden');
  }

  function renderCanvas(r) {
    if (!camReady) { cam = { x: 0, y: 0, z: 1 }; fitViewLocal(); } else applyCam();
    for (const id of [...sel]) { const it = itemById(id); if (!it || it.deleted) sel.delete(id); }
    const live = r.items.filter((i) => !i.deleted);
    const open = r.marks.filter((m) => m.status === 'open'), old = r.marks.filter((m) => m.status === 'old');
    els.brandName.textContent = PJ.name;
    els.brandStats.textContent = `${live.length} 卡${open.length ? ' · ' + open.length + ' 批注' : ''}`;
    els.zones.innerHTML = (r.zones || []).map((z) => `<div class="zone" style="left:${z.x}px;top:${z.y}px;width:${z.w}px;height:${z.h}px"><span class="zone-label" data-zone="${esc(z.id)}">${esc(z.name)}</span></div>`).join('');
    renderItems(r);
    renderEdges(r);
    syncToolbar();
    if (popId) { refreshPopover(); els.popover.classList.remove('hidden'); }
    if (agentPopId) renderAgentPop();
    if (drawerOpen && drawerMode === 'trash') renderDrawer();
    if (lbItem) { const it = itemById(lbItem); if (it && !it.deleted) updateLightbox(it); else closeLightbox(); }
    drawMinimap(r);
  }
  function syncToolbar() {
    els.stage.dataset.tool=tool;
    $$('#toolbar .tb').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  }
  function setInteractive(id) {
    interactiveItemId = id || null;
    for (const el of els.items.querySelectorAll('.card.preview[data-id]')) {
      const on = el.dataset.id === interactiveItemId;
      el.classList.toggle('interactive', on);
      const btn = el.querySelector('[data-pv-toggle]');
      if (btn) { btn.classList.toggle('on', on); btn.textContent='聚焦'; }
    }
  }
  function cardHoverHtml(it) {
    const canView = it.kind === 'preview' || it.kind === 'svg' || it.kind === 'image';
    return `<div class="hover-acts">`
      + `<button data-hover="detail" data-id="${it.id}" title="打开详情抽屉">详情</button>`
      + `<button data-hover="mark" data-id="${it.id}" title="写批注">💬 批注</button>`
      + (canView ? `<button data-hover="view" data-id="${it.id}" title="独立全屏窗口打开">↗ 新窗口</button>` : '')
      + `<button data-hover="keep" data-id="${it.id}" title="保留这张">✓ 保留</button>`
      + `<button data-hover="reject" data-id="${it.id}" title="不行">✕ 不行</button>`
      + `<button data-hover="del" data-id="${it.id}" title="移入回收站（可恢复）">删</button></div>`;
  }
  function cardReviewHtml(it) {
    if (!it.review || it.review === 'pending') return '';
    const tip = it.reviewBy ? ` title="由 ${esc(it.reviewBy)} 确认${it.reviewAt ? ' · ' + fmtTime(it.reviewAt) : ''}"` : '';
    return it.review === 'kept' ? `<span class="rv-badge kept"${tip}>保留${it.reviewBy ? ' · ' + esc(it.reviewBy) : ''}</span>` : `<span class="rv-badge rejected"${tip}>不行${it.reviewBy ? ' · ' + esc(it.reviewBy) : ''}</span>`;
  }
  const TREE_COLORS = ['#d9822b', '#1f9d73', '#2288c9', '#d93f63', '#6c63d9'];
  function hexToRgba(hex, a) {
    if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return `rgba(79,123,232,${a})`;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${a})`;
  }
  function computeTreeMeta(r) {
    const hidden = new Set(), kidsCount = new Map(), depthMap = new Map(), colorMap = new Map();
    if (!r || r.kind !== 'canvas') return { hidden, kidsCount, depthMap, colorMap, isTree: false };
    const live = (r.items || []).filter((i) => !i.deleted);
    const byId = new Map(live.map((i) => [i.id, i]));
    const out = new Map(), inDeg = new Map();
    for (const it of live) { out.set(it.id, []); inDeg.set(it.id, 0); }
    for (const e of (r.edges || [])) {
      if (e.kind === 'about') continue; // 跨模块索引虚线不参与父→子折叠与树深度！
      if (!byId.has(e.from) || !byId.has(e.to) || e.from === e.to) continue;
      out.get(e.from).push(e.to);
      inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
    }
    for (const [id, ks] of out.entries()) if (ks.length) kidsCount.set(id, ks.length);
    const hideSub = (id, seen = new Set()) => {
      if (seen.has(id)) return;
      seen.add(id);
      for (const cid of (out.get(id) || [])) {
        hidden.add(cid);
        hideSub(cid, seen);
      }
    };
    for (const it of live) if (it.collapsed) hideSub(it.id);

    const roots = live.filter((i) => (inDeg.get(i.id) || 0) === 0 && (out.get(i.id) || []).length > 0);
    const isTree = roots.length > 0 && (r.edges || []).length >= 2;
    const dfs = (id, depth, col, seen = new Set()) => {
      if (seen.has(id)) return;
      seen.add(id);
      const it = byId.get(id);
      const myCol = it?.color || col;
      if (!depthMap.has(id)) depthMap.set(id, depth);
      if (myCol && !colorMap.has(id)) colorMap.set(id, myCol);
      const kids = out.get(id) || [];
      kids.forEach((cid, idx) => {
        const cIt = byId.get(cid);
        const childCol = depth === 0 ? (cIt?.color || TREE_COLORS[idx % TREE_COLORS.length]) : myCol;
        dfs(cid, depth + 1, childCol, seen);
      });
    };
    roots.forEach((rt) => dfs(rt.id, 0, rt.color || '#272320'));
    return { hidden, kidsCount, depthMap, colorMap, isTree };
  }
  function renderInlineTex(raw) {
    const s = String(raw || '');
    if (!s.includes('$') && !s.includes('**') && !s.includes('`')) return esc(s);
    const tex = (window.StudioMath && window.StudioMath.texToHtml) ? window.StudioMath.texToHtml : (x) => esc(x);
    const tokens = [];
    const masked = s.replace(/\$([^$\n]+?)\$/g, (_, m) => {
      const k = `\x00T${tokens.length}\x00`;
      tokens.push(`<span class="mb-math">${tex(esc(m))}</span>`);
      return k;
    });
    let out = esc(masked);
    out = out.replace(/\*\*([^*]+?)\*\*/g, '<b>$1</b>');
    out = out.replace(/`([^`]+?)`/g, '<code class="card-code">$1</code>');
    return out.replace(/\x00T(\d+)\x00/g, (_, idx) => tokens[Number(idx)] || '');
  }
  function cardThumbHtml(it) {
    const imgs = Array.isArray(it.images) ? it.images : [];
    if (!imgs.length) return '';
    const first = imgs[0];
    return `<div class="note-thumb" title="已内置 ${imgs.length} 张图片，点开卡片查看"><img src="${esc(first.url)}" alt="" draggable="false">${imgs.length > 1 ? `<span>+${imgs.length - 1}</span>` : ''}</div>`;
  }
  function noteSurfaceText(it) {
    const isHandoff = Array.isArray(it.tags) && it.tags.includes('handoff');
    const fullTxt = String(it.text || '');
    const cardTitle = isHandoff ? compactBriefText(it.title || '交接便签', 18) : (it.title || '便签');
    if (it.compact) return { cardTitle, surfaceTxt: it.summary ? String(it.summary) : '', hasLong: !!(fullTxt || (it.images && it.images.length)), isHandoff };
    const hasLong = !!it.summary || fullTxt.length > 96 || fullTxt.split('\n').length > 4 || !!(it.images && it.images.length);
    const surfaceTxt = isHandoff ? compactBriefText(it.summary || fullTxt, 60 - Array.from(cardTitle).length)
      : it.summary ? String(it.summary)
      : (hasLong ? fullTxt.replace(/\s+/g, ' ').slice(0, 78) + '…' : fullTxt);
    return { cardTitle, surfaceTxt, hasLong, isHandoff };
  }
  function buildCardEl(it) {
    const el = document.createElement('div');
    el.dataset.id = it.id;
    const by = it.author || (it.by === 'human' ? '我' : '未记名');
    const byHtml = `<span class="card-by" title="产出者：${esc(by)}${it.by === 'agent' ? '（Agent）' : it.by === 'human' ? '（人）' : ''}">${authorAvatar(by, 'xs')}<span>${esc(by)}</span></span>`;
    const srcKey = `${it.kind}|${it.previewMode || ''}|${it.url || ''}|${it.asset || ''}|${it.assetRev || 0}`;
    el.dataset.srcKey = srcKey;
    if (it.kind === 'image') {
      const thumb = it.asset
        ? `<img class="thumb" src="${esc(it.asset)}" alt="" draggable="false">`
        : `<div class="thumb ph" style="height:calc(100% - 44px)"><span>无图片（用 U 上传）</span></div>`;
      el.innerHTML = `${cardReviewHtml(it)}${cardHoverHtml(it)}${thumb}<span class="card-by img-by" title="产出者：${esc(by)}">${authorAvatar(by, 'xs')}<span>${esc(by)}</span></span><div class="cap">${it.ai ? '<span class="spark">✦</span>' : ''}<span>${esc(it.caption || '（无说明）')}</span></div><div class="resize-handle" data-resize="${it.id}" title="拖拽调大小"></div>`;
    } else if (it.kind === 'preview') {
      const rawUrl = it.previewMode === 'url' ? it.url : (it.asset ? `${it.asset}?canvas=1&pin=${crypto.randomUUID()}&rev=${it.assetRev || 1}` : '');
      const tag = it.previewMode === 'url' ? 'URL' : '交互页';
      el.innerHTML = `${cardReviewHtml(it)}${cardHoverHtml(it)}`
        + `<div class="pv-head"><span class="pv-title">${esc(it.title || it.caption || '交互预览')}</span>${byHtml}<span class="pv-tag">${tag}</span>`
        + `<button type="button" class="pv-btn" data-pv-toggle="${it.id}">聚焦</button></div>`
        + `<div class="pv-body"><iframe sandbox="allow-scripts" loading="lazy" src="${esc(rawUrl)}"></iframe>`
        + `<div class="pv-shield" data-pv-enter="${it.id}"><span>拖动标题栏移动 · 中键平移</span></div></div>`
        + `<div class="resize-handle" data-resize="${it.id}" title="拖拽调大小"></div>`;
    } else if (it.kind === 'svg') {
      const imgUrl = it.asset ? `${it.asset}?rev=${it.assetRev || 1}` : '';
      el.innerHTML = `${cardReviewHtml(it)}${cardHoverHtml(it)}`
        + `<div class="pv-head"><span class="pv-title">${esc(it.title || it.caption || '思维导图')}</span>${byHtml}<span class="pv-tag svg">导图</span>`
        + `<button type="button" class="pv-btn" data-hover="view" data-id="${it.id}">全屏 ↗</button></div>`
        + `<div class="svg-stage">${imgUrl ? `<img src="${esc(imgUrl)}" alt="${esc(it.title || '')}" draggable="false">` : '<span>无 SVG</span>'}</div>`
        + `<div class="resize-handle" data-resize="${it.id}" title="拖拽调大小"></div>`;
    } else if (it.kind === 'note' && it.pill) {
      const { cardTitle, surfaceTxt } = noteSurfaceText(it);
      el.innerHTML = `${cardReviewHtml(it)}${cardHoverHtml(it)}`
        + `<div class="pill-inner">`
        + `<div class="pill-body"><div class="pill-title">${renderInlineTex(cardTitle)}</div>${surfaceTxt ? `<div class="pill-sub">${renderInlineTex(surfaceTxt)}</div>` : ''}</div>`
        + cardThumbHtml(it)
        + `</div>`;
    } else {
      const { cardTitle, surfaceTxt, hasLong, isHandoff } = noteSurfaceText(it);
      const imgCnt = Array.isArray(it.images) ? it.images.length : 0;
      el.innerHTML = `${cardReviewHtml(it)}${cardHoverHtml(it)}`
        + `<div class="note-main">${cardThumbHtml(it)}<div class="note-content">`
        + `<div class="note-head"><span>${renderInlineTex(cardTitle)}</span><span class="spark">${imgCnt ? `🖼${imgCnt}` : (isHandoff ? '交接' : (it.ai ? '✦' : '✎'))}</span></div>`
        + (surfaceTxt ? `<div class="note-text${hasLong ? ' is-summary' : ''}">${renderInlineTex(surfaceTxt)}</div>` : '')
        + `</div></div>`
        + `<div class="note-by">${authorAvatar(by, 'xs')}<span>${isHandoff ? '交接 · ' : (it.ai ? '✦ ' : '')}${esc(by)}${it.role && !isHandoff ? ' · ' + esc(it.role) : ''}</span>`
        + (hasLong || isHandoff ? `<button type="button" class="note-more-btn" data-hover="detail" data-id="${it.id}">${isHandoff ? '复制/详情' : '展开详情'}</button>` : '')
        + `</div>`;
    }
    return el;
  }
  function updateCardMeta(el, it, workingSet, treeMeta) {
    const isInter = (it.kind === 'preview' || it.kind === 'tree') && interactiveItemId === it.id;
    const isMb = it.kind === 'tree' && (it.renderMode === 'outline' || typeof it.markdown === 'string');
    const isHandoff = it.kind === 'note' && Array.isArray(it.tags) && it.tags.includes('handoff');
    const inTree = it.kind === 'note' && treeMeta?.isTree && treeMeta.depthMap.has(it.id);
    const tDepth = inTree ? treeMeta.depthMap.get(it.id) : -1;
    const tColor = inTree ? treeMeta.colorMap.get(it.id) : (it.color || '');
    el.className = `card ${it.kind}`
      + (isMb ? ' mb-card' : '')
      + (it.kind === 'note' && it.pill ? ' is-pill' : '')
      + (it.kind === 'note' && !it.ai && !inTree && !it.pill ? ' human' : '')
      + (it.kind === 'note' && it.compact && !it.pill ? ' is-compact' : '')
      + (inTree && !it.pill ? ` is-tree-node td-${Math.min(3, tDepth)}` : '')
      + (isHandoff ? ' handoff' : '')
      + (sel.has(it.id) ? ' selected' : '')
      + (connectFrom === it.id ? ' connect-src' : '')
      + (workingSet.has(it.id) ? ' working' : '')
      + (it.review === 'rejected' ? ' rejected' : '')
      + (trashMode && sel.has(it.id) ? ' trash-pick' : '')
      + (isInter ? ' interactive' : '');
    if (it.kind === 'note' && it.pill) {
      const pc = it.color || tColor || '#2563eb';
      el.style.background = pc;
      el.style.borderColor = pc;
      el.style.borderLeftColor = pc;
      el.style.color = '#ffffff';
    } else if (inTree && tColor) {
      if (tDepth === 0) {
        el.style.background = tColor;
        el.style.borderColor = tColor;
      } else if (tDepth === 1) {
        el.style.background = hexToRgba(tColor, 0.1);
        el.style.borderColor = hexToRgba(tColor, 0.52);
        el.style.borderLeftColor = tColor;
        el.style.color = tColor;
      } else if (tDepth === 2) {
        el.style.background = '';
        el.style.borderColor = '';
        el.style.borderLeftColor = tColor;
        el.style.color = '';
      } else {
        el.style.background = '';
        el.style.borderColor = '';
        el.style.borderLeftColor = hexToRgba(tColor, 0.72);
        el.style.color = '';
      }
    } else if (it.kind === 'note' && it.color) {
      el.style.borderLeftColor = it.color;
    } else {
      el.style.background = ''; el.style.borderColor = ''; el.style.borderLeftColor = ''; el.style.color = '';
    }
    el.style.left = it.x + 'px';
    el.style.top = it.y + 'px';
    el.style.width = (it.w || (it.kind === 'tree' ? 1160 : it.kind === 'preview' ? 420 : it.kind === 'svg' ? 520 : it.kind === 'image' ? 240 : 280)) + 'px';
    if (it.kind === 'image' || it.kind === 'preview' || it.kind === 'svg' || it.kind === 'tree') {
      el.style.height = (it.h || (it.kind === 'tree' ? 680 : it.kind === 'preview' ? 320 : it.kind === 'svg' ? 360 : 300)) + 'px';
    } else if (Number.isFinite(it.h)) {
      el.style.height = it.h + 'px';
    } else {
      el.style.height = '';
    }
    // Update review badge in place
    let badge = el.querySelector(':scope > .rv-badge');
    if (it.review === 'kept' || it.review === 'rejected') {
      if (!badge) { badge = document.createElement('span'); el.prepend(badge); }
      badge.className = `rv-badge ${it.review}`;
      badge.textContent = (it.review === 'kept' ? '保留' : '不行') + (it.reviewBy ? ' · ' + it.reviewBy : '');
      badge.title = it.reviewBy ? `由 ${it.reviewBy} 确认${it.reviewAt ? ' · ' + fmtTime(it.reviewAt) : ''}` : '';
    } else if (badge) badge.remove();

    if (it.kind === 'preview') {
      const tt = el.querySelector('.pv-title');
      if (tt) tt.textContent = it.title || it.caption || '交互预览';
      const btn = el.querySelector('[data-pv-toggle]');
      if (btn) { btn.classList.toggle('on', isInter); btn.textContent='聚焦'; }
    } else if (it.kind === 'svg') {
      const tt = el.querySelector('.pv-title');
      if (tt) tt.textContent = it.title || it.caption || '思维导图';
    } else if (it.kind === 'image') {
      const sp = el.querySelector('.cap > span:last-child');
      if (sp) sp.textContent = it.caption || '（无说明）';
    } else if (it.kind === 'note' && it.pill) {
      const { cardTitle, surfaceTxt } = noteSurfaceText(it);
      const pt = el.querySelector('.pill-title');
      if (pt) pt.innerHTML = renderInlineTex(cardTitle);
      const ps = el.querySelector('.pill-sub');
      if (ps) ps.innerHTML = renderInlineTex(surfaceTxt);
    } else {
      const { cardTitle, surfaceTxt } = noteSurfaceText(it);
      const nh = el.querySelector('.note-head > span:first-child');
      if (nh) nh.innerHTML = renderInlineTex(cardTitle);
      const nt = el.querySelector('.note-text');
      if (nt) nt.innerHTML = renderInlineTex(surfaceTxt);
      const sp = el.querySelector('.note-head .spark');
      const imgCnt = Array.isArray(it.images) ? it.images.length : 0;
      if (sp) sp.textContent = imgCnt ? `🖼${imgCnt}` : (isHandoff ? '交接' : (it.ai ? '✦' : '✎'));
    }
    // 自然树折叠圆点（仅当该卡有真实 edge 连出的子卡时显示）
    const kCnt = treeMeta?.kidsCount?.get(it.id) || 0;
    let tg = el.querySelector(':scope > .tree-node-tg');
    if (kCnt > 0) {
      if (!tg) {
        tg = document.createElement('button');
        tg.type = 'button';
        tg.className = 'tree-node-tg';
        el.appendChild(tg);
      }
      const isCol = !!it.collapsed;
      const col = tColor || '#4F7BE8';
      tg.dataset.treeTg = it.id;
      tg.textContent = isCol ? String(kCnt) : '−';
      tg.title = isCol ? `展开 ${kCnt} 个子节点` : '收起该分支';
      tg.classList.toggle('closed', isCol);
      tg.style.borderColor = col;
      tg.style.color = isCol ? '#fff' : col;
      tg.style.background = isCol ? col : '#fffdf9';
    } else if (tg) {
      tg.remove();
    }
  }
  function paintDrafts(){
    els.world.querySelectorAll('.draft-dot,.draft-sticker').forEach(n=>n.remove());
    if(!PJ||activeRoom()?.kind!=='canvas')return;
    readDraft().notes.forEach((n,i)=>{
      if(n.roomId!==activeRoom().id)return;
      const item=n.itemId&&itemById(n.itemId);
      const b=item&&boxOf(item);
      const el=document.createElement('span');el.className='draft-dot';el.textContent=i+1;
      el.style.left=(b?b.x+b.w*(n.region?.x??0):n.x)+'px';
      el.style.top=(b?b.y+b.h*(n.region?.y??0):n.y)+'px';
      els.world.append(el);
      if(b){
        // L1：草稿贴纸排在已有批注的实际高度之后，不再固定 114 步进
        const topOffset = activeRoom().marks.filter(m=>m.anchor?.itemId===item.id).reduce((s,m)=>s+estMarkH(m.text)+8,0);
        const sticker=document.createElement('div');sticker.className='draft-sticker';
        sticker.textContent=(i+1)+' · '+n.text;
        sticker.style.left=(b.x+b.w+18)+'px';sticker.style.top=(b.y+topOffset)+'px';
        els.world.append(sticker);
      }
    });
  }
  function renderItems(r) {
    paintDrafts();
    const working = new Set(S.roster.filter((a) => a.status === 'working' && a.itemId).map((a) => a.itemId));
    const existingItems = new Map();
    for (const el of els.items.querySelectorAll(':scope > .card[data-id]')) existingItems.set(el.dataset.id, el);
    for (const el of els.items.querySelectorAll(':scope > .card.mark')) el.remove();

    const liveIds = new Set();
    const treeMeta = computeTreeMeta(r);
    for (const it of r.items) {
      if (it.deleted || treeMeta.hidden.has(it.id)) continue;
      liveIds.add(it.id);
      const imgsKey = Array.isArray(it.images) ? it.images.map((x) => x.url).join(',') : '';
      const wantKey = `${it.kind}|${it.pill ? 1 : 0}|${it.renderMode || ''}|${it.compact ? 1 : 0}|${it.previewMode || ''}|${it.url || ''}|${it.asset || ''}|${it.assetRev || 0}|${imgsKey}`;
      let el = existingItems.get(it.id);
      if (!el || el.dataset.srcKey !== wantKey) {
        const fresh = buildCardEl(it);
        if (fresh) fresh.dataset.srcKey = wantKey;
        if (el) el.replaceWith(fresh);
        else els.items.appendChild(fresh);
        el = fresh;
      }
      updateCardMeta(el, it, working, treeMeta);
    }
    for (const [id, el] of existingItems.entries()) {
      if (!liveIds.has(id)) el.remove();
    }
    const reviewStatus = new Map((S.reviews||[]).map(r=>[r.id,labels[r.status]]));
    for (const mk of r.marks) {
      const p = markPos(mk); if (!p) continue;
      const mEl = document.createElement('div');
      const hasRep = mk.replies && mk.replies.length > 0;
      mEl.className = `card mark${mk.status === 'old' ? ' old' : ''}${hasRep ? ' has-reply' : ''}`;
      mEl.dataset.mark = mk.id;
      mEl.style.left = p.x + 'px';
      mEl.style.top = p.y + 'px';
      mEl.title = mk.status === 'open' ? '点击红心查看处理结论 / 标为已处理' : '点击查看批注记录';
      const heart = mk.status === 'open'
        ? `<span class="heart-pill${hasRep ? ' pulse' : ''}">♥ ${reviewStatus.get(mk.reviewId) || (hasRep ? '有新结论' : '待处理')}</span>`
        : `<span class="mf old">已处理 ✓</span>`;
      const isHumanMark = mk.author === 'human';
      const mkWho = mk.authorName || (isHumanMark ? '本人' : 'Agent');
      const roleDot = `<span class="mark-role-badge${isHumanMark ? ' human' : ''}" title="${isHumanMark ? '主人批注' : 'Agent 批注：' + esc(mkWho)}">${isHumanMark ? '主' : esc(String(mkWho).slice(0, 1))}</span>`;
      mEl.innerHTML = `<div class="mark-text">${roleDot}${esc(mk.text)}</div>`
        + `<div class="mark-meta"><span class="who">${authorAvatar(mkWho, 'xs')}${esc(mkWho)}</span>${heart}</div>`;
      els.items.appendChild(mEl);
    }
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
  function edgePath(a, b, isCross = false) {
    const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const dx = bc.x - ac.x;
    let x1, y1, x2, y2, cx1, cy1, cx2, cy2;
    if (isCross) {
      // 跨模块虚线索引：统一绕卡片外侧柔和弧线走，绝不穿透卡片肚子背后！
      const goRight = Math.abs(ac.x - bc.x) < 120;
      if (goRight) {
        x1 = a.x + a.w; y1 = ac.y; x2 = b.x + b.w; y2 = bc.y;
        const arc = Math.min(220, Math.max(90, Math.abs(y2 - y1) * 0.28));
        cx1 = x1 + arc; cy1 = y1; cx2 = x2 + arc; cy2 = y2;
      } else {
        x1 = dx >= 0 ? a.x + a.w : a.x; y1 = ac.y;
        x2 = dx >= 0 ? b.x : b.x + b.w; y2 = bc.y;
        cx1 = x1 + (x2 - x1) * 0.45; cy1 = y1; cx2 = x2 - (x2 - x1) * 0.45; cy2 = y2;
      }
    } else if (Math.abs(dx) >= 80) {
      if (dx >= 0) { x1 = a.x + a.w; y1 = ac.y; x2 = b.x; y2 = bc.y; } else { x1 = a.x; y1 = ac.y; x2 = b.x + b.w; y2 = bc.y; }
      cx1 = x1 + (x2 - x1) * 0.45; cy1 = y1; cx2 = x2 - (x2 - x1) * 0.45; cy2 = y2;
    } else {
      if (bc.y >= ac.y) { x1 = ac.x; y1 = a.y + a.h; x2 = bc.x; y2 = b.y; } else { x1 = ac.x; y1 = a.y; x2 = bc.x; y2 = b.y + b.h; }
      cx1 = x1; cy1 = y1 + (y2 - y1) * 0.45; cx2 = x2; cy2 = y2 - (y2 - y1) * 0.45;
    }
    const mx = 0.125 * x1 + 0.375 * cx1 + 0.375 * cx2 + 0.125 * x2;
    const my = 0.125 * y1 + 0.375 * cy1 + 0.375 * cy2 + 0.125 * y2;
    return { d: `M${x1.toFixed(1)} ${y1.toFixed(1)} C${cx1.toFixed(1)} ${cy1.toFixed(1)} ${cx2.toFixed(1)} ${cy2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, mx, my };
  }
  function renderEdges(r) {
    const treeMeta = computeTreeMeta(r);
    const vis = new Map(r.items.filter((i) => !i.deleted && !treeMeta.hidden.has(i.id)).map((i) => [i.id, boxOf(i)]));
    let s = `<defs>`
      + `<marker id="arr-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 Z" fill="#4F7BE8"/></marker>`
      + `<marker id="arr-derived" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 Z" fill="#6C63D9"/></marker>`
      + `<marker id="arr-about" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 Z" fill="#1D9E75"/></marker>`
      + `<marker id="arr-sel" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1.5 L8.5 5 L1 8.5 Z" fill="#D6336C"/></marker>`
      + `</defs>`;
    for (const e of r.edges) {
      const a = vis.get(e.from), b = vis.get(e.to); if (!a || !b) continue;
      const p = edgePath(a, b, e.kind === 'about');
      const kind = e.kind || 'arrow';
      const isSel = selEdge === e.id;
      const branchCol = e.color || (treeMeta.isTree ? (treeMeta.colorMap.get(e.to) || treeMeta.colorMap.get(e.from)) : null);
      const bDepth = treeMeta.depthMap.get(e.from) ?? 1;
      if (e.kind === 'about' && !isSel) {
        s += `<path class="edge about" d="${p.d}" style="${e.color ? `stroke:${esc(e.color)};` : ''}stroke-width:1.8;stroke-dasharray:6 5" marker-end="url(#arr-about)"/>`;
      } else if (treeMeta.isTree && !isSel) {
        const sw = bDepth === 0 ? 2.8 : bDepth === 1 ? 2.1 : 1.5;
        s += `<path class="edge tree-branch" d="${p.d}" style="stroke:${esc(branchCol || '#4F7BE8')};stroke-width:${sw};stroke-linecap:round;opacity:.88"/>`;
      } else {
        const mkId = isSel ? 'arr-sel' : `arr-${['derived', 'about', 'arrow'].includes(kind) ? kind : 'arrow'}`;
        s += `<path class="edge ${kind}${isSel ? ' sel' : ''}" d="${p.d}" marker-end="url(#${mkId})"/>`;
      }
      s += `<path class="edge-hit" data-edge="${e.id}" d="${p.d}"/>`;
      if (e.label) {
        const lbl = String(e.label);
        const tw = Math.max(46, lbl.length * 12 + 18);
        s += `<g class="edge-lbl" data-edge-lbl="${e.id}" transform="translate(${p.mx.toFixed(1)}, ${p.my.toFixed(1)})"><rect x="${(-tw / 2).toFixed(1)}" y="-11" width="${tw}" height="22" rx="11"${branchCol ? ` style="stroke:${esc(branchCol)}"` : ''}/><text text-anchor="middle" dominant-baseline="central">${esc(lbl)}</text></g>`;
      }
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
    const tmMini = computeTreeMeta(r);
    const items = r.items.filter((i) => !i.deleted && !tmMini.hidden.has(i.id));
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
    const it = mk.anchor && mk.anchor.itemId ? itemById(mk.anchor.itemId) : null;
    const anchorTxt = it ? `钉在「${esc(itemName(it)).slice(0, 30)}」` : '贴在画布空白处的便签';
    const reps = mk.replies.map((r) => `<div class="rep${r.author === 'human' ? ' me' : ''}"><b>${r.author === 'agent' ? '♥ 处理结论 · ' : ''}${esc(r.authorName || (r.author === 'human' ? '本人' : 'Agent'))} · ${fmtTime(r.at)}</b>${esc(r.text)}</div>`).join('');
    const hasAgentReply = mk.replies.some((r) => r.author === 'agent');
    els.popover.innerHTML = `<div class="pop-h"><span class="pop-who">${esc(mk.authorName || '')}</span><span class="pop-st ${mk.status}">${mk.status === 'open' ? '♥ 待处理' : '已处理'}</span><span style="color:#A39D8E;font-size:11px">${fmtTime(mk.createdAt)}</span><button class="pop-x" data-pop="close" title="关闭">×</button></div>`
      + `<div class="pop-text">${esc(mk.text)}</div><div class="pop-anchor">${anchorTxt}</div>`
      + (reps ? `<div class="pop-replies">${reps}</div>` : '')
      + `<div class="pop-acts">${mk.status === 'open' ? `<button class="btn ok" data-pop="resolve">✓ 标记已处理</button><span class="pop-hint">${hasAgentReply ? 'Agent 已处理，确认后关单' : '待 Agent 读反馈处理'}</span>` : `<button class="btn" data-pop="reopen">重新打开</button><span class="pop-hint">已关单 · 仍可查看</span>`}</div>`;
    if(mk.reviewId || (mk.status==='open' && document.body.dataset.reviewLinks==='1')){
      const button=document.createElement('button');
      button.type='button';
      button.className='btn';
      button.dataset.pop='review';
      button.textContent=mk.reviewId?'看评审':'转评审';
      els.popover.querySelector('.pop-acts').prepend(button);
    }
  }
  async function handlePop(what) {
    if(what==='review'){
      const mark=markById(popId);
      if(!mark)return;
      const project=PJ.id;
      const reviewId=mark.reviewId || 'mark-'+mark.id;
      if(!mark.reviewId && !await act('review.submit',{id:reviewId,intent:'discuss',sourceMarkId:mark.id}))return;
      if(PJ?.id!==project)return;
      closePopover();
      showReviews(reviewId);
      return;
    }
    if (what === 'close') { closePopover(); return; }
    if (what === 'resolve' && popId) { await act('mark.resolve', { markId: popId }); return; }
    if (what === 'reopen' && popId) { await act('mark.reopen', { markId: popId }); return; }
  }

  // ---------------------------------------------------------------- 便签 / 批注编辑器
  const pinTags={"button":"按钮","a":"链接","h1":"标题","h2":"标题","h3":"标题","img":"图片","nav":"导航"}, pinWords=["保存","取消","提交","确认","确定","清零","重置","开始","暂停","继续","下一步","上一步","完成一次","完成一次 ＋","查看详情","返回","关闭","添加","删除","编辑","登录","注册","搜索","下载","分享","预览","应用","采用","Save","Cancel","Submit","Reset","Next","Back"];
  const pinPorts=new WeakMap();
  function currentPreview(frame,item){
    if(!frame?.isConnected || item?.deleted || item?.previewMode!=='html'||!item.asset)return false;
    const url=new URL(frame.src);
    return url.origin===location.origin && url.pathname===item.asset &&
      url.searchParams.get('rev')===String(item.assetRev||1) && url.searchParams.get('canvas')==='1';
  }
  window.addEventListener('message',e=>{
    if(e.origin!=='null'||typeof e.data?.studioPin!=='string'||e.data.studioPin.length!==36||e.ports.length!==1)return;
    const frame=[...els.items.querySelectorAll('.pv-body iframe')].find(f=>f.contentWindow===e.source);
    if(!frame||pinPorts.has(frame))return;
    const item=itemById(frame.closest('.card').dataset.id);
    if(!currentPreview(frame,item)||new URL(frame.src).searchParams.get('pin')!==e.data.studioPin)return;
    pinPorts.set(frame,e.ports[0]);
  });
  function locatePin(c,card){
    const frame=card.querySelector('.pv-body iframe'),port=pinPorts.get(frame);
    if(!port||!currentPreview(frame,itemById(c.itemId)))return;
    const box=frame.getBoundingClientRect(),x=(c.point[0]-box.left)/box.width,y=(c.point[1]-box.top)/box.height;
    if(![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return;
    const {port1,port2}=new MessageChannel();
    let finish;
    c.locating=new Promise(resolve=>{finish=resolve});
    const timer=setTimeout(()=>{port1.close();finish()},80);
    port1.onmessage=({data})=>{
      clearTimeout(timer);port1.close();finish();
      const item=itemById(c.itemId);
      if(comp!==c||!currentPreview(frame,item)||item.asset!==c.asset||typeof data?.tag!=='string'||
        data.tag.length>6||!Object.hasOwn(pinTags,data.tag)||card.dataset.id!==c.itemId)return;
      const label=['button','a'].includes(data.tag)&&Number.isInteger(data.word)&&data.word>=0&&data.word<pinWords.length ? pinWords[data.word] : pinTags[data.tag];
      c.element={tag:data.tag,label,x:+x.toFixed(4),y:+y.toFixed(4)};
      els.composer.querySelector('.for').textContent=label+' · '+data.tag;
    };
    port.postMessage({x,y,port:port2},[port2]);
  }
  function hideComposer() { comp = null; els.composer.classList.add('hidden'); }
  function openComposer(c) {
    if (popId) closePopover();
    comp = c;
    const forTxt = c.type === 'pin' ? (itemById(c.itemId) ? itemName(itemById(c.itemId)) : '') : '画布空白处';
    els.composer.innerHTML = `<div class="cmp-h"><span class="tag ${c.type === 'pin' ? '' : 'note'}">${c.type === 'pin' ? '批注' : '便签'}</span><span class="for">${esc(forTxt).slice(0, 26)}</span></div>`
      + `<textarea id="cmp-ta" placeholder="写下你的意见…（Enter 存草稿，Shift+Enter 换行）"></textarea>`
      + `<div class="cmp-foot"><span class="hint">${c.type === 'pin' ? '钉在这张卡下方' : '贴在画布上'} · 提交前仅自己可见</span><button class="btn ghost" data-cmp="cancel">取消</button><button class="btn primary" data-cmp="ok">存草稿</button></div>`;
    els.composer.classList.remove('hidden');
    let sx = window.innerWidth / 2, sy = window.innerHeight / 2;
    if (c.type === 'pin' && c.itemId) {
      const it = itemById(c.itemId);
      if (it) { const b = boxOf(it); const p = worldToScreen(it.x + Math.min(b.w, 200), it.y + 40); sx = p[0]; sy = p[1]; }
    } else if (c.world) { const p = worldToScreen(c.world.x, c.world.y); sx = p[0]; sy = p[1]; }
    if(c.point)[sx,sy]=c.point;
    positionAt(els.composer, sx, sy);
    const ta = $('#cmp-ta'); if (ta) ta.focus();
  }
  const reviewButton=document.createElement('button');
  const reviewPanel=document.createElement('dialog');
  reviewButton.id='review-button';
  reviewButton.hidden=true;
  reviewPanel.id='review-panel';
  document.querySelector('#toolbar').append(reviewButton);
  document.body.append(reviewPanel);
  const draftKey=()=> 'studio-review:'+PJ.id;
  const readDraft=()=>JSON.parse(localStorage.getItem(draftKey())||'null')||{id:crypto.randomUUID(),notes:[],intent:'discuss'};
  const labels={submitted:'待领取',discussing:'主 Agent 已领取',proposed:'请确认方案',approved:'已授权，待领取',executing:'执行已认领',delivered:'待验收',accepted:'已验收'};
  // 侧栏独立保留输入框，轮询只更新有变化的记录。
  const copilot=document.createElement('aside');
  copilot.id='copilot';
  copilot.innerHTML='<header><strong>助手</strong><button id="cp-history">评审记录</button><button id="cp-hide" aria-label="收起助手">›</button></header><div id="cp-actions"><button id="cp-tidy" title="整理当前项目结构">整理</button><button id="cp-clean" title="一键清理回收站与已处理确认">一键清理</button><button id="cp-purge" title="清除已停用工位">清停用</button><button id="cp-hk" title="查看定时清理状态">定时清理</button></div><small id="cp-project"></small><section id="cp-feed"></section><footer><div id="cp-info" role="status"></div><textarea id="cp-input" rows="4" placeholder="描述任务、贴长文（总结成导图：…），或发口令：整理 · 一键清理 · 给某工位发任务：…" aria-label="任务内容"></textarea><div><span id="cp-notes" class="hidden"></span><button id="cp-send">发送 ↵</button></div><small>Enter 发送 · Shift + Enter 换行</small></footer>';
  const cpOpen=document.createElement('button');
  cpOpen.id='cp-open';cpOpen.textContent='助手';
  document.body.append(copilot,cpOpen);
  const cp=id=>copilot.querySelector('#cp-'+id);
  const input=cp('input'),feed=cp('feed');
  const mcpMode=document.body.dataset.mcp==='1';
  async function assistantCmd(text){
    if(!PJ||!activeRoom()||activeRoom().kind!=='canvas')return {handled:false};
    return api(`/api/projects/${PJ.id}/assistant`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,room:activeRoom().id})});
  }
  async function runAssistantCmd(text){
    if(!cp('info'))return;
    cp('info').textContent='处理中…';
    try{
      const r=await assistantCmd(text);
      cp('info').textContent=r.message||(r.handled?'已执行':'未识别的助手指令');
      await poll(true);
    }catch(e){cp('info').textContent=e.message}
  }
  let updateAssistant;
  if(mcpMode){
    updateAssistant=window.createAssistant({
      panel:copilot,open:cpOpen,api,act,poll,practiceNav,review:showReviews,draft:readDraft,resize:sendVp,
      clearDraft:()=>{localStorage.removeItem(draftKey());paintDrafts();refreshReview()},
      context:()=>PJ&&S&&activeRoom()?.kind==='canvas'?{
        project:PJ.id,name:PJ.name+' / '+activeRoom().name,room:activeRoom().id,
        rev:S.meta.rev,count:activeRoom().items.filter(i=>!i.deleted).length,selected:activeRoom().items.filter(it=>!it.deleted&&sel.has(it.id)),reviews:S.reviews||[],labels
      }:null
    });
  }else{
  let current='',signature='',pending=false;
  const cpKey=()=> 'assistant-input:'+current;
  function toggleAssistant(open){
    document.documentElement.classList.toggle('assistant-open',open);
    localStorage.setItem('assistant-open-v2',String(open));
    requestAnimationFrame(sendVp);
  }
  cpOpen.onclick=()=>toggleAssistant(true);
  cp('hide').onclick=()=>toggleAssistant(false);
  cp('history').onclick=cp('notes').onclick=showReviews;
  copilot.onkeydown=e=>e.stopPropagation();
  input.oninput=()=>sessionStorage.setItem(cpKey(),input.value);
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();cp('send').click()}
  };
  function refreshAssistant(){
    const active=!!PJ&&!!S&&activeRoom()?.kind==='canvas';
    copilot.hidden=cpOpen.hidden=!active;
    document.documentElement.classList.toggle('assistant-open',active&&(localStorage.getItem('assistant-open-v2')??'false')==='true');
    if(!active)return;
    if(current!==PJ.id){
      current=PJ.id;input.value=sessionStorage.getItem(cpKey())||'';cp('info').textContent='';
    }
    cp('project').textContent=PJ.name+' / '+activeRoom().name;
    const count=readDraft().notes.length;
    cp('notes').textContent=count?'批注草稿 · '+count:'查看批注';
    cp('send').textContent=count?'合并发送 ↵':'发送讨论 ↵';
    cp('send').disabled=pending;
    const rounds=S.reviews||[];
    const next=JSON.stringify([current,pending,rounds]);
    if(signature===next)return;
    signature=next;feed.replaceChildren();
    function line(tag,value){
      const el=document.createElement(tag);el.textContent=value;feed.append(el);return el;
    }
    if(!rounds.length){
      line('h3','从这张画布开始');
      line('p','发一条任务，先看方案。确认后，Codex 才会执行。');
      line('button','试试交互原型').onclick=()=>{
        if(!input.value){input.value='请设计一个可以开始、暂停和重置的番茄钟，批准后在白板展示可交互的 HTML 原型。';input.oninput()}
        input.focus();
      };
    }
    for(const r of rounds){
      line('small',new Date(r.createdAt).toLocaleTimeString()+' · '+labels[r.status]);
      line('blockquote',r.notes.map(n=>n.text).join('\n'));
      if(r.proposal)line('p',r.proposal);
      if(r.delivery)line('p',r.delivery);
      if(r.failure)line('p',r.failure).className='cp-error';
      if(['submitted','approved','proposed'].includes(r.status)&&(!r.session||r.session==='desktop-'+current)){
        const write=r.status!=='submitted'||r.intent==='execute';
        const btn=line('button',write?'批准并执行':'继续讨论');
        btn.disabled=pending;btn.onclick=()=>handleAssistant(r);
      }
    }
    if(pending)line('p','正在等待 Codex 回复…');
    feed.scrollTop=feed.scrollHeight;
  }
  async function handleAssistant(round){
    if(pending||!PJ)return;
    const project=PJ.id,roomId=activeRoom().id,raw=input.value,key=draftKey(),snapshot=localStorage.getItem(key);
    const draft=readDraft();
    if(!round&&!raw.trim()&&!draft.notes.length){input.focus();return}
    const write=!!round&&(round.status!=='submitted'||round.intent==='execute');
    if(!round&&!draft.notes.length&&raw.trim()){
      try{
        const res=await assistantCmd(raw.trim());
        if(res&&res.handled){
          if(PJ?.id!==project || activeRoom()?.id!==roomId)return;
          cp('info').textContent=res.message||'已执行';
          if(res.practice){practiceNav.offer(res.practice,{assistant:true});return}
          if(PJ?.id===project&&input.value===raw){input.value='';input.oninput()}
          await poll(true);
          return;
        }
      }catch(e){cp('info').textContent=e.message;return}
    }
    const pin=sessionStorage.getItem('desktop-key')||prompt('输入启动窗口里的配对码');
    if(!pin)return;
    const call=body=>api('/api/desktop',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Key':pin},body:JSON.stringify({project,...body})});
    pending=true;cp('info').textContent='';refreshAssistant();
    try{
      const {root}=await call({});
      if(PJ?.id!==project||activeRoom()?.id!==roomId)return;
      if((write||!sessionStorage.getItem('desktop-key'))&&!confirm((write?'批准此方案并允许修改目录内的文件？':'确认只读讨论目录？')+'\n'+root))return;
      sessionStorage.setItem('desktop-key',pin);
      if(!round){
        if(snapshot!==localStorage.getItem(key))throw Error('批注已变更，请核对后再发');
        draft.intent='discuss';
        if(raw.trim())draft.notes.push({roomId,text:raw.trim(),x:80,y:60});
        const result=await act('review.submit',draft);
        if(!result)return;
        if(snapshot===localStorage.getItem(key))localStorage.removeItem(key);
        if(PJ?.id!==project)return;
        if(input.value===raw){input.value='';input.oninput()}
        round={id:draft.id};
      }else if(round.status==='proposed'&&!await act('review.approve',{id:round.id,revisionId:round.revisionId}))return;
      if(PJ?.id!==project)return;
      const result=await call({id:round.id,write,revisionId:round.revisionId});
      if(PJ?.id===project&&acceptState(result))render();
    }catch(e){
      if(e.message.includes('配对'))sessionStorage.removeItem('desktop-key');
      if(PJ?.id===project)cp('info').textContent=e.message;
    }finally{pending=false;refreshReview()}
  }
  cp('send').onclick=()=>handleAssistant();
  if(cp('tidy')){
    cp('tidy').onclick=()=>runAssistantCmd('整理');
    cp('clean').onclick=()=>runAssistantCmd('一键清理');
    cp('purge').onclick=()=>runAssistantCmd('清除停用 agent');
    cp('hk').onclick=async()=>{
      try{const h=await api('/api/housekeeping');const sc=h.schedule||{};cp('info').textContent='定时清理：'+(sc.enabled?'已开启 · 每 '+sc.everyMinutes+' 分钟':'已关闭')+(sc.nextRunAt?' · 下次 '+new Date(sc.nextRunAt).toLocaleString():'');}
      catch(e){cp('info').textContent=e.message}
    };
  }
  updateAssistant=refreshAssistant;
  }

  function refreshReview(){
    updateAssistant();
    const n=readDraft().notes.length;
    // 平时收进「助手」面板里的「评审记录」；只有本地有未提交草稿时才在工具栏提醒
    reviewButton.hidden=!PJ||!S||n===0;
    if(reviewButton.hidden)return;
    reviewButton.textContent='草稿 '+n+' · 提交';
  }
  function showReviews(targetId){
    const d=readDraft(),key=draftKey();
    let targetHeading;
    const save=()=>{localStorage.setItem(key,JSON.stringify(d));refreshReview()};
    reviewPanel.replaceChildren();
    function add(tag,text,fn){
      const el=document.createElement(tag);el.textContent=text;
      if(fn)el.onclick=fn;
      reviewPanel.append(el);return el;
    }
    add('button','关闭',()=>reviewPanel.close()).style.float='right';
    add('h3','评审记录 · '+PJ.name);
    if(d.notes.length){
      add('p','仅保存在本浏览器。提交后主 Agent 才能读取。');
      d.notes.forEach((note,i)=>{
        const room=S.rooms.find(r=>r.id===note.roomId);
        const it=room?.items?.find(t=>t.id===note.itemId&&!t.deleted);
        add('strong',(i+1)+' · '+(room?.name||'房间已删除')+' / '+(note.itemId?it?.title||it?.id||'已删除':'画布')+(note.element?' · '+note.element.label+' / '+note.element.tag:note.itemId?' · 坐标':''));
        add('button','移除',()=>{d.notes.splice(i,1);save();showReviews()});
        const input=add('textarea',note.text);
        input.oninput=()=>{note.text=input.value;save()};
      });
      const select=add('select','');
      select.add(new Option('先说明理解，等我批准','discuss'));
      select.add(new Option('授权直接修改','execute'));
      select.value=d.intent;select.onchange=()=>{d.intent=select.value;save()};
      const send=add('button','统一提交',async()=>{
        if(key!==draftKey()||JSON.stringify(readDraft())!==JSON.stringify(d))return showReviews();
        reviewPanel.inert=true;
        try{
          const res=await act('review.submit',d);
          if(res){
            if(localStorage.getItem(key)===JSON.stringify(d))localStorage.removeItem(key);
            if(tool==='pin')setToolLocal('select');
            refreshReview();showReviews();
          }else add('p','提交未成功，请检查内容和目标。草稿已保留。');
        }finally{reviewPanel.inert=false}
      });send.className='send';
    }else add('p','在画布上批注，写完后一起提交。');
    for(const it of activeRoom()?.items||[]){
      if(!it.deleted && it.previewMode==='html' && it.versions?.length){
        add('button','对比版本 · '+(it.title||it.id),()=>{
          const dialog=document.createElement('dialog');
          dialog.className='compare-html';
          dialog.innerHTML='<button>关闭</button><select></select><span>与当前版对比</span><section><iframe sandbox="allow-scripts" title="历史版"></iframe><iframe sandbox="allow-scripts" title="当前版"></iframe></section>';
          document.body.append(dialog);
          const select=dialog.querySelector('select');
          it.versions.forEach((v,i)=>select.add(new Option('V'+(i+1),v.asset)));
          select.selectedIndex=it.versions.length-1;
          select.onchange=()=>dialog.querySelector('iframe').src=select.value;
          select.onchange();dialog.querySelectorAll('iframe')[1].src=it.asset;
          dialog.querySelector('button').onclick=()=>dialog.close();
          dialog.onclose=()=>dialog.remove();
          dialog.onkeydown=e=>e.stopPropagation();
          dialog.showModal();
        });
      }
    }
    for(const r of [...(S.reviews||[])].reverse()){
      const heading=add('h4',labels[r.status]+' · '+r.notes.length+' 条 · '+new Date(r.createdAt).toLocaleString());
      if (r.id===targetId)targetHeading=heading;
      const refs=new Set([r.id]);
      for(const n of r.notes){
        const space=room(n.roomId);
        const card=n.anchor.itemId && space?.items?.find(i=>i.id===n.anchor.itemId&&!i.deleted);
        const live=space?.marks?.some(m=>m.id===n.markId) && (!n.anchor.itemId || card);
        refs.add(n.markId);
        if(card)refs.add(card.id);
        const line=add('p',n.roomName+' / '+(n.target?.title||'画布')+(n.anchor.element?' · '+n.anchor.element.label:'')+' · '+n.text);
        if(!live){line.append(' · 来源失效');continue}
        const locate=add('button',card?'回原卡':'回批注',()=>{
          reviewPanel.close();
          focusMark(n.markId);
        });
        locate.dataset.reviewOrigin=n.markId;
        line.append(locate);
      }
      for(const t of S.tasks||[]){
        const {stage,ref,evidence,reply}=taskCardHtml(t,{readOnly:true});
        if(!ref||!refs.has(ref))continue;
        add('p',[(ref===r.id?'评审任务':'关联任务')+' · '+stage+' · '+t.id+' · '+t.text,evidence&&'交付 · '+evidence,reply&&'复核 · '+reply].filter(Boolean).join('\n')).className='review-trail';
      }
      for(const previous of r.history||[]){
        add('p','上次交付 · '+previous.delivery+'\n退回原因 · '+previous.reason).className='review-trail';
      }
      if(r.failure)add('p',r.failure);
      if(!mcpMode&&['submitted','approved'].includes(r.status)&&(!r.session||r.session==='desktop-'+PJ.id)){
        const write=r.intent==='execute'||r.status==='approved';
        const launch=add('button',write?'交给 Codex 执行':'让 Codex 先说明',async()=>{
          const project=PJ.id;
          const key=sessionStorage.getItem('desktop-key')||prompt('输入本次启动窗口显示的配对码');
          if(!key)return;
          const call=body=>api('/api/desktop',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Key':key},body:JSON.stringify({project,...body})});
          launch.disabled=true;
          try{
            const {root}=await call({});
            if(PJ.id!==project||!confirm((write?'允许 Codex 修改此目录中的项目文件？':'只读讨论此目录中的项目？')+'\n'+root))return;
            sessionStorage.setItem('desktop-key',key);
            launch.textContent='等待 Codex 回执…';
            const result=await call({id:r.id,write,revisionId:r.revisionId});
            if(PJ.id===project&&acceptState(result)){render();if(reviewPanel.open)showReviews()}
          }catch(e){sessionStorage.removeItem('desktop-key');add('p',e.message)}
          finally{launch.disabled=false;launch.textContent=write?'交给 Codex 执行':'让 Codex 先说明'}
        });
      }
      if(r.proposal)add('p','主 Agent 的理解\n'+r.proposal);
      if(r.status==='proposed')add('button','同意执行',async()=>{if(await act('review.approve',{id:r.id,revisionId:r.revisionId}))showReviews()});
      if(r.delivery)add('p',(r.artifact?'原型已更新':r.previews?.length?'已新增原型':'文字回执')+' · '+r.delivery);
      if(r.status==='delivered'){
        const receipt={id:r.id,deliveryId:r.deliveryId};
        add('button','验收通过',async()=>{if(confirm('确认已检查本轮成果？')&&await act('review.accept',receipt))showReviews(r.id)});
        if(document.body.dataset.reviewLinks==='1')add('button','退回',async()=>{
          const reason=prompt('需要改哪里？')?.trim();
          if(reason && await act('review.return',{...receipt,text:reason}))showReviews(r.id);
        });
      }
      if(!r.assignee&&['submitted','approved'].includes(r.status))add('button','复制给主 Agent',async()=>{
        const msg='项目 '+PJ.id+'，请调用 studio_feedback 读取评审 '+r.id+'。用 studio_invoke review.claim，传 id 和当前唯一 session。退回后还需全程传当前 revisionId。discussing 仅用 review.propose 回复理解并停下，executing 才可执行并用 review.deliver 汇报。回复传 id、session、text。';
        try{await navigator.clipboard.writeText(msg)}catch{add('p',msg)}
      });
    }
    if(!reviewPanel.open)reviewPanel.showModal();
    if(targetHeading){
      targetHeading.tabIndex=-1;
      targetHeading.focus({preventScroll:true});
      targetHeading.scrollIntoView({block:'start'});
    }
  }
  reviewPanel.addEventListener('close',paintDrafts);
  reviewButton.onclick=showReviews;
  reviewPanel.onkeydown=e=>e.stopPropagation();
  window.addEventListener('storage',e=>{if(PJ&&e.key===draftKey()){refreshReview();if(reviewPanel.open)showReviews()}});


  function submitComposer() {
    const c=comp;
    if(!c)return Promise.resolve();
    if(!c.saving)c.saving=saveComposer().finally(()=>{delete c.saving});
    return c.saving;
  }
  async function saveComposer() {
    if (!comp || busy) return;
    const ta = $('#cmp-ta'); const text = (ta ? ta.value : '').trim();
    if (!text) { if (ta) ta.focus(); return; }
    busy = true;
    const c = comp, key=draftKey(), roomId=activeRoom().id;
    try {
      if(c.locating)await c.locating;
      if(comp!==c||!PJ||draftKey()!==key||activeRoom()?.id!==roomId)return;
      const draft=readDraft();
      draft.notes.push({roomId:activeRoom().id,text,...(c.type==='pin'?{itemId:c.itemId,region:c.region,asset:c.asset,element:c.element}:{x:Math.round(c.world.x),y:Math.round(c.world.y)})});
      try{localStorage.setItem(draftKey(),JSON.stringify(draft))}catch{toast('保存失败，请检查浏览器存储');return}
      refreshReview();
      hideComposer();
      paintDrafts();
      toast('已存草稿 · 可继续点击批注');
    } finally { busy = false; }
  }

  // ---------------------------------------------------------------- 协作者在场栏 / 回收站 / 灯箱
  function relTime(iso) {
    if (!iso) return '';
    const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (sec < 60) return '刚刚活跃';
    if (sec < 3600) return `${Math.floor(sec / 60)} 分钟前`;
    if (sec < 86400) return `${Math.floor(sec / 3600)} 小时前`;
    return `${Math.floor(sec / 86400)} 天前`;
  }
  function renderAgentPop() {
    if (agentPopId === '__empty__') {
      els.agentPop.innerHTML = `<div class="ap-top"><span class="ap-av" style="background:#8B867A">A</span><div><div class="ap-name">协作者在场状态栏</div><div class="ap-role">当前项目尚未接入 Agent</div></div><span class="ap-st">待接入</span></div>`
        + `<div class="ap-doing">正式项目不放假头像。任意真实 Agent 通过 MCP（<code>studio_invoke</code>）或 CLI 操作本项目后，会自动出现在这里，并实时显示它正在改哪个区或哪张卡。</div>`
        + `<div style="display:flex;gap:6px;margin-top:10px;align-items:center"><button class="btn primary" data-copy-pid="${esc(PJ.id)}">复制项目 ID (${esc(PJ.id)})</button><button class="btn ghost" data-agent-close="1">关闭</button></div>`
        + `<div class="ap-note">示例：<code>node agent.mjs ui ${esc(PJ.id)}</code> 或直接让 Antigravity 调 <code>studio_invoke</code>。</div>`;
      els.agentPop.classList.remove('hidden');
      return;
    }
    const a = S.roster.find((x) => x.id === agentPopId) || S.roster[0];
    if (!a) { closeAgentPop(); return; }
    const actRm = activeRoom();
    const targetRoom = a.roomId && S.rooms.find((x) => x.id === a.roomId);
    const hasItem = a.itemId && itemById(a.itemId);
    const rt = relTime(a.lastAt);
    const st = agentStats(a.name);
    const prog = clamp(Math.round(Number(a.progress) || 0), 0, 100);
    const working = a.status === 'working', dis = a.status === 'disabled';
    const myOuts = outputsByAuthor(a.name);
    els.agentPop.innerHTML = `<div class="ap-top"><span class="ap-av${working ? ' working' : ''}" style="background:${esc(a.color || '#5B4BD6')}">${esc(a.glyph || a.name.slice(0, 1))}</span><div><div class="ap-name">${esc(a.name)}</div><div class="ap-role">${esc(a.role || '协作 Agent')}${rt ? ' · ' + rt : ''}</div></div><span class="ap-st ${working ? 'working' : ''}${dis ? ' disabled' : ''}">${working ? '工作中' : dis ? '已停用' : '待命'}</span></div>`
      + `<div class="ap-doing-box${working ? ' live' : ''}"><span class="adb-bars" aria-hidden="true"><i></i><i></i><i></i></span><span class="adb-tx">${a.doing ? esc(a.doing) : '已接入本项目，等待下一步操作。'}</span></div>`
      + `<div class="ap-wt">分类「${esc(agentCat(a))}」· ${worktreeText(a) ? '工作树：' + esc(worktreeText(a)) : '未声明工作树（只写无主区域，先 agent.update worktree 声明）'}</div>`
      + ((working || prog > 0) ? `<div class="ar-prog ap-prog"><i style="width:${prog}%"></i><span>${prog}%</span></div>` : '')
      + `<div class="ap-stats"><button class="ap-stat" data-open-outputs="1" data-out-author="${esc(a.name)}"><b>${st.outputs}</b><span>产出</span></button><button class="ap-stat${st.kept ? ' hot' : ''}" data-open-outputs="1" data-out-author="${esc(a.name)}" data-out-review-set="kept"><b>${st.kept}</b><span>已保留</span></button><button class="ap-stat" data-ar-open="${esc(a.id)}"><b>${st.reports}</b><span>报告</span></button></div>`
      + (myOuts.length ? `<div class="ap-latest"><span class="ap-latest-k">最近产出</span><span class="ap-latest-v">${esc(myOuts[0].title)}</span>${outReviewChip(myOuts[0], true)}</div>` : '')
      + `<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">`
      + `<button class="btn primary" data-ar-open="${esc(a.id)}">看成果报告</button>`
      + (myOuts.length ? `<button class="btn" data-open-outputs="1" data-out-author="${esc(a.name)}">全部产出 ${myOuts.length}</button>` : '')
      + (hasItem ? `<button class="btn" data-focus-item="${esc(a.itemId)}">定位它守的卡</button>` : '')
      + (targetRoom && (!actRm || targetRoom.id !== actRm.id) ? `<button class="btn" data-goto-room="${esc(targetRoom.id)}">切到「${esc(targetRoom.name)}」</button>` : '')
      + `<button class="btn ghost" data-agent-close="1">关闭</button></div>`
      + `<div class="ap-note">产出带署名归属；点「产出」筛出它的件，看谁做的、确认了没。</div>`;
    els.agentPop.classList.remove('hidden');
  }
  function closeAgentPop() { agentPopId = null; els.agentPop.classList.add('hidden'); }
  function renderDrawer() {
    const r = activeRoom(); if (!r || r.kind !== 'canvas') return;
    const dead = r.items.filter((i) => i.deleted);
    els.drawer.innerHTML = `<div class="dr-h">回收站 <span class="lp-hint" style="font-weight:400">${dead.length} 张</span><button class="pop-x" data-open="trash">×</button></div>`
      + (dead.length ? dead.map((it) => `<div class="trash-row"><div class="th">${(it.kind === 'image' || it.kind === 'svg') && it.asset ? `<img src="${esc(it.asset)}" alt="">` : (it.kind === 'preview' ? '预览' : it.kind === 'svg' ? '导图' : it.kind === 'image' ? '图' : '便签')}</div><div class="tr-t">${esc(itemName(it))}</div><button class="btn" data-restore="${it.id}">恢复</button></div>`).join('') : '<div class="trash-empty">回收站是空的。</div>');
  }
  function toggleTrash() {
    if (drawerOpen && drawerMode === 'trash') { closeDrawer(); return; }
    drawerOpen = true; drawerMode = 'trash';
    renderDrawer(); els.drawer.classList.remove('hidden');
  }
  function closeDrawer() { drawerOpen = false; drawerMode = 'closed'; els.drawer.classList.add('hidden'); }
  function openCardDetail(id) {
    const it = itemById(id); if (!it) return;
    const r = activeRoom();
    const marks = (r && r.kind === 'canvas' ? r.marks : []).filter((m) => m.anchor && m.anchor.itemId === it.id);
    const isHandoff = Array.isArray(it.tags) && it.tags.includes('handoff');
    const by = it.author || (it.by === 'human' ? '我' : '未记名');
    const fullText = it.kind === 'note' ? String(it.text || '') : String(it.summary || it.caption || '');
    const kindTxt = isHandoff ? '交接便签' : ({ note: '卡片', image: '图片', preview: '交互预览', svg: '矢量图', tree: '树图' }[it.kind] || it.kind);
    const copyPayload = isHandoff || it.kind === 'note' ? fullText : (it.url || it.asset || fullText);
    const imgs = Array.isArray(it.images) ? it.images : [];
    const projImgs = [];
    for (const rm of (S?.rooms || [])) {
      if (rm.kind !== 'canvas') continue;
      for (const x of (rm.items || [])) {
        if (!x.deleted && ['image', 'svg'].includes(x.kind) && x.asset) {
          projImgs.push({ id: x.id, roomName: rm.name || '画布', title: x.title || x.caption || x.id, url: x.asset + (x.assetRev ? `?rev=${x.assetRev}` : '') });
        }
      }
    }
    els.drawer.innerHTML = `<div class="dr-h"><span>${esc(kindTxt)} · 详情</span><button class="pop-x" data-close-detail="1" title="关闭">×</button></div>`
      + `<div class="dr-detail">`
      + `<div class="dr-dtitle">${renderInlineTex(itemName(it))}</div>`
      + `<div class="dr-dmeta">${authorAvatar(by, 'xs')}<span>${esc(by)}${it.role ? ' · ' + esc(it.role) : ''}</span></div>`
      + (it.summary && it.kind === 'note' && it.summary !== fullText ? `<div class="dr-dsum">${renderInlineTex(it.summary)}</div>` : '')
      + ((it.kind === 'image' || it.kind === 'svg') && it.asset ? `<img class="dr-dimg" src="${esc(it.asset)}" alt="${esc(itemName(it))}">` : '')
      + `<div class="dr-dsec dr-img-head"><span>内置图片（${imgs.length}）</span><div class="dr-img-tools"><button type="button" class="btn xs" data-dr-up="1">＋上传</button><input type="file" data-dr-file="1" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" hidden></div></div>`
      + (imgs.length ? `<div class="dr-gallery">${imgs.map((im, idx) => `<div class="dr-gcard"><button type="button" class="dr-gimg-btn" data-dr-view="${idx}" title="点击放大预览（Esc 退出）"><img src="${esc(im.url)}" alt="${esc(im.caption || '')}"></button><div class="dr-gbar"><span>${esc(im.caption || '附件图')}</span><a class="dr-gext" href="${esc(im.url)}" target="_blank" rel="noopener" title="新标签打开原图">↗</a>${im.refId ? `<button type="button" data-dr-jump="${esc(im.refId)}" title="跳到原图卡">◎</button>` : ''}<button type="button" data-dr-rmimg="${esc(im.id || im.url)}" title="移除">×</button></div></div>`).join('')}</div>` : '')
      + (projImgs.length ? `<div class="dr-linkrow"><select class="dr-sel" data-dr-refsel="1"><option value="">关联已有图卡…</option>${projImgs.map((p) => `<option value="${esc(p.id)}" data-url="${esc(p.url)}" data-title="${esc(p.title)}">${esc(p.roomName)} · ${esc(p.title)}</option>`).join('')}</select><button type="button" class="btn xs" data-dr-link="1">挂入</button></div>` : '')
      + (fullText ? `<div class="dr-dtext dr-dtext-rich">${fullText.split('\n').map((ln) => renderInlineTex(ln)).join('<br>')}</div>` : `<div class="dr-dempty">这张卡片没有更多正文。</div>`)
      + (it.kind === 'note' ? `<details class="dr-edit-box"><summary>✎ 编辑标题 / 摘要 / 公式正文</summary><input class="dr-in" data-ed-title value="${esc(it.title || '')}" placeholder="标题"><input class="dr-in" data-ed-sum value="${esc(it.summary || '')}" placeholder="简短副标（支持 $公式$）"><textarea class="dr-ta" data-ed-txt rows="5" placeholder="完整正文（支持 $公式$）">${esc(it.text || '')}</textarea><div class="dr-ed-row"><button type="button" class="btn xs primary" data-ed-save="1">保存修改</button></div></details>` : '')
      + `<div class="dr-dacts">${copyPayload ? `<button class="btn primary" data-copy-detail="1">${isHandoff ? '复制交接提示词' : '复制正文'}</button>` : ''}`
      + `<button class="btn" data-hover="mark" data-id="${it.id}">＋ 批注</button>`
      + ((it.kind === 'preview' || it.kind === 'svg' || it.kind === 'image') ? `<button class="btn" data-hover="view" data-id="${it.id}">新窗口 ↗</button>` : '')
      + `</div>`
      + (marks.length ? `<div class="dr-dsec">关联批注（${marks.length}）</div>` + marks.map((m) => `<div class="dr-dmark"><b>${m.author === 'human' ? '[主]' : '[' + esc(m.authorName || 'Agent') + ']'}</b> ${esc(m.text)}</div>`).join('') : '')
      + `</div>`;
    drawerOpen = true; drawerMode = 'detail';
    els.drawer.classList.remove('hidden');
    const cb = els.drawer.querySelector('[data-close-detail]');
    if (cb) cb.onclick = closeDrawer;
    const cp = els.drawer.querySelector('[data-copy-detail]');
    if (cp) cp.onclick = () => {
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(copyPayload).then(() => toast('已复制到剪贴板')).catch(() => toast('复制失败，请手动选中'));
      else toast('请手动选中复制');
    };
    const upBtn = els.drawer.querySelector('[data-dr-up]');
    const fileIn = els.drawer.querySelector('[data-dr-file]');
    if (upBtn && fileIn) {
      upBtn.onclick = () => fileIn.click();
      fileIn.onchange = async () => {
        const f = fileIn.files?.[0];
        if (!f) return;
        upBtn.textContent = '上传中…';
        try {
          const url = await uploadShotFile(f);
          if (url) {
            await act('item.update', { id: it.id, addImage: { url, caption: f.name } });
            openCardDetail(it.id);
          }
        } finally { upBtn.textContent = '＋上传'; fileIn.value = ''; }
      };
    }
    const lnkBtn = els.drawer.querySelector('[data-dr-link]');
    const refSel = els.drawer.querySelector('[data-dr-refsel]');
    if (lnkBtn && refSel) {
      lnkBtn.onclick = async () => {
        const opt = refSel.selectedOptions?.[0];
        if (!opt || !opt.value) return;
        await act('item.update', { id: it.id, addImage: { url: opt.dataset.url, caption: opt.dataset.title, refId: opt.value } });
        openCardDetail(it.id);
      };
    }
    els.drawer.querySelectorAll('[data-dr-view]').forEach((b) => {
      b.onclick = (ev) => {
        ev.preventDefault();
        openLightboxGallery(imgs, Number(b.dataset.drView) || 0);
      };
    });
    els.drawer.querySelectorAll('[data-dr-rmimg]').forEach((b) => {
      b.onclick = async () => {
        await act('item.update', { id: it.id, removeImage: b.dataset.drRmimg });
        openCardDetail(it.id);
      };
    });
    els.drawer.querySelectorAll('[data-dr-jump]').forEach((b) => {
      b.onclick = () => act('view.focus', { itemId: b.dataset.drJump });
    });
    const edSave = els.drawer.querySelector('[data-ed-save]');
    if (edSave) {
      edSave.onclick = async () => {
        const title = els.drawer.querySelector('[data-ed-title]')?.value.trim() || it.title;
        const summary = els.drawer.querySelector('[data-ed-sum]')?.value.trim() || '';
        const text = els.drawer.querySelector('[data-ed-txt]')?.value || '';
        await act('item.update', { id: it.id, title, summary, text });
        openCardDetail(it.id);
        toast('已保存卡片修改');
      };
    }
  }
  function openEdgeLabelEditor(edgeId, clientX, clientY) {
    const r = activeRoom();
    if (!r || r.kind !== 'canvas') return;
    const edge = (r.edges || []).find((x) => x.id === edgeId);
    if (!edge) return;
    document.querySelector('.edge-edit-pop')?.remove();
    const pop = document.createElement('div');
    pop.className = 'edge-edit-pop float';
    pop.innerHTML = `<input type="text" placeholder="写上连线文字（留空清除）" value="${esc(edge.label || '')}" maxlength="40"><button type="button" class="btn xs primary">确定</button><button type="button" class="btn xs" data-cx="1">×</button>`;
    pop.style.left = Math.min(window.innerWidth - 280, Math.max(12, clientX - 110)) + 'px';
    pop.style.top = Math.min(window.innerHeight - 60, Math.max(12, clientY - 22)) + 'px';
    document.body.appendChild(pop);
    const inp = pop.querySelector('input');
    const save = async () => {
      const label = inp.value.trim();
      pop.remove();
      await act('edge.update', { id: edgeId, label });
    };
    pop.querySelector('.primary').onclick = save;
    pop.querySelector('[data-cx]').onclick = () => pop.remove();
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); save(); }
      else if (ev.key === 'Escape') pop.remove();
    });
    setTimeout(() => { inp.focus(); inp.select(); }, 10);
  }

  // ---------------------------------------------------------------- 删除模式（垃圾桶）
  function trashRect() {
    if (!els.btnTrash) return null;
    const r = els.btnTrash.getBoundingClientRect();
    return { l: r.left - 14, t: r.top - 14, r: r.right + 14, b: r.bottom + 14 };
  }
  function overTrash(sx, sy) {
    const b = trashRect();
    return !!b && sx >= b.l && sx <= b.r && sy >= b.t && sy <= b.b;
  }
  function inBox(b, sx, sy) {
    return !!b && sx >= b.l && sx <= b.r && sy >= b.t && sy <= b.b;
  }
  function setTrashHot(v) {
    if (trashHot === v) return;
    trashHot = v;
    if (els.btnTrash) els.btnTrash.classList.toggle('hot', v);
    document.body.classList.toggle('trash-dragging', v);
  }
  function toggleTrashMode(force) {
    const next = force === undefined ? !trashMode : !!force;
    if (next === trashMode) return;
    trashMode = next;
    sel = new Set();
    selEdge = null;
    if (els.btnTrash) els.btnTrash.classList.toggle('on', trashMode);
    document.body.classList.toggle('trash-mode', trashMode);
    paintSelection();
    scheduleUiSet({ selection: [] });
    renderTrashBar();
    if (trashMode) toast('删除模式：点卡片选择，再点「删除所选」；也可以直接把卡片拖到垃圾桶');
  }
  function trashPick(id) {
    if (sel.has(id)) sel.delete(id); else sel.add(id);
    paintSelection();
    renderTrashBar();
    scheduleUiSet({ selection: [...sel] });
  }
  function renderTrashBar() {
    const bar = els.trashBar;
    if (!bar) return;
    const r = activeRoom();
    if (!trashMode || !r || r.kind !== 'canvas') { bar.classList.add('hidden'); return; }
    const n = sel.size;
    bar.classList.remove('hidden');
    bar.innerHTML = '<span class="tbar-tip">点卡片选择</span>'
      + `<span class="tbar-n">已选 <b>${n}</b></span>`
      + `<button class="btn danger" id="trash-do"${n ? '' : ' disabled'}>删除所选</button>`
      + '<button class="btn ghost" id="trash-cancel">取消</button>';
    const doBtn = bar.querySelector('#trash-do');
    if (doBtn) doBtn.addEventListener('click', confirmBulkDelete);
    const cancelBtn = bar.querySelector('#trash-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', () => toggleTrashMode(false));
  }
  async function deleteItems(ids) {
    let done = 0;
    for (const id of ids) { const j = await act('item.delete', { id }); if (j) done += 1; }
    return done;
  }
  function confirmBulkDelete() {
    const r = activeRoom();
    if (!r || !sel.size) return;
    const ids = [...sel];
    const names = ids.map((id) => itemName(itemById(id))).filter(Boolean);
    const head = names.slice(0, 6).join('、');
    openModal(`<h2>删除 ${ids.length} 张卡片？</h2>`
      + `<p class="lead">${esc(head)}${names.length > 6 ? ` 等 ${names.length} 项` : ''}</p>`
      + `<p class="lead" style="font-size:12px">删除后进回收站，可以恢复。</p>`
      + `<div class="modal-acts"><button class="btn ghost" data-tcancel="1">取消</button><button class="btn danger" data-tok="1">删除 ${ids.length} 项</button></div>`);
    const ok = els.modalBody.querySelector('[data-tok]');
    if (ok) ok.addEventListener('click', async () => {
      closeModal();
      const done = await deleteItems(ids);
      sel = new Set();
      toggleTrashMode(false);
      toast(`已删除 ${done} 项 · 回收站可恢复`);
    });
    const cancel = els.modalBody.querySelector('[data-tcancel]');
    if (cancel) cancel.addEventListener('click', closeModal);
  }

  // ---------------------------------------------------------------- 右键菜单
  function closeCtxMenu() { if (els.ctxMenu) els.ctxMenu.classList.add('hidden'); }
  function openCtxMenu(id, sx, sy) {
    const el = els.ctxMenu; if (!el) return;
    const r = activeRoom(); if (!r || r.kind !== 'canvas') { closeCtxMenu(); return; }
    const it = id ? itemById(id) : null;
    if (it && !sel.has(id)) { sel = new Set([id]); paintSelection(); scheduleUiSet({ selection: [...sel] }); }
    const n = sel.size;
    const canView = it && (it.kind === 'preview' || it.kind === 'svg' || it.kind === 'image');
    const rows = [];
    if (it) {
      rows.push(['批注这张', 'mark', '💬']);
      if (canView) rows.push(['新窗口打开', 'view', '↗']);
      rows.push(['标为保留', 'keep', '✓']);
      rows.push(['标为不行', 'reject', '✕']);
      rows.push(['—', '', '']);
      if (n > 1) rows.push([`删除所选 ${n} 项…`, 'del-sel', '🗑']);
      rows.push([n > 1 ? '只删这一张' : '移入回收站', 'del', '🗑']);
    } else {
      rows.push(['新建便签', 'new-note', '＋']);
      rows.push([`全选${r.items.filter((i) => !i.deleted).length ? '（' + r.items.filter((i) => !i.deleted).length + ' 张）' : ''}`, 'sel-all', '▣']);
      rows.push(['适应全板', 'fit', '⤢']);
    }
    el.innerHTML = rows.map(([label, a, ic]) => label === '—'
      ? '<div class="ctx-sep"></div>'
      : `<button class="ctx-item${/^del/.test(a) ? ' danger' : ''}" data-ctx="${a}" data-id="${esc(id || '')}"><span class="ctx-ic">${ic}</span><span>${esc(label)}</span></button>`).join('');
    el.classList.remove('hidden');
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(6, Math.min(sx, window.innerWidth - w - 8)) + 'px';
    el.style.top = Math.max(6, Math.min(sy, window.innerHeight - h - 8)) + 'px';
  }
  async function runCtx(a, id) {
    closeCtxMenu();
    if (a === 'mark') { if (id) openComposer({ type: 'pin', itemId: id }); }
    else if (a === 'view') { if (id && PJ) window.open(`/view/${PJ.id}/${id}`, '_blank', 'noopener'); }
    else if (a === 'keep') { if (id) await act('item.review', { id, verdict: 'kept' }); }
    else if (a === 'reject') { if (id) await act('item.review', { id, verdict: 'rejected' }); }
    else if (a === 'del') {
      if (!id) return;
      const done = await deleteItems([id]);
      sel.delete(id); paintSelection(); renderTrashBar();
      scheduleUiSet({ selection: [...sel] });
      toast(`已删除 ${done} 项 · 回收站可恢复`);
    } else if (a === 'del-sel') { confirmBulkDelete(); }
    else if (a === 'new-note') {
      const st = stageRect(); const w = screenToWorld(st.left + st.width / 2, st.top + st.height / 2);
      openComposer({ type: 'note', world: { x: w[0], y: w[1] } });
    } else if (a === 'sel-all') {
      const rr = activeRoom(); if (!rr) return;
      sel = new Set(rr.items.filter((i) => !i.deleted).map((i) => i.id));
      paintSelection(); scheduleUiSet({ selection: [...sel] }); renderTrashBar();
      toast(`已选 ${sel.size} 张`);
    } else if (a === 'fit') { act('view.fit', {}); }
  }
  let lbGallery = null;
  let lbIdx = 0;
  function renderLightboxGallery() {
    if (!lbGallery || !lbGallery.length) return;
    lbIdx = (lbIdx + lbGallery.length) % lbGallery.length;
    const cur = lbGallery[lbIdx];
    els.lbImg.src = cur.url || '';
    els.lbImg.alt = cur.caption || '图片预览';
    const prefix = lbGallery.length > 1 ? `(${lbIdx + 1}/${lbGallery.length}) ` : '';
    if (els.lbCap) els.lbCap.textContent = prefix + (cur.caption || '');
    const multi = lbGallery.length > 1;
    if (els.lbPrev) els.lbPrev.classList.toggle('hidden', !multi);
    if (els.lbNext) els.lbNext.classList.toggle('hidden', !multi);
  }
  function openLightboxGallery(list, idx = 0) {
    if (!list || !list.length || !els.lightbox || !els.lbImg) return;
    lbItem = null;
    lbGallery = list.map((im) => ({ url: im.url || im.asset || '', caption: im.caption || '' })).filter((im) => im.url);
    if (!lbGallery.length) return;
    lbIdx = idx;
    renderLightboxGallery();
    els.lightbox.classList.remove('hidden');
  }
  function stepLightbox(delta) {
    if (!lbGallery || lbGallery.length <= 1) return;
    lbIdx += delta;
    renderLightboxGallery();
  }
  function openLightbox(id) {
    const it = itemById(id); if (!it) return;
    lbItem = id; lbGallery = null;
    if (els.lbPrev) els.lbPrev.classList.add('hidden');
    if (els.lbNext) els.lbNext.classList.add('hidden');
    updateLightbox(it); els.lightbox.classList.remove('hidden');
  }
  function updateLightbox(it) { els.lbImg.src = it.asset || ''; els.lbCap.textContent = it.caption || itName(it) || ''; }
  function closeLightbox() {
    lbItem = null; lbGallery = null;
    if (els.lbPrev) els.lbPrev.classList.add('hidden');
    if (els.lbNext) els.lbNext.classList.add('hidden');
    els.lightbox.classList.add('hidden');
    els.lbImg.src = '';
  }
  const itName = itemName;

  // ---------------------------------------------------------------- 文档台 / 流程台渲染

  const learningDrafts=new Map();
  function renderLearning(r,doc) {
    const u=S.lessons?.at(-1);
    if(!u || u.docId!==doc.id || u.roomId!==r.id){
      if(u && u.status!=='passed') return '<button class="btn" id="learn-return">回到待完成的学习 · '+esc(u.title)+'</button>';
      return '<details class="learn-box"><summary>从讲义创建复述练习</summary><form id="learn-open">'+
        [['original','我的原话'],['reframe','专业表达'],['principle','关键原理'],['question','复述题']].map(([key,label])=>'<label>'+label+'<textarea required name="'+key+'"></textarea></label>').join('')+
        '<button class="btn primary">开始练习并锁定本项目流程</button></form></details>';
    }
    const status={ready:'待复述',submitted:'待判卷',retry:'再试一次',passed:'已理解'}[u.status];
    const past=u.attempts.map((a,i)=>'<details '+(i===u.attempts.length-1?'open':'')+'><summary>第 '+(i+1)+' 次作答</summary><p>'+esc(a.answer)+'</p>'+(a.review?'<blockquote>'+esc(a.review.feedback)+'</blockquote>':'')+'</details>').join('');
    const button=u.status==='submitted'?'<p>可请主 Agent 评阅，或将本题、原理和答卷发给 Gemini API。</p><button class="btn" id="learn-auto">发送给 Gemini 判卷</button>':
      u.status==='passed'?(u.usedAt&&S.learningRequired?'<strong>本次通过已用</strong>':'<strong>本轮通过 · 流程已解锁</strong>'):
      '<form id="learn-answer"><label>用自己的话回答<textarea required maxlength="4000" name="answer" placeholder="我想实现……因为……如果改变……">'+esc(learningDrafts.get(u.id)||'')+'</textarea></label><button class="btn primary">提交复述</button></form>';
    return '<section class="learn-box '+u.status+'"><strong>复述练习 · '+status+'</strong><details id="learn-ref" '+(u.status==='ready'&&!learningDrafts.has(u.id)?'open':'')+'><summary>对照原话、专业表达与原理</summary>'+
      [u.original,u.reframe,u.principle].map((x,i)=>'<p><b>'+['我的原话','专业表达','为什么'][i]+'</b><br>'+esc(x)+'</p>').join('')+'</details><h3>'+esc(u.question)+'</h3>'+past+button+'</section>';
  }
  function bindLearning(r,doc) {
    const u=S.lessons?.at(-1);
    const get=id=>els.viewDesk.querySelector('#learn-'+id);
    if(get('require'))get('require').onclick=()=>{if(confirm('仅对本项目持续生效，每次流程打勾、推进或派单前须通过新练习。启用后不提供跳过按钮。'))act('learn.require');};
    if(get('return')) get('return').onclick=async()=>{await act('doc.select',{roomId:u.roomId,docId:u.docId});await act('room.open',{roomId:u.roomId});};
    if(get('open')) get('open').onsubmit=e=>{e.preventDefault();act('learn.open',{roomId:r.id,docId:doc.id,...Object.fromEntries(new FormData(e.target))});};
    if(get('auto')) get('auto').onclick=async e=>{
      const btn=e.target;btn.disabled=true;btn.textContent='判卷中…';
      await act('learn.evaluate',{attemptId:u.attempts.at(-1).id});
      btn.disabled=false;btn.textContent='发送给 Gemini 判卷';
    };
    const form=get('answer');
    if(!form)return;
    const box=form.elements.answer;
    box.onfocus=()=>{get('ref').open=false;els.viewDesk.querySelector('.nv-page > .body').hidden=true;};
    get('ref').ontoggle=e=>{if(e.target.open)els.viewDesk.querySelector('.nv-page > .body').hidden=false;};
    box.oninput=()=>learningDrafts.set(u.id,box.value);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(await act('learn.answer',{id:u.id,round:u.attempts.length,answer:box.value}))learningDrafts.delete(u.id);
    };
  }
  const libraryState=new Map();
  function integrateStudy(r,doc){
    const root=els.viewDesk, page=root.querySelector('.nv-page');
    const state=libraryState.get(r.id)||{q:'',domain:'',filter:''};
    libraryState.set(r.id,state);
    const history=new Map();
    for(const u of S.lessons||[]){
      if(u.roomId!==r.id)continue;
      if(!history.has(u.docId))history.set(u.docId,[]);
      history.get(u.docId).push(u);
    }
    const norm=x=>x.normalize('NFKC').toLowerCase().replace(/[\s_-]/g,'');
    const rows=r.docs.map(d=>{
      const h=history.get(d.id)||[], domain=d.concept?.domain||r.name;
      const passed=h.filter(u=>u.status==='passed');
      const level=passed.some(u=>u.kind==='transfer')?3:passed.length?2:h.length?1:0;
      return {d,domain,h,level,key:norm([d.title,domain,...d.concept?.aliases||[]].join('|'))};
    });
    const {domain,h,level}=rows.find(x=>x.d===doc),last=h.at(-1);
    const labels=['已收录','练习中','能解释','已掌握'];
    const count=rows.filter(x=>x.level===3).length;
    const nav=x=>'<button type="button" class="ix-row '+(x.d.id===doc.id?'current':'')+'" data-jump="'+esc(x.d.id)+'"><i class="lv'+x.level+'"></i><span>'+esc(x.d.title)+'</span><small>'+labels[x.level]+'</small></button>';
    const domains=[...new Set(rows.map(x=>x.domain))];
    const related=rows.filter(x=>doc.concept?.links?.includes(x.d.id)||x.d.concept?.links?.includes(doc.id));
    const events=h.flatMap(u=>u.attempts.map(a=>({a,u}))).reverse();
    const pending=S.lessons?.at(-1);
    const active=pending&&pending.status!=='passed';
    const timeline=events.map(({a,u})=>'<details class="ix-time"><summary><time>'+esc(a.time.slice(0,10))+'</time> '+(a.review?(a.review.pass?(u.kind==='transfer'?'换例通过':'复述通过'):'修正一次'):'待反馈')+'</summary><p>'+esc(a.answer)+'</p><p>'+esc(a.review?.feedback||'')+'</p></details>').join('');
    const wrap=root.querySelector('.desk-wrap');
    root.querySelector('.tv-head').remove();
    wrap.className='study-grid';
    wrap.lastElementChild.remove();
    const edit=document.createElement('details');edit.innerHTML='<summary>编辑讲义</summary>';edit.className='ix-edit';
    edit.append(page.querySelector('.append'));page.append(edit);
    page.querySelector('.sub').innerHTML='<span>'+esc(doc.concept?.aliases?.join(' · ')||'')+'</span>';
    page.insertAdjacentHTML('afterbegin','<div class="ix-kicker">'+esc(domain)+'　 /　 '+labels[level]+'</div>');
    wrap.insertAdjacentHTML('afterbegin',`<aside class="ix-nav">
      <header>知识索引 <small>${rows.length}</small></header>
      <input type="search" placeholder="搜索概念或别名" aria-label="搜索概念或别名" value="${esc(state.q)}">
      <div class="ix-select"><select aria-label="按领域筛选"><option value="">全部领域</option>${domains.map(k=>'<option '+(k===state.domain?'selected':'')+'>'+esc(k)+'</option>').join('')}</select>
      <select aria-label="按掌握程度筛选"><option value="">全部进度</option>${labels.map(k=>'<option '+(k===state.filter?'selected':'')+'>'+k+'</option>').join('')}</select></div>
      <div class="ix-list"></div>
      <details><summary>＋ 收录概念</summary><form id="ix-add"><input name="title" required placeholder="概念名"><input name="domain" required value="${esc(domain)}" aria-label="领域"><input name="aliases" placeholder="别名，用逗号分隔"><textarea name="text" required placeholder="用自己的话记录原理"></textarea><button class="btn primary">收录</button></form></details>
    </aside>`);
    const msg=last?.attempts.at(-1)?.review?.feedback||'斯瑞 试着合上讲义呗\n你会怎么讲给第一次听的人？';
    wrap.insertAdjacentHTML('beforeend',`<aside class="ix-side">
      <section class="ix-coach"><header><b>秀</b>田银秀 <small>AI 助教</small></header>
      <p>${esc(msg)}</p>
      <form id="ix-ask"><input name="question" required maxlength="800" placeholder="问个没弄明白的地方…" aria-label="向助教提问"><button aria-label="发送给 Gemini">↑</button></form>
      <small>发送后由 Gemini 读取本篇与问题</small><div id="ix-reply" aria-live="polite"></div></section>
      <section><header>关联概念 <small>${related.length}</small></header>
      <div class="ix-links">${related.map(nav).join('')||'<small>还没有关联</small>'}</div>
      <details><summary>整理分类与关联</summary><form id="ix-meta">
      <label>领域<input name="domain" value="${esc(domain)}" required></label>
      <label>别名<input name="aliases" value="${esc((doc.concept?.aliases||[]).join('，'))}"></label>
      <label>关联概念（可多选）<select multiple name="links">${rows.filter(x=>x.d!==doc).map(x=>'<option value="'+esc(x.d.id)+'" '+(doc.concept?.links?.includes(x.d.id)?'selected':'')+'>'+esc(x.domain+' / '+x.d.title)+'</option>').join('')}</select></label>
      <button class="btn">保存整理</button></form></details></section>
      <section><header>成长足迹 <small>本篇 · ${events.length} 次</small></header>
      <div class="ix-steps">${['收录','复述','换例'].map((k,i)=>'<span class="'+([0,2,3][i]<=level?'lit':'')+'">'+k+'</span>').join('')}</div>
      ${timeline||'<small>第一次复述后，这里会留下记录</small>'}</section></aside>`);
    wrap.insertAdjacentHTML('beforebegin',`<header class="ix-title"><h1>${esc(r.name)}</h1><span>${domains.length} 个领域　·　${count} / ${rows.length} 已掌握</span><progress value="${count}" max="${rows.length}"></progress></header>`);
    const q=wrap.querySelector('[type=search]'), [ds,ls]=wrap.querySelectorAll('.ix-select select'),list=wrap.querySelector('.ix-list');
    function filter(){
      state.q=q.value;state.domain=ds.value;state.filter=ls.value;
      const hit=rows.filter(x=>x.key.includes(norm(state.q))&&(!state.domain||x.domain===state.domain)&&(!state.filter||labels[x.level]===state.filter));
      list.innerHTML=domains.map(k=>{const a=hit.filter(x=>x.domain===k);return a.length?'<h4>'+esc(k)+' · '+a.length+'</h4>'+a.map(nav).join(''):''}).join('')||'<p>未找到，试试别名或清除筛选</p>';
    }
    q.oninput=ds.onchange=ls.onchange=filter;filter();
    const current=list.querySelector('.current');if(current)list.scrollTop=Math.max(0,current.offsetTop-list.offsetTop-85);
    const jump=docId=>act('doc.select',{roomId:r.id,docId});
    wrap.addEventListener('click',e=>{const b=e.target.closest('[data-jump]');if(b)jump(b.dataset.jump);});
    for(const key of ['ix-add','ix-meta'])wrap.querySelector('#'+key).onsubmit=async e=>{
      e.preventDefault();const fd=new FormData(e.target);
      const item={title:fd.get('title')||doc.title,domain:fd.get('domain'),aliases:fd.get('aliases').split(/[,，]/).map(x=>x.trim()).filter(Boolean)};
      if(key==='ix-meta')Object.assign(item,{docId:doc.id,links:fd.getAll('links')});else item.text=fd.get('text');
      const j=await act('learn.collect',{roomId:r.id,items:[item]});if(j){state.q=state.filter=state.domain='';await jump(j.result.ids[0]);}
    };
    const box=wrap.querySelector('#learn-answer textarea');
    if(box)box.placeholder='想象对方没读过这篇。先说现象，再说为什么…';
    const area=page.querySelector('.learn-box');
    if(area){
      const title=area.querySelector('strong'); if(title)title.textContent=title.textContent.replace('复述练习','费曼复述');
      const ref=area.querySelector('#learn-ref');if(ref)ref.open=false;
    }
    if(last&&!active){
      const transfer=document.createElement('details');
      transfer.className='learn-box';
      transfer.innerHTML='<summary>换个情境再试一次</summary><form><textarea required maxlength="800" placeholder="输入一个新问题，或请主 Agent 出一道迁移题"></textarea><button class="btn primary">开始换例练习</button></form>';
      edit.before(transfer);
      transfer.querySelector('form').onsubmit=e=>{e.preventDefault();act('learn.open',{roomId:r.id,docId:doc.id,kind:'transfer',question:e.target.querySelector('textarea').value,original:last.original,principle:last.principle,reframe:last.reframe});};
    }
    const chat=wrap.querySelector('#ix-ask');
    chat.onsubmit=async e=>{
      e.preventDefault();const target=wrap.querySelector('#ix-reply'),b=chat.querySelector('button');b.disabled=true;target.textContent='正在读这篇讲义…';
      try{const j=await api('/api/projects/'+PJ.id+'/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'learn.ask',args:{roomId:r.id,docId:doc.id,question:chat.elements.question.value}})});target.textContent=j.reply;}
      catch{target.textContent='助教暂时没连上。问题还在，可以重试或发给主 Agent。'}finally{b.disabled=false}
    };
  }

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
    const bodyHtml = doc.blocks.length
      ? doc.blocks.map((b) => `<div class="doc-block" data-block-id="${b.id}">${window.StudioMD ? window.StudioMD.render(b.text) : `<p>${esc(b.text)}</p>`}</div>`).join('')
      : '<div class="nv-empty">空文档，从下面追加第一段。</div>';
    const isLearn = r.section === 'learn';
    els.viewDesk.innerHTML = `<div class="tv-head"><h1>${esc(r.name)}</h1><span class="meta">${isLearn ? '学习区 · 讲义台' : '工作区 · 文档台'} · ${r.docs.length} 篇</span></div>
      <div class="desk-wrap"><div class="nv-page">
        <h1>${esc(doc.title)}</h1>
        <div class="sub"><span>${doc.blocks.length} 段 · ${chars} 字</span><span class="qstate ${doc.status}">${stLabel}</span><span>更新于 ${fmtTime(doc.updatedAt)}</span></div>
        <div class="body">${bodyHtml}</div>
        ${isLearn?renderLearning(r,doc):""}
        ${isLearn?(S.learningRequired?'<small>本项目已开启持续学习门禁 · 每次推进需新练习</small>':'<button id="learn-require" class="btn">启用本项目持续学习门禁</button>'):''}
        <div class="append">
          <textarea id="doc-input" placeholder="${locked ? '已锁定，先解锁再写' : '支持 Markdown / 代码块 / 数学公式 $...$ / SVG（空行分段；Ctrl+Enter 发送）'}" ${locked ? 'disabled' : ''}>${esc(deskDraft)}</textarea>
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
        <div class="panel"><h3>${isLearn ? '学习区讲义台' : '这份工作区怎么用'}</h3><p>支持 Markdown 标题、表格、代码块、数学公式（<code>$E=mc^2$</code>）与内嵌 SVG；LLM 通过 <code>doc.create</code> / <code>doc.append</code> 写入。</p><p>「锁定」是给已经验收的稿子上锁：锁定后任何写入都会被服务端拒绝。</p></div>
        <div class="panel" style="margin-top:12px"><h3>文档列表</h3>${r.docs.map((d) => `<button class="nv-ch${d.id === doc.id ? ' active' : ''}" data-act="doc.select" data-args='${JSON.stringify({ docId: d.id })}'><span class="tt">${esc(d.title)}</span><span class="qstate ${d.status}">${{ draft: '草稿', final: '定稿', locked: '已锁定' }[d.status]}</span></button>`).join('')}</div>
      </div></div>`;
    if(isLearn){integrateStudy(r,doc);bindLearning(r,doc);}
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
    const barPct = total ? Math.round((doneN / total) * 100) : 0;
    els.brandName.textContent = PJ.name;
    els.brandStats.textContent = `${r.name} · ${ST_LABEL[fl.status]} · 已完成 ${doneN}/${total}`;
    els.viewFlow.innerHTML = `<div class="tv-head"><h1>${esc(r.name)}</h1><span class="meta">流程清单 · 已完成 ${doneN} / ${total} 项</span></div>
      <div class="flow-wrap">
        <div class="panel" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;padding:12px 14px">
          <span class="qstate ${fl.status}">${ST_LABEL[fl.status]}</span>
          <div class="bar" style="flex:1;min-width:140px;height:8px;border-radius:999px;background:#E4E0D4;overflow:hidden"><i style="display:block;height:100%;width:${barPct}%;background:#1D9E75;border-radius:999px;transition:width .3s"></i></div>
          <span class="lp-hint">已完成 ${doneN} / ${total} 项</span>
          <button class="btn" data-act="flow.reset" data-confirm="重置全部阶段？">重置</button>
        </div>
        ${fl.stages.length ? fl.stages.map((s, i) => `<div class="stage-card ${s.status}" id="stage-${s.id}">
            <button type="button" class="stage-no stage-chk ${s.status}" data-act="flow.check" data-args='${JSON.stringify({ roomId: r.id, stageId: s.id, done: s.status !== 'done' })}' title="${s.status === 'done' ? '取消打勾' : '打勾完成'}">${s.status === 'done' ? '✓' : s.status === 'running' ? '●' : (i + 1)}</button>
            <div class="stage-body"><b>${esc(s.name)}</b>${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}</div>
            <div class="stage-r"><span class="qstate ${s.status}">${ST_LABEL[s.status]}</span></div>
          </div>`).join('') : `<div class="panel flow-empty">还没有阶段。点侧栏「+ 添加」，或让 LLM 调 <code>flow.add {name, note}</code>。</div>`}
        <div class="panel" style="margin-top:14px"><h3>Agent 自主勾选清单</h3><p>不需要手控也不用估算百分比：Agent 每完成一步会自己调用 <code>flow.check</code> 打勾（✓），你也可以随时点击左侧圆圈切换状态。</p></div>
      </div>`;
  }
  function scrollToStage(id) {
    const el = document.getElementById('stage-' + id); if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.style.transition = 'box-shadow .2s'; el.style.boxShadow = '0 0 0 3px rgba(91,75,214,.35)';
    setTimeout(() => { el.style.boxShadow = ''; }, 900);
  }

  // ---------------------------------------------------------------- 项目切换 / 设置 / 弹窗
  function parseHash() {
    const h = (location.hash || '').replace(/^#/, '');
    if (!h) return {};
    if (!h.includes('=')) return { p: h };
    const sp = new URLSearchParams(h);
    return { p: sp.get('p') || '', r: sp.get('r') || '', i: sp.get('i') || '' };
  }
  async function switchProject(pid, opts = {}) {
    if (!pid) return;
    if (PJ && pid === PJ.id && !opts.r && !opts.i) return;
    try {
      const ticket=++switchSeq;
      if(PJ)await flushView(PJ.id);
      await flushView(pid);
      const j = await api(`/api/projects/${pid}/state`);
      if(ticket!==switchSeq || j.project?.id!==pid || !j.state)return;
      drag=pan=marq=null;els.stage.classList.remove('grabbing');els.marquee.classList.add('hidden');
      if(reviewPanel.open)reviewPanel.close();
      // 仅显式切换可更换项目，后台响应即使强制同步也不能越过项目校验。
      PJ=j.project;
      acceptState(j, { force: true });
      lastUiSeq = S.ui.seq;
      sel = new Set(); selEdge = null; connectFrom = null; interactiveItemId = null; popId = null; popAt = null; agentPopId = null; lbItem = null; deskDraft = '';
      undoStack.length = 0; redoStack.length = 0;
      els.items.innerHTML = ''; els.edges.innerHTML = ''; els.zones.innerHTML = '';
      closePopoverLocal(); hideComposer(); closeAgentPop(); closeLightbox(); closeDrawer();
      cameraMode=S.ui.cam ? S.ui.cameraMode||'manual' : 'fit';
      tool = S.ui.tool || 'select';
      if (S.ui.cam && Number.isFinite(S.ui.cam.x)) { cam = { x: S.ui.cam.x, y: S.ui.cam.y, z: S.ui.cam.z }; camReady = true; } else camReady = false;
      localStorage.setItem('studio.pid', pid);
      history.replaceState(null, '', `#p=${pid}`);
      connectSse(pid);
      render();
      sendVp();
      if (opts.r && room(opts.r) && activeRoom()?.id !== opts.r) await act('room.open', { roomId: opts.r });
      if (opts.i && itemById(opts.i)) await act('view.focus', { itemId: opts.i });
      if (window.innerWidth <= 720 && panelOpen) {
        panelOpen = false; document.body.classList.add('panel-closed');
      }
    } catch (e) { toast('打开项目失败：' + e.message); }
  }
  function openNewProject() {
    if (!TPL.templates.length) { toast('模板还没加载好'); return; }
    selectedTpl = TPL.templates[0].id;
    openModal(`<h2>新建项目</h2><p class="lead">选一个模板作为起点。模板只决定「初始建哪几个工作区/学习区 + 什么骨架内容」，之后可自由增删。</p>
      <div class="form-row"><label>项目名称</label><input type="text" id="np-name" placeholder="例如：AI 小说项目 / 线性代数学习" autofocus></div>
      <div class="form-row"><label>模板（${TPL.templates.length} 选 1）</label><div class="tpl-grid" id="np-tpls">${TPL.templates.map((t, i) => `<button type="button" class="tpl-card${i === 0 ? ' on' : ''}" data-mact="tpl" data-tpl="${t.id}"><b><span class="t-dot" style="background:${t.color}"></span>${esc(t.name)}</b><span class="t-tag">${esc(t.tagline)}</span><span class="t-rooms">${esc((t.rooms || []).map((x) => x.name).join(' + '))}</span></button>`).join('')}</div></div>
      <div class="form-row"><label>简介（可选）</label><textarea id="np-desc" placeholder="一句话说清这个项目要产出什么"></textarea></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn primary" data-mact="create-project">创建并进入</button></div>`);
    const inp = $('#np-name'); if (inp) inp.focus();
  }
  function openNewRoom(defaultSection = 'work') {
    if (!PJ) { toast('先新建或进入一个项目'); return; }
    if(PJ.areas?.length && defaultSection!=='learn'){
      const jobs=S.joint||[];
      const mine=jobs.find(j=>j.members.some(x=>x.kind==='human'&&x.name===STUDIO.studio.owner));
      const row=mine?.members.find(x=>x.kind==='human'&&x.name===STUDIO.studio.owner);
      const fields=[['topic','合作目标',mine?.topic],['part','我负责',row?.part],['need','还需要谁配合',row?.need],['agreement','共同约定',mine?.agreement]];
      openModal('<h2>共同开发</h2>'+guideHtml(true)+
        jobs.map(j=>jointHtml(j)+'<button class="btn ghost" data-mact="join-job" data-topic="'+esc(j.topic)+'">沿用这项约定</button>').join('')+
        '<div class="form-row"><label for="job-area">职责区</label><select id="job-area">'+PJ.areas.map(x=>'<option '+(x.roomId===activeRoom().id?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></div>'+
        fields.map(([k,t,v])=>'<div class="form-row"><label for="job-'+k+'">'+t+'</label><input type="text" id="job-'+k+'" value="'+esc(v)+'" maxlength="'+(k==='topic'?60:k==='agreement'?160:100)+'"></div>').join('')+
        '<div class="modal-acts">'+(mine?'<button class="btn ghost" data-mact="job-end">我已收工</button>':'')+'<button class="btn primary" data-mact="job-start">进入共用画布</button></div>');
      els.modalBody.dataset.project=PJ.id;
      return;
    }
    selectedKind = 'canvas';
    selectedSection = defaultSection === 'learn' ? 'learn' : 'work';
    openModal(`<h2>新建${selectedSection === 'learn' ? '学习区' : '工作区'}</h2><p class="lead">工作区放产出与评审，学习区放思维导图、架构说明与讲义。</p>
      <div class="form-row"><label>归属分区</label><div class="tpl-grid" style="grid-template-columns:1fr 1fr">
        <button type="button" class="tpl-card${selectedSection === 'work' ? ' on' : ''}" data-mact="section" data-section="work"><b><span class="t-dot" style="background:#5B4BD6"></span>工作区</b><span class="t-tag">产出画布、规格文档、流程</span></button>
        <button type="button" class="tpl-card${selectedSection === 'learn' ? ' on' : ''}" data-mact="section" data-section="learn"><b><span class="t-dot" style="background:#2F6FEB"></span>学习区</b><span class="t-tag">架构说明、思维导图、讲义</span></button>
      </div></div>
      <div class="form-row"><label>类型</label><div class="tpl-grid">${TPL.roomKinds.map((k, i) => `<button type="button" class="tpl-card${i === 0 ? ' on' : ''}" data-mact="kind" data-kind="${k.id}"><b><span class="t-dot" style="background:${k.id === 'canvas' ? '#5B4BD6' : k.id === 'desk' ? '#1D9E75' : '#C2501F'}"></span>${esc(k.name)}</b><span class="t-tag">${esc(k.tagline)}</span></button>`).join('')}</div></div>
      <div class="form-row"><label>名称（可留空）</label><input type="text" id="nr-name" placeholder="${selectedSection === 'learn' ? '例如：架构导图 / 章节讲义' : '例如：前端风格对比 / 需求文档'}"></div>
      <div class="modal-acts"><button class="btn ghost" data-mact="cancel">取消</button><button class="btn primary" data-mact="create-room">创建</button></div>`);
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
    if (action === 'ar-ask-go') {
      const to = ($('#ar-to') || {}).value || '';
      const text = (($('#ar-ask-text') || {}).value || '').trim();
      if (!text) { toast('写一句要对方确认什么'); ($('#ar-ask-text') || {}).focus?.(); return; }
      const files = Array.from((($('#ar-ask-shots') || {}).files) || []).slice(0, 3);
      closeModal();
      const shots = [];
      for (const f of files) { try { shots.push(await uploadShotFile(f)); } catch (e) { toast('截图上传失败：' + e.message, 3000); } }
      const j = await act('agent.ask', { to, text, from: railMe(), ...(shots.length ? { shots } : {}) });
      if (j) toast('已发送提醒');
      return;
    }
    if (action === 'ar-handoff-go') {
      const to = ($('#ar-handoff-to') || {}).value || '';
      const note = (($('#ar-note') || {}).value || '').trim();
      const from = el.dataset.from;
      closeModal();
      const j = await act('agent.handoff', { from, to, note });
      if (j) toast('已交接工位');
      return;
    }
    if (action === 'ar-leave-go') {
      const id = el.dataset.id;
      const keepHandoff = !!($('#ar-leave-ho') && $('#ar-leave-ho').checked);
      const handoffNote = (($('#ar-leave-note') || {}).value || '').trim();
      closeModal();
      const j = await act('agent.leave', { id, keepHandoff, handoffNote });
      if (j) toast(keepHandoff ? '已留交接便签并删除工位' : '已删除工位');
      return;
    }
    if (action === 'ar-confirm-go' || action === 'ar-reject-go') {
      const askId = el.dataset.ask;
      const text = (($('#ar-reply-text') || {}).value || '').trim();
      closeModal();
      const j = await act('agent.confirm', { askId, text, reject: action === 'ar-reject-go' });
      if (j) toast(action === 'ar-reject-go' ? '已否决' : '已确认');
      return;
    }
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
    if (action === 'section') {
      selectedSection = el.dataset.section === 'learn' ? 'learn' : 'work';
      $$('[data-mact="section"]').forEach((c) => c.classList.toggle('on', c.dataset.section === selectedSection));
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
    if(['join-job','job-start','job-end'].includes(action)){
      if(els.modalBody.dataset.project!==PJ?.id){closeModal();return;}
      if(action==='join-job'){
        const job=S.joint?.find(j=>j.topic===el.dataset.topic);
        if(job){$('#job-topic').value=job.topic;$('#job-agreement').value=job.agreement;$('#job-part').focus();}
        return;
      }
      if(action==='job-end'){if(await act('room.finish'))closeModal();return;}
      const args=Object.fromEntries(['topic','part','need','agreement','area'].map(k=>[k,$('#job-'+k).value.trim()]));
      if(!args.topic||!args.part){toast('请写明合作目标和你的分工');return;}
      if(await act('room.create',args))closeModal();
      return;
    }
    if (action === 'create-room') {
      const name = ($('#nr-name') || {}).value || '';
      closeModal();
      await act('room.create', { kind: selectedKind, section: selectedSection, name: name.trim() });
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
  // 交接首页按主题读，每次只展示一张短卡。未裁剪的原文仍用于下载和复制。
  function compactBriefText(value, max) {
    const chars = Array.from(String(value ?? '').replace(/\s+/g, ' ').trim());
    return chars.length <= max ? chars.join('') : chars.slice(0, max - 1).join('') + '…';
  }

  function openHandoffMap(exporting) {
    const rooms = S.rooms || [];
    const here = activeRoom();
    const cards = (here?.items || []).filter(it => !it.deleted);
    const parts = [
      ['当前画板', cards.map(it => [it.title || it.caption || '画板便签', it.summary || it.text || it.caption || here.name])],
      ['协作分工', (S.roster || []).filter(a => a.status !== 'disabled').map(a => [a.name, a.doing || a.role || '待命'])],
      ['待办批注', rooms.flatMap(r => (r.marks || []).filter(m => m.status === 'open').map(m => [r.name, m.text || m.body || '待处理批注']))],
      ['交接便签', rooms.flatMap(r => (r.items || []).filter(it => !it.deleted && it.tags?.includes('handoff'))
        .map(it => [it.title || r.name, it.summary || it.text])).reverse()],
    ];
    const buttons = parts.map(([title, list], index) => '<button type="button" aria-controls="ho-card" data-ho-part="' + index + '">' +
      title + ' <span>' + list.length + '</span></button>').join('');
    openModal('<div class="ho-map">' +
      '<h2>' + (exporting ? '导出导图' : '交接速览') + '</h2>' +
      '<div class="ho-tree" role="group" aria-label="交接主题">' +
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M18 21 Q32 21 37 37 T50 50 T63 37 T82 21 M18 79 Q32 79 37 63 T50 50 T63 63 T82 79"/></svg>' +
      '<b title="' + esc(PJ.name) + '">' + esc(compactBriefText(PJ.name, 12)) + '</b>' + buttons + '</div>' +
      '<article id="ho-card" aria-live="polite" aria-atomic="true"><h3></h3><p></p><a class="ho-open" target="_blank" rel="noopener" hidden>放大查看 ↗</a></article>' +
      '<div class="ho-pages"><button type="button" data-delta="-1">上一张</button><span></span><button type="button" data-delta="1">下一张</button></div>' +
      '<div class="ho-actions"><button class="btn primary" data-mact="export-copy">复制全文</button>' +
      '<button class="btn" data-mact="export-download">下载 .md</button></div>' +
      '<details><summary>查看完整交接单</summary><pre class="md"></pre></details></div>');
    const pane = els.modalBody.querySelector('.ho-map');
    pane.querySelector('pre').textContent = modalMd;
    const tabs = pane.querySelectorAll('[data-ho-part]');
    const controls = pane.querySelectorAll('[data-delta]');
    const pos = parts.map(() => 0);
    let current = Math.max(0, parts.findIndex(([, items]) => items.length));
    function paint() {
      const [name, list] = parts[current];
      const i = pos[current];
      const [heading, body] = list[i] || [name, '这里暂时没有内容'];
      const title = compactBriefText(heading, 18);
      pane.querySelector('h3').textContent = title;
      pane.querySelector('p').textContent = compactBriefText(body, 60 - Array.from(title).length);
      pane.querySelector('.ho-pages span').textContent = list.length ? (i + 1) + ' / ' + list.length : '暂无';
      const link = pane.querySelector('.ho-open');
      const card = current === 0 ? cards[i] : null;
      link.hidden = !card || !['preview', 'svg', 'image'].includes(card.kind);
      if (!link.hidden) link.href = '/view/' + encodeURIComponent(PJ.id) + '/' + encodeURIComponent(card.id);
      else link.removeAttribute('href');
      controls[0].disabled = i === 0;
      controls[1].disabled = i + 1 >= list.length;
      tabs.forEach((tab, index) => tab.setAttribute('aria-pressed', String(index === current)));
    }
    for (const tab of tabs) tab.addEventListener('click', () => { current = Number(tab.dataset.hoPart); paint(); });
    for (const btn of controls) btn.addEventListener('click', () => { pos[current] += Number(btn.dataset.delta); paint(); });
    paint();
  }

  // 客户端和服务端可分批更新。旧服务给出的正文也应带上交接约定。
  function withHandoffGuide(md) {
    const guide = "交接画板优先用思维导图。每张只讲一件事，标题和正文合计最多 60 个可见字，超限拆图。每图 3–5 个分支，避免编号长列。正文至少 18px，标题至少 24px，适应画板后核对可读性。证据、代码和完整步骤放详情。";
    const body = String(md ?? '');
    if (body.includes(guide)) return body;
    const firstBreak = body.indexOf('\n');
    const at = body.startsWith('# ') && firstBreak >= 0 ? firstBreak + 1 : 0;
    return body.slice(0, at) + '\n> ' + guide + '\n\n' + body.slice(at);
  }

  async function showBrief() {
    if (!PJ) { toast('先进入一个项目'); return; }
    try {
      modalMd = withHandoffGuide(await api(`/api/projects/${PJ.id}/brief`, { headers: { Accept: 'text/markdown' } }));
      try { await navigator.clipboard.writeText(modalMd); toast('已复制交接速览，发给新 Agent 即可直接接手'); } catch {}
      openHandoffMap(false);
    } catch (e) { toast('生成速览失败：' + e.message); }
  }
  async function showExport() {
    if (!PJ) { toast('先进入一个项目'); return; }
    try {
      modalMd = withHandoffGuide(await api(`/api/projects/${PJ.id}/export`, { headers: { Accept: 'text/markdown' } }));
      openHandoffMap(true);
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
      <h3>画布自由模式（常开，无需频繁切换）</h3>
      <ul>
        <li><b>滚轮</b>直接以鼠标为中心放大 / 缩小；<code>Shift</code>+滚轮平移；<b>左键拖空白</b>直接平移画布；<code>Shift</code>+左键拖空白框选。</li>
        <li><b>空白双击</b>直接贴便签；<b>拖卡片</b>移动，<b>拖右下角手柄</b>调大小；悬停点 <b>💬 批注</b> / <b>↗ 新窗口</b> / <b>✓ 保留</b> / <b>✕ 不行</b> / <b>删</b>。</li>
        <li><b>交互预览卡</b>直接点击操作。拖动标题移动卡片。本地原型内中键拖动画布，Ctrl + 滚轮精细缩放。</li>
        <li>快捷键：<span class="kbd">V</span> 选择 · <span class="kbd">H</span> 抓手 · <span class="kbd">C</span> 批注 · <span class="kbd">N</span> 便签 · <span class="kbd">A</span> 连线 · <span class="kbd">U</span> 上传 · <span class="kbd">1</span> 1:1 · <span class="kbd">0</span>/<span class="kbd">F</span> 适应全板。</li>
      </ul>
      <h3>人和 LLM 怎么共用同一份数据</h3>
      <p>每个动作（按钮点击 / 工具调用）都是一条 <code>action</code>：人 → <code>POST /api/projects/&lt;id&gt;/action</code>，Agent → <code>POST /api/projects/&lt;id&gt;/agent</code>，走同一个 <code>invoke()</code>，只是事件里记的 <code>actor</code> 不同。仅人可做的动作（关单 / 重开 / 文档锁定 / 流程开始暂停重置 / 删工作区）Agent 调会 403。</p>
      <h3>给 LLM 的三份清单（不用截图）</h3>
      <pre>node agent.mjs caps                      # 全部动作 + 参数（或 GET /api/capabilities）
node agent.mjs ui &lt;项目&gt;                  # 当前屏幕：活动工作区、相机、选中、每区摘要、可用控件（或 GET /api/projects/:id/ui）
node agent.mjs do &lt;项目&gt; item.add --kind=note --title=说明 --text=...   # 以 Agent 身份调动作</pre>
      <p>MCP：<code>mcp.mjs</code>（stdio）暴露 <code>studio_projects / studio_templates / studio_capabilities / studio_create_project / studio_state / studio_ui / studio_invoke / studio_feedback / studio_brief / studio_open / studio_export</code> 11 个工具。</p>
      <h3>数据存在哪</h3>
      <pre>studio-data/
  studio.json                      全局：名称、拥有者、项目 id 列表
  projects/&lt;pid&gt;/
    project.json                   项目元数据（名称 / 模板 / 简介 / 颜色）
    state.json                     项目内容与 UI 状态（唯一内容真相）
    events.jsonl                   只追加的事件流水
    assets/                        上传 / 写入的 HTML、SVG 与图片
    exports/                       导出的 SPEC-OUT-*.md
  trash/                           被删项目的整目录备份</pre>
      <p>写入是原子写（临时文件 + rename）。要备份，直接复制 <code>studio-data/</code>。</p>
      <h3>边界</h3>
      <ul>
        <li>没有内置大模型、没有生图；右上角「协作者在场栏」展示实际通过 MCP / CLI 接入本项目的 Agent（如 <code>AG</code>）。</li>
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
    const project=PJ.id;
    if (roomOf && roomOf.id !== activeRoom().id && !await act('room.open', { roomId: roomOf.id })) return;
    if(PJ?.id!==project || !markById(markId))return;
    if (mk.anchor && mk.anchor.itemId) {
      const j = await act('view.focus', { itemId: mk.anchor.itemId });
      if (!j) return;
    } else {
      centerOnWorld(mk.anchor.x + 105, mk.anchor.y + 45, Math.max(cam.z, 0.9));
    }
    openPopover(markId, null);
  }
  async function handleHoverAction(h, id) {
    if (h === 'detail') openCardDetail(id);
    else if (h === 'mark') openComposer({ type: 'pin', itemId: id });
    else if (h === 'view') { if (PJ) window.open(`/view/${PJ.id}/${id}`, '_blank', 'noopener'); }
    else if (h === 'keep') await act('item.review', { id, verdict: 'kept' });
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
  function startPan(e, clearOnTap = false) {
    if(e.pointerId!=null)els.stage.setPointerCapture(e.pointerId);
    pan = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false, clearOnTap };
    els.stage.classList.add('grabbing');
  }
  function onDown(e) {
    const r = activeRoom(); if (!r || r.kind !== 'canvas') return;
    if(e.button===1||(spaceDown&&e.button===0)){
      startPan(e);e.preventDefault();return;
    }
    if (e.target.closest('.hover-acts, [data-pv-toggle], .tree-node-tg, .tn, .tc-tools, .tc-nodebar, .tc-detail, .mbn, .mb-tools, .mb-editor, [data-act="full"], [data-mb-act="full"]')) return;
    if (e.target.closest('#toolbar, #zoombar, #minimap-wrap, #nav-banner')) return;
    if (e.button === 1 || tool === 'hand' || spaceDown) { if (e.button === 0 || e.button === 1) { startPan(e, false); e.preventDefault(); } return; }
    if (e.button !== 0) return;
    const w = screenToWorld(e.clientX, e.clientY);
    const rsHandle = e.target.closest('.resize-handle[data-resize]');
    if (rsHandle && tool === 'select') {
      const id = rsHandle.dataset.resize;
      const it = itemById(id);
      if (it) {
        drag = { type: 'resize', id, clientX: e.clientX, clientY: e.clientY, origW: it.w || 320, origH: itemH(it), moved: false };
        e.preventDefault();
        return;
      }
    }
    // 点线或点线标签：选中并支持直接在线上写字！
    const edgeLblEl = e.target.closest('[data-edge-lbl]');
    if (edgeLblEl && tool === 'select') {
      selEdge = edgeLblEl.dataset.edgeLbl;
      renderEdges(r);
      openEdgeLabelEditor(edgeLblEl.dataset.edgeLbl, e.clientX, e.clientY);
      e.preventDefault(); e.stopPropagation();
      return;
    }
    const edgeEl = e.target.closest('[data-edge]');
    if (edgeEl && tool === 'select') {
      const eid = edgeEl.dataset.edge;
      const alreadySel = selEdge === eid;
      selEdge = eid;
      renderEdges(r);
      if (alreadySel) openEdgeLabelEditor(eid, e.clientX, e.clientY);
      else toast('再点一次连线可在线上写字');
      return;
    }
    const markEl = e.target.closest('.card.mark');
    if (markEl && tool === 'select') { openPopover(markEl.dataset.mark, [e.clientX, e.clientY]); return; }
    const itemEl = e.target.closest('.card[data-id]');
    if (trashMode) {
      if (itemEl) { trashPick(itemEl.dataset.id); e.preventDefault(); return; }
      marq = { sx: e.clientX, sy: e.clientY, additive: true, w: 0, h: 0 };
      return;
    }
    if (tool === 'pin') {
      e.preventDefault();
      const startX=e.clientX,startY=e.clientY;
      const rect=itemEl?.getBoundingClientRect();
      const id=itemEl?.dataset.id;
      const box=document.createElement('div');box.className='review-rect';document.body.append(box);
      const move=ev=>Object.assign(box.style,{left:Math.min(startX,ev.clientX)+'px',top:Math.min(startY,ev.clientY)+'px',width:Math.abs(startX-ev.clientX)+'px',height:Math.abs(startY-ev.clientY)+'px'});
      const stop=()=>{box.remove();window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',stop)};
      const finish=ev=>{
        stop();
        if(activeRoom()?.id!==r.id||tool!=='pin')return;
        if(!id){openComposer({type:'note',world:{x:w[0],y:w[1]}});return}
        const x=px=>clamp((px-rect.left)/rect.width,0,1),y=py=>clamp((py-rect.top)/rect.height,0,1);
        const region={x:x(Math.min(startX,ev.clientX)),y:y(Math.min(startY,ev.clientY)),w:Math.abs(x(startX)-x(ev.clientX)),h:Math.abs(y(startY)-y(ev.clientY))};
        const c={type:'pin',itemId:id,region,asset:itemById(id)?.asset,point:[startX,startY]};
        openComposer(c);
        els.composer.querySelector('.for').textContent='按坐标定位';
        if(region.w===0&&region.h===0)locatePin(c,itemEl);
      };
      window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',stop);
      return;
    }
    if (tool === 'note') {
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
    if (tool !== 'select') return;
    if (itemEl) {
      const id = itemEl.dataset.id;
      if (interactiveItemId && interactiveItemId !== id) setInteractive(null);
      selEdge = null; renderEdges(r);
      if (e.shiftKey) {
        if (sel.has(id)) sel.delete(id); else sel.add(id);
        paintSelection(); scheduleUiSet({ selection: [...sel] }); return;
      }
      const wasSelected = sel.has(id);
      if (!wasSelected) { sel = new Set([id]); paintSelection(); scheduleUiSet({ selection: [...sel] }); }
      const pvShield = e.target.closest('.pv-shield[data-pv-enter]');
      drag = {
        type: 'items', clientX: e.clientX, clientY: e.clientY, ids: [...sel], orig: {}, moved: false,
        collapseTo: (wasSelected && sel.size > 1) ? id : null,
        pvEnterId: pvShield ? pvShield.dataset.pvEnter : null,
        trashBox: trashRect(),
      };
      for (const sid of drag.ids) { const it = itemById(sid); if (it) drag.orig[sid] = { x: it.x, y: it.y }; }
      return;
    }
    // 空白：Shift+拖框选；自由模式默认左键直接拖平移画布
    if (e.shiftKey) {
      marq = { sx: e.clientX, sy: e.clientY, additive: true, w: 0, h: 0 };
      return;
    }
    startPan(e, true);
  }
  function onMove(e) {
    if (pan) {
      if (Math.abs(e.clientX - pan.sx) > 3 || Math.abs(e.clientY - pan.sy) > 3) pan.moved = true;
      cam.x = pan.cx + (e.clientX - pan.sx); cam.y = pan.cy + (e.clientY - pan.sy); applyCam(); return;
    }
    if (drag && drag.type === 'resize') {
      const dx = (e.clientX - drag.clientX) / cam.z, dy = (e.clientY - drag.clientY) / cam.z;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
      const itRes = itemById(drag.id);
      const nw = clamp(Math.round(drag.origW + dx), 160, itRes?.kind === 'tree' ? 2400 : 1600);
      const nh = clamp(Math.round(drag.origH + dy), 120, itRes?.kind === 'tree' ? 1800 : 1200);
      drag.lastW = nw; drag.lastH = nh;
      const el = els.items.querySelector(`.card[data-id="${drag.id}"]`);
      if (el) {
        el.style.width = nw + 'px'; el.style.height = nh + 'px';
        if (itRes?.kind === 'tree') {
          if ((itRes.renderMode === 'outline' || typeof itRes.markdown === 'string') && window.StudioMindmapBoard) window.StudioMindmapBoard.refit(el);
          else if (window.StudioTreeCard) window.StudioTreeCard.refit(el);
        }
      }
      return;
    }
    if (drag && drag.type === 'items') {
      const dx = (e.clientX - drag.clientX) / cam.z, dy = (e.clientY - drag.clientY) / cam.z;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
      if (!drag.moved) return;
      setTrashHot(inBox(drag.trashBox, e.clientX, e.clientY));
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
    if (pan) {
      const p = pan; pan = null; els.stage.classList.remove('grabbing');
      if (!p.moved && p.clearOnTap) {
        if (interactiveItemId) setInteractive(null);
        if (sel.size) { sel.clear(); paintSelection(); scheduleUiSet({ selection: [] }); }
        if (selEdge) { selEdge = null; const r = activeRoom(); if (r && r.kind === 'canvas') renderEdges(r); }
      } else {
        scheduleUiSet({ cam });
      }
      return;
    }
    if (drag && drag.type === 'resize') {
      const d = drag; drag = null;
      if (d.moved && (d.lastW !== d.origW || d.lastH !== d.origH)) {
        await act('item.update', { id: d.id, w: d.lastW, h: d.lastH });
      }
      return;
    }
    if (drag && drag.type === 'items') {
      const d = drag; drag = null;
      const dropTrash = inBox(d.trashBox, e.clientX, e.clientY);
      setTrashHot(false);
      if (!d.moved) {
        if (d.pvEnterId) { setInteractive(d.pvEnterId); return; }
        if (d.collapseTo) { sel = new Set([d.collapseTo]); paintSelection(); scheduleUiSet({ selection: [...sel] }); }
        return;
      }
      if (dropTrash) {
        const done = await deleteItems(d.ids);
        sel = new Set();
        paintSelection();
        scheduleUiSet({ selection: [] });
        toast(`已删除 ${done} 项 · 回收站可恢复`);
        return;
      }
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
      if (trashMode) renderTrashBar();
    }
  }

  // ---------------------------------------------------------------- 事件绑定
  function setToolLocal(t) {
    if(t==='pin'&&interactiveItemId)setInteractive(null);
    if (t === 'image') { els.fileInput.value = ''; els.fileInput.click(); return; }
    if (trashMode) toggleTrashMode(false);
    if (t === tool) return;
    act('tool.set', { tool: t });
  }
  function bind() {
    // 侧栏
    const closeSb = () => { panelOpen = false; document.body.classList.add('panel-closed'); try { localStorage.setItem('studio.panel.v2', '0'); } catch {} sendVp(); };
    const openSb = () => { panelOpen = true; document.body.classList.remove('panel-closed'); try { localStorage.setItem('studio.panel.v2', '1'); } catch {} sendVp(); };
    els.btnCollapse.addEventListener('click', closeSb);
    if (els.sbBackdrop) els.sbBackdrop.addEventListener('click', closeSb);
    els.btnOpenPanel.addEventListener('click', openSb);
    els.btnNewProject.addEventListener('click', openNewProject);
    if (els.btnNewSpaceRoom) els.btnNewSpaceRoom.addEventListener('click', () => openNewRoom(spaceFilter === 'learn' ? 'learn' : 'work'));
    els.btnNewWorkRoom.addEventListener('click', () => openNewRoom('work'));
    els.btnNewLearnRoom.addEventListener('click', () => openNewRoom('learn'));
    if (els.btnOutputs) els.btnOutputs.addEventListener('click', () => { outQuery = ''; openOutputsPanel({ author: 'all', review: 'all' }); });
    if (els.outClose) els.outClose.addEventListener('click', closeOutputsPanel);
    if (els.btnMindmap) els.btnMindmap.addEventListener('click', openMindmap);
  if (els.mmClose) els.mmClose.addEventListener('click', closeMindmap);
  if (els.mindmapPanel) els.mindmapPanel.addEventListener('pointerdown', (e) => { if (e.target === els.mindmapPanel) closeMindmap(); });
  if (els.mmExpand) els.mmExpand.addEventListener('click', () => { mmCollapsed.clear(); renderMindmap(true); });
  if (els.mmCollapse) els.mmCollapse.addEventListener('click', () => {
    const r = activeRoom();
    if (r && r.kind === 'canvas') {
      const hasKid = new Set((r.edges || []).map((e) => e.from));
      const indeg = new Set((r.edges || []).map((e) => e.to));
      for (const it of r.items || []) if (!it.deleted && hasKid.has(it.id) && indeg.has(it.id)) mmCollapsed.add(it.id);
    }
    renderMindmap(true);
  });
  if (els.mmZin) els.mmZin.addEventListener('click', () => zoomMindmapAt(1.16));
  if (els.mmZout) els.mmZout.addEventListener('click', () => zoomMindmapAt(0.86));
  if (els.mmZfit) els.mmZfit.addEventListener('click', fitMindmap);
  if (els.mmStage) {
    els.mmStage.addEventListener('wheel', (e) => {
      if (!mmOpen) return;
      e.preventDefault();
      zoomMindmapAt(e.deltaY < 0 ? 1.1 : 0.91, e.clientX, e.clientY);
    }, { passive: false });
    els.mmStage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.mm-node, button')) return;
      mmDrag = { sx: e.clientX, sy: e.clientY, ox: mmPan.x, oy: mmPan.y };
      els.mmStage.classList.add('panning');
      try { els.mmStage.setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
    });
    els.mmStage.addEventListener('pointermove', (e) => {
      if (!mmDrag) return;
      mmPan.x = mmDrag.ox + (e.clientX - mmDrag.sx);
      mmPan.y = mmDrag.oy + (e.clientY - mmDrag.sy);
      applyMmZoom();
    });
    const endMmDrag = () => { mmDrag = null; els.mmStage.classList.remove('panning'); };
    els.mmStage.addEventListener('pointerup', endMmDrag);
    els.mmStage.addEventListener('pointercancel', endMmDrag);
  }
  if (els.mmNodes) els.mmNodes.addEventListener('click', (e) => {
    const tg = e.target.closest('[data-mm-toggle]');
    if (tg) {
      e.stopPropagation();
      const id = tg.dataset.mmToggle;
      if (mmCollapsed.has(id)) mmCollapsed.delete(id); else mmCollapsed.add(id);
      renderMindmap(true);
      return;
    }
    const jm = e.target.closest('[data-mm-jump]');
    if (jm && jm.dataset.mmJump !== '__root__') {
      const id = jm.dataset.mmJump;
      closeMindmap();
      act('view.focus', { itemId: id }).then(() => openCardDetail(id));
    }
  });
  if (els.btnAtlas) els.btnAtlas.addEventListener('click', openAtlasPanel);
    if (els.atlasClose) els.atlasClose.addEventListener('click', closeAtlasPanel);
    if (els.atlasPanel) els.atlasPanel.addEventListener('pointerdown', (e) => { if (e.target === els.atlasPanel) closeAtlasPanel(); });
    window.addEventListener('resize', () => { if (atlasOpen) layoutAtlas(); });
    if (els.outputsPanel) els.outputsPanel.addEventListener('pointerdown', (e) => { if (e.target === els.outputsPanel) closeOutputsPanel(); });
    if (els.outKind) els.outKind.addEventListener('change', () => { outKind = els.outKind.value || 'all'; renderOutputsPanel(); });
    if (els.outReview) els.outReview.addEventListener('change', () => { outReview = els.outReview.value || 'all'; renderOutputsPanel(); });
    if (els.btnBrief) els.btnBrief.addEventListener('click', showBrief);
    els.btnExport.addEventListener('click', showExport);
    els.btnHelp.addEventListener('click', showHelp);
    if (els.arCollapse) els.arCollapse.addEventListener('click', () => toggleRail(false));
    if (els.arOpenHelper) els.arOpenHelper.addEventListener('click', () => { toggleRail(false); cpOpen.click(); });
    if (els.btnTheme) els.btnTheme.addEventListener('click', () => applyTheme(document.documentElement.classList.contains('theme-dark') ? 'light' : 'dark'));
    if (els.btnOwnerAv) els.btnOwnerAv.addEventListener('click', () => openAvatarPicker(null));
    if (els.sbOwnerImg) els.sbOwnerImg.src = ownerAvatarUrl();
    initTheme();
    if (els.arOpen) els.arOpen.addEventListener('click', () => toggleRail(true));
    els.modalX.addEventListener('click', closeModal);
    els.modal.addEventListener('pointerdown', (e) => { if (e.target === els.modal) closeModal(); });
    els.lightbox.addEventListener('click', (e) => { if (e.target === els.lightbox) closeLightbox(); });
    if (els.lbClose) els.lbClose.addEventListener('click', (e) => { e.stopPropagation(); closeLightbox(); });
    if (els.lbPrev) els.lbPrev.addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(-1); });
    if (els.lbNext) els.lbNext.addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(1); });
    els.btnAddNote.addEventListener('click', () => {
      const r = activeRoom(); if (!r || r.kind !== 'canvas') return;
      const st = stageRect(); const w = screenToWorld(st.left + st.width / 2, st.top + st.height / 2);
      openComposer({ type: 'note', world: { x: w[0], y: w[1] } });
    });
    // 工具条
    $$('#toolbar .tb[data-tool]').forEach((b) => b.addEventListener('click', () => setToolLocal(b.dataset.tool)));
    if (els.btnTrash) els.btnTrash.addEventListener('click', () => toggleTrashMode());
    // 缩放
    const zoomOne = () => {
      const sr = stageRect(), cx = sr.left + sr.width / 2, cy = sr.top + sr.height / 2;
      zoomAt(cx, cy, 1 / (cam.z || 1));
    };
    $('#zoom-in').addEventListener('click', () => zoomAt(stageRect().left + stageRect().width / 2, stageRect().top + stageRect().height / 2, 1.2));
    $('#zoom-out').addEventListener('click', () => zoomAt(stageRect().left + stageRect().width / 2, stageRect().top + stageRect().height / 2, 1 / 1.2));
    if (els.zoomOne) els.zoomOne.addEventListener('click', zoomOne);
    $('#zoom-fit').addEventListener('click', () => act('view.fit', {}));
    // 小地图
    let mmDrag = false;
    els.minimap.addEventListener('pointerdown', (e) => { mmDrag = true; minimapNav(e); e.preventDefault(); });
    window.addEventListener('pointermove', (e) => { if (mmDrag) minimapNav(e); });
    window.addEventListener('pointerup', () => { if (mmDrag) { mmDrag = false; scheduleUiSet({ cam }); } });
    // 画布指针
    window.addEventListener('message',e=>{
      const d=e.data;
      if(d?.studioGesture!==1||e.origin!=='null'||activeRoom()?.kind!=='canvas'||tool!=='select'||pan||drag)return;
      const frame=[...els.items.querySelectorAll('.pv-body iframe')].find(f=>f.contentWindow===e.source);
      if(!frame||![d.x,d.y,d.delta].every(Number.isFinite))return;
      const id=frame.closest('.card').dataset.id,it=itemById(id);
      if(!currentPreview(frame,it))return;
      const rect=frame.getBoundingClientRect();
      if(d.kind==='pan'){
        cam.x+=clamp(d.x,-4000,4000)*cam.z;cam.y+=clamp(d.y,-4000,4000)*cam.z;
        applyCam();scheduleUiSet({cam});
      }else if(d.kind==='zoom'){
        zoomAt(rect.left+d.x*cam.z,rect.top+d.y*cam.z,Math.exp(-clamp(d.delta,-900,900)*(d.ctrl?0.00065:0.0016)));
      }else if(d.kind==='select'&&(!sel.has(id)||sel.size!==1)){
        sel=new Set([id]);paintSelection();scheduleUiSet({selection:[id]});
      }
    });
    window.addEventListener('blur',()=>{spaceDown=false;els.stage.classList.remove('pan-key')});
    window.addEventListener('pointercancel',()=>{pan=drag=marq=null;els.stage.classList.remove('grabbing');els.marquee.classList.add('hidden')});
    els.stage.addEventListener('pointerdown', onDown);
    els.stage.addEventListener('contextmenu', (e) => {
      const r = activeRoom(); if (!r || r.kind !== 'canvas') return;
      e.preventDefault();
      const itemEl = e.target.closest('.card[data-id]');
      openCtxMenu(itemEl ? itemEl.dataset.id : null, e.clientX, e.clientY);
    });
    if (els.ctxMenu) {
      els.ctxMenu.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ctx]'); if (!b) return;
        e.stopPropagation();
        runCtx(b.dataset.ctx, b.dataset.id);
      });
    }
    document.addEventListener('pointerdown', (e) => {
      if (els.ctxMenu && !e.target.closest('#ctx-menu')) closeCtxMenu();
    }, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    els.stage.addEventListener('dblclick', (e) => {
      if (e.target.closest('#toolbar, #zoombar, #minimap-wrap, #nav-banner')) return;
      const img = e.target.closest('.card.image[data-id]');
      if (img) { openLightbox(img.dataset.id); return; }
      const svgC = e.target.closest('.card.svg[data-id], .card.preview[data-id] .pv-head');
      if (svgC) {
        const card = svgC.closest('.card[data-id]');
        if (card && PJ) window.open(`/view/${PJ.id}/${card.dataset.id}`, '_blank', 'noopener');
        return;
      }
      if (!e.target.closest('.card') && activeRoom()?.kind === 'canvas') {
        const w = screenToWorld(e.clientX, e.clientY);
        openComposer({ type: 'note', world: { x: w[0], y: w[1] } });
      }
    });
    let wheelFrame=0, remain=0, pivot;
    function easeWheel(){
      wheelFrame=0;
      if(activeRoom()?.id!==pivot.room||PJ?.id!==pivot.project){remain=0;return}
      const step=Math.abs(remain)<0.004?remain:remain*0.42;
      remain-=step;
      zoomAt(pivot.x,pivot.y,Math.exp(step));
      if(remain)wheelFrame=requestAnimationFrame(easeWheel);
    }
    els.stage.addEventListener('wheel', (e) => {
      if (!activeRoom() || activeRoom().kind !== 'canvas') return;
      if(e.ctrlKey||e.metaKey){e.preventDefault();zoomAt(e.clientX,e.clientY,Math.exp(-e.deltaY*0.00065));return}
      e.preventDefault();
      if (e.shiftKey) {
        cam.x -= (e.deltaX || e.deltaY);
        cam.y -= (e.deltaX ? e.deltaY : 0);
        applyCam(); scheduleUiSet({ cam });
      } else {
        if(matchMedia('(prefers-reduced-motion: reduce)').matches)zoomAt(e.clientX,e.clientY,Math.exp(-e.deltaY*0.0016));
        else{
          pivot={x:e.clientX,y:e.clientY,room:activeRoom().id,project:PJ.id};
          remain=clamp(remain-e.deltaY*0.0016,-1,1);
          if(!wheelFrame)wheelFrame=requestAnimationFrame(easeWheel);
        }
      }
    }, { passive: false });
    els.fileInput.addEventListener('change', onFilePicked);
    // 键盘
    window.addEventListener('keydown', (e) => {
      const t = e.target; const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      // F1（2027-01-01）：统一弹窗判断——元素缺失视为关闭，不再用「取反 hidden」误判已移除面板
      const repOpen = !panelHidden('report-panel');
      const libOpen = !panelHidden('library-panel');
      const cmdkOpen = !panelHidden('cmdk-panel');
      if (cmdkOpen) return;
      if(e.isComposing||e.keyCode===229)return;
      if(e.key==='Enter'&&!e.shiftKey&&(t.id==='cmp-ta'||(!typing&&!repOpen&&!libOpen&&(e.ctrlKey||e.metaKey)&&PJ))){
        e.preventDefault();
        const review=e.ctrlKey||e.metaKey;
        if(t.id==='cmp-ta'){
          const project=PJ.id;
          submitComposer().then(()=>{if(review&&project===PJ?.id&&!comp)showReviews()});
        }else if(review)showReviews();
        return;
      }
      if (typing) {
        if (e.key === 'Escape') {
          if (!els.lightbox.classList.contains('hidden')) closeLightbox();
          else if (repOpen) window.StudioReports?.close();
          else if (libOpen) window.StudioLibrary?.close();
          else if (mmOpen) closeMindmap();
          else if (atlasOpen) closeAtlasPanel();
          else if (outputsOpen) closeOutputsPanel();
          else if (comp) hideComposer();
          else if (modalOpen) closeModal();
          else t.blur();
          return;
        }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          if (t.id === 'cmp-ta') { e.preventDefault(); submitComposer(); }
          else if (t.id === 'doc-input') { e.preventDefault(); const doc = activeRoom().docs.find((d) => d.id === activeRoom().activeDocId); if (doc) docAppend(doc.id); }
        }
        return;
      }
      if (!els.lightbox.classList.contains('hidden')) {
        if (e.key === 'Escape') { e.preventDefault(); closeLightbox(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
        return;
      }
      if (repOpen) { if (e.key === 'Escape') window.StudioReports?.close(); return; }
      if (libOpen) { if (e.key === 'Escape') window.StudioLibrary?.close(); return; }
      if (mmOpen) { if (e.key === 'Escape') closeMindmap(); return; }
      if (atlasOpen) { if (e.key === 'Escape') closeAtlasPanel(); return; }
      if (outputsOpen) { if (e.key === 'Escape') closeOutputsPanel(); return; }
      if (modalOpen) { if (e.key === 'Escape') closeModal(); return; }
      const r = activeRoom(); const onCanvas = r && r.kind === 'canvas';
      if (onCanvas) {
        const k = e.key.toLowerCase();
        const map = { v: 'select', h: 'hand', c: 'pin', n: 'note', a: 'arrow', u: 'image' };
        if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&map[k]) { e.preventDefault(); setToolLocal(map[k]); return; }
        if(e.ctrlKey||e.metaKey||e.altKey)return;
        if(k==='f'||e.key==='Home'||e.key==='0'){
          e.preventDefault();
          const chosen=r.items.filter(i=>sel.has(i.id)&&!i.deleted);
          if(k==='f'&&chosen.length)fitBoxLocal(contentBoxLocal({items:chosen,marks:[]}),1.5);
          else fitViewLocal();
          return;
        }
        if (e.key === '1') { e.preventDefault(); zoomOne(); return; }
        if (e.key === '+' || e.key === '=') { zoomAt(stageRect().left + stageRect().width / 2, stageRect().top + stageRect().height / 2, 1.15); return; }
        if (e.key === '-') { zoomAt(stageRect().left + stageRect().width / 2, stageRect().top + stageRect().height / 2, 1 / 1.15); return; }
        if (e.key === ' ') { spaceDown = true; els.stage.classList.add('pan-key'); e.preventDefault(); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          if (selEdge) { const id = selEdge; selEdge = null; act('edge.delete', { id }); return; }
          if (trashMode) { confirmBulkDelete(); return; }
          if (sel.size) { const ids = [...sel]; (async () => { for (const id of ids) await act('item.delete', { id }); })(); }
          return;
        }
      }
      if (e.key === 'Escape') {
        // L3:窄屏抽屉（侧栏浮层）优先 Esc 关闭，焦点回触发按钮
        const backdropShown = els.sbBackdrop && getComputedStyle(els.sbBackdrop).display !== 'none';
        if (backdropShown || (window.innerWidth <= 720 && panelOpen)) {
          panelOpen = false; document.body.classList.add('panel-closed');
          try { localStorage.setItem('studio.panel.v2', '0'); } catch {}
          sendVp();
          document.getElementById('btn-open-panel')?.focus?.();
          return;
        }
        if (trashMode) { toggleTrashMode(false); return; }
        if (interactiveItemId) setInteractive(null);
        else if (comp) hideComposer();
        else if (popId) closePopover();
        else if (connectFrom) { connectFrom = null; paintConnectSrc(); }
        else if (onCanvas && tool !== 'select') setToolLocal('select');
        else if (sel.size) { sel.clear(); paintSelection(); scheduleUiSet({ selection: [] }); }
      }
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') { spaceDown = false; els.stage.classList.remove('pan-key'); if (!pan) els.stage.classList.remove('grabbing'); } });
    const compact=matchMedia('(max-width:720px)');
    compact.addEventListener('change',()=>{
      panelOpen=!compact.matches && localStorage.getItem('studio.panel.v2')==='1';
      document.body.classList.toggle('panel-closed',!panelOpen);
      const root=document.documentElement;
      if(compact.matches){
        root.dataset.restoreAssistant=String(root.classList.contains('assistant-open'));
        root.classList.remove('assistant-open');
      }else if(root.dataset.restoreAssistant==='true')root.classList.add('assistant-open');
    });
    new ResizeObserver(()=>{
      if(!PJ||!els.stage.clientWidth||activeRoom()?.kind!=='canvas')return;
      sendVp();
      if(pan||drag||mmDrag||cameraMode==='manual')return;
      if(cameraMode==='focus'){
        const items=[...sel].map(itemById).filter(i=>i&&!i.deleted);
        if(items.length)fitBoxLocal(contentBoxLocal({items,marks:[]}),1.05);
      }else fitViewLocal();
    }).observe(els.stage);
    // 输入跟踪
    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'doc-input') deskDraft = e.target.value;
      if (e.target && e.target.id === 'out-search') { outQuery = e.target.value || ''; renderOutputsPanel(); }
    });
    // 点击委托
    document.addEventListener('click', (e) => {
      const t = e.target;
      const treeTg = t.closest('.tree-node-tg[data-tree-tg]');
      if (treeTg) {
        const id = treeTg.dataset.treeTg;
        const it = itemById(id);
        if (it) {
          act('item.update', { id, collapsed: !it.collapsed }).then(() => act('canvas.arrange', { mode: 'tree', autoFit: false }));
        }
        return;
      }
      const pvTog = t.closest('[data-pv-toggle]'); if (pvTog) { const id = pvTog.dataset.pvToggle; act('view.focus',{itemId:id}); return; }
      const nbClose = t.closest('[data-nav-close]'); if (nbClose) { els.navBanner?.classList.add('hidden'); return; }
      const cpBtn = t.closest('[data-copy-code]'); if (cpBtn) {
        const pre = cpBtn.closest('.md-code-wrap')?.querySelector('pre code');
        if (pre) { navigator.clipboard?.writeText(pre.textContent || '').then(() => toast('已复制代码')).catch(() => toast('复制失败')); }
        return;
      }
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
      const age = t.closest('[data-agent-empty]'); if (age) { agentPopId = '__empty__'; renderAgentPop(); return; }
      const arO = t.closest('[data-ar-open]'); if (arO) { closeAgentPop(); railView = arO.dataset.arOpen; if (railClosed) toggleRail(true); else renderRail(); return; }
      const pkAv = t.closest('[data-pick-agent-av]'); if (pkAv) { openAvatarPicker(pkAv.dataset.pickAgentAv); return; }
      const arAt = t.closest('[data-ar-atlas]'); if (arAt) { atlasSel = 'agent:' + arAt.dataset.arAtlas; openAtlasPanel(); toast('已打开架构图谱并定位该工位共享点', 2000); return; }
      const arB = t.closest('[data-ar-back]'); if (arB) { railView = null; renderRail(); return; }
      const arH = t.closest('[data-ar-handoff]'); if (arH) { openHandoffModal(arH.dataset.arHandoff); return; }
      const arL = t.closest('[data-ar-leave]'); if (arL) { askLeaveAgent(arL.dataset.arLeave); return; }
      const rcat = t.closest('[data-rail-cat]'); if (rcat) { railCat = rcat.dataset.railCat || 'all'; renderRail(); return; }
      const nackAll = t.closest('[data-notice-ack-all]'); if (nackAll) { act('notice.ack', { all: true }); return; }
      const nack = t.closest('[data-notice-ack]'); if (nack) { act('notice.ack', { id: nack.dataset.noticeAck }); return; }
      const hfack = t.closest('[data-handoff-ack]'); if (hfack) { act('agent.handoffAck', { id: hfack.dataset.handoffAck, accept: hfack.dataset.accept === '1' }); return; }
      const arC = t.closest('[data-ar-confirm]'); if (arC) { act('agent.confirm', { askId: arC.dataset.arConfirm }); return; }
      const arR = t.closest('[data-ar-reply]'); if (arR) { openReplyModal(arR.dataset.arReply); return; }
      const arN = t.closest('[data-ar-asknew]'); if (arN) { openAskModal(''); return; }
      const arT = t.closest('[data-ar-askto]'); if (arT) { openAskModal(arT.dataset.arAskto); return; }
      const arShot = t.closest('[data-shot]'); if (arShot) { showShot(arShot.dataset.shot); return; }
      const arClean = t.closest('[data-ar-clean]'); if (arClean) { act('agent.cleanup', { keep: 0 }); return; }
      const arTd = t.closest('[data-ar-taskdone]'); if (arTd) { act('agent.taskDone', { taskId: arTd.dataset.arTaskdone, text: '已完成' }); return; }
      const arTog = t.closest('[data-ar-toggle]'); if (arTog) { act(arTog.dataset.arDis === '1' ? 'agent.enable' : 'agent.disable', { id: arTog.dataset.arToggle }); return; }
      const oown = t.closest('[data-open-owner]'); if (oown) { if (railClosed) toggleRail(true); railView = null; renderRail(); const first = document.querySelector('#agent-rail .ar-ask.owner'); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      const oo = t.closest('[data-open-outputs]'); if (oo) { outQuery = ''; openOutputsPanel({ author: oo.dataset.outAuthor || 'all', review: oo.dataset.outReviewSet || 'all' }); return; }
      const atA = t.closest('[data-atlas-agent]'); if (atA) { if (atA.dataset.atlasAgent) selectAtlas('agent:' + atA.dataset.atlasAgent); return; }
      const atS = t.closest('[data-atlas-sel]'); if (atS) { selectAtlas(atS.dataset.atlasSel); return; }
      const atG = t.closest('[data-atlas-goto]'); if (atG) { selectAtlas(atG.dataset.atlasGoto); return; }
      const atC = t.closest('[data-atlas-copy]'); if (atC) { navigator.clipboard?.writeText(atC.dataset.atlasCopy || '').then(() => toast('已复制路径与行段')).catch(() => toast('复制失败')); return; }
      const atX = t.closest('[data-atlas-side-close]'); if (atX) { atlasSel = null; if (atlasOpen) renderAtlasSide(); return; }
      const atShot = t.closest('[data-atlas-shot]'); if (atShot) { showShot(atShot.dataset.atlasShot); return; }
      const oaf = t.closest('[data-out-filter]'); if (oaf) { outAuthor = oaf.dataset.outFilter || 'all'; renderOutputsPanel(); return; }
      const ofo = t.closest('[data-out-focus]'); if (ofo) { focusOutput(ofo.dataset.outFocus); return; }
      const orest = t.closest('[data-out-reset]'); if (orest) { outAuthor = 'all'; outKind = 'all'; outReview = 'all'; outQuery = ''; if (els.outSearch) els.outSearch.value = ''; if (els.outKind) els.outKind.value = 'all'; if (els.outReview) els.outReview.value = 'all'; renderOutputsPanel(); return; }
      const sptab = t.closest('.lp-tab[data-space]'); if (sptab) { spaceFilter = sptab.dataset.space || 'all'; try { localStorage.setItem('studio.space', spaceFilter); } catch { /* 忽略 */ } renderSidebar(); return; }
      const cpid = t.closest('[data-copy-pid]'); if (cpid) { navigator.clipboard?.writeText(cpid.dataset.copyPid).then(() => toast('已复制项目 ID')).catch(() => toast('复制失败')); return; }
      const grm = t.closest('[data-goto-room]'); if (grm) { closeAgentPop(); act('room.open', { roomId: grm.dataset.gotoRoom }); return; }
      const agc = t.closest('[data-agent-close]'); if (agc) { closeAgentPop(); return; }
      const fi = t.closest('[data-focus-item]'); if (fi) { closeAgentPop(); act('view.focus', { itemId: fi.dataset.focusItem }); return; }
      const zl = t.closest('.zone-label'); if (zl) { act('view.focusZone', { zoneId: zl.dataset.zone }); return; }
      const da = t.closest('[data-act]'); if (da) { runActEl(da).then(() => { if (window.innerWidth <= 720 && da.dataset.act === 'room.open' && panelOpen) closeSb(); }); return; }
    });
  }

  // ---------------------------------------------------------------- 轮询 / 启动
  let pollBusy = false, pollDirty = false, pollRebase = false; // A3：在途合并补读 + 重连重建基线
  async function poll(force = false) {
    if (!PJ || !S || (!force && (drag || marq || pan))) return;
    if (pollBusy) { pollDirty = true; return; }
    pollBusy = true;
    const ticket=switchSeq;
    try {
      const [j, lv] = await Promise.all([api(`/api/projects/${PJ.id}/state`), api('/api/live')]);
      if(ticket!==switchSeq||!PJ||j.project.id!==PJ.id||pendingViews.has(PJ.id)||viewWrites.has(PJ.id))return;
      if (lv && lv.uiHash) {
        if (!bootedUiHash) bootedUiHash = lv.uiHash;
        else if (lv.uiHash !== bootedUiHash && !reloadingUi) {
          reloadingUi = true;
          toast('前端资源已更新，正在自动刷新…', 1500);
          setTimeout(() => location.reload(), 250);
          return;
        }
      }
      if (lv && lv.liveNav) {
        if (lastNavSeq === -1) lastNavSeq = lv.liveNav.seq || 0;
        else if ((lv.liveNav.seq || 0) > lastNavSeq) {
          lastNavSeq = lv.liveNav.seq;
          if (lv.liveNav.projectId && lv.liveNav.projectId !== PJ.id) { handleLiveNav(lv.liveNav); return; }
          if (lv.liveNav.openViewUrl) showNavBanner(lv.liveNav.message || 'Agent 为你打开了独立预览视图', lv.liveNav.openViewUrl);
          else if (lv.liveNav.message) toast(lv.liveNav.message, 3000);
        }
      }
      // A3：统一按版本接收；force 用于 SSE 重连/服务重启后的基线重建
      const changed=j.state.meta.rev!==S.meta.rev || j.state.ui.seq!==S.ui.seq ||
        j.project.updatedAt!==PJ.updatedAt || j.state.notices?.at(-1)?.id!==S.notices?.at(-1)?.id;
      if ((changed || pollRebase) && acceptState(j, { force: pollRebase })) render();
      pollRebase = false;
    } catch { /* 服务重启空窗 */ }
    finally {
      pollBusy = false;
      if (pollDirty) { pollDirty = false; setTimeout(() => { if (!document.hidden) poll(false); }, 40); } // 读取中来的通知合并为一次补读
    }
  }
  function connectSse(pid) {
    if (!window.EventSource || !pid) return;
    if (ssePid === pid && sseSource && sseSource.readyState !== 2) return;
    try { sseSource?.close(); } catch { /* ignore */ }
    ssePid = pid;
    const es = new EventSource(`/api/projects/${encodeURIComponent(pid)}/stream`);
    sseSource = es;
    es.addEventListener('hello', (ev) => {
      try {
        const d = JSON.parse(ev.data || '{}');
        if (d.uiHash && bootedUiHash && d.uiHash !== bootedUiHash && !reloadingUi) {
          reloadingUi = true;
          toast('前端资源已更新，正在自动刷新…', 1500);
          setTimeout(() => location.reload(), 250);
        }
      } catch { /* ignore */ }
    });
    let firstOpen=true;
    es.addEventListener('open', () => {
      if (sseSource!==es || PJ?.id!==pid) return;
      if (firstOpen) { firstOpen=false; poll(false); return; }
      // A3：SSE 重连（服务重启/网络恢复）后显式重建基线——服务端可能回退到旧存档 rev
      pollRebase = true;
      if (!document.hidden) poll(false);
    });
    es.addEventListener('state', (ev) => {
      try {
        const d = JSON.parse(ev.data || '{}');
        if (PJ && PJ.id === pid && (!S || d.rev !== S.meta.rev || (d.uiSeq || 0) !== lastUiSeq)) {
          poll(false);
        }
      } catch { poll(false); }
    });
  }

  window.StudioCmdKHooks = {
    getContext: () => {
      const allItems = [];
      for (const rm of (S && S.rooms) || []) {
        if (rm.kind !== 'canvas') continue;
        for (const it of rm.items || []) {
          if (!it.deleted) allItems.push({ ...it, roomName: rm.name });
        }
      }
      return {
        pid: PJ ? PJ.id : null,
        projects: (STUDIO && STUDIO.projects) || [],
        rooms: (S && S.rooms) || [],
        items: (activeRoom() && activeRoom().items ? activeRoom().items.filter((i) => !i.deleted) : []),
        allItems,
        reports: (S && S.reports) || [],
        switchProject: (id) => switchProject(id),
        openRoom: (id) => act('room.open', { roomId: id }),
        focusItem: (id) => act('view.focus', { itemId: id }),
      };
    },
    openReports: () => { if (PJ) window.StudioReports?.open(PJ.id); else toast('请先打开一个项目'); },
    undo: runUndo,
    redo: runRedo,
  };
  // A3（2027-01-01）诊断钩子：只读暴露接收状态与版本，供验收测试驱动统一接收入口
  window.StudioDebug = {
    revs: () => ({ pid: PJ?.id || null, rev: S?.meta?.rev || 0, uiSeq: lastUiSeq }),
    acceptState: (payload, opts) => acceptState(payload, opts),
    snapshot: () => (PJ && S ? { project: structuredClone(PJ), state: structuredClone(S) } : null),
  };
  window.StudioLibraryHooks = {
    insertNote: async (term) => {
      const r = activeRoom();
      if (!PJ || !r || r.kind !== 'canvas') { toast('请先打开一个画布工作区'); return false; }
      const cx = Math.round((-cam.x + (els.stage?.clientWidth || 900) / 2) / Math.max(0.2, cam.z)) - 140;
      const cy = Math.round((-cam.y + (els.stage?.clientHeight || 600) / 2) / Math.max(0.2, cam.z)) - 80;
      const txt = `${term.oneLiner || ''}\n\n给 AI 的提示词：\n${term.promptTemplate || ''}`.trim();
      const j = await act('item.add', { roomId: r.id, kind: 'note', title: `${term.term}${term.en ? ' · ' + term.en : ''}`, text: txt, x: cx, y: cy, w: 300 });
      if (j) { toast('✓ 已把提示词概念插入当前画布'); return true; }
      return false;
    },
  };

  async function boot() {
    if (!panelOpen) document.body.classList.add('panel-closed');
    bind();
    document.getElementById('btn-library')?.addEventListener('click', () => window.StudioLibrary?.open());
    document.getElementById('btn-arrange')?.addEventListener('click', () => previewArrange());
    document.getElementById('btn-open-library')?.addEventListener('click', () => window.StudioLibrary?.open());
    document.getElementById('btn-reports')?.addEventListener('click', () => {
      if (PJ) window.StudioReports?.open(PJ.id);
      else toast('请先打开一个项目');
    });
    document.getElementById('btn-tb-more')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const tb = document.getElementById('topbar');
      const open = tb?.classList.toggle('tb-more-open');
      e.currentTarget.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (e) => {
      const tb = document.getElementById('topbar');
      if (tb?.classList.contains('tb-more-open') && !e.target.closest?.('#topbar')) {
        tb.classList.remove('tb-more-open');
        document.getElementById('btn-tb-more')?.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', (e) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable) return;
      // F1（2027-01-01）：统一 panelHidden 判定，已移除的面板不再把撤销/重做拦死
      const anyModal = !panelHidden('report-panel')
        || !panelHidden('library-panel')
        || !panelHidden('cmdk-panel')
        || modalOpen || mmOpen || atlasOpen || outputsOpen;
      if (anyModal) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) runRedo(); else runUndo();
      }
    });
    try {
      const [s, t] = await Promise.all([api('/api/studio'), api('/api/templates')]);
      STUDIO = { studio: s.studio, projects: s.projects };
      TPL = t;
      if (s.liveNav) lastNavSeq = s.liveNav.seq || 0;
      if (s.studio && s.studio.uiHash) bootedUiHash = s.studio.uiHash;
      if (!railClosed) closeAssistantPanel();   // 右侧默认是协作 Agent 栏；工作助手改为按需从按钮打开
    } catch (e) {
      document.body.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font-size:14px;color:#6E6A5E;background:#FAFAFA">连不上服务（8780）——在 agent-studio 目录跑 <code style="margin:0 4px">node server.mjs</code> 再刷新</div>`;
      return;
    }
    const hp = parseHash();
    const want = hp.p || localStorage.getItem('studio.pid') || (STUDIO.projects[0] && STUDIO.projects[0].id);
    if (want && STUDIO.projects.some((p) => p.id === want)) { PJ = null; await switchProject(want, hp); }
    else if (STUDIO.projects.length) { PJ = null; await switchProject(STUDIO.projects[0].id); }
    else { PJ = null; S = null; render(); }
    window.addEventListener('hashchange', () => {
      const next = parseHash();
      if (next.p && STUDIO.projects.some((p) => p.id === next.p)) switchProject(next.p, next);
    });
    // SSE 主通道已毫秒级推送，poll 降频到 3500ms 仅作 UI_HASH 与断线兜底，后台标签页暂停
    setInterval(() => { if (!document.hidden) poll(false); }, 3500);
    setInterval(async () => { if (document.hidden) return; await refreshStudio(); if (!PJ || !S) render(); }, 6000);
  }
  boot();
})();
