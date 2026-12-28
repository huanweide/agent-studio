/* agent工作室 · 原生 Declarative Living Report 渲染引擎（零依赖，支持独立页 /report/:pid/:rid 与主台弹窗） */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function api(url, opts) {
    const r = await fetch(url, opts);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  function renderChart(series, unit) {
    const list = Array.isArray(series) ? series : [];
    const max = Math.max(1, ...list.map((x) => Number(x.value) || 0));
    const w = 520, h = 128, pad = 28, bw = Math.max(26, Math.min(72, Math.floor((w - pad * 2) / Math.max(1, list.length) - 16)));
    const step = (w - pad * 2) / Math.max(1, list.length);
    const bars = list.map((d, i) => {
      const val = Number(d.value) || 0;
      const bh = Math.max(4, Math.round((val / max) * 76));
      const x = Math.round(pad + i * step + (step - bw) / 2);
      const y = 96 - bh;
      const fill = i === list.length - 1 ? '#059669' : '#4F46E5';
      return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="6" fill="${fill}" opacity="0.9"></rect>
        <text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" font-size="10.5" fill="currentColor" font-weight="600">${esc(val)}${esc(unit || '')}</text>
        <text x="${x + bw / 2}" y="114" text-anchor="middle" font-size="10.5" fill="#6B7280">${esc(d.label)}</text>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;max-width:560px;display:block;overflow:visible">${bars}<line x1="${pad}" y1="96" x2="${w - pad}" y2="96" stroke="#E5E7EB"/></svg>`;
  }

  function blockBodyHtml(b, report) {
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
        return `<div class="rep-tbl-wrap"><table class="rep-tbl">
          <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}<th>拍板</th></tr></thead>
          <tbody>${(b.rows || []).map((row, idx) => {
            const rid = row.id || `r${idx + 1}`;
            const d = decs[`${b.id}::${rid}`];
            const cls = d ? `dec-${d.verdict}` : '';
            return `<tr class="${cls}">${(row.cells || []).map((c) => `<td>${esc(c)}</td>`).join('')}
              <td style="white-space:nowrap">
                <button class="rep-btn ok ${d?.verdict === 'accepted' ? 'on' : ''}" data-rdec="${esc(b.id)}" data-rrow="${esc(rid)}" data-rver="accepted">✓ 采纳</button>
                <button class="rep-btn bad ${d?.verdict === 'rejected' ? 'on' : ''}" data-rdec="${esc(b.id)}" data-rrow="${esc(rid)}" data-rver="rejected">✕ 退回</button>
              </td></tr>`;
          }).join('')}</tbody></table></div>`;
      }
      case 'diff-viewer':
        return `<div>
          <div class="rep-curtain" data-curtain="${esc(b.id)}">
            <div class="before"><span>${esc(b.beforeLabel || '旧版')}</span><span>${esc(b.beforeSummary || '')}</span></div>
            <div class="after"><span>${esc(b.afterLabel || '新版')}</span><span>${esc(b.afterSummary || '')}</span></div>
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
        return `<div class="rep-callout ${esc(b.level || 'success')}">${esc(b.text || '')}</div>`;
      case 'param-sandbox': {
        const min = Number(b.min ?? 0), max = Number(b.max ?? 100), val = Number(b.value ?? min);
        return `<div style="display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;align-items:center;gap:10px">
            <span>${esc(b.label || '参数')}</span>
            <input type="range" min="${min}" max="${max}" value="${val}" style="flex:1;accent-color:#4F46E5" data-ps-range="${esc(b.id)}">
            <b data-ps-val="${esc(b.id)}">${esc(val)}${esc(b.unit || '')}</b>
          </div>
          ${b.formula ? `<div style="font-family:var(--font-mono);font-size:11.5px;color:var(--muted)">估算模型：${esc(b.formula)}</div>` : ''}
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
            ${(b.options || ['采纳方案', '退回修改']).map((opt) => `
              <button class="rep-btn ok ${d?.choice === opt ? 'on' : ''}" data-rdec="${esc(b.id)}" data-rchoice="${esc(opt)}" data-rver="accepted">${esc(opt)}</button>
            `).join('')}
            <button class="rep-btn bad ${d?.verdict === 'rejected' ? 'on' : ''}" data-rdec="${esc(b.id)}" data-rver="rejected">✕ 退回</button>
          </div>
          ${d ? `<div style="font-size:11.5px;color:var(--ok)">已拍板：${esc(d.choice || d.verdict)} · ${esc(d.by || '')}</div>` : ''}
        </div>`;
      }
      default:
        return `<p style="margin:0;line-height:1.65;font-size:13px">${esc(b.text || '')}</p>`;
    }
  }

  function renderReportContent(container, pid, report, opts = {}) {
    const anns = report.annotations || [];
    const diffMode = !!opts.diffMode;
    const diffData = opts.diffData || null;

    let bodyHtml = '';
    if (diffMode && diffData) {
      const items = [
        ...diffData.added.map((x) => ({ cls: 'add', lbl: '+ 新增', x })),
        ...diffData.modified.map((x) => ({ cls: 'mod', lbl: '~ 修改', x })),
        ...diffData.removed.map((x) => ({ cls: 'rem', lbl: '- 删除', x })),
      ];
      bodyHtml = items.length
        ? items.map(({ cls, lbl, x }) => `<div class="rep-diff-card ${cls}"><div><b>${esc(x.title)}</b><div style="font-size:11.5px;color:var(--muted)">区块 ${esc(x.id)} · ${esc(x.type)}</div></div><span class="rep-type-tag">${lbl}</span></div>`).join('')
        : '<div style="color:var(--muted);padding:16px">这两个版本内容完全一致。</div>';
    } else {
      bodyHtml = (report.blocks || []).map((b) => {
        const bAnns = anns.filter((a) => a.blockId === b.id);
        return `<section class="rep-block" data-block="${esc(b.id)}">
          <div class="rep-block-h">
            <h3>${esc(b.title || b.type)}</h3>
            <span class="rep-type-tag">${esc(b.type)}</span>
          </div>
          ${blockBodyHtml(b, report)}
          ${bAnns.length ? `<div class="rep-anns">${bAnns.map((a) => `<div class="rep-ann">💬 <b>${esc(a.author)}</b>：${esc(a.text)}</div>`).join('')}</div>` : ''}
          <form class="rep-ann-row" data-rann-form="${esc(b.id)}">
            <input name="text" placeholder="给这块留一句批注（直接回写 studio_feedback）…" aria-label="块级批注">
            <button class="rep-btn" type="submit">贴批注</button>
          </form>
        </section>`;
      }).join('');
    }

    container.innerHTML = `
      <div class="rep-top-bar">
        <div>
          <h2>${esc(report.title)}</h2>
          <div class="rep-meta">版本 v${report.version || 1} · 作者 ${esc(report.author || 'Agent')} · ${(report.blocks || []).length} 个原生区块</div>
        </div>
        <div class="rep-tools">
          <button class="rep-btn ${!diffMode ? 'on' : ''}" data-rep-mode="view">阅读与拍板</button>
          <button class="rep-btn ${diffMode ? 'on' : ''}" data-rep-mode="diff">版本 Diff</button>
          ${!opts.standalone ? `<a class="rep-btn" href="/report/${encodeURIComponent(pid)}/${encodeURIComponent(report.id)}" target="_blank" rel="noopener">↗ 独立页</a>` : ''}
        </div>
      </div>
      ${bodyHtml}`;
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
        const lbl = root.querySelector(`[data-ps-val="${pr.dataset.psRange}"]`);
        if (lbl) lbl.textContent = pr.value + (lbl.textContent.replace(/^[\d.-]+/, ''));
      }
    });
    root.addEventListener('click', async (e) => {
      const { pid, rid, setDiff } = getCtx();
      if (!pid || !rid) return;
      const modeBtn = e.target.closest('[data-rep-mode]');
      if (modeBtn) { await setDiff(modeBtn.dataset.repMode === 'diff'); return; }
      const decBtn = e.target.closest('[data-rdec]');
      if (decBtn) {
        await api(`/api/projects/${pid}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'report.decide',
            args: {
              reportId: rid,
              blockId: decBtn.dataset.rdec,
              rowId: decBtn.dataset.rrow || '',
              choice: decBtn.dataset.rchoice || '',
              verdict: decBtn.dataset.rver || 'accepted',
            },
          }),
        });
        await reload();
        window.StudioToast?.('✓ 拍板已保存并回写 studio_feedback');
      }
    });
    root.addEventListener('submit', async (e) => {
      const form = e.target.closest('[data-rann-form]');
      if (!form) return;
      e.preventDefault();
      const { pid, rid } = getCtx();
      const text = (form.elements.text.value || '').trim();
      if (!text || !pid || !rid) return;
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
      window.StudioToast?.('💬 块级批注已回写 studio_feedback');
    });
  }

  let curPid = null, curRid = null, diffMode = false, listCache = [];
  function openPanel(pid, targetRid) {
    curPid = pid;
    curRid = targetRid || curRid;
    diffMode = false;
    const panel = document.getElementById('report-panel');
    if (!panel) return;
    panel.classList.remove('hidden');
    loadPanel();
  }
  function closePanel() {
    document.getElementById('report-panel')?.classList.add('hidden');
  }
  async function loadPanel() {
    if (!curPid) return;
    const side = document.getElementById('rep-side');
    const main = document.getElementById('rep-main');
    const sub = document.getElementById('rep-sub');
    const res = await api(`/api/projects/${curPid}/reports`);
    listCache = res.reports || [];
    if (sub) sub.textContent = `${listCache.length} 份原生声明式活报告`;
    if (!listCache.length) {
      side.innerHTML = '';
      main.innerHTML = `<div style="padding:36px 20px;text-align:center;color:var(--muted)">
        <b style="color:var(--ink);font-size:15px">还没有活报告</b>
        <p style="margin:8px 0 0;font-size:12.5px">Agent 调用 <code>studio_report {op:"publish"}</code> 后，这里会自动渲染可交互的原生组件报告，告别死板的裸 HTML。</p>
      </div>`;
      return;
    }
    if (!curRid || !listCache.some((r) => r.id === curRid)) curRid = listCache[0].id;
    side.innerHTML = listCache.map((r) => `
      <button class="rep-nav-item ${r.id === curRid ? 'on' : ''}" data-pick-rep="${esc(r.id)}">
        <b>${esc(r.title)}</b>
        <small>v${r.version} · ${r.blockCount} 块 · ${r.decisionCount} 拍板</small>
      </button>`).join('');
    const detail = await api(`/api/projects/${curPid}/reports/${encodeURIComponent(curRid)}`);
    let diffData = null;
    if (diffMode) {
      try { diffData = (await api(`/api/projects/${curPid}/reports/${encodeURIComponent(curRid)}/diff`)).diff; } catch { diffData = null; }
    }
    renderReportContent(main, curPid, detail.report, { diffMode, diffData });
  }

  function init() {
    const panel = document.getElementById('report-panel');
    if (!panel) return;
    document.getElementById('rep-close')?.addEventListener('click', closePanel);
    panel.addEventListener('click', (e) => {
      if (e.target === panel) { closePanel(); return; }
      const pick = e.target.closest('[data-pick-rep]');
      if (pick) { curRid = pick.dataset.pickRep; diffMode = false; loadPanel(); }
    });
    const main = document.getElementById('rep-main');
    if (main) bindReportEvents(main, () => ({
      pid: curPid,
      rid: curRid,
      setDiff: async (on) => { diffMode = on; await loadPanel(); },
    }), loadPanel);
  }

  async function mountStandalone(pid, rid) {
    const root = document.getElementById('rep-solo-root');
    if (!root) return;
    let diff = false;
    root.innerHTML = `<div class="rep-shell solo"><header class="rep-head"><b>agent studio · 活报告</b><span class="rep-sub">${esc(pid)}</span><a class="rep-btn" href="/#p=${encodeURIComponent(pid)}">← 返回工作台</a></header><div class="rep-body"><div class="rep-main" id="rep-solo-main"></div></div></div>`;
    const main = document.getElementById('rep-solo-main');
    const reload = async () => {
      const detail = await api(`/api/projects/${pid}/reports/${encodeURIComponent(rid)}`);
      let diffData = null;
      if (diff) { try { diffData = (await api(`/api/projects/${pid}/reports/${encodeURIComponent(rid)}/diff`)).diff; } catch { diffData = null; } }
      renderReportContent(main, pid, detail.report, { diffMode: diff, diffData, standalone: true });
    };
    bindReportEvents(main, () => ({ pid, rid, setDiff: async (on) => { diff = on; await reload(); } }), reload);
    await reload();
  }

  document.addEventListener('DOMContentLoaded', init);
  window.StudioReports = { open: openPanel, close: closePanel, mountStandalone };
})();
