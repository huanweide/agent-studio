// art.mjs — 程序化「意象图」生成器（无外部依赖、确定性、可动）
// 主题：sketch 墨线概念草图 | ui 着陆页示意 | poster 海报版式
// 说明：这是演示用途的矢量占位图，不是 AI 生图。接真模型时替换 server.mjs 的 makeArt 调用即可。

function rng(seed) {
  let s = ((seed * 2654435761) >>> 0) || 7;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
const f = (n) => Math.round(n * 10) / 10;

// ---------- sketch: 墨线巨人/机器人意象草图 ----------
function sketch(seed, opts = {}) {
  const rand = rng(seed + 13 + (opts.variant || 0) * 97);
  const v = ((opts.variant || 0) % 4 + 4) % 4;
  const W = 220, H = 232;
  const INK = '#26221E', PAPER = '#F2EEE2';
  let grain = '';
  for (let i = 0; i < 40; i++) {
    grain += `<circle cx="${f(rand() * W)}" cy="${f(rand() * H)}" r="${f(0.4 + rand() * 1.1)}" fill="#8A7F6A" opacity="${f(0.04 + rand() * 0.05)}"/>`;
  }
  const cx = 110 + (rand() - 0.5) * 10;
  const sw = [27, 29, 34, 40][v] + rand() * 3;       // 半肩宽
  const hw = [18, 19, 31, 23][v] + rand() * 3;       // 半胯宽
  const torso = [56, 60, 50, 54][v];
  const headR = [12.5, 12.5, 13.5, 11.5][v] + rand() * 1.2;
  const headY = [62, 54, 76, 60][v];
  const sy = headY + headR + 9;
  const hy = sy + torso;
  const ground = 224;
  const stance = [12, 12, 16, 10][v];
  const lean = (rand() - 0.5) * 6;

  // 地面投影 + 排线
  let groundSvg = `<ellipse cx="${f(cx)}" cy="${ground + 2}" rx="${f(sw + 34)}" ry="9" fill="${INK}" opacity="0.10"/>`;
  for (let i = -5; i <= 5; i++) {
    groundSvg += `<line x1="${f(cx + i * (sw + 22) / 5 - 8)}" y1="${f(ground + 6)}" x2="${f(cx + i * (sw + 22) / 5 + 8)}" y2="${f(ground + 6)}" stroke="${INK}" stroke-width="1" opacity="0.18"/>`;
  }

  // 腿 / 烟腿
  let legs = '';
  const smokeLegs = v === 1;
  if (smokeLegs) {
    for (let i = 0; i < 4; i++) {
      const x0 = cx - hw + 4 + i * (hw * 2 - 8) / 3;
      const drift = (rand() - 0.5) * 26;
      const yEnd = ground - 4 - rand() * 8;
      legs += `<path d="M${f(x0)} ${f(hy - 2)} C ${f(x0 - 8 + drift)} ${f(hy + 26)} ${f(x0 + 16 + drift)} ${f(hy + 44)} ${f(x0 + drift)} ${f(yEnd - 14)} C ${f(x0 - 8 + drift)} ${f(yEnd + 2)} ${f(x0 + 10 + drift)} ${f(yEnd + 4)} ${f(x0 + 6 + drift)} ${f(yEnd - 10)}" fill="none" stroke="${INK}" stroke-width="${f(2.6 + rand() * 1.4)}" stroke-linecap="round" opacity="0.82">` +
        `<animate attributeName="opacity" values="0.55;0.9;0.55" dur="${f(2.6 + i * 0.5)}s" repeatCount="indefinite"/></path>`;
    }
  } else {
    for (const side of [-1, 1]) {
      const hx0 = cx + side * hw * 0.52;
      const fx = cx + side * (stance + 9) + lean * 0.4;
      const kx = cx + side * (stance * 0.85 + 4) + side * 4;
      const ky = hy + (ground - 10 - hy) * 0.5;
      legs += `<path d="M${f(hx0 - side * 9)} ${f(hy - 4)} L${f(kx - side * 7.5)} ${f(ky)} L${f(kx + side * 6.5)} ${f(ky)} L${f(hx0 + side * 8)} ${f(hy - 4)} Z" fill="${INK}"/>`;
      legs += `<path d="M${f(kx - side * 7)} ${f(ky)} L${f(fx - side * 6)} ${f(ground - 8)} L${f(fx + side * 6.5)} ${f(ground - 8)} L${f(kx + side * 6.5)} ${f(ky)} Z" fill="${INK}"/>`;
      legs += `<path d="M${f(fx - side * 11)} ${f(ground - 8)} Q ${f(fx)} ${f(ground - 15)} ${f(fx + side * 12)} ${f(ground - 6)} L ${f(fx + side * 12)} ${f(ground)} L ${f(fx - side * 10)} ${f(ground)} Z" fill="${INK}"/>`;
    }
  }

  // 躯干（肩→胯的墨块）
  const torsoPath = `M${f(cx - sw)} ${f(sy)} C ${f(cx - sw - 6)} ${f(sy + torso * 0.34)} ${f(cx - hw - 7)} ${f(sy + torso * 0.72)} ${f(cx - hw)} ${f(hy)} ` +
    `L ${f(cx + hw)} ${f(hy)} C ${f(cx + hw + 7)} ${f(sy + torso * 0.72)} ${f(cx + sw + 6)} ${f(sy + torso * 0.34)} ${f(cx + sw)} ${f(sy)} ` +
    `C ${f(cx + sw * 0.5)} ${f(sy - 9)} ${f(cx - sw * 0.5)} ${f(sy - 9)} ${f(cx - sw)} ${f(sy)} Z`;
  let body = `<path d="${torsoPath}" fill="${INK}"/>`;
  // 躯干内的高光褶（纸色细线）
  body += `<path d="M${f(cx - sw * 0.45)} ${f(sy + 12)} Q ${f(cx - sw * 0.62)} ${f(sy + torso * 0.5)} ${f(cx - hw * 0.5)} ${f(hy - 10)}" fill="none" stroke="${PAPER}" stroke-width="1.3" opacity="0.30" stroke-linecap="round"/>`;
  body += `<path d="M${f(cx + sw * 0.2)} ${f(sy + 16)} Q ${f(cx + sw * 0.46)} ${f(sy + torso * 0.48)} ${f(cx + hw * 0.62)} ${f(hy - 8)}" fill="none" stroke="${PAPER}" stroke-width="1.1" opacity="0.22" stroke-linecap="round"/>`;
  body += `<path d="M${f(cx - 4)} ${f(sy + torso * 0.32)} Q ${f(cx - 10)} ${f(sy + torso * 0.6)} ${f(cx - 2)} ${f(hy - 14)}" fill="none" stroke="${PAPER}" stroke-width="1" opacity="0.18" stroke-linecap="round"/>`;

  // 手臂
  const armDefs = [
    { L: { ex: cx - sw - 11, ey: sy + torso * 0.48, hx: cx - sw - 5, hy: sy + torso * 0.96 },
      R: { ex: cx + sw + 11, ey: sy + torso * 0.48, hx: cx + sw + 6, hy: sy + torso * 0.96 } },
    { L: { ex: cx - sw - 10, ey: sy + torso * 0.55, hx: cx - sw - 4, hy: sy + torso * 0.98 },
      R: { ex: cx + sw + 13, ey: sy + torso * 0.24, hx: cx + sw + 23, hy: sy - 16 } },
    { L: { ex: cx - sw - 17, ey: sy + torso * 0.44, hx: cx - sw - 31, hy: sy + torso * 0.56 },
      R: { ex: cx + sw + 17, ey: sy + torso * 0.44, hx: cx + sw + 31, hy: sy + torso * 0.56 } },
    { L: { ex: cx - sw - 13, ey: sy + torso * 0.3, hx: cx - sw - 10, hy: sy - 6 },
      R: { ex: cx + sw + 10, ey: sy + torso * 0.6, hx: cx + sw + 2, hy: sy + torso * 1.0 } },
  ][v];
  const limb = (x1, y1, x2, y2, w1, w2) => {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    return `M${f(x1 + nx * w1)} ${f(y1 + ny * w1)} L${f(x2 + nx * w2)} ${f(y2 + ny * w2)} L${f(x2 - nx * w2)} ${f(y2 - ny * w2)} L${f(x1 - nx * w1)} ${f(y1 - ny * w1)} Z`;
  };
  let arms = '';
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1;
    const sx0 = cx + s * (sw - 4), sy0 = sy + 9;
    const a = armDefs[side];
    arms += `<path d="${limb(sx0, sy0, a.ex, a.ey, 9, 7.2)}" fill="${INK}"/>`;
    arms += `<path d="${limb(a.ex, a.ey, a.hx, a.hy, 7, 5.4)}" fill="${INK}"/>`;
    arms += `<circle cx="${f(a.hx)}" cy="${f(a.hy)}" r="7" fill="${INK}"/>`;
  }

  // 头顶发髻 + 角
  const head = `<circle cx="${f(cx)}" cy="${f(headY)}" r="${f(headR)}" fill="${INK}"/>` +
    `<circle cx="${f(cx)}" cy="${f(headY - headR - 3)}" r="4" fill="${INK}"/>` +
    `<circle cx="${f(cx - 4)}" cy="${f(headY - 1)}" r="1.4" fill="${PAPER}"/>` +
    `<circle cx="${f(cx + 4)}" cy="${f(headY - 1)}" r="1.4" fill="${PAPER}"/>`;
  let horns = '';
  if (v === 1 || v === 3) {
    horns += `<path d="M${f(cx - 7)} ${f(headY - headR + 3)} Q ${f(cx - 15)} ${f(headY - headR - 12)} ${f(cx - 23)} ${f(headY - headR - 7)}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
    horns += `<path d="M${f(cx + 7)} ${f(headY - headR + 3)} Q ${f(cx + 15)} ${f(headY - headR - 12)} ${f(cx + 23)} ${f(headY - headR - 7)}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
    horns += `<path d="M${f(cx - 5)} ${f(headY + headR - 2)} Q ${f(cx)} ${f(headY + headR + 12)} ${f(cx + 6)} ${f(headY + headR - 1)}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>`;
  }

  // 锁链（v1 举手的那个）
  let chain = '';
  if (v === 1) {
    const a = armDefs.R;
    const p0x = a.hx, p0y = a.hy, p2x = a.hx + 24, p2y = a.hy + 44, p1x = a.hx - 14, p1y = a.hy - 16;
    for (let i = 1; i <= 12; i++) {
      const t = i / 12, x = (1 - t) * (1 - t) * p0x + 2 * (1 - t) * t * p1x + t * t * p2x, y = (1 - t) * (1 - t) * p0y + 2 * (1 - t) * t * p1y + t * t * p2y;
      chain += i % 2 === 0
        ? `<circle cx="${f(x)}" cy="${f(y)}" r="3.2" fill="${INK}"/>`
        : `<circle cx="${f(x)}" cy="${f(y)}" r="3" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>`;
    }
    chain = `<g>${chain}<animateTransform attributeName="transform" type="rotate" values="-2 ${f(p0x)} ${f(p0y)};2 ${f(p0x)} ${f(p0y)};-2 ${f(p0x)} ${f(p0y)}" dur="3.4s" repeatCount="indefinite"/></g>`;
  }

  // 飘动烟气
  let wisps = '';
  if (v === 2 || v === 3) {
    wisps += `<path d="M${f(cx - sw - 6)} ${f(sy + 6)} q -14 -10 -6 -22 q 8 -8 2 -18" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity="0.4"><animate attributeName="opacity" values="0.2;0.55;0.2" dur="3.2s" repeatCount="indefinite"/></path>`;
    wisps += `<path d="M${f(cx + sw + 4)} ${f(sy + torso - 8)} q 16 -6 10 -20 q -4 -10 6 -16" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" opacity="0.35"><animate attributeName="opacity" values="0.5;0.15;0.5" dur="3.8s" repeatCount="indefinite"/></path>`;
  }

  // 动势线
  let motion = '';
  if (v !== 0) {
    motion += `<path d="M${f(cx - sw - 26)} ${f(sy + 20)} l -12 6 M${f(cx - sw - 24)} ${f(sy + 32)} l -10 8" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity="0.35"/>`;
    motion += `<path d="M${f(cx + sw + 18)} ${f(hy - 18)} l 12 -4 M${f(cx + sw + 16)} ${f(hy - 8)} l 10 2" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity="0.3"/>`;
  }

  // 绘制顺序：地面/烟气 → 腿 → 躯干 → 手臂 → 锁链 → 头 → 角 → 动势线
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${PAPER}"/>${grain}${groundSvg}` +
    `<g>` +
    `<animateTransform attributeName="transform" type="translate" values="0 0; 0 -2.4; 0 0" dur="${f(3.4 + rand())}s" repeatCount="indefinite"/>` +
    `${wisps}${legs}${body}${arms}${chain}${head}${horns}${motion}` +
    `</g></svg>`;
}

