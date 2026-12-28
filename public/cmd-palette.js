/* agent工作室 · 全局命令面板（Ctrl+K / Cmd+K）—— 秒跳项目 / 空间 / 活报告 / 提示词图书馆 / 快捷动作 */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let entries = [];
  let filtered = [];
  let sel = 0;

  async function buildEntries() {
    const out = [
      { title: '打开提示词概念图书馆', sub: '玻璃态 / 悬浮态 / 渐进式披露等互动小效果', kind: '动作', run: () => window.StudioLibrary?.open() },
      { title: '打开活报告工作台', sub: '原生声明式报告、拍板与版本 Diff', kind: '动作', run: () => window.StudioCmdKHooks?.openReports() },
      { title: '切换主题（极简现代白 / 曜石深空）', sub: '全局一键换肤', kind: '外观', run: () => document.getElementById('btn-theme')?.click() },
      { title: '画布适应全板', sub: '缩放并居中所有卡片', kind: '视图', run: () => document.getElementById('zoom-fit')?.click() },
      { title: '撤销上一步操作 (Ctrl+Z)', sub: '画布命令栈撤销', kind: '编辑', run: () => window.StudioCmdKHooks?.undo?.() },
    ];
    try {
      const ctx = window.StudioCmdKHooks?.getContext?.() || {};
      for (const p of ctx.projects || []) {
        out.push({ title: p.name, sub: `项目 · ${p.id}`, kind: '项目', run: () => ctx.switchProject?.(p.id) });
      }
      for (const r of ctx.rooms || []) {
        out.push({ title: r.name, sub: `${r.section === 'learn' ? '学习区' : '工作区'} · ${r.kind}`, kind: '空间', run: () => ctx.openRoom?.(r.id) });
      }
      for (const it of ctx.items || []) {
        out.push({ title: it.title || it.caption || it.id, sub: `卡片 · ${it.kind}`, kind: '卡片', run: () => ctx.focusItem?.(it.id) });
      }
      for (const rp of ctx.reports || []) {
        out.push({ title: rp.title, sub: `活报告 v${rp.version || 1}`, kind: '报告', run: () => window.StudioReports?.open(ctx.pid, rp.id) });
      }
    } catch { /* ignore */ }
    try {
      const r = await fetch('/api/library');
      if (r.ok) {
        const j = await r.json();
        for (const tm of j.items || []) {
          out.push({
            title: `${tm.term}${tm.en ? ' · ' + tm.en : ''}`,
            sub: `${tm.group} · ${tm.oneLiner || ''}`.slice(0, 60),
            kind: '提示词',
            searchExtra: (tm.aliases || []).join(' '),
            run: () => window.StudioLibrary?.open(tm.id),
          });
        }
      }
    } catch { /* ignore */ }
    entries = out;
  }

  function renderList(q) {
    const k = String(q || '').trim().toLowerCase();
    filtered = entries.filter((e) => !k || `${e.title} ${e.sub} ${e.kind} ${e.searchExtra || ''}`.toLowerCase().includes(k)).slice(0, 40);
    sel = Math.min(sel, Math.max(0, filtered.length - 1));
    const list = document.getElementById('cmdk-list');
    if (!list) return;
    list.innerHTML = filtered.length ? filtered.map((e, i) => `
      <div class="cmdk-row ${i === sel ? 'on' : ''}" data-ck="${i}">
        <div style="min-width:0">
          <div class="ct">${esc(e.title)}</div>
          <div class="cs">${esc(e.sub)}</div>
        </div>
        <span class="ck">${esc(e.kind)}</span>
      </div>`).join('') : '<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px">没有匹配结果，换个词试试</div>';
  }

  async function open() {
    const panel = document.getElementById('cmdk-panel');
    if (!panel) return;
    panel.classList.remove('hidden');
    sel = 0;
    const inp = document.getElementById('cmdk-inp');
    if (inp) { inp.value = ''; inp.focus(); }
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
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, filtered.length); renderList(inp?.value || ''); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length); renderList(inp?.value || ''); }
      else if (e.key === 'Enter') { e.preventDefault(); runAt(sel); }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
  window.StudioCmdK = { open, close };
})();
