// agent工作室 · 「一键看板」：切屏 → 适应全板 → 截图 → 输出白板标注清单（Markdown）
// 用法：node agent.mjs board <项目> [--room=id|名称] [--zone=分区名子串] [--out=文件.png] [--width=1440] [--height=900] [--no-shot] [--maxlen=160]
// 设计目的（斯瑞 2026-12-20 复盘）：
//   给斯瑞看项目成果的默认动作只有两件：① 白板截图 ② 白板上的标注清单。
//   以前每次手拼 studio_open + 一张张 item.add + 手工排版 + 单独开浏览器截图，8 分钟起步；现在一条命令 10 秒内出图出清单。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

export function resolvePlaywright() {
  const candidates = [process.env.PLAYWRIGHT_PATH, 'playwright-core', path.join(os.homedir(), 'node_modules', 'playwright-core', 'index.js')].filter(Boolean);
  for (const c of candidates) { try { return require(c); } catch { /* next */ } }
  throw new Error('找不到 playwright-core（可设 PLAYWRIGHT_PATH）。加 --no-shot 可跳过截图，只出标注清单。');
}

export function resolveBrowserPath() {
  if (process.env.BROWSER_PATH && fs.existsSync(process.env.BROWSER_PATH)) return process.env.BROWSER_PATH;
  const candidates = process.platform === 'win32'
    ? [
        path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      ]
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  return candidates.find((p) => fs.existsSync(p));
}

const oneLine = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
};
export function itemLabel(it, maxlen = 160) {
  const kindTag = { note: '便签', image: '图', svg: '导图', preview: '原型', link: '链接' }[it.kind] || it.kind;
  const verdict = it.review === 'kept' ? ' ✓保留' : it.review === 'rejected' ? ' ✗删除' : '';
  const title = it.title || it.caption || it.text || '';
  return `[${kindTag}${verdict}] ${oneLine(title, maxlen)}`;
}
export function itemInsideZone(it, z) {
  const cx = it.x + (it.w || 240) / 2;
  const cy = it.y + 60;
  return cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h;
}

/** 斯瑞的处置结论（item.review）：kept 保留 / rejected 删除 / pending 待定。必须出现在清单里——看不到就是失职。 */
export function reviewSummary(items) {
  const kept = items.filter((i) => i.review === 'kept');
  const rejected = items.filter((i) => i.review === 'rejected');
  const pending = items.filter((i) => i.review === 'pending');
  return { kept, rejected, pending };
}

/** 从项目 state 生成「白板标注清单」Markdown（纯函数，便于测试） */
export function buildBoardDigest(state, roomId, opts = {}) {
  const maxlen = opts.maxlen || 160;
  const room = state.rooms.find((r) => r.id === roomId) || state.rooms[0];
  const items = (room.items || []).filter((i) => !i.deleted);
  const zones = [...(room.zones || [])].sort((a, b) => a.y - b.y || a.x - b.x);
  const assigned = new Map();
  for (const it of items) {
    const z = zones.find((zz) => itemInsideZone(it, zz));
    if (z) { if (!assigned.has(z.id)) assigned.set(z.id, []); assigned.get(z.id).push(it); }
  }
  const out = [];
  out.push(`# 白板 · ${state.project?.name || state.name || ''}｜${room.name}（${items.length} 张卡）`);
  const rv = reviewSummary(items);
  if (rv.kept.length || rv.rejected.length || rv.pending.length) {
    out.push(`\n> 斯瑞已处置：✓ 保留 ${rv.kept.length} 张 · ✗ 删除 ${rv.rejected.length} 张 · 待定 ${rv.pending.length} 张`);
    if (rv.rejected.length) out.push(`> ✗ 删除：${rv.rejected.map((i) => oneLine(i.title || i.caption || i.text || '', 40)).join('；')}`);
  }
  for (const z of zones) {
    out.push(`\n## ${z.name}`);
    for (const it of assigned.get(z.id) || []) out.push(`- ${itemLabel(it, maxlen)}`);
  }
  const loose = items.filter((it) => !zones.some((z) => itemInsideZone(it, z)));
  if (loose.length) { out.push(`\n## （未分区）`); for (const it of loose) out.push(`- ${itemLabel(it, maxlen)}`); }
  const marks = (room.marks || []).filter((m) => (m.status || 'open') === 'open');
  if (marks.length) {
    out.push(`\n## 斯瑞的批注（${marks.length} 条，待处理）`);
    for (const m of marks) {
      const anchor = (room.items || []).find((i) => i.id === (m.anchor && m.anchor.itemId));
      const verdict = anchor && anchor.review === 'kept' ? '（卡片已标 ✓保留）' : anchor && anchor.review === 'rejected' ? '（卡片已标 ✗删除）' : '';
      const replied = (m.replies || []).length ? `〔已回 ${m.replies.length} 条〕` : '〔未回〕';
      out.push(`- 钉在「${oneLine((anchor && (anchor.title || anchor.caption || anchor.text)) || '（画布）', 28)}」${verdict}${replied}：${oneLine(m.text, 100000)}`);
    }
  }
  return out.join('\n');
}

