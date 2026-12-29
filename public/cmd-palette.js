/* agent工作室 · 全局命令面板（Ctrl+K / Cmd+K）—— 秒跳项目 / 空间 / 全项目卡片 / 活报告 / 100项交接蓝图 / 提示词库 / 快捷动作 */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isEn = () => window.StudioI18n?.getLang?.() === 'en';
  const lbl = (zh, en) => (isEn() ? en : zh);

  let entries = [];
  let filtered = [];
  let sel = 0;
  let libCache = { at: 0, items: [] };

  async function loadLibCached() {
    if (Date.now() - libCache.at < 15000 && libCache.items.length) return libCache.items;
    try {
      const r = await fetch('/api/library');
      if (r.ok) {
        const j = await r.json();
        libCache = { at: Date.now(), items: j.items || [] };
      }
    } catch { /* ignore */ }
    return libCache.items;
  }

  async function buildEntries() {
    const out = [
      { title: lbl('打开 100 项交接蓝图库', 'Open 100-Item Handoff Blueprint'), sub: lbl('游戏 / 小说 / 工程 / 多 Agent 各 25 项，一键生成活报告', 'Game / Novel / Engineering / Collab checklists'), kind: lbl('交接', 'Handoff'), run: () => window.StudioReports?.openCatalog?.(window.StudioCmdKHooks?.getContext?.()?.pid) },
      { title: lbl('打开提示词概念图书馆', 'Open Prompt Concept Library'), sub: lbl('玻璃态 / 悬浮态 / 渐进式披露等互动小效果', 'Glassmorphism / Hover / Progressive Disclosure demos'), kind: lbl('动作', 'Action'), run: () => window.StudioLibrary?.open() },
      { title: lbl('打开活报告工作台', 'Open Living Reports'), sub: lbl('原生声明式报告、拍板与版本 Diff', 'Declarative JSON reports, decisions & version diffs'), kind: lbl('动作', 'Action'), run: () => window.StudioCmdKHooks?.openReports() },
      { title: lbl('切换主题（极简现代白 / 曜石深空）', 'Toggle Theme (Light / Dark)'), sub: lbl('全局一键换肤', 'Switch visual theme'), kind: lbl('外观', 'Theme'), run: () => document.getElementById('btn-theme')?.click() },
      { title: lbl('切换语言（中文 / English）', 'Toggle Language (EN / 中文)'), sub: lbl('一键切换界面语言', 'Switch UI language'), kind: lbl('语言', 'Lang'), run: () => document.getElementById('btn-lang')?.click() },
      { title: lbl('画布适应全板', 'Fit Canvas to View'), sub: lbl('缩放并居中所有卡片', 'Zoom and center all cards'), kind: lbl('视图', 'View'), run: () => document.getElementById('zoom-fit')?.click() },
      { title: lbl('撤销上一步操作 (Ctrl+Z)', 'Undo Last Action (Ctrl+Z)'), sub: lbl('画布命令栈撤销', 'Undo canvas command'), kind: lbl('编辑', 'Edit'), run: () => window.StudioCmdKHooks?.undo?.() },
    ];
    try {
      const ctx = window.StudioCmdKHooks?.getContext?.() || {};
      for (const p of ctx.projects || []) {
        out.push({ title: p.name, sub: `${lbl('项目', 'Project')} · ${p.id}`, kind: lbl('项目', 'Project'), run: () => ctx.switchProject?.(p.id) });
      }
      for (const r of ctx.rooms || []) {
        out.push({ title: r.name, sub: `${r.section === 'learn' ? lbl('学习区', 'Learn') : lbl('工作区', 'Work')} · ${r.kind}`, kind: lbl('空间', 'Space'), run: () => ctx.openRoom?.(r.id) });
      }
      const allItems = ctx.allItems || ctx.items || [];
      for (const it of allItems) {
        out.push({
          title: it.title || it.caption || it.id,
          sub: `${it.roomName ? it.roomName + ' · ' : ''}${lbl('卡片', 'Card')} · ${it.kind}`,
          kind: lbl('卡片', 'Card'),
          run: () => ctx.focusItem?.(it.id),
        });
      }
      for (const rp of ctx.reports || []) {
        out.push({ title: rp.title, sub: `${lbl('活报告', 'Report')} v${rp.version || 1}`, kind: lbl('报告', 'Report'), run: () => window.StudioReports?.open(ctx.pid, rp.id) });
      }
    } catch { /* ignore */ }
    const libs = await loadLibCached();
    for (const tm of libs) {
      out.push({
        title: `${tm.term}${tm.en ? ' · ' + tm.en : ''}`,
        sub: `${tm.group} · ${tm.oneLiner || ''}`.slice(0, 60),
        kind: lbl('提示词', 'Term'),
        searchExtra: (tm.aliases || []).join(' '),
        run: () => window.StudioLibrary?.open(tm.id),
      });
    }
    entries = out;
  }

  function renderList(q) {
    const k = String(q || '').trim().toLowerCase();
    filtered = entries.filter((e) => !k || `${e.title} ${e.sub} ${e.kind} ${e.searchExtra || ''}`.toLowerCase().includes(k)).slice(0, 40);
    sel = Math.min(sel, Math.max(0, filtered.length - 1));
    const list = document.getElementById('cmdk-list');
    if (!list) return;
    list.setAttribute('role', 'listbox');
    list.innerHTML = filtered.length ? filtered.map((e, i) => `
      <div class="cmdk-row ${i === sel ? 'on' : ''}" role="option" aria-selected="${i === sel}" data-ck="${i}">
        <div style="min-width:0">
          <div class="ct">${esc(e.title)}</div>
          <div class="cs">${esc(e.sub)}</div>
        </div>
        <span class="ck">${esc(e.kind)}</span>
      </div>`).join('') : `<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px">${lbl('没有匹配结果，换个词试试', 'No matches found. Try another keyword.')}</div>`;
    list.querySelector('.cmdk-row.on')?.scrollIntoView({ block: 'nearest' });
  }

  async function open() {
    const panel = document.getElementById('cmdk-panel');
    if (!panel) return;
    panel.classList.remove('hidden');
    sel = 0;
    const inp = document.getElementById('cmdk-inp');
    if (inp) {
      inp.value = '';
      inp.placeholder = lbl('输入关键词跳转项目、空间、活报告、交接蓝图、提示词…', 'Jump to projects, rooms, reports, handoff blueprints, terms…');
      inp.focus();
    }
    await buildEntries();
    renderList(inp ? inp.value : '');
  }

  function close() {
    document.getElementById('cmdk-panel')?.classList.add('hidden');
  }

  function runAt(idx) {
    const item = filtered[idx];
    if (!item) return;
    close();
    item.run?.();
  }

  function init() {
    const panel = document.getElementById('cmdk-panel');
    if (!panel) return;
    const inp = document.getElementById('cmdk-inp');
    document.getElementById('btn-cmdk')?.addEventListener('click', open);
    panel.addEventListener('click', (e) => {
      if (e.target === panel) { close(); return; }
      const row = e.target.closest('[data-ck]');
      if (row) runAt(Number(row.dataset.ck));
    });
    inp?.addEventListener('input', () => { sel = 0; renderList(inp.value); });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (panel.classList.contains('hidden')) open(); else close();
        return;
      }
      if (panel.classList.contains('hidden')) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); sel = (sel + 1) % Math.max(1, filtered.length); renderList(inp?.value || ''); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); sel = (sel - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length); renderList(inp?.value || ''); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); runAt(sel); }
    }, true);
  }

  document.addEventListener('DOMContentLoaded', init);
  window.StudioCmdK = { open, close };
})();
