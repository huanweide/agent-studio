/* agent工作室 · 原生 Declarative Living Report + 100项交接蓝图库 渲染引擎（零依赖，支持独立页 /report/:pid/:rid 与主台弹窗） */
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

  // 安全四则表达式求值（无 eval / Function），支持参数名 x 及四则运算符
  function evalMathExpr(expr, xVal) {
    const cleaned = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/\bx\b/gi, `(${Number(xVal)})`).replace(/[^0-9+\-*/().\s]/g, '');
    if (!cleaned.trim()) return null;
    const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
    if (!tokens || !tokens.length) return null;
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];
    function parseExpr() {
      let v = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = next(), r = parseTerm();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    function parseTerm() {
      let v = parseFactor();
      while (peek() === '*' || peek() === '/') {
        const op = next(), r = parseFactor();
        if (op === '/' && r === 0) return NaN;
        v = op === '*' ? v * r : v / r;
      }
      return v;
    }
    function parseFactor() {
      const t = next();
      if (t === '(') { const v = parseExpr(); if (peek() === ')') next(); return v; }
      if (t === '-') return -parseFactor();
      const n = Number(t);
      return Number.isFinite(n) ? n : NaN;
    }
    const res = parseExpr();
    return Number.isFinite(res) ? Math.round(res * 100) / 100 : null;
  }

  function renderChart(series, unit) {
    const list = Array.isArray(series) ? series : [];
    const max = Math.max(1, ...list.map((x) => Number(x.value) || 0));
    const n = Math.max(1, list.length);
    const w = Math.max(520, n * 56 + 56), h = 132, pad = 28;
    const step = (w - pad * 2) / n;
    const bw = Math.max(14, Math.min(68, Math.floor(step - 12)));
    const bars = list.map((d, i) => {
      const val = Number(d.value) || 0;
      const bh = Math.max(4, Math.round((val / max) * 76));
      const x = Math.round(pad + i * step + (step - bw) / 2);
      const y = 96 - bh;
      const fill = i === list.length - 1 ? '#059669' : '#4F46E5';
      return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="6" fill="${fill}" opacity="0.9"></rect>
        <text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" font-size="10.5" fill="currentColor" font-weight="600">${esc(val)}${esc(unit || '')}</text>
        <text x="${x + bw / 2}" y="114" text-anchor="middle" font-size="10.5" fill="var(--muted)">${esc(d.label)}</text>`;
    }).join('');
    return `<div style="overflow-x:auto"><svg viewBox="0 0 ${w} ${h}" style="width:100%;min-width:${Math.min(w, 520)}px;max-width:${Math.max(560, w)}px;display:block">${bars}<line x1="${pad}" y1="96" x2="${w - pad}" y2="96" stroke="var(--line)"/></svg></div>`;
  }

  function renderMarkdownSafe(text) {
    if (window.StudioMD && typeof window.StudioMD.render === 'function') {
      return `<div class="rep-md">${window.StudioMD.render(String(text || ''))}</div>`;
    }
    return `<p style="margin:0;line-height:1.65;font-size:13px">${esc(text || '')}</p>`;
  }

  function blockBodyHtml(b, report, onlyUndecided) {
    const decs = report.decisions || {};
    switch (b.type) {
      case 'kpi-strip':
        return `<div class="rep-kpis">${(b.items || []).map((k) => `
          <div class="rep-kpi">
            <div class="rl">${esc(k.label)}</div>
            <div class="rv">${k.before ? `<span class="ro">${esc(k.before)}</span>` : ''}${esc(k.after ?? k.value ?? '')}</div>
            ${k.delta ? `<div class="rd">${esc(k.delta)}</div>` : ''}
          </div>`).join('')}</div>`;
      case 'compare-table': {
        const cols = b.columns || [];
        const rawRows = (b.rows || []).map((row, idx) => ({ row, rid: row.id || `r${idx + 1}` }));
        const rows = onlyUndecided ? rawRows.filter(({ rid }) => !decs[`${b.id}::${rid}`]) : rawRows;
        return `<div class="rep-tbl-wrap"><table class="rep-tbl">
          <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}<th>${lbl('拍板', 'Decision')}</th></tr></thead>
          <tbody>${rows.length ? rows.map(({ row, rid }) => {
            const d = decs[`${b.id}::${rid}`];
            const cls = d ? `dec-${d.verdict}` : '';
            return `<tr class="${cls}">${(row.cells || []).map((c) => `<td>${esc(c)}</td>`).join('')}
              <td style="white-space:nowrap">
                <button class="rep-btn ok ${d?.verdict === 'accepted' ? 'on' : ''}" data-rdec="${esc(b.id)}" data-rrow="${esc(rid)}" data-rver="accepted">${lbl('✓ 采纳', '✓ Accept')}</button>
                <button class="rep-btn bad ${d?.verdict === 'rejected' ? 'on' : ''}" data-rdec="${esc(b.id)}" data-rrow="${esc(rid)}" data-rver="rejected">${lbl('✕ 退回', '✕ Reject')}</button>
              </td></tr>`;
          }).join('') : `<tr><td colspan="${cols.length + 1}" style="text-align:center;color:var(--muted);padding:14px">${lbl('当前没有未决条目', 'All items decided')}</td></tr>`}</tbody></table></div>`;
      }
      case 'diff-viewer':
        return `<div>
          <div class="rep-curtain" data-curtain="${esc(b.id)}">
            <div class="before"><span>${esc(b.beforeLabel || lbl('旧版', 'Before'))}</span><span>${esc(b.beforeSummary || '')}</span></div>
            <div class="after"><span>${esc(b.afterLabel || lbl('新版', 'After'))}</span><span>${esc(b.afterSummary || '')}</span></div>
          </div>
          <input type="range" min="0" max="100" value="50" style="width:100%;margin-top:6px;accent-color:#4F46E5" data-curtain-range="${esc(b.id)}">
        </div>`;
      case 'timeline-flow':
        return `<div class="rep-steps">${(b.steps || []).map((s) => `
          <div class="rep-step ${s.status === 'done' ? 'done' : ''}">
            <b>${s.status === 'done' ? '✓ ' : '○ '}${esc(s.label)}</b>
            ${s.note ? `<small>${esc(s.note)}</small>` : ''}
          </div>`).join('')}</div>`;
      case 'evidence-grid':
        return `<div class="rep-ev-grid">${(b.items || []).map((it) => `
          <div class="rep-ev"><b>${esc(it.label)}</b><span>${esc(it.value || it.note || '')}</span></div>`).join('')}</div>`;
      case 'interactive-chart':
        return renderChart(b.series, b.unit);
      case 'callout-verdict':
        return `<div class="rep-callout ${esc(b.level || 'success')}">${renderMarkdownSafe(b.text || '')}</div>`;
      case 'param-sandbox': {
        const min = Number(b.min ?? 0), max = Number(b.max ?? 100), val = Number(b.value ?? min);
        const unit = String(b.unit || '');
        const expr = b.expr || '';
        const computed = expr ? evalMathExpr(expr, val) : null;
        return `<div style="display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;align-items:center;gap:10px">
            <span>${esc(b.label || lbl('参数', 'Parameter'))}</span>
            <input type="range" min="${min}" max="${max}" value="${val}" style="flex:1;accent-color:#4F46E5" data-ps-range="${esc(b.id)}" data-ps-unit="${esc(unit)}" data-ps-expr="${esc(expr)}">
            <b data-ps-val="${esc(b.id)}">${esc(val)}${esc(unit)}</b>
          </div>
          ${expr ? `<div class="rep-ps-out" data-ps-out="${esc(b.id)}">${lbl('实时计算结果：', 'Computed: ')}<b>${computed !== null ? esc(computed) : '—'}</b> <code>${esc(expr)}</code></div>` : ''}
          ${b.formula ? `<div style="font-family:var(--font-mono);font-size:11.5px;color:var(--muted)">${lbl('估算模型：', 'Model: ')}${esc(b.formula)}</div>` : ''}
        </div>`;
      }
      case 'code-spotlight':
        return `<div>
          <div style="font-family:var(--font-mono);font-size:11px;color:var(--muted);margin-bottom:5px">${esc(b.path || '')}${b.lines ? ` : ${esc(b.lines)}` : ''}</div>
          <pre class="rep-code">${esc(b.snippet || b.code || '')}</pre>
        </div>`;
      case 'decision-gate': {
        const d = decs[b.id];
        return `<div style="display:flex;flex-direction:column;gap:8px">
          <div style="font-size:13.5px;font-weight:600">${esc(b.question || '')}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${(b.options || [lbl('采纳方案', 'Accept'), lbl('退回修改', 'Revise')]).map((opt) => `
              <button class="rep-btn ok ${d?.choice === opt ? 'on' : ''}" data-rdec="${esc(b.id)}" data-rchoice="${esc(opt)}" data-rver="accepted">${esc(opt)}</button>
            `).join('')}
            <button class="rep-btn bad ${d?.verdict === 'rejected' ? 'on' : ''}" data-rdec="${esc(b.id)}" data-rver="rejected">${lbl('✕ 退回', '✕ Reject')}</button>
          </div>
          ${d ? `<div style="font-size:11.5px;color:var(--ok)">${lbl('已拍板：', 'Decided: ')}${esc(d.choice || d.verdict)} · ${esc(d.by || '')}</div>` : ''}
        </div>`;
      }
      default:
        return renderMarkdownSafe(b.text || '');
    }
  }

  function exportReportMarkdown(report) {
    const lines = [`# ${report.title}`, '', `> v${report.version || 1} · ${report.author || 'Agent'} · ${report.updatedAt || ''}`, ''];
    if (report.summary) lines.push(report.summary, '');
    for (const b of report.blocks || []) {
      lines.push(`## ${b.title || b.type} \`[${b.type}]\``, '');
      if (b.type === 'kpi-strip') {
        for (const k of b.items || []) lines.push(`- **${k.label}**：${k.before ? `~~${k.before}~~ → ` : ''}${k.after ?? k.value ?? ''} ${k.delta ? `(${k.delta})` : ''}`);
      } else if (b.type === 'compare-table') {
        const cols = b.columns || [];
        lines.push(`| ${cols.join(' | ')} |`, `| ${cols.map(() => '---').join(' | ')} |`);
        for (const r of b.rows || []) lines.push(`| ${(r.cells || []).join(' | ')} |`);
      } else if (b.type === 'code-spotlight') {
        lines.push('```', b.snippet || b.code || '', '```');
      } else {
        lines.push(b.text || '');
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  function renderReportContent(container, pid, report, opts = {}) {
    const anns = report.annotations || [];
    const diffMode = !!opts.diffMode;
    const onlyUndecided = !!opts.onlyUndecided;
    const diffData = opts.diffData || null;

    let bodyHtml = '';
    if (diffMode) {
      if ((report.version || 1) <= 1 && (!report.versions || report.versions.length <= 1)) {
        bodyHtml = `<div class="rep-callout info">${lbl('当前仅存在 v1 版本，暂无法对比历史差异。Agent 再次发布或局部 patch 更新后会生成 v2 并展示字段级 Diff。', 'Only v1 exists so far. Publish or patch v2 to view field-level diffs.')}</div>`;
      } else if (diffData) {
        const fmtDiffSnippet = (x) => {
          if (!x.before || !x.after) return '';
          const changedKeys = Array.from(new Set([...Object.keys(x.before), ...Object.keys(x.after)])).filter((k) => JSON.stringify(x.before[k]) !== JSON.stringify(x.after[k]));
          return changedKeys.length ? `<div class="rep-diff-fields">${changedKeys.map((k) => `<code>${esc(k)}</code>`).join(' ')}</div>` : '';
        };
        const items = [
          ...diffData.added.map((x) => ({ cls: 'add', lbl: lbl('+ 新增', '+ Added'), x })),
          ...diffData.modified.map((x) => ({ cls: 'mod', lbl: lbl('~ 修改', '~ Changed'), x })),
          ...diffData.removed.map((x) => ({ cls: 'rem', lbl: lbl('- 删除', '- Removed'), x })),
        ];
        bodyHtml = items.length
          ? items.map(({ cls, lbl: tagLbl, x }) => `<div class="rep-diff-card ${cls}"><div><b>${esc(x.title)}</b><div style="font-size:11.5px;color:var(--muted)">${lbl('区块', 'Block')} ${esc(x.id)} · ${esc(x.type)}</div>${fmtDiffSnippet(x)}</div><span class="rep-type-tag">${tagLbl}</span></div>`).join('')
          : `<div style="color:var(--muted);padding:16px">${lbl('这两个版本内容完全一致。', 'These two versions are identical.')}</div>`;
      }
    } else {
      bodyHtml = (report.blocks || []).map((b) => {
        const bAnns = anns.filter((a) => a.blockId === b.id);
        return `<section class="rep-block" data-block="${esc(b.id)}">
          <div class="rep-block-h">
            <h3>${esc(b.title || b.type)}</h3>
            <span class="rep-type-tag">${esc(b.type)}</span>
          </div>
          ${blockBodyHtml(b, report, onlyUndecided)}
          ${bAnns.length ? `<div class="rep-anns">${bAnns.map((a) => `<div class="rep-ann">💬 <b>${esc(a.author)}</b>：${esc(a.text)}</div>`).join('')}</div>` : ''}
          <form class="rep-ann-row" data-rann-form="${esc(b.id)}">
            <input name="text" placeholder="${lbl('给这块留一句批注（直接回写 studio_feedback）…', 'Annotate this block (writes back to studio_feedback)…')}" aria-label="${lbl('块级批注', 'Block annotation')}">
            <button class="rep-btn" type="submit">${lbl('贴批注', 'Annotate')}</button>
          </form>
        </section>`;
      }).join('');
    }

    container.innerHTML = `
      <div class="rep-top-bar">
        <div>
          <h2>${esc(report.title)}</h2>
          <div class="rep-meta">${lbl('版本', 'v')}${isEn() ? '' : ' v'}${report.version || 1} · ${esc(report.author || 'Agent')} · ${(report.blocks || []).length} ${lbl('个原生区块', 'native blocks')}</div>
        </div>
        <div class="rep-tools">
          <button class="rep-btn ${!diffMode ? 'on' : ''}" data-rep-mode="view">${lbl('阅读与拍板', 'Read & Decide')}</button>
          <button class="rep-btn ${diffMode ? 'on' : ''}" data-rep-mode="diff">${lbl('版本 Diff', 'Version Diff')}</button>
          <button class="rep-btn ${onlyUndecided ? 'on' : ''}" data-rep-undecided="1">${lbl('仅看未决', 'Undecided')}</button>
          <button class="rep-btn" data-rep-export-md="1">${lbl('复制 MD', 'Copy MD')}</button>
          ${!opts.standalone ? `<a class="rep-btn" href="/report/${encodeURIComponent(pid)}/${encodeURIComponent(report.id)}" target="_blank" rel="noopener">${lbl('↗ 独立页', '↗ Pop out')}</a>` : ''}
        </div>
      </div>
      ${bodyHtml}`;
  }

  // ===================== 100 项交接蓝图库视图 =====================
  let catalogCache = null;
  let catDomain = 'all';
  let catQuery = '';
  const catChecked = new Set((() => { try { return JSON.parse(localStorage.getItem('studio.handoff.checked') || '[]'); } catch { return []; } })());
  function saveCatChecked() { try { localStorage.setItem('studio.handoff.checked', JSON.stringify([...catChecked])); } catch { /* ignore */ } }

  async function renderCatalogView(main, pid) {
    if (!catalogCache) {
      try { catalogCache = await api('/api/handoff-catalog'); }
      catch (e) { main.innerHTML = `<div class="rep-callout warn">${lbl('加载 100 项交接蓝图失败：', 'Failed to load catalog: ')}${esc(e.message)}</div>`; return; }
    }
    const items = (catalogCache.items || []).filter((x) => {
      if (catDomain !== 'all' && x.domain !== catDomain) return false;
      if (catQuery.trim()) {
        const q = catQuery.trim().toLowerCase();
        if (!`${x.id} ${x.category} ${x.title} ${x.why} ${x.requiredEvidence} ${x.promptSnippet}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
    const checkedInView = items.filter((x) => catChecked.has(x.id)).length;
    const domains = [{ id: 'all', label: lbl('全部 100 项', 'All 100') }, ...(catalogCache.domains || []).map((d) => ({ id: d.id, label: `${lbl(d.label, d.en)} ${d.count}` }))];

    main.innerHTML = `
      <div class="rep-top-bar">
        <div>
          <h2>${lbl('100 种项目交接 Agent 报告蓝图库', '100-Item Agent Handoff Blueprint')}</h2>
          <div class="rep-meta">${lbl('游戏 25 · 小说 25 · 工程 25 · 跨类协作 25 ｜ 已勾选', 'Game 25 · Novel 25 · Eng 25 · Collab 25 | Checked')} ${catChecked.size}/100</div>
        </div>
        <div class="rep-tools">
          <button class="rep-btn" data-cat-copy="1">${lbl('复制当前清单 MD', 'Copy Checklist MD')}</button>
          ${pid ? `<button class="rep-btn ok on" data-cat-publish="1">${lbl('一键生成交接活报告', 'Publish Handoff Report')}</button>` : ''}
        </div>
      </div>
      <div class="cat-toolbar">
        <div class="cat-chips">${domains.map((d) => `<button type="button" class="lib-chip ${catDomain === d.id ? 'on' : ''}" data-cat-dom="${esc(d.id)}">${esc(d.label)}</button>`).join('')}</div>
        <input class="cat-search" id="cat-search-inp" type="search" value="${esc(catQuery)}" placeholder="${lbl('搜编号/类别/关键词（如：存档、伏笔、XSS、seq）…', 'Search ID / topic (save, foreshadow, XSS)…')}">
      </div>
      <div class="cat-prog"><span>${lbl('当前视图核对进度', 'View progress')} ${checkedInView}/${items.length}</span><progress value="${checkedInView}" max="${Math.max(1, items.length)}"></progress></div>
      <div class="cat-grid">
        ${items.map((x) => `
          <label class="cat-card ${catChecked.has(x.id) ? 'done' : ''}">
            <div class="cat-card-h">
              <input type="checkbox" data-cat-chk="${esc(x.id)}" ${catChecked.has(x.id) ? 'checked' : ''}>
              <span class="cat-id">${esc(x.id)}</span>
              <span class="cat-sev sev-${esc(x.severity)}">${esc(x.severity)}</span>
              <b>${esc(x.title)}</b>
              <span class="rep-type-tag">${esc(x.category)}</span>
            </div>
            <p class="cat-why">${esc(x.why)}</p>
            <div class="cat-ev"><span>${lbl('必备证据：', 'Evidence: ')}</span>${esc(x.requiredEvidence)}</div>
            <div class="cat-prompt"><code>${esc(x.promptSnippet)}</code></div>
          </label>`).join('')}
      </div>`;

    const si = document.getElementById('cat-search-inp');
    if (si) {
      let tm;
      si.addEventListener('input', () => {
        clearTimeout(tm);
        tm = setTimeout(() => { catQuery = si.value; renderCatalogView(main, pid); }, 180);
      });
    }
  }

  function bindReportEvents(root, getCtx, reload) {
    root.addEventListener('input', (e) => {
      const cr = e.target.closest('[data-curtain-range]');
      if (cr) {
        const box = root.querySelector(`[data-curtain="${cr.dataset.curtainRange}"] .after`);
        if (box) box.style.clipPath = `inset(0 ${100 - Number(cr.value)}% 0 0)`;
      }
      const pr = e.target.closest('[data-ps-range]');
      if (pr) {
        const id = pr.dataset.psRange;
        const unit = pr.dataset.psUnit || '';
        const expr = pr.dataset.psExpr || '';
        const lblEl = root.querySelector(`[data-ps-val="${id}"]`);
        if (lblEl) lblEl.textContent = pr.value + unit;
        if (expr) {
          const outEl = root.querySelector(`[data-ps-out="${id}"] b`);
          const v = evalMathExpr(expr, Number(pr.value));
          if (outEl) outEl.textContent = v !== null ? String(v) : '—';
        }
      }
    });
    root.addEventListener('change', (e) => {
      const chk = e.target.closest('[data-cat-chk]');
      if (chk) {
        if (chk.checked) catChecked.add(chk.dataset.catChk);
        else catChecked.delete(chk.dataset.catChk);
        saveCatChecked();
        chk.closest('.cat-card')?.classList.toggle('done', chk.checked);
      }
    });
    root.addEventListener('click', async (e) => {
      const ctx = getCtx();
      const domBtn = e.target.closest('[data-cat-dom]');
      if (domBtn) { catDomain = domBtn.dataset.catDom; renderCatalogView(root, ctx.pid); return; }
      const copyCat = e.target.closest('[data-cat-copy]');
      if (copyCat && catalogCache) {
        const list = (catalogCache.items || []).filter((x) => catDomain === 'all' || x.domain === catDomain);
        const md = list.map((x) => `- [${catChecked.has(x.id) ? 'x' : ' '}] **${x.id} [${x.severity}] ${x.title}** — 必备证据：${x.requiredEvidence}`).join('\n');
        navigator.clipboard?.writeText(md).then(() => window.StudioToast?.('✓ 交接清单 Markdown 已复制')).catch(() => window.StudioToast?.('复制失败，请手动选中'));
        return;
      }
      const pubCat = e.target.closest('[data-cat-publish]');
      if (pubCat && ctx.pid) {
        pubCat.disabled = true;
        try {
          const dom = catDomain === 'all' ? 'collab' : catDomain;
          const ids = catChecked.size ? [...catChecked] : [];
          const preset = await api(`/api/handoff-catalog/preset/${encodeURIComponent(dom)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids }),
          });
          const res = await api(`/api/projects/${ctx.pid}/action`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'report.publish', args: preset }),
          });
          window.StudioToast?.('✓ 已生成交接验收活报告');
          if (ctx.openReportId) await ctx.openReportId(res.result?.report?.id);
        } catch (err) {
          window.StudioToast?.('生成失败：' + err.message);
        } finally {
          pubCat.disabled = false;
        }
        return;
      }
      if (!ctx.pid || !ctx.rid) return;
      const modeBtn = e.target.closest('[data-rep-mode]');
      if (modeBtn) { await ctx.setDiff(modeBtn.dataset.repMode === 'diff'); return; }
      const undBtn = e.target.closest('[data-rep-undecided]');
      if (undBtn) { await ctx.toggleUndecided?.(); return; }
      const expBtn = e.target.closest('[data-rep-export-md]');
      if (expBtn && ctx.getReport?.()) {
        const md = exportReportMarkdown(ctx.getReport());
        navigator.clipboard?.writeText(md).then(() => window.StudioToast?.('✓ 活报告 Markdown 已复制')).catch(() => window.StudioToast?.('复制失败'));
        return;
      }
      const decBtn = e.target.closest('[data-rdec]');
      if (decBtn) {
        decBtn.disabled = true;
        try {
          await api(`/api/projects/${ctx.pid}/action`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'report.decide',
              args: {
                reportId: ctx.rid,
                blockId: decBtn.dataset.rdec,
                rowId: decBtn.dataset.rrow || '',
                choice: decBtn.dataset.rchoice || '',
                verdict: decBtn.dataset.rver || 'accepted',
              },
            }),
          });
          await reload();
          window.StudioToast?.(lbl('✓ 拍板已保存并回写 studio_feedback', '✓ Decision saved to studio_feedback'));
        } catch (err) {
          window.StudioToast?.('拍板失败：' + err.message);
        } finally {
          decBtn.disabled = false;
        }
      }
    });
    root.addEventListener('submit', async (e) => {
      const form = e.target.closest('[data-rann-form]');
      if (!form) return;
      e.preventDefault();
      const { pid, rid } = getCtx();
      const text = (form.elements.text.value || '').trim();
      if (!text || !pid || !rid) return;
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        await api(`/api/projects/${pid}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'report.annotate',
            args: { reportId: rid, blockId: form.dataset.rannForm, text },
          }),
        });
        form.elements.text.value = '';
        await reload();
        window.StudioToast?.(lbl('💬 块级批注已回写 studio_feedback', '💬 Annotation saved to studio_feedback'));
      } catch (err) {
        window.StudioToast?.('批注失败：' + err.message);
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  let curPid = null, curRid = null, diffMode = false, onlyUndecided = false, catalogMode = false, listCache = [], curReportObj = null;
  function openPanel(pid, targetRid) {
    curPid = pid;
    curRid = targetRid || curRid;
    diffMode = false;
    catalogMode = false;
    const panel = document.getElementById('report-panel');
    if (!panel) return;
    panel.classList.remove('hidden');
    loadPanel();
  }
  function openCatalog(pid) {
    curPid = pid || curPid;
    catalogMode = true;
    const panel = document.getElementById('report-panel');
    if (!panel) return;
    panel.classList.remove('hidden');
    loadPanel();
  }
  function closePanel() {
    document.getElementById('report-panel')?.classList.add('hidden');
  }
  async function loadPanel() {
    if (!curPid && !catalogMode) return;
    const side = document.getElementById('rep-side');
    const main = document.getElementById('rep-main');
    const sub = document.getElementById('rep-sub');
    if (!side || !main) return;

    try {
      const res = curPid ? await api(`/api/projects/${curPid}/reports`) : { reports: [] };
      listCache = res.reports || [];
    } catch { listCache = []; }

    if (sub) sub.textContent = catalogMode
      ? lbl('100 项交接蓝图库', '100-item handoff blueprint')
      : `${listCache.length} ${lbl('份原生声明式活报告', 'declarative Living Reports')}`;

    const catBtnHtml = `<button class="rep-nav-item rep-cat-nav ${catalogMode ? 'on' : ''}" data-open-catalog="1"><b>📋 ${lbl('100 项交接蓝图库', '100 Handoff Blueprints')}</b><small>${lbl('游戏 · 小说 · 工程 · 协作', 'Game · Novel · Eng · Collab')}</small></button>`;
    side.innerHTML = catBtnHtml + listCache.map((r) => `
      <button class="rep-nav-item ${!catalogMode && r.id === curRid ? 'on' : ''}" data-pick-rep="${esc(r.id)}">
        <b>${esc(r.title)}</b>
        <small>v${r.version} · ${r.blockCount} ${lbl('块', 'blocks')} · ${r.decisionCount} ${isEn() ? (r.decisionCount === 1 ? 'decision' : 'decisions') : '拍板'}</small>
      </button>`).join('');

    if (catalogMode) {
      await renderCatalogView(main, curPid);
      return;
    }
    if (!listCache.length) {
      main.innerHTML = `<div style="padding:36px 20px;text-align:center;color:var(--muted)">
        <b style="color:var(--ink);font-size:15px">${lbl('还没有活报告', 'No Living Reports yet')}</b>
        <p style="margin:8px 0 14px;font-size:12.5px">${lbl('点左侧「100 项交接蓝图库」可一键生成，或让 Agent 调用 studio_report {op:"publish"}。', 'Pick the 100-item blueprint on the left or call studio_report.')}</p>
        <button class="rep-btn ok on" data-open-catalog="1">${lbl('打开 100 项交接蓝图库', 'Open 100-Item Blueprint')}</button>
      </div>`;
      return;
    }
    if (!curRid || !listCache.some((r) => r.id === curRid)) curRid = listCache[0].id;
    try {
      const detail = await api(`/api/projects/${curPid}/reports/${encodeURIComponent(curRid)}`);
      curReportObj = detail.report;
      let diffData = null;
      if (diffMode) {
        try { diffData = (await api(`/api/projects/${curPid}/reports/${encodeURIComponent(curRid)}/diff`)).diff; } catch { diffData = null; }
      }
      renderReportContent(main, curPid, curReportObj, { diffMode, diffData, onlyUndecided });
    } catch (err) {
      main.innerHTML = `<div class="rep-callout warn">${esc(err.message)}</div>`;
    }
  }

  function init() {
    const panel = document.getElementById('report-panel');
    if (!panel) return;
    document.getElementById('rep-close')?.addEventListener('click', closePanel);
    panel.addEventListener('click', (e) => {
      if (e.target === panel) { closePanel(); return; }
      if (e.target.closest('[data-open-catalog]')) { catalogMode = true; loadPanel(); return; }
      const pick = e.target.closest('[data-pick-rep]');
      if (pick) { catalogMode = false; curRid = pick.dataset.pickRep; diffMode = false; loadPanel(); }
    });
    const main = document.getElementById('rep-main');
    if (main) bindReportEvents(main, () => ({
      pid: curPid,
      rid: curRid,
      getReport: () => curReportObj,
      openReportId: async (id) => { catalogMode = false; curRid = id; diffMode = false; await loadPanel(); },
      setDiff: async (on) => { diffMode = on; await loadPanel(); },
      toggleUndecided: async () => { onlyUndecided = !onlyUndecided; await loadPanel(); },
    }), loadPanel);
    window.StudioI18n?.onChange?.(() => {
      if (!panel.classList.contains('hidden')) loadPanel();
    });
  }

  async function mountStandalone(pid, rid) {
    const root = document.getElementById('rep-solo-root');
    if (!root) return;
    let diff = false, und = false, soloRep = null;
    root.innerHTML = `<div class="rep-shell solo"><header class="rep-head"><b>agent studio · ${lbl('活报告', 'Living Report')}</b><span class="rep-sub">${esc(pid)}</span><a class="rep-btn" href="/#p=${encodeURIComponent(pid)}">${lbl('← 返回工作台', '← Back to Studio')}</a></header><div class="rep-body"><div class="rep-main" id="rep-solo-main"></div></div></div>`;
    const main = document.getElementById('rep-solo-main');
    const reload = async () => {
      try {
        const detail = await api(`/api/projects/${pid}/reports/${encodeURIComponent(rid)}`);
        soloRep = detail.report;
        let diffData = null;
        if (diff) { try { diffData = (await api(`/api/projects/${pid}/reports/${encodeURIComponent(rid)}/diff`)).diff; } catch { diffData = null; } }
        renderReportContent(main, pid, soloRep, { diffMode: diff, diffData, onlyUndecided: und, standalone: true });
      } catch (err) {
        main.innerHTML = `<div class="rep-callout warn">${esc(err.message)}</div>`;
      }
    };
    bindReportEvents(main, () => ({
      pid, rid,
      getReport: () => soloRep,
      setDiff: async (on) => { diff = on; await reload(); },
      toggleUndecided: async () => { und = !und; await reload(); },
    }), reload);
    await reload();
  }

  document.addEventListener('DOMContentLoaded', init);
  window.StudioReports = { open: openPanel, openCatalog, close: closePanel, mountStandalone };
})();