/** 完整执行：切屏、适应、截图、输出摘要。全部用 HTTP + Playwright，不依赖 MCP 往返。 */
export async function runBoard(ref, flags = {}, { BASE = process.env.STUDIO_URL || 'http://127.0.0.1:8780', AUTHOR = 'CLI' } = {}) {
  const getJson = async (p) => {
    const r = await fetch(BASE + p, { headers: { Accept: 'application/json' } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status} ${p}`);
    return j;
  };
  const postJson = async (p, body) => {
    const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status} ${p}`);
    return j;
  };
  const { projects } = await getJson('/api/studio');
  const list = projects.filter((p) => !p.error);
  let p = list.find((x) => x.id === ref);
  if (!p) {
    const m = list.filter((x) => (x.name || '').includes(ref || ''));
    if (m.length === 1) p = m[0];
    else if (m.length > 1) throw new Error(`项目名「${ref}」匹配到多个：${m.map((x) => x.id).join(' / ')}，请写 id`);
  }
  if (!p) throw new Error(`找不到项目「${ref}」`);
  const stRes = await getJson(`/api/projects/${p.id}/state`);
  const state = stRes.state || stRes;
  // 选房间：--room 可以是 id、名称片段；否则当前工作区；否则第一个工作区画布
  let room = null;
  if (flags.room) room = state.rooms.find((r) => r.id === flags.room || (r.name || '').includes(String(flags.room)));
  if (!room) room = state.rooms.find((r) => r.id === (state.ui && state.ui.activeRoom));
  if (!room) room = state.rooms.find((r) => (r.kind === 'canvas') && r.section !== 'learn') || state.rooms[0];
  if (!room) throw new Error('项目里没有任何房间');
  // 1) 切屏：把斯瑞的侧边栏画面切到项目 + 房间
  await postJson('/api/open', { projectId: p.id, roomId: room.id, openView: false, launchBrowser: false, author: AUTHOR });
  // 2) 相机：整板适应，或飞到某个分区
  let zone = null;
  if (flags.zone) {
    zone = (room.zones || []).find((z) => z.name.includes(String(flags.zone)) || z.id === flags.zone);
    if (!zone) throw new Error(`房间「${room.name}」里没找到分区「${flags.zone}」；现有：${(room.zones || []).map((z) => z.name).join(' / ')}`);
    await postJson(`/api/projects/${p.id}/agent`, { action: 'view.focusZone', args: { zoneId: zone.id }, author: AUTHOR });
  } else {
    await postJson(`/api/projects/${p.id}/agent`, { action: 'view.fit', args: {}, author: AUTHOR });
  }
  // 3) 标注清单
  const digest = buildBoardDigest({ ...state, project: { name: p.name } }, room.id, { maxlen: Number(flags.maxlen) || 160 });
  let shotPath = null, shotNote = '';
  if (!flags['no-shot'] && !flags.noShot) {
    try {
      const { chromium } = resolvePlaywright();
      const executablePath = resolveBrowserPath();
      if (!executablePath) throw new Error('找不到本地 Edge/Chrome，可设 BROWSER_PATH');
      const outDir = path.join(ROOT, 'studio-data', 'boards');
      fs.mkdirSync(outDir, { recursive: true });
      const suffix = flags.zone ? '-zone' : '';
      shotPath = flags.out ? path.resolve(String(flags.out)) : path.join(outDir, `${p.id}-${room.id}${suffix}.png`);
      const browser = await chromium.launch({ executablePath, headless: true });
      try {
        const vw = Number(flags.width) || 1440, vh = Number(flags.height) || 900;
        const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: Number(flags.dpr) || 1 });
        const page = await ctx.newPage();
        await page.goto(`${BASE}/#p=${p.id}&r=${room.id}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForSelector('#brand-name', { timeout: 15000 });
        // 等画面渲染完：项目名对上 + 至少一张卡
        await page.waitForFunction((nm) => (document.getElementById('brand-name')?.textContent || '').includes(nm), p.name, { timeout: 15000 }).catch(() => {});
        await page.waitForSelector('.card[data-id]', { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(1100);
        await page.screenshot({ path: shotPath });
        shotNote = `白板截图: ${shotPath}`;
      } finally { await browser.close(); }
    } catch (e) {
      shotNote = `⚠ 截图失败（${String(e.message || e).slice(0, 160)}）——标注清单仍可用`;
    }
  }
  return { project: { id: p.id, name: p.name }, room: { id: room.id, name: room.name }, url: `${BASE}/#p=${p.id}&r=${room.id}`, shotPath, shotNote, digest };
}
