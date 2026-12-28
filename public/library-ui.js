/* agent工作室 · 自增长「提示词概念」图书馆面板（含离线互动小效果 + 一键复制给 AI 的提示词） */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function api(url, opts) {
    const r = await fetch(url, opts);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  let cacheItems = [];
  let allTitleMap = new Map();
  let groups = [];
  let stats = { total: 0, mastered: 0, practicing: 0, withDemo: 0 };
  let curGroup = 'all';
  let curMastery = 'all';
  let curQuery = '';
  let activeId = null;
  let showAddForm = false;

  const MASTERY_LABEL = { new: '已收录', practicing: '练习中', mastered: '已掌握' };

  function updateBadges() {
    for (const id of ['btn-library-n', 'lib-badge']) {
      const el = document.getElementById(id);
      if (el) el.textContent = stats.total ? String(stats.total) : '';
    }
  }

  async function refreshList() {
    const qs = new URLSearchParams();
    if (curQuery.trim()) qs.set('q', curQuery.trim());
    if (curGroup && curGroup !== 'all') qs.set('group', curGroup);
    if (curMastery && curMastery !== 'all') qs.set('mastery', curMastery);
    const j = await api(`/api/library${qs.toString() ? '?' + qs : ''}`);
    cacheItems = j.items || [];
    if (!curQuery.trim() && (!curGroup || curGroup === 'all') && (!curMastery || curMastery === 'all')) {
      allTitleMap = new Map(cacheItems.map((x) => [x.id, x.term]));
    } else if (!allTitleMap.size) {
      api('/api/library').then((all) => {
        allTitleMap = new Map((all.items || []).map((x) => [x.id, x.term]));
      }).catch(() => {});
    }
    groups = j.groups || [];
    stats = j.stats || stats;
    updateBadges();
    return j;
  }

  async function renderDetail() {
    const main = document.getElementById('lib-main');
    if (!main) return;
    if (showAddForm) {
      main.innerHTML = `<div class="lib-title-row"><div><h2>收录新的提示词概念</h2><div class="lib-en">提交后按中英文和别名自动去重合并，跨项目永久保留</div></div><button class="rep-btn" id="lib-cancel-add">返回阅读</button></div>
        <form class="lib-add-form" id="lib-new-form">
          <label>概念中文名 *<input name="term" required placeholder="例如：骨架屏"></label>
          <label>英文标准词<input name="en" placeholder="例如：Skeleton Screen"></label>
          <label>分类<input name="group" list="lib-group-list" value="前端视觉提示词"><datalist id="lib-group-list">${groups.map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label>
          <label>别名（逗号分隔）<input name="aliases" placeholder="例如：占位动画, loading 灰条"></label>
          <label class="full">我平时大白话怎么说<input name="everyday" placeholder="例如：加载时别干巴巴转圈圈，先画个灰框轮廓"></label>
          <label class="full">一句大白话意思 *<textarea name="oneLiner" required rows="2" placeholder="用一句外行秒懂的话解释清楚"></textarea></label>
          <label class="full">直接发给 AI 的提示词<textarea name="promptTemplate" rows="3" placeholder="写清怎么向 AI 准确提出这个效果或架构要求"></textarea></label>
          <label class="full">易混辨析（可选）<input name="confusedWith" placeholder="它和哪个常见词容易搞混？"></label>
          <label class="full">互动小效果 HTML（可选，完全离线自包含）<textarea name="demoHtml" rows="3" placeholder="留空也可以，Agent 后续会帮你补上"></textarea></label>
          <div style="grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end">
            <button type="submit" class="lib-add-btn">✓ 收录进图书馆</button>
          </div>
        </form>`;
      document.getElementById('lib-cancel-add')?.addEventListener('click', () => { showAddForm = false; renderDetail(); });
      document.getElementById('lib-new-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const row = {
          term: fd.get('term'),
          en: fd.get('en'),
          group: fd.get('group') || '提示词概念',
          aliases: String(fd.get('aliases') || '').split(/[,，]/).map((x) => x.trim()).filter(Boolean),
          everyday: fd.get('everyday'),
          oneLiner: fd.get('oneLiner'),
          promptTemplate: fd.get('promptTemplate'),
          confusedWith: fd.get('confusedWith'),
          demoHtml: fd.get('demoHtml'),
        };
        const r = await api('/api/library/upsert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: [row] }),
        });
        showAddForm = false;
        curGroup = 'all'; curMastery = 'all'; curQuery = '';
        const s = document.getElementById('lib-search'); if (s) s.value = '';
        activeId = r.ids?.[0] || activeId;
        await reloadAll();
        window.StudioToast?.(r.added ? '✓ 已收录新概念，图书馆又长大一点' : '✓ 命中已有词条，已自动去重合并');
      });
      return;
    }

    if (!activeId) {
      main.innerHTML = `<div style="padding:40px 20px;text-align:center;color:var(--muted)">左栏选一个提示词概念，立刻看懂它的意思和互动小效果。</div>`;
      return;
    }
    let item;
    try { item = (await api(`/api/library/${encodeURIComponent(activeId)}`)).item; }
    catch { main.innerHTML = '<div style="padding:24px;color:var(--muted)">词条加载失败</div>'; return; }

    const linkChips = (item.links || []).map((lid) => {
      const label = allTitleMap.get(lid) || cacheItems.find((x) => x.id === lid || x.term === lid)?.term || lid;
      return `<button type="button" class="lib-link-chip" data-lib-jump="${esc(lid)}">→ ${esc(label)}</button>`;
    }).join('');

    main.innerHTML = `
      <div class="lib-title-row">
        <div>
          <h2>${esc(item.term)}</h2>
          <div class="lib-en">${esc(item.en || 'Prompt Term')} · ${esc(item.group)} · 收录/引用 ${item.hits || 1} 次</div>
        </div>
        <div class="lib-mastery-grp" role="group" aria-label="掌握度">
          ${['new', 'practicing', 'mastered'].map((m) => `<button type="button" class="lib-mbtn ${item.mastery === m ? 'on' : ''}" data-m="${m}" data-lib-mastery="${m}">${MASTERY_LABEL[m]}</button>`).join('')}
        </div>
      </div>

      ${item.hasDemo ? `
        <div class="lib-demo-wrap">
          <div class="lib-demo-bar">
            <span><b>互动小效果</b> · ${esc(item.demoCaption || '直接动手点一点、拖一拖')}</span>
            <div class="lib-demo-acts">
              <button type="button" id="lib-demo-reload">↺ 重置</button>
              <a href="${esc(item.demoUrl)}" target="_blank" rel="noopener">↗ 放大</a>
            </div>
          </div>
          <iframe class="lib-demo-frame" id="lib-demo-frame" sandbox="allow-scripts"></iframe>
        </div>` : ''}

      <div class="lib-grid">
        <div class="lib-card">
          <h4>🗣 我平时大白话怎么说</h4>
          <p>${esc(item.everyday || '—')}</p>
        </div>
        <div class="lib-card">
          <h4>💡 一句人话意思</h4>
          <p>${esc(item.oneLiner || '—')}</p>
        </div>
        <div class="lib-card full">
          <h4>⚡ 直接发给 AI 的标准提示词 <button type="button" class="lib-copy-btn" id="lib-copy-prompt">复制提示词</button></h4>
          <pre class="lib-prompt-pre" id="lib-prompt-text">${esc(item.promptTemplate || '（暂未填写）')}</pre>
        </div>
        <div class="lib-card">
          <h4>⚠️ 容易搞混</h4>
          <p>${esc(item.confusedWith || '—')}</p>
        </div>
        <div class="lib-card">
          <h4>🎯 什么时候用</h4>
          <p>${esc(item.whenToUse || '—')}</p>
        </div>
        ${linkChips ? `<div class="lib-card full"><h4>🔗 相关概念（点一下跳转）</h4><div class="lib-links">${linkChips}</div></div>` : ''}
        <div class="lib-card full">
          <h4>📝 我的理解笔记 <button type="button" class="lib-copy-btn" id="lib-save-note">保存笔记</button></h4>
          <textarea class="lib-notes-ta" id="lib-notes-ta" placeholder="用自己的话记一句：下次什么时候喊这个词最管用？">${esc(item.notes || '')}</textarea>
        </div>
      </div>`;

    const demoFrame = document.getElementById('lib-demo-frame');
    if (demoFrame && item.demoHtml) demoFrame.srcdoc = item.demoHtml;

    document.getElementById('lib-demo-reload')?.addEventListener('click', () => {
      const fr = document.getElementById('lib-demo-frame');
      if (fr && item.demoHtml) fr.srcdoc = item.demoHtml;
    });
    document.getElementById('lib-copy-prompt')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(item.promptTemplate || '').then(() => window.StudioToast?.('✓ 提示词已复制，直接粘给 AI 就行')).catch(() => {});
    });
    document.getElementById('lib-save-note')?.addEventListener('click', async () => {
      const notes = document.getElementById('lib-notes-ta')?.value || '';
      await api(`/api/library/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes }),
      });
      window.StudioToast?.('✓ 笔记已保存');
    });
    main.querySelectorAll('[data-lib-mastery]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const m = btn.dataset.libMastery;
        await api(`/api/library/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mastery: m }),
        });
        await reloadAll();
        window.StudioToast?.(`已标为「${MASTERY_LABEL[m]}」`);
      });
    });
    main.querySelectorAll('[data-lib-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        showAddForm = false;
        activeId = btn.dataset.libJump;
        renderListOnly();
        renderDetail();
      });
    });
  }

  function renderListOnly() {
    const chips = document.getElementById('lib-groups');
    const list = document.getElementById('lib-list');
    const sub = document.getElementById('lib-sub');
    const prog = document.getElementById('lib-prog');
    if (sub) sub.textContent = `${stats.total} 条提示词概念 · ${stats.withDemo} 个互动小效果 · 跨项目自增长`;
    if (prog) prog.innerHTML = `<span>已掌握 ${stats.mastered}/${stats.total}</span><progress value="${stats.mastered}" max="${Math.max(1, stats.total)}"></progress>`;
    if (chips) {
      const all = [{ id: 'all', lbl: '全部' }, ...groups.map((g) => ({ id: g, lbl: g }))];
      chips.innerHTML = all.map((g) => `<button type="button" class="lib-chip ${curGroup === g.id ? 'on' : ''}" data-lg="${esc(g.id)}">${esc(g.lbl)}</button>`).join('');
    }
    if (list) {
      list.innerHTML = cacheItems.length ? cacheItems.map((it) => `
        <button type="button" class="lib-row ${it.id === activeId ? 'on' : ''}" data-lid="${esc(it.id)}">
          <div class="lib-row-top">
            <span class="lib-dot ${esc(it.mastery || 'new')}"></span>
            <b>${esc(it.term)}</b>
            <small>${esc(it.en || '')}</small>
          </div>
          <div class="lib-row-sub">
            <span>${esc(it.oneLiner || it.group)}</span>
            ${it.hasDemo ? '<span class="lib-demo-tag">可玩</span>' : ''}
          </div>
        </button>`).join('') : '<div style="padding:18px;text-align:center;color:var(--muted);font-size:12px">没有命中词条，试试换个别名或点右上角收录。</div>';
    }
  }

  async function reloadAll() {
    await refreshList();
    if (!activeId || !cacheItems.some((x) => x.id === activeId)) activeId = cacheItems[0]?.id || null;
    renderListOnly();
    await renderDetail();
  }

  async function open(termIdOrQuery) {
    const panel = document.getElementById('library-panel');
    if (!panel) return;
    panel.classList.remove('hidden');
    showAddForm = false;
    if (termIdOrQuery) {
      if (String(termIdOrQuery).startsWith('tm_')) { activeId = termIdOrQuery; curQuery = ''; }
      else { curQuery = String(termIdOrQuery); activeId = null; }
      const s = document.getElementById('lib-search'); if (s) s.value = curQuery;
    }
    await reloadAll();
  }

  function close() {
    document.getElementById('library-panel')?.classList.add('hidden');
  }

  function init() {
    const panel = document.getElementById('library-panel');
    if (!panel) return;
    document.getElementById('lib-close')?.addEventListener('click', close);
    document.getElementById('lib-add-open')?.addEventListener('click', () => { showAddForm = !showAddForm; renderDetail(); });
    document.getElementById('lib-search')?.addEventListener('input', async (e) => {
      curQuery = e.target.value;
      await reloadAll();
    });
    document.getElementById('lib-mastery-filter')?.addEventListener('change', async (e) => {
      curMastery = e.target.value;
      await reloadAll();
    });
    panel.addEventListener('click', (e) => {
      if (e.target === panel) { close(); return; }
      const lg = e.target.closest('[data-lg]');
      if (lg) { curGroup = lg.dataset.lg; reloadAll(); return; }
      const lr = e.target.closest('[data-lid]');
      if (lr) { showAddForm = false; activeId = lr.dataset.lid; renderListOnly(); renderDetail(); }
    });
    refreshList().catch(() => {});
  }

  document.addEventListener('DOMContentLoaded', init);
  window.StudioLibrary = { open, close, refresh: refreshList };
})();