// ---------- ui: 着陆页示意 ----------
function ui(seed, opts = {}) {
  const rand = rng(seed + 7);
  const v = ((opts.variant || 0) % 4 + 4) % 4;
  const W = 300, H = 200;
  const pal = [
    { bg: '#FBF3E4', ink: '#2B2118', sub: '#8A7A66', accent: '#C4472D', soft: '#F1E2C8', btn: '#2B2118', btnT: '#FFF8EC' },
    { bg: '#0F1830', ink: '#F5F7FF', sub: '#8FA0C4', accent: '#D8F25B', soft: '#1B2947', btn: '#D8F25B', btnT: '#0F1830' },
    { bg: '#F4F1EA', ink: '#141414', sub: '#6B6B6B', accent: '#141414', soft: '#E4DED2', btn: '#C4472D', btnT: '#FFFFFF' },
    { bg: '#FFFFFF', ink: '#111827', sub: '#6B7280', accent: '#2563EB', soft: '#EEF4FF', btn: '#111827', btnT: '#FFFFFF' },
  ][v];
  const title = opts.title || ['把复杂的事', '变简单'];
  const kicker = opts.kicker || ['效率工具', '新版本'].join(' · ');
  const font = `font-family="'Microsoft YaHei','PingFang SC','Noto Sans SC',sans-serif"`;
  let s = `<rect width="${W}" height="${H}" rx="10" fill="${pal.bg}"/>`;
  // 浏览器顶栏
  s += `<rect x="0" y="0" width="${W}" height="20" rx="10" fill="${pal.soft}"/><rect x="0" y="10" width="${W}" height="10" fill="${pal.soft}"/>`;
  s += `<circle cx="14" cy="10" r="2.6" fill="#E57373"/><circle cx="23" cy="10" r="2.6" fill="#F2C94C"/><circle cx="32" cy="10" r="2.6" fill="#6FCF97"/>`;
  s += `<rect x="78" y="5" width="120" height="10" rx="5" fill="${pal.bg}" opacity="0.75"/>`;
  s += `<text x="138" y="12.5" font-size="6.5" fill="${pal.sub}" text-anchor="middle" ${font}>app.example.com</text>`;
  // 导航
  s += `<rect x="16" y="30" width="9" height="9" rx="2.5" fill="${pal.accent}"/>`;
  s += `<rect x="110" y="33" width="22" height="3.5" rx="1.7" fill="${pal.sub}" opacity="0.7"/><rect x="140" y="33" width="22" height="3.5" rx="1.7" fill="${pal.sub}" opacity="0.7"/><rect x="170" y="33" width="22" height="3.5" rx="1.7" fill="${pal.sub}" opacity="0.7"/>`;
  s += `<rect x="242" y="28" width="42" height="13" rx="6.5" fill="${pal.btn}"/><text x="263" y="37" font-size="6.5" fill="${pal.btnT}" text-anchor="middle" ${font}>免费试用</text>`;

  const cta = (x, y, label) => `<rect x="${x}" y="${y}" width="64" height="18" rx="9" fill="${pal.btn}"/><text x="${x + 32}" y="${y + 12}" font-size="8" fill="${pal.btnT}" text-anchor="middle" font-weight="600" ${font}>${label}</text>`;
  const artCard = (x, y, w, h) => {
    const dx = (rand() * 8 - 4).toFixed(1);
    return `<g transform="translate(${x} ${y})">` +
      `<rect width="${w}" height="${h}" rx="8" fill="${pal.soft}"/>` +
      `<g><animateTransform attributeName="transform" type="translate" values="0 0; ${dx} -4; 0 0" dur="4.2s" repeatCount="indefinite"/>` +
      `<circle cx="${f(w * 0.7)}" cy="${f(h * 0.36)}" r="${f(h * 0.26)}" fill="${pal.accent}"/>` +
      `<rect x="${f(w * 0.14)}" y="${f(h * 0.52)}" width="${f(w * 0.42)}" height="${f(h * 0.3)}" rx="6" fill="${pal.ink}" opacity="0.88"/>` +
      `<rect x="${f(w * 0.2)}" y="${f(h * 0.58)}" width="${f(w * 0.2)}" height="4" rx="2" fill="${pal.bg}" opacity="0.8"/>` +
      `<rect x="${f(w * 0.2)}" y="${f(h * 0.68)}" width="${f(w * 0.28)}" height="4" rx="2" fill="${pal.bg}" opacity="0.5"/>` +
      `</g></g>`;
  };

  if (v === 0) {
    // 左文右图
    s += `<rect x="16" y="58" width="58" height="9" rx="4.5" fill="${pal.accent}" opacity="0.16"/><text x="45" y="64.5" font-size="6" fill="${pal.accent}" text-anchor="middle" font-weight="600" ${font}>${kicker}</text>`;
    s += `<text x="16" y="90" font-size="22" font-weight="700" fill="${pal.ink}" ${font}>${title[0]}</text>`;
    s += `<text x="16" y="116" font-size="22" font-weight="700" fill="${pal.ink}" ${font}>${title[1] || ''}</text>`;
    s += `<rect x="16" y="128" width="112" height="4" rx="2" fill="${pal.sub}" opacity="0.45"/><rect x="16" y="137" width="84" height="4" rx="2" fill="${pal.sub}" opacity="0.3"/>`;
    s += cta(16, 152, '立即体验');
    s += artCard(168, 54, 116, 118);
  } else if (v === 1) {
    // 居中深色
    s += `<circle cx="60" cy="150" r="58" fill="${pal.accent}" opacity="0.08"/><circle cx="240" cy="80" r="44" fill="${pal.accent}" opacity="0.08"/>`;
    s += `<g><animateTransform attributeName="transform" type="translate" values="0 0; 0 -5; 0 0" dur="4s" repeatCount="indefinite"/>` +
      `<circle cx="248" cy="62" r="16" fill="${pal.accent}" opacity="0.9"/><circle cx="48" cy="120" r="22" fill="${pal.accent}" opacity="0.25"/></g>`;
    s += `<text x="150" y="76" font-size="10" fill="${pal.accent}" text-anchor="middle" font-weight="600" letter-spacing="1" ${font}>${kicker}</text>`;
    s += `<text x="150" y="102" font-size="20" font-weight="700" fill="${pal.ink}" text-anchor="middle" ${font}>${title[0]}，${title[1] || ''}</text>`;
    s += `<rect x="82" y="114" width="136" height="4" rx="2" fill="${pal.sub}" opacity="0.5"/>`;
    s += `<rect x="118" y="132" width="64" height="18" rx="9" fill="${pal.btn}"/><text x="150" y="144" font-size="8" fill="${pal.btnT}" text-anchor="middle" font-weight="600" ${font}>立即体验</text>`;
    s += `<rect x="70" y="160" width="160" height="30" rx="8" fill="${pal.soft}"/><rect x="82" y="170" width="60" height="4" rx="2" fill="${pal.sub}" opacity="0.5"/><rect x="82" y="179" width="94" height="4" rx="2" fill="${pal.sub}" opacity="0.3"/>`;
  } else if (v === 2) {
    // 杂志封面
    s += `<rect x="16" y="52" width="180" height="2.5" fill="${pal.ink}"/>`;
    s += `<text x="16" y="88" font-size="27" font-weight="800" fill="${pal.ink}" letter-spacing="-0.5" ${font}>${title[0]}</text>`;
    s += `<text x="16" y="117" font-size="27" font-weight="800" fill="${pal.accent}" ${font}>${title[1] || ''}</text>`;
    s += `<text x="18" y="134" font-size="7" fill="${pal.sub}" ${font}>${kicker} — ${'本期专题'}</text>`;
    s += artCard(196, 56, 88, 122);
    s += `<rect x="16" y="152" width="152" height="4" rx="2" fill="${pal.sub}" opacity="0.45"/><rect x="16" y="161" width="118" height="4" rx="2" fill="${pal.sub}" opacity="0.3"/>`;
    s += cta(16, 172, '读读看');
  } else {
    // 极简留白
    s += `<text x="150" y="78" font-size="19" font-weight="700" fill="${pal.ink}" text-anchor="middle" ${font}>${title[0]}，${title[1] || ''}</text>`;
    s += `<text x="150" y="96" font-size="8" fill="${pal.sub}" text-anchor="middle" ${font}>${kicker}</text>`;
    s += `<rect x="46" y="116" width="208" height="28" rx="14" fill="${pal.soft}" stroke="${pal.accent}" stroke-width="1.2"/>`;
    s += `<text x="62" y="133.5" font-size="8" fill="${pal.sub}" ${font}>把要处理的事写在这里…</text>`;
    s += `<g><animateTransform attributeName="transform" type="translate" values="0 0; 3 0; 0 0" dur="2.6s" repeatCount="indefinite"/>` +
      `<rect x="222" y="120" width="28" height="20" rx="10" fill="${pal.accent}"/><path d="M231 130 h10 m-4 -4 l4 4 l-4 4" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    s += `<rect x="78" y="162" width="64" height="18" rx="9" fill="none" stroke="${pal.ink}" stroke-width="1" opacity="0.25"/><rect x="158" y="162" width="64" height="18" rx="9" fill="none" stroke="${pal.ink}" stroke-width="1" opacity="0.25"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

// ---------- poster: 海报版式 ----------
function poster(seed, opts = {}) {
  const rand = rng(seed + 3);
  const v = ((opts.variant || 0) % 4 + 4) % 4;
  const W = 200, H = 272;
  const pal = [
    { bg: '#EDE6D8', ink: '#1C1A17', accent: '#C4472D', sub: '#6E6557', light: '#F7F1E4' },
    { bg: '#13213F', ink: '#F1F4FF', accent: '#F0B429', sub: '#8FA0C4', light: '#1D3159' },
    { bg: '#E86A33', ink: '#1C1A17', accent: '#F5E6C8', sub: '#5A2A12', light: '#F0A26E' },
    { bg: '#F5F2EC', ink: '#161616', accent: '#E86A33', sub: '#7A7468', light: '#E7E1D6' },
  ][v];
  const title = opts.title || ['夜航', '新章'];
  const font = `font-family="'Microsoft YaHei','PingFang SC','Noto Sans SC',sans-serif"`;
  let s = `<rect width="${W}" height="${H}" fill="${pal.bg}"/>`;
  if (v === 0) {
    s += `<circle cx="152" cy="62" r="34" fill="${pal.accent}"/>`;
    s += `<g><animateTransform attributeName="transform" type="translate" values="0 0; 0 -4; 0 0" dur="4.5s" repeatCount="indefinite"/>` +
      `<path d="M0 196 L200 150 L200 272 L0 272 Z" fill="${pal.ink}"/>` +
      `<path d="M24 232 C 56 206 92 220 122 200 C 148 184 170 190 186 178" fill="none" stroke="${pal.bg}" stroke-width="3" opacity="0.35"/></g>`;
    s += `<text x="16" y="90" font-size="42" font-weight="800" fill="${pal.ink}" ${font}>${title[0]}</text>`;
    s += `<text x="16" y="136" font-size="42" font-weight="800" fill="${pal.accent}" ${font}>${title[1] || ''}</text>`;
    s += `<text x="16" y="24" font-size="7" fill="${pal.sub}" letter-spacing="1.5" ${font}>品牌周边 · 系列 01</text>`;
    s += `<text x="16" y="256" font-size="7" fill="${pal.bg}" ${font}>限定周边 · 2026 冬季</text>`;
  } else if (v === 1) {
    s += `<g><animateTransform attributeName="transform" type="translate" values="0 0; 6 0; 0 0" dur="5s" repeatCount="indefinite"/>` +
      `<polygon points="0,176 200,120 200,152 0,208" fill="${pal.accent}"/><polygon points="0,214 200,158 200,170 0,226" fill="${pal.accent}" opacity="0.5"/></g>`;
    s += `<text x="16" y="70" font-size="34" font-weight="800" fill="${pal.ink}" ${font}>${title[0]}</text>`;
    s += `<text x="16" y="106" font-size="34" font-weight="800" fill="${pal.ink}" ${font}>${title[1] || ''}</text>`;
    s += `<circle cx="160" cy="52" r="18" fill="none" stroke="${pal.accent}" stroke-width="3"/>`;
    s += `<path d="M150 52 l7 7 l13 -14" fill="none" stroke="${pal.accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    s += `<text x="16" y="240" font-size="18" font-weight="700" fill="${pal.ink}" ${font}>冷一点，慢一点。</text>`;
    s += `<text x="16" y="258" font-size="7" fill="${pal.sub}" letter-spacing="1" ${font}>LIMITED GOODS · WINTER 2026</text>`;
  } else if (v === 2) {
    s += `<rect x="0" y="0" width="200" height="272" fill="${pal.bg}"/>`;
    s += `<circle cx="100" cy="96" r="54" fill="${pal.accent}" opacity="0.9"/>`;
    s += `<g><animateTransform attributeName="transform" type="translate" values="0 0; 0 -3; 0 0" dur="4s" repeatCount="indefinite"/>` +
      `<path d="M100 48 c14 0 24 10 24 26 l0 30 c0 20 12 30 12 46 l-72 0 c0 -16 12 -26 12 -46 l0 -30 c0 -16 10 -26 24 -26 z" fill="${pal.ink}"/>` +
      `<circle cx="100" cy="34" r="11" fill="${pal.ink}"/>` +
      `<circle cx="95" cy="32" r="2" fill="${pal.bg}"/><circle cx="105" cy="32" r="2" fill="${pal.bg}"/>` +
      `<path d="M86 72 q14 12 28 0" fill="none" stroke="${pal.bg}" stroke-width="2" stroke-linecap="round" opacity="0.6"/></g>`;
    s += `<text x="100" y="214" font-size="38" font-weight="800" fill="${pal.ink}" text-anchor="middle" ${font}>${title[0]} ${title[1] || ''}</text>`;
    s += `<text x="100" y="236" font-size="7.5" fill="${pal.sub}" text-anchor="middle" letter-spacing="1" ${font}>新系列周边 · 2026 冬 · 限量发售</text>`;
  } else {
    for (let i = 1; i < 6; i++) s += `<line x1="${i * 33.3}" y1="0" x2="${i * 33.3}" y2="272" stroke="${pal.sub}" stroke-width="0.6" opacity="0.35"/>`;
    for (let j = 1; j < 8; j++) s += `<line x1="0" y1="${j * 34}" x2="200" y2="${j * 34}" stroke="${pal.sub}" stroke-width="0.6" opacity="0.35"/>`;
    s += `<rect x="26" y="26" width="148" height="220" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="1.4"/>`;
    s += `<text x="40" y="64" font-size="28" font-weight="800" fill="${pal.ink}" ${font}>${title[0]}</text>`;
    s += `<text x="40" y="96" font-size="28" font-weight="800" fill="${pal.accent}" ${font}>${title[1] || ''}</text>`;
    s += `<rect x="40" y="114" width="120" height="1.2" fill="${pal.ink}"/>`;
    s += `<rect x="40" y="130" width="86" height="4" rx="2" fill="${pal.sub}" opacity="0.6"/><rect x="40" y="140" width="110" height="4" rx="2" fill="${pal.sub}" opacity="0.35"/><rect x="40" y="150" width="70" height="4" rx="2" fill="${pal.sub}" opacity="0.35"/>`;
    s += `<g><animateTransform attributeName="transform" type="translate" values="0 0; 0 -3; 0 0" dur="3.6s" repeatCount="indefinite"/>` +
      `<rect x="112" y="176" width="48" height="48" fill="${pal.accent}"/><rect x="122" y="186" width="28" height="28" fill="none" stroke="${pal.bg}" stroke-width="2"/></g>`;
    s += `<text x="40" y="232" font-size="7" fill="${pal.sub}" letter-spacing="1" ${font}>ANNUAL EDITION / NO.04</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

export function renderArt(theme, opts = {}) {
  if (theme === 'ui') return ui(opts.seed ?? 1, opts);
  if (theme === 'poster') return poster(opts.seed ?? 1, opts);
  return sketch(opts.seed ?? 1, opts);
}

// 图卡比例：给定主题与宽度，算高度（含 46px 说明区）
export function cardSize(theme, w = 220) {
  if (theme === 'ui') return { w, h: Math.round(w * 200 / 300) + 46 };
  if (theme === 'poster') return { w, h: Math.round(w * 272 / 200) + 46 };
  return { w, h: Math.round(w * 232 / 220) + 46 };
}
