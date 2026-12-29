/* agent工作室 · 自增长「提示词概念」图书馆面板（含离线互动小效果 + 编辑/删除 + 一键插入画布） */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isEn = () => window.StudioI18n?.getLang?.() === 'en';
  const lbl = (zh, en) => (isEn() ? en : zh);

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
  let editItem = null;
  let reqSeq = 0;
  let searchTimer = 0;

  const MASTERY_LABEL = () => ({ new: lbl('已收录', 'Collected'), practicing: lbl('练习中', 'Practicing'), mastered: lbl('已掌握', 'Mastered') });

  function updateBadges() {
    for (const id of ['btn-library-n', 'lib-badge']) {
      const el = document.getElementById(id);
      if (el) el.textContent = stats.total ? String(stats.total) : '';
    }
  }

  async function refreshList() {
    const mySeq = ++reqSeq;
    const qs = new URLSearchParams();
    if (curQuery.trim()) qs.set('q', curQuery.trim());
    if (curGroup && curGroup !== 'all') qs.set('group', curGroup);
    if (curMastery && curMastery !== 'all') qs.set('mastery', curMastery);
    const j = await api(`/api/library${qs.toString() ? '?' + qs : ''}`);
    if (mySeq !== reqSeq) return null; // 丢弃过期请求防竞态闪回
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

  function renderForm(main, preset) {
    const isEdit = !!preset;
    main.scrollTop = 0;
    main.innerHTML = `<div class="lib-title-row"><div><h2>${isEdit ? lbl('编辑提示词概念', 'Edit Concept') : lbl('收录新的提示词概念', 'Add Prompt Concept')}</h2><div class="lib-en">${isEdit ? lbl('保存后自动校验别名冲突', 'Alias conflicts are validated on save') : lbl('提交后按中英文和别名自动去重合并，跨项目永久保留', 'Auto-deduplicates by term/en/aliases across projects')}</div></div><button class="rep-btn" id="lib-cancel-add">${lbl('返回阅读', 'Back')}</button></div>
      <form class="lib-add-form" id="lib-new-form">
        <label>${lbl('概念中文名 *', 'Term *')}<input name="term" required value="${esc(preset?.term || '')}" placeholder="例如：骨架屏"></label>
        <label>${lbl('英文标准词', 'English')}<input name="en" value="${esc(preset?.en || '')}" placeholder="例如：Skeleton Screen"></label>
        <label>${lbl('分类', 'Category')}<input name="group" list="lib-group-list" value="${esc(preset?.group || '前端视觉提示词')}"><datalist id="lib-group-list">${groups.map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label>
        <label>${lbl('别名（逗号分隔）', 'Aliases')}<input name="aliases" value="${esc((preset?.aliases || []).join(', '))}" placeholder="例如：占位动画, loading 灰条"></label>
        <label class="full">${lbl('我平时大白话怎么说', 'How I describe it')}<input name="everyday" value="${esc(preset?.everyday || '')}" placeholder="例如：加载时别干巴巴转圈圈，先画个灰框轮廓"></label>
        <label class="full">${lbl('一句大白话意思 *', 'Plain-English meaning *')}<textarea name="oneLiner" required rows="2">${esc(preset?.oneLiner || '')}</textarea></label>
        <label class="full">${lbl('直接发给 AI 的提示词', 'AI Prompt Template')}<textarea name="promptTemplate" rows="3">${esc(preset?.promptTemplate || '')}</textarea></label>
        <label class="full">${lbl('易混辨析（可选）', 'Common confusion')}<input name="confusedWith" value="${esc(preset?.confusedWith || '')}"></label>
        <label class="full">${lbl('什么时候用（可选）', 'When to use')}<input name="whenToUse" value="${esc(preset?.whenToUse || '')}"></label>
        ${!isEdit ? `<label class="full">${lbl('互动小效果 HTML（可选，完全离线自包含）', 'Interactive Demo HTML (optional)')}<textarea name="demoHtml" rows="3" placeholder="留空也可以，Agent 后续会帮你补上"></textarea></label>` : ''}
        <div style="grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end">
          <button type="submit" class="lib-add-btn">${isEdit ? lbl('✓ 保存修改', '✓ Save Changes') : lbl('✓ 收录进图书馆', '✓ Save Concept')}</button>
        </div>
      </form>`;
    document.getElementById('lib-cancel-add')?.addEventListener('click', () => { showAddForm = false; editItem = null; renderDetail(); });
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
        whenToUse: fd.get('whenToUse'),
      };
      if (!isEdit) row.demoHtml = fd.get('demoHtml');
      try {
        if (isEdit) {
          await api(`/api/library/${encodeURIComponent(preset.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(row),
          });
          editItem = null;
          await reloadAll();
          window.StudioToast?.('✓ 词条已更新');
        } else {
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
        }
      } catch (err) {
        window.StudioToast?.('保存失败：' + err.message);
      }
    });
  }

  async function renderDetail() {
    const main = document.getElementById('lib-main');
    if (!main) return;
    if (showAddForm) return renderForm(main, null);
    if (editItem) return renderForm(main, editItem);

    if (!activeId) {
      main.innerHTML = `<div style="padding:40px 20px;text-align:center;color:var(--muted)">${lbl('左栏选一个提示词概念，立刻看懂它的意思和互动小效果。', 'Select a concept on the left to view its explanation & live demo.')}</div>`;
      return;
    }
    let item;
    try { item = (await api(`/api/library/${encodeURIComponent(activeId)}`)).item; }
    catch { main.innerHTML = `<div style="padding:24px;color:var(--muted)">${lbl('词条加载失败', 'Failed to load term')}</div>`; return; }

    main.scrollTop = 0;
    const ml = MASTERY_LABEL();
    const linkChips = (item.links || []).map((lid) => {
      const label = allTitleMap.get(lid) || cacheItems.find((x) => x.id === lid || x.term === lid)?.term || lid;
      return `<button type="button" class="lib-link-chip" data-lib-jump="${esc(lid)}">→ ${esc(label)}</button>`;
    }).join('');

    main.innerHTML = `
      <div class="lib-title-row">
        <div>
          <h2>${esc(item.term)}</h2>
          <div class="lib-en">${esc(item.en || 'Prompt Term')} · ${esc(item.group)} · ${isEn() ? `refs ${item.hits || 1}` : `收录/引用 ${item.hits || 1} 次`}</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <div class="lib-mastery-grp" role="group" aria-label="${lbl('掌握度', 'Mastery')}">
            ${['new', 'practicing', 'mastered'].map((m) => `<button type="button" class="lib-mbtn ${item.mastery === m ? 'on' : ''}" data-m="${m}" data-lib-mastery="${m}">${ml[m]}</button>`).join('')}
          </div>
          <button type="button" class="rep-btn" id="lib-edit-btn">${lbl('编辑', 'Edit')}</button>
          <button type="button" class="rep-btn bad" id="lib-del-btn">${lbl('删除', 'Delete')}</button>
        </div>
      </div>

      ${item.hasDemo ? `
        <div class="lib-demo-wrap">
          <div class="lib-demo-bar">
            <span><b>${lbl('互动小效果', 'Interactive Demo')}</b> · ${esc(item.demoCaption || lbl('直接动手点一点、拖一拖', 'Interact directly below'))}</span>
            <div class="lib-demo-acts">
              <button type="button" id="lib-demo-reload">${lbl('↺ 重置', '↺ Reset')}</button>
              <a href="${esc(item.demoUrl)}" target="_blank" rel="noopener">${lbl('↗ 放大', '↗ Pop out')}</a>
            </div>
          </div>
          <iframe class="lib-demo-frame" id="lib-demo-frame" sandbox="allow-scripts"></iframe>
        </div>` : ''}

      <div class="lib-grid">
        <div class="lib-card">
          <h4>🗣 ${lbl('我平时大白话怎么说', 'How I usually describe it')}</h4>
          <p>${esc(item.everyday || '—')}</p>
        </div>
        <div class="lib-card">
          <h4>💡 ${lbl('一句人话意思', 'Plain-English meaning')}</h4>
          <p>${esc(item.oneLiner || '—')}</p>
        </div>
        <div class="lib-card full">
          <h4>⚡ ${lbl('直接发给 AI 的标准提示词', 'Ready-to-paste AI Prompt')}
            <span style="display:inline-flex;gap:6px">
              <button type="button" class="lib-copy-btn" id="lib-insert-canvas">${lbl('＋ 插入画布便签', '+ Insert to Canvas')}</button>
              <button type="button" class="lib-copy-btn" id="lib-copy-prompt">${lbl('复制提示词', 'Copy Prompt')}</button>
            </span>
          </h4>
          <pre class="lib-prompt-pre" id="lib-prompt-text">${esc(item.promptTemplate || lbl('（暂未填写）', '(Not set yet)'))}</pre>
        </div>
        <div class="lib-card">
          <h4>⚠️ ${lbl('容易搞混', 'Common confusion')}</h4>
          <p>${esc(item.confusedWith || '—')}</p>
        </div>
        <div class="lib-card">
          <h4>🎯 ${lbl('什么时候用', 'When to use')}</h4>
          <p>${esc(item.whenToUse || '—')}</p>
        </div>
        ${linkChips ? `<div class="lib-card full"><h4>🔗 ${lbl('相关概念（点一下跳转）', 'Related concepts')}</h4><div class="lib-links">${linkChips}</div></div>` : ''}
        <div class="lib-card full">
          <h4>📝 ${lbl('我的理解笔记', 'My Notes')} <button type="button" class="lib-copy-btn" id="lib-save-note">${lbl('保存笔记', 'Save Note')}</button></h4>
          <textarea class="lib-notes-ta" id="lib-notes-ta" placeholder="${lbl('用自己的话记一句：下次什么时候喊这个词最管用？', 'Write a quick note on when to use this term…')}">${esc(item.notes || '')}</textarea>
        </div>
      </div>`;

    const demoFrame = document.getElementById('lib-demo-frame');
    if (demoFrame && item.demoHtml) demoFrame.srcdoc = item.demoHtml;

    document.getElementById('lib-edit-btn')?.addEventListener('click', () => { editItem = item; renderDetail(); });
    document.getElementById('lib-del-btn')?.addEventListener('click', async () => {
      if (!confirm(lbl(`确定从图书馆删除「${item.term}」吗？`, `Delete "${item.term}" from the library?`))) return;
      try {
        await api(`/api/library/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        activeId = null;
        await reloadAll();
        window.StudioToast?.('✓ 已删除词条');
      } catch (err) {
        window.StudioToast?.('删除失败：' + err.message);
      }
    });
    document.getElementById('lib-demo-reload')?.addEventListener('click', () => {
      const fr = document.getElementById('lib-demo-frame');
      if (fr && item.demoHtml) fr.srcdoc = item.demoHtml;
    });
    const cpBtn = document.getElementById('lib-copy-prompt');
    cpBtn?.addEventListener('click', () => {
      const txt = item.promptTemplate || '';
      if (!navigator.clipboard?.writeText) { window.StudioToast?.('浏览器不支持剪贴板，请手动选中'); return; }
      navigator.clipboard.writeText(txt).then(() => {
        cpBtn.textContent = lbl('✓ 已复制', '✓ Copied');
        window.StudioToast?.('✓ 提示词已复制，直接粘给 AI 就行');
        setTimeout(() => { if (cpBtn.isConnected) cpBtn.textContent = lbl('复制提示词', 'Copy Prompt'); }, 2000);
      }).catch(() => {
        window.StudioToast?.('复制失败，请手动选中文本');
      });
    });
    document.getElementById('lib-insert-canvas')?.addEventListener('click', async () => {
      if (window.StudioLibraryHooks?.insertNote) {
        const ok = await window.StudioLibraryHooks.insertNote(item);
        if (ok) close();
      } else {
        window.StudioToast?.('请先切到一个画布工作区再插入');
      }
    });
    document.getElementById('lib-save-note')?.addEventListener('click', async () => {
      try {
        const notes = document.getElementById('lib-notes-ta')?.value || '';
        await api(`/api/library/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes }),
        });
        window.StudioToast?.('✓ 笔记已保存');
      } catch (err) {
        window.StudioToast?.('保存失败：' + err.message);
      }
    });
    main.querySelectorAll('[data-lib-mastery]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const m = btn.dataset.libMastery;
          await api(`/api/library/${encodeURIComponent(item.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mastery: m }),
          });
          await reloadAll();
          window.StudioToast?.(`已标为「${ml[m]}」`);
        } catch (err) {
          window.StudioToast?.('更新失败：' + err.message);
        }
      });
    });
    main.querySelectorAll('[data-lib-jump]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        showAddForm = false; editItem = null;
        const target = btn.dataset.libJump;
        if (!cacheItems.some((x) => x.id === target)) {
          curGroup = 'all'; curMastery = 'all'; curQuery = '';
          const s = document.getElementById('lib-search'); if (s) s.value = '';
          await refreshList();
        }
        activeId = target;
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
    if (sub) sub.textContent = isEn()
      ? `${stats.total} concepts · ${stats.withDemo} with live demos · cross-project`
      : `共 ${stats.total} 条提示词概念 · ${stats.withDemo} 个含互动演示 · 跨项目自增长`;
    if (prog) prog.innerHTML = `<span>${isEn() ? `Mastered ${stats.mastered}/${stats.total}` : `已掌握 ${stats.mastered}/${stats.total}`}</span><progress value="${stats.mastered}" max="${Math.max(1, stats.total)}"></progress>`;
    if (chips) {
      const all = [{ id: 'all', lbl: lbl('全部', 'All') }, ...groups.map((g) => ({ id: g, lbl: g }))];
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
            ${it.hasDemo ? `<span class="lib-demo-tag">${lbl('可玩', 'Live')}</span>` : ''}
          </div>
        </button>`).join('') : `<div style="padding:18px;text-align:center;color:var(--muted);font-size:12px">${lbl('没有命中词条，试试换个别名或点右上角收录。', 'No matching concepts. Try another alias or add one.')}</div>`;
    }
  }

  async function reloadAll() {
    const res = await refreshList();
    if (res === null) return;
    if (!activeId || !cacheItems.some((x) => x.id === activeId)) activeId = cacheItems[0]?.id || null;
    renderListOnly();
    await renderDetail();
  }

  async function open(termIdOrQuery) {
    const panel = document.getElementById('library-panel');
    if (!panel) return;
    panel.classList.remove('hidden');
    showAddForm = false; editItem = null;
    if (termIdOrQuery) {
      curGroup = 'all'; curMastery = 'all';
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
    document.getElementById('lib-add-open')?.addEventListener('click', () => { editItem = null; showAddForm = !showAddForm; renderDetail(); });
    document.getElementById('lib-search')?.addEventListener('input', (e) => {
      curQuery = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { reloadAll(); }, 200);
    });
    document.getElementById('lib-mastery-filter')?.addEventListener('change', (e) => {
      curMastery = e.target.value;
      reloadAll();
    });
    panel.addEventListener('click', (e) => {
      if (e.target === panel) { close(); return; }
      const lg = e.target.closest('[data-lg]');
      if (lg) { curGroup = lg.dataset.lg; reloadAll(); return; }
      const lr = e.target.closest('[data-lid]');
      if (lr) { showAddForm = false; editItem = null; activeId = lr.dataset.lid; renderListOnly(); renderDetail(); }
    });
    refreshList().catch(() => {});
    window.StudioI18n?.onChange?.(() => {
      if (!panel.classList.contains('hidden')) { renderListOnly(); renderDetail(); }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
  window.StudioLibrary = { open, close, refresh: refreshList };
})();
