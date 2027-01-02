// agent工作室 · 零依赖静态质量与门面排版检查（npm run lint）
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
let passed = 0;
let failed = 0;

function ok(label, detail = '') {
  passed += 1;
  console.log(`✓ ${label}${detail ? ' — ' + detail : ''}`);
}
function fail(label, detail = '') {
  failed += 1;
  console.error(`✗ ${label}${detail ? ' — ' + detail : ''}`);
}

function collectFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules', 'studio-data', 'dist', '.tmp'].includes(ent.name)) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) collectFiles(p, exts, out);
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(p);
  }
  return out;
}

function readImageSize(filePath) {
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png' && buf.length >= 24 && buf.toString('ascii', 1, 4) === 'PNG') {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (ext === '.gif' && buf.length >= 10 && buf.toString('ascii', 0, 3) === 'GIF') {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
  if (ext === '.svg') {
    const txt = buf.toString('utf8');
    const vb = txt.match(/viewBox=["'][\d.\s-]+?([\d.]+)\s+([\d.]+)["']/i);
    if (vb) return { width: Number(vb[1]), height: Number(vb[2]) };
  }
  return null;
}

// 1. 全量 JS/MJS 语法检查
const codeFiles = [
  'server.mjs', 'agent.mjs', 'mcp.mjs',
  ...collectFiles(path.join(ROOT, 'lib'), ['.mjs', '.js']).map((p) => path.relative(ROOT, p)),
  ...collectFiles(path.join(ROOT, 'public'), ['.js']).map((p) => path.relative(ROOT, p)),
  ...collectFiles(path.join(ROOT, 'scripts'), ['.mjs']).map((p) => path.relative(ROOT, p)),
].filter((p) => fs.existsSync(path.join(ROOT, p)));

const syntaxErrors = [];
for (const rel of codeFiles) {
  try {
    execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'pipe' });
  } catch (e) {
    syntaxErrors.push(`${rel}: ${e.stderr?.toString('utf8').trim() || e.message}`);
  }
}
if (syntaxErrors.length === 0) ok('JS/MJS 语法检查', `${codeFiles.length} 个文件全部通过`);
else fail('JS/MJS 语法检查', syntaxErrors.join('; '));

// 2. 版本号与工具规格一致性
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const ver = pkg.version;
const serverSrc = fs.readFileSync(path.join(ROOT, 'server.mjs'), 'utf8');
const mcpSrc = fs.readFileSync(path.join(ROOT, 'mcp.mjs'), 'utf8');
const serverVer = serverSrc.match(/const VERSION = '([^']+)'/)?.[1];
const mcpVer = mcpSrc.match(/serverInfo:\s*\{\s*name:\s*'agent-studio',\s*version:\s*'([^']+)'/)?.[1];

if (serverVer === ver && mcpVer === ver) ok('版本号一致性', `package.json / server.mjs / mcp.mjs 均为 v${ver}`);
else fail('版本号一致性', `package=${ver}, server=${serverVer}, mcp=${mcpVer}`);

if (!mcpSrc.includes('5 个项目模板')) ok('MCP 工具描述未过期', '无旧版 5 模板文案');
else fail('MCP 工具描述未过期', 'mcp.mjs 仍包含「5 个项目模板」');

