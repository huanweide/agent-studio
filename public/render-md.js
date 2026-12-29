/* agent工作室 · 离线 Markdown / 代码 / 数学公式 / SVG 渲染器（零外部依赖） */
(() => {
  'use strict';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function sanitizeSvg(svgRaw) {
    let s = String(svgRaw || '').trim();
    s = s.replace(/<script[\s\S]*?<\/script>/gi, '');
    s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
    s = s.replace(/<(?:iframe|object|embed|animate|set)\b[^>]*\/?>/gi, '');
    s = s.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    s = s.replace(/(?:href|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*'|[^"'\s>]*&#\d+;[^"'\s>]*)/gi, '');
    return s;
  }

  const GREEK = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ',
    eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ',
    nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ',
    phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    infty: '∞', sum: '∑', prod: '∏', int: '∫', partial: '∂', nabla: '∇',
    pm: '±', mp: '∓', times: '×', cdot: '·', div: '÷', ast: '∗',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼',
    to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', mapsto: '↦', implies: '⇒', iff: '⇔', impliedby: '⇐',
    in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', forall: '∀', exists: '∃',
    ldots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱', therefore: '∴', because: '∵',
    angle: '∠', perp: '⊥', parallel: '∥', degree: '°', circ: '°', prime: '′',
  };

  function readBraced(str, idx) {
    if (str[idx] !== '{') return null;
    let depth = 0, i = idx;
    while (i < str.length) {
      if (str[i] === '{') depth++;
      else if (str[i] === '}') { depth--; if (depth === 0) return { content: str.slice(idx + 1, i), end: i + 1 }; }
      i++;
    }
    return { content: str.slice(idx + 1), end: str.length };
  }

  function texToHtmlInner(raw) {
    let s = String(raw || '').trim();
    // Handle \frac{a}{b} iteratively (supports nesting)
    const replaceFrac = (input) => {
      let out = '', i = 0;
      while (i < input.length) {
        if (input.startsWith('\\frac', i) && (input[i + 5] === '{' || input[i + 5] === ' ')) {
          let j = i + 5;
          while (input[j] === ' ') j++;
          const num = readBraced(input, j);
          if (num) {
            let k = num.end;
            while (input[k] === ' ') k++;
            const den = readBraced(input, k);
            if (den) {
              out += `<span class="m-frac"><span class="m-num">${texToHtmlInner(num.content)}</span><span class="m-den">${texToHtmlInner(den.content)}</span></span>`;
              i = den.end;
              continue;
            }
          }
        }
        out += input[i++];
      }
      return out;
    };
    s = replaceFrac(s);

    // Handle \sqrt{x} iteratively (supports nested braces like \sqrt{\dot{x}^2+\dot{y}^2})
    const replaceSqrt = (input) => {
      let out = '', i = 0;
      while (i < input.length) {
        if (input.startsWith('\\sqrt', i) && (input[i + 5] === '{' || input[i + 5] === ' ')) {
          let j = i + 5;
          while (input[j] === ' ') j++;
          const rad = readBraced(input, j);
          if (rad) {
            out += `<span class="m-sqrt">√<span class="m-rad">${texToHtmlInner(rad.content)}</span></span>`;
            i = rad.end;
            continue;
          }
        }
        out += input[i++];
      }
      return out;
    };
    s = replaceSqrt(s);
    // Handle \text{...}, \mathrm{...}, \mathbf{...}, \hat{x}, \bar{x}
    s = s.replace(/\\(?:text|mathrm)\{([^{}]+)\}/g, (_, a) => `<span class="m-rm">${esc(a)}</span>`);
    s = s.replace(/\\mathbf\{([^{}]+)\}/g, (_, a) => `<b class="m-bf">${esc(a)}</b>`);
    // Handle \vec{x}, \dot{x}, \ddot{x}, \hat{x}, \bar{x}
    s = s.replace(/\\vec\{([^{}]+)\}/g, (_, a) => `<span class="m-vec">${texToHtmlInner(a)}</span>`);
    s = s.replace(/\\ddot\{([^{}]+)\}/g, (_, a) => `<span class="m-ddot">${texToHtmlInner(a)}</span>`);
    s = s.replace(/\\dot\{([^{}]+)\}/g, (_, a) => `<span class="m-dot">${texToHtmlInner(a)}</span>`);
    s = s.replace(/\\(?:hat|bar)\{([^{}]+)\}/g, (_, a) => `<span class="m-over">${texToHtmlInner(a)}</span>`);
    s = s.replace(/\\\|/g, '|');
    s = s.replace(/\\left([(\[{|])/g, '$1').replace(/\\right([)\]}|])/g, '$1');
    s = s.replace(/\\(log|ln|sin|cos|tan|exp|max|min|lim|arg|Pr|Var|Cov)\b/g, '<span class="m-rm">$1</span>');
    s = s.replace(/\\([A-Za-z]+)/g, (m, cmd) => (GREEK[cmd] ? GREEK[cmd] : esc(cmd)));
    s = s.replace(/\\[,;:! ]/g, ' ');

    // Subscripts and superscripts (braced or single char incl. greek)
    s = s.replace(/\^\{([^{}]+)\}/g, (_, a) => `<sup>${a}</sup>`);
    s = s.replace(/_\{([^{}]+)\}/g, (_, a) => `<sub>${a}</sub>`);
    s = s.replace(/\^([A-Za-z0-9′*+\-α-ωΑ-Ω°])/g, '<sup>$1</sup>');
    s = s.replace(/_([A-Za-z0-9α-ωΑ-Ω])/g, '<sub>$1</sub>');
    return s;
  }

  function texToHtml(raw) {
    // 入口强制转义尖括号防止任意参数（如 \vec{<img ...>}、x^{<img ...>}）造成 XSS；同时兼容已被外层 esc() 转义过的字符串
    const safe = String(raw || '').trim().replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const masked = safe.replace(/\\_/g, '\x00US\x00');
    return texToHtmlInner(masked).replace(/\x00US\x00/g, '_');
  }

  function renderInline(raw) {
    const placeholders = [];
    const hold = (html) => {
      const id = `\x00H${placeholders.length}\x00`;
      placeholders.push(html);
      return id;
    };

    let s = String(raw ?? '');
    // Inline code first
    s = s.replace(/`([^`\n]+)`/g, (_, code) => hold(`<code>${esc(code)}</code>`));
    // Inline math: $...$ or \(...\)
    s = s.replace(/\\\((.+?)\\\)/g, (_, m) => hold(`<span class="md-math">${texToHtml(esc(m))}</span>`));
    s = s.replace(/(^|[^\\])\$([^\n$]+?)\$/g, (_, pre, m) => `${pre}${hold(`<span class="md-math">${texToHtml(esc(m))}</span>`)}`);

    s = esc(s);
    // Links [text](url)
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    // Bold / Italic / Strike
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');

    return s.replace(/\x00H(\d+)\x00/g, (_, i) => placeholders[Number(i)] || '');
  }

  function render(mdText) {
    const src = String(mdText ?? '').replace(/\r\n?/g, '\n');
    if (!src.trim()) return '';

    const blocks = [];
    const holdBlock = (html) => {
      const token = `\n\x00B${blocks.length}\x00\n`;
      blocks.push(html);
      return token;
    };

    let work = src;

    // 1. Fenced code blocks (```svg ...``` becomes rendered figure, others become copyable code block)
    work = work.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const l = (lang || '').toLowerCase();
      if (l === 'svg' && /<svg[\s>]/i.test(code)) {
        return holdBlock(`<div class="md-svg">${sanitizeSvg(code)}</div>`);
      }
      const clean = code.replace(/\n$/, '');
      const label = l ? `<span class="md-code-lang">${esc(l)}</span>` : '<span>代码</span>';
      return holdBlock(`<div class="md-code-wrap"><div class="md-code-head">${label}<button type="button" class="md-copy" data-copy-code="1">复制</button></div><pre><code>${esc(clean)}</code></pre></div>`);
    });

    // 2. Standalone <svg>...</svg> blocks
    work = work.replace(/<svg\b[\s\S]*?<\/svg>/gi, (m) => holdBlock(`<div class="md-svg">${sanitizeSvg(m)}</div>`));

    // 3. Block math $$...$$ and \[...\]
    work = work.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => holdBlock(`<div class="md-math-block">${texToHtml(esc(m))}</div>`));
    work = work.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => holdBlock(`<div class="md-math-block">${texToHtml(esc(m))}</div>`));

    // 4. Parse line by line
    const lines = work.split('\n');
    const out = [];
    let i = 0;

    const isTableSep = (ln) => /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(ln);
    const splitRow = (ln) => ln.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

    while (i < lines.length) {
      const ln = lines[i];
      if (!ln.trim()) { i++; continue; }

      const bm = ln.trim().match(/^\x00B(\d+)\x00$/);
      if (bm) { out.push(blocks[Number(bm[1])] || ''); i++; continue; }

      // Heading
      const hm = ln.match(/^(#{1,4})\s+(.+)$/);
      if (hm) {
        const lvl = hm[1].length;
        out.push(`<h${lvl}>${renderInline(hm[2])}</h${lvl}>`);
        i++; continue;
      }

      // Horizontal rule
      if (/^\s*(?:---+|===+|\*\*\*+)\s*$/.test(ln)) { out.push('<hr>'); i++; continue; }

      // Table
      if (ln.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const heads = splitRow(ln);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim() && !/^\x00B/.test(lines[i].trim())) {
          rows.push(splitRow(lines[i]));
          i++;
        }
        out.push(
          `<div class="md-table-wrap"><table><thead><tr>${heads.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>` +
          `<tbody>${rows.map((r) => `<tr>${heads.map((_, ci) => `<td>${renderInline(r[ci] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
        );
        continue;
      }

      // Blockquote
      if (/^\s*>\s?/.test(ln)) {
        const ql = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          ql.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        out.push(`<blockquote>${ql.map((x) => renderInline(x)).join('<br>')}</blockquote>`);
        continue;
      }

      // Unordered / Ordered list
      if (/^\s*[-*•]\s+/.test(ln)) {
        const items = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push(`<li>${renderInline(lines[i].replace(/^\s*[-*•]\s+/, ''))}</li>`);
          i++;
        }
        out.push(`<ul>${items.join('')}</ul>`);
        continue;
      }
      if (/^\s*\d+\.\s+/.test(ln)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(`<li>${renderInline(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
          i++;
        }
        out.push(`<ol>${items.join('')}</ol>`);
        continue;
      }

      // Paragraph (accumulate until blank line or block starter)
      const pl = [ln];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^\x00B\d+\x00$/.test(lines[i].trim()) &&
        !/^(#{1,4})\s+/.test(lines[i]) &&
        !/^\s*>\s?/.test(lines[i]) &&
        !/^\s*[-*•]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !/^\s*(?:---+|===+|\*\*\*+)\s*$/.test(lines[i]) &&
        !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))
      ) {
        pl.push(lines[i]);
        i++;
      }
      out.push(`<p>${pl.map((x) => renderInline(x)).join('<br>')}</p>`);
    }

    return out.join('');
  }

  (typeof window !== 'undefined' ? window : globalThis).StudioMD = { render, texToHtml };
  (typeof window !== 'undefined' ? window : globalThis).StudioMath = { texToHtml, renderInline };
})();