// 3. 个人本机路径与疑似凭据扫描
const banWinPath = ['C:', 'Users', 'Administrator'].join('\\\\');
const banPosixPath = ['C:', 'Users', 'Administrator'].join('/');
const secretPatterns = [
  { name: 'GitHub PAT', re: /\bgh[po]_[A-Za-z0-9]{20,}/ },
  { name: 'OpenAI/Anthropic Key', re: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { name: 'Bearer Token', re: /Bearer\s+[A-Za-z0-9._-]{24,}/ },
];
const scanDirs = [
  ...codeFiles,
  'README.md', 'README.en.md', 'SPEC.md',
  ...collectFiles(path.join(ROOT, 'skills'), ['.md']).map((p) => path.relative(ROOT, p)),
].filter((rel) => fs.existsSync(path.join(ROOT, rel)));

const leakHits = [];
for (const rel of scanDirs) {
  const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  if (txt.includes(banWinPath) || txt.includes(banPosixPath)) leakHits.push(`${rel}: 包含本机个人绝对路径`);
  for (const sp of secretPatterns) {
    if (sp.re.test(txt)) leakHits.push(`${rel}: 疑似包含 ${sp.name}`);
  }
}
if (leakHits.length === 0) ok('零硬编码个人路径与凭据泄漏', `扫描 ${scanDirs.length} 个交付文件`);
else fail('零硬编码个人路径与凭据泄漏', leakHits.join('; '));

// 4. README 链接存在性、版本号与图片排版（禁止横竖图混排 + 竖图需限宽）
const readmeNames = ['README.md', 'README.en.md'].filter((n) => fs.existsSync(path.join(ROOT, n)));
if (readmeNames.length === 0) fail('README 检查', '未找到 README.md');

for (const name of readmeNames) {
  const md = fs.readFileSync(path.join(ROOT, name), 'utf8');

  // 版本徽章核对
  const badgeVer = md.match(/Release-v([0-9]+\.[0-9]+\.[0-9]+)/)?.[1];
  if (badgeVer === ver) ok(`${name} 版本徽章一致`, `v${ver}`);
  else fail(`${name} 版本徽章一致`, `期望 v${ver}，实际=${badgeVer || '缺失'}`);

  // 本地图片与本地相对链接存在性
  const refs = new Set();
  for (const m of md.matchAll(/<img[^>]+src="([^"]+)"/gi)) refs.add(m[1]);
  for (const m of md.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) refs.add(m[1]);
  for (const m of md.matchAll(/\[[^\]]+\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
    if (!/^(https?:|mailto:|#)/i.test(m[1])) refs.add(m[1]);
  }
  const missingRefs = [...refs].filter((r) => !/^(https?:|data:)/i.test(r) && !fs.existsSync(path.join(ROOT, r)));
  if (missingRefs.length === 0) ok(`${name} 本地图片与文件链接有效`, `验证 ${refs.size} 处引用`);
  else fail(`${name} 本地图片与文件链接有效`, `缺失: ${missingRefs.join(', ')}`);

  // 同行横竖图混排与竖图限宽检查
  const layoutIssues = [];
  for (const trMatch of md.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)) {
    const tr = trMatch[1];
    const imgs = [...tr.matchAll(/<img\s+([^>]+)>/gi)];
    if (!imgs.length) continue;
    const dirs = [];
    for (const im of imgs) {
      const attrs = im[1];
      const src = attrs.match(/src="([^"]+)"/i)?.[1];
      if (!src || /^https?:/i.test(src)) continue;
      const full = path.join(ROOT, src);
      if (!fs.existsSync(full)) continue;
      const sz = readImageSize(full);
      if (!sz) continue;
      const orient = sz.width >= sz.height ? 'landscape' : 'portrait';
      dirs.push(`${path.basename(src)}(${sz.width}x${sz.height},${orient})`);
      if (orient === 'portrait' && !/\bwidth\s*=\s*"\d+"/i.test(attrs)) {
        layoutIssues.push(`竖图 ${src} 缺少固定 width 属性`);
      }
    }
    const hasL = dirs.some((d) => d.endsWith('landscape)'));
    const hasP = dirs.some((d) => d.endsWith('portrait)'));
    if (hasL && hasP) {
      layoutIssues.push(`同一 <tr> 混排横图与竖图: ${dirs.join(' | ')}`);
    }
  }
  if (layoutIssues.length === 0) ok(`${name} 图片矩阵排版规范`, '无横竖图混排，竖图已限宽');
  else fail(`${name} 图片矩阵排版规范`, layoutIssues.join('; '));
}

// 5. 前端防缓存与自动热更新闭环检查
const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
const hasServerBust = serverSrc.includes('UI_HASH') && serverSrc.includes('no-store') && serverSrc.includes('?v=${UI_HASH}');
const hasClientReload = appSrc.includes('uiHash') && appSrc.includes('location.reload()');
if (hasServerBust && hasClientReload) {
  ok('前端防缓存与自动热更新闭环', 'UI_HASH + no-store + ?v=hash + poll 自动 reload 就绪');
} else {
  fail('前端防缓存与自动热更新闭环', `server=${hasServerBust}, client=${hasClientReload}`);
}

// 6. 「给斯瑞看板」默认协议（2026-12-20 复盘固化）：CLI + 体检 + 技能里写明，缺一不可
const boardCli = fs.readFileSync(path.join(ROOT, 'agent.mjs'), 'utf8');
const hasBoardCli = boardCli.includes("cmd === 'board'")
  && fs.existsSync(path.join(ROOT, 'scripts', 'board.mjs'))
  && fs.existsSync(path.join(ROOT, 'scripts', 'lint-board.mjs'));
if (hasBoardCli) ok('看板一条龙 CLI', 'agent.mjs board + scripts/board.mjs + scripts/lint-board.mjs');
else fail('看板一条龙 CLI', '缺 cmd board / board.mjs / lint-board.mjs 之一');
const skillMd = fs.readFileSync(path.join(ROOT, 'skills', 'agent-studio', 'SKILL.md'), 'utf8');
const boardMarkers = ['agent.mjs board', '默认展示协议', '白板', '标注', '无边面板', 'CUA', 'lint-board', 'studio_report', 'studio_library', '100 项交接'];
const missBoard = boardMarkers.filter((m) => !skillMd.includes(m));
if (missBoard.length === 0) ok('看板与 v2.1 协议写入 SKILL.md', '含白板/活报告/提示词库/100 项交接');
else fail('看板与 v2.1 协议写入 SKILL.md', '缺标记: ' + missBoard.join(', '));

// 6.2 correct 金字塔治理：check 里的全部测试脚本必须纳入 build-release.ps1 打包列表
const checkCmd = pkg.scripts?.check || '';
const checkScripts = [...checkCmd.matchAll(/scripts\/([A-Za-z0-9_.-]+\.mjs)/g)].map((m) => m[1]);
const releasePs1 = fs.readFileSync(path.join(ROOT, 'scripts', 'build-release.ps1'), 'utf8');
const missInRelease = [...new Set(checkScripts)].filter((f) => !releasePs1.includes(`'${f}'`));
if (missInRelease.length === 0) ok('发布包与 check 测试脚本对齐', `${new Set(checkScripts).size} 个脚本全在 build-release.ps1 中`);
else fail('发布包与 check 测试脚本对齐', `build-release.ps1 缺少: ${missInRelease.join(', ')}（请补入 scripts/build-release.ps1）`);

// 6.3 correct 金字塔治理：暗色激活态防白底白字 + --faint 对比度下限
const v2Css = fs.readFileSync(path.join(ROOT, 'public', 'studio-v2.css'), 'utf8');
const darkRepOnMatches = [...v2Css.matchAll(/html\.theme-dark\s+\.rep-btn\.on\s*\{([^}]*)\}/g)];
const darkRepOnBg = darkRepOnMatches.at(-1)?.[1]?.match(/background\s*:\s*([^;!}]+)/)?.[1]?.trim() || '';
const hasSafeDarkBtn = /^#(4f46e5|4338ca|3730a3|312e81|6366f1|2563eb|1d4ed8|059669|047857)$/i.test(darkRepOnBg);
const faintMatches = [...v2Css.matchAll(/:root\s*\{[^}]*--faint\s*:\s*(#[0-9a-fA-F]{6})/g)];
const rootFaint = faintMatches.at(-1)?.[1] || '';
const faintHexOk = (() => {
  if (!rootFaint) return false;
  const r = parseInt(rootFaint.slice(1, 3), 16) / 255;
  const g = parseInt(rootFaint.slice(3, 5), 16) / 255;
  const b = parseInt(rootFaint.slice(5, 7), 16) / 255;
  const f = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  return (1.05 / (lum + 0.05)) >= 4.5;
})();
if (hasSafeDarkBtn && faintHexOk) ok('暗色激活态与 --faint 对比度守卫', `dark .rep-btn.on=${darkRepOnBg} · --faint=${rootFaint} (≥4.5:1)`);
else fail('暗色激活态与 --faint 对比度守卫', `darkRepOnBg=${darkRepOnBg || '缺失'}, --faint=${rootFaint || '缺失'}（请保证 WCAG AA ≥4.5:1）`);

// 6.5 correct 金字塔治理：单一真相源漂移检查 + 弹窗层级检查 + 禁 process.cwd() 检查
import { UI_ASSETS, MCP_TOOL_NAMES } from '../lib/manifest.mjs';
const indexHtmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const htmlAssets = new Set();
for (const m of indexHtmlSrc.matchAll(/(?:href|src)="\/([A-Za-z0-9_.-]+\.(?:css|js))"/g)) htmlAssets.add(m[1]);
const missingInManifest = [...htmlAssets].filter((f) => !UI_ASSETS.includes(f));
const mcpToolDefs = [...mcpSrc.matchAll(/\{\s*name:\s*'(studio_[a-z_]+)'/g)].map((m) => m[1]);
const extraTools = mcpToolDefs.filter((n) => !MCP_TOOL_NAMES.includes(n));
const missingTools = MCP_TOOL_NAMES.filter((n) => !mcpToolDefs.includes(n));
if (!missingInManifest.length && !extraTools.length && !missingTools.length) {
  ok('单一真相源清单一致', `UI_ASSETS ${UI_ASSETS.length} 项 · MCP_TOOL_NAMES ${MCP_TOOL_NAMES.length} 项`);
} else {
  const parts = [];
  if (missingInManifest.length) parts.push(`index.html 引用未登记 UI_ASSETS: ${missingInManifest.join(', ')}`);
  if (extraTools.length) parts.push(`mcp.mjs 多出未登记工具: ${extraTools.join(', ')}`);
  if (missingTools.length) parts.push(`lib/manifest.mjs 缺少工具: ${missingTools.join(', ')}`);
  fail('单一真相源清单一致', parts.join('；') + '（统一修改 lib/manifest.mjs）');
}

const cssMainSrc = fs.readFileSync(path.join(ROOT, 'public', 'styles.css'), 'utf8');
const overlayZ = Number(cssMainSrc.match(/\.overlay\s*\{[^}]*z-index\s*:\s*(\d+)/)?.[1] || 0);
const copilotZ = Number(cssMainSrc.match(/#copilot\s*\{[^}]*z-index\s*:\s*(\d+)/)?.[1] || 0);
if (overlayZ > copilotZ) {
  ok('弹窗层级高于右侧助手栏', `.overlay(${overlayZ}) > #copilot(${copilotZ})`);
} else {
  fail('弹窗层级高于右侧助手栏', `styles.css 中 .overlay(${overlayZ}) <= #copilot(${copilotZ})，请将 .overlay 提升至 > ${copilotZ} 防止模态弹窗被遮挡`);
}

const testFiles = collectFiles(path.join(ROOT, 'scripts'), ['.mjs']).filter((f) => /-test\.mjs$|verify\.mjs$/.test(f));
const cwdHits = [];
for (const tf of testFiles) {
  const txt = fs.readFileSync(tf, 'utf8');
  if (/\bprocess\.cwd\s*\(\)/.test(txt) && !txt.includes('cwd-allow')) {
    cwdHits.push(path.relative(ROOT, tf));
  }
}
if (!cwdHits.length) ok('测试脚本路径抗工作目录', `扫描 ${testFiles.length} 个测试脚本无 process.cwd()`);
else fail('测试脚本路径抗工作目录', `${cwdHits.join(', ')} 含 process.cwd()，请改用 import.meta.dirname`);

// 7. 默认真实渲染门禁（2026-12-28 固化：默认 lint 必须真渲染，绝不只做静态语法检查）
import vm from 'node:vm';
import os from 'node:os';
import { createRequire } from 'node:module';
const requireCjs = createRequire(import.meta.url);

// 7a. 离线公式渲染引擎单测（防嵌套 \sqrt / \circ / 希腊下标漏网）
try {
  const mdCode = fs.readFileSync(path.join(ROOT, 'public', 'render-md.js'), 'utf8');
  const ctx = { window: {}, globalThis: {} };
  ctx.globalThis = ctx;
  vm.runInNewContext(mdCode, ctx);
  const tex = ctx.window.StudioMath?.texToHtml || ctx.window.StudioMD?.texToHtml;
  const stripTags = (s) => s.replace(/<[^>]+>/g, '');
  const cases = [
    ['\\sqrt{\\dot{x}^2+\\dot{y}^2}', (h) => !stripTags(h).includes('sqrt') && h.includes('√') && h.includes('m-dot')],
    ['30^\\circ=\\frac{\\pi}{6}', (h) => !stripTags(h).includes('circ') && h.includes('°') && h.includes('m-frac')],
    ['a_\\tau=R\\alpha', (h) => !stripTags(h).includes('_') && h.includes('<sub>τ</sub>')],
    ['\\vec{a}_C=2\\vec{\\omega}_e\\times\\vec{v}_r', (h) => !stripTags(h).includes('vec') && h.includes('m-vec') && h.includes('×')],
  ];
  const badCases = [];
  for (const [src, check] of cases) {
    const out = tex(src);
    if (!check(out)) badCases.push(`${src} => ${out}`);
  }
  if (badCases.length === 0) ok('离线公式渲染单测', `${cases.length} 组易漏表达式全部精准渲染`);
  else fail('离线公式渲染单测', badCases.join(' | '));
} catch (e) {
  fail('离线公式渲染单测', e.message);
}

// 线上只读核对；默认渲染样例由临时实例提供，禁止在日常工作区注入视角动作。
import {checkMain} from './check-live.mjs';
import {browserProjects,withTestInstance} from './test-instance.mjs';
if (!process.argv.includes('--no-render') && process.env.CI !== 'true') {
  try {
    const status=await checkMain();
    ok('主实例版本与项目索引', status.version+' · '+status.backendHash+' · '+status.projects+' 个项目');
  } catch(e) {
    fail('主实例版本与项目索引',e.message+'（运行 npm run check:live）');
  }
  const urlArgIdx=process.argv.indexOf('--url');
  const explicit=(urlArgIdx>=0 && process.argv[urlArgIdx+1]) || process.env.LINT_URL;
  async function checkBrowser(targetUrl) {
    let browser;
    try {
      const candidates = [process.env.PLAYWRIGHT_PATH, 'playwright-core', path.join(os.homedir(), 'node_modules', 'playwright-core', 'index.js')].filter(Boolean);
      let pw = null;
      for (const c of candidates) { try { pw = requireCjs(c); break; } catch { /* next */ } }
      if (!pw) throw new Error('找不到 playwright-core');
      const edgeCandidates = [
        process.env.BROWSER_PATH,
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
      ].filter(Boolean);
      const executablePath = edgeCandidates.find((p) => fs.existsSync(p));
      browser = await pw.chromium.launch({ executablePath, headless: true });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const errs = [];
      page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
      page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
      await page.goto(targetUrl, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);

      const report = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('.card[data-id]')];
        const emptyCards = cards.filter((c) => c.innerText.trim().length < 2 && !c.querySelector('img,iframe,svg')).length;
        const mbTexts = [...document.querySelectorAll('.mbn-txt, .pill-title, .pill-sub, .note-head, .note-text, .edge-lbl text')].map((el) => el.textContent || '');
        const leaks = mbTexts.filter((t) => /\$|\\|`|(?:\*\*)|sqrt\{|frac\{|vec\{|dot\{|\bcirc\b/.test(t));
        const badImgs = [...document.querySelectorAll('.mbn-img, .note-thumb img, .svg-stage img, .dr-gallery img')]
          .filter((im) => !im.complete || im.naturalWidth === 0)
          .map((im) => im.getAttribute('src'));
        const clipped = [];
        for (const c of document.querySelectorAll('.mb-card')) {
          const st = c.querySelector('.mb-stage');
          if (!st) continue;
          const sr = st.getBoundingClientRect();
          const hits = [...c.querySelectorAll('.mbn')].filter((n) => {
            const r = n.getBoundingClientRect();
            return r.right > sr.right + 1.5 || r.left < sr.left - 1.5 || r.bottom > sr.bottom + 1.5 || r.top < sr.top - 1.5;
          });
          if (hits.length) clipped.push(`${c.querySelector('.pv-title')?.textContent || c.dataset.id}(${hits.length}节点越界)`);
        }
        return { cardCount: cards.length, mbnCount: mbTexts.length, mathCount: document.querySelectorAll('.mb-math').length, emptyCards, leaks: leaks.slice(0, 5), leakCount: leaks.length, badImgs, clipped };
      });
      await browser.close();

      const problems = [];
      if (errs.length) problems.push(`控制台报错: ${errs.join('; ')}`);
      if (report.cardCount === 0) problems.push('画布渲染卡片数为 0');
      if (report.emptyCards > 0) problems.push(`空卡片 ${report.emptyCards} 张`);
      if (report.leakCount > 0) problems.push(`未渲染公式/语法 ${report.leakCount} 处: ${report.leaks.join(' | ')}`);
      if (report.badImgs.length > 0) problems.push(`失效图片: ${report.badImgs.join(', ')}`);
      if (report.clipped.length > 0) problems.push(`节点裁切越界: ${report.clipped.join(', ')}`);

      if (problems.length === 0) {
        ok('真实浏览器渲染门禁', `${report.cardCount} 卡 / ${report.mbnCount} 节点 / ${report.mathCount} 公式 / 0 报错 / 0 泄漏 / 0 裁切`);
      } else {
        fail('真实浏览器渲染门禁', problems.join('；'));
      }
    } catch (e) {
      if (browser) await browser.close().catch(() => {});
      fail('真实浏览器渲染门禁', e.message);
    }
  }
  if(explicit)await checkBrowser(explicit);
  else await withTestInstance(async ({url})=>{
    const fixture=await browserProjects(url);
    await checkBrowser(url+'/#p='+fixture.main);
  });
}

console.log(`\nLint 完成: ${passed} 通过, ${failed} 失败`);
process.exit(failed > 0 ? 1 : 0);
