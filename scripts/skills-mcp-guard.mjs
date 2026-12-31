// skills/mcp 渐进式披露与描述质量守卫（判别测试：升级前必红、升级后必绿）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MCP_TOOL_NAMES } from '../lib/manifest.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const SKILL = fs.readFileSync(path.join(ROOT, 'skills/agent-studio/SKILL.md'), 'utf8');
const MCP = fs.readFileSync(path.join(ROOT, 'mcp.mjs'), 'utf8');
let passed = 0, failed = 0;
const ok = (label, detail = '') => { passed++; console.log(`✓ ${label}${detail ? ' — ' + detail : ''}`); };
const fail = (label, detail = '') => { failed++; console.error(`✗ ${label}${detail ? ' — ' + detail : ''}`); };

// 1. 三层渐进式披露：SKILL.md body ≤120 行，低频内容外置 references/
const fm = SKILL.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
const desc = (fm ? fm[1] : '').trim();
const body = fm ? fm[2] : '';
const bodyLines = body.trim().split('\n').length;
const refDir = path.join(ROOT, 'skills/agent-studio/references');
const refs = fs.existsSync(refDir) ? fs.readdirSync(refDir).filter((f) => f.endsWith('.md')) : [];
if (bodyLines <= 120) ok('SKILL.md 正文精简', `${bodyLines} 行 ≤120`);
else fail('SKILL.md 正文精简', `${bodyLines} 行 >120（低频内容应外置 references/）`);
if (refs.length >= 3) ok('渐进式披露 references 分层', `${refs.length} 份按需文档: ${refs.join(', ')}`);
else fail('渐进式披露 references 分层', `仅 ${refs.length} 份（需 ≥3 份）`);
const unlinked = refs.filter((f) => !SKILL.includes(`references/${f}`));
if (refs.length && !unlinked.length) ok('references 全部有入口指针', `${refs.length} 份均被主文件引用`);
else fail('references 全部有入口指针', `未引用: ${unlinked.join(', ') || '无'}`);

// 2. frontmatter description 是路由规则（WHAT + WHEN），且 ≤1536 字符
if (desc.length > 0 && desc.length <= 1536 && /当需要|Use when/.test(desc)) {
  ok('description 路由规则', `${desc.length} 字符，含触发条件`);
} else fail('description 路由规则', `${desc.length} 字符，需 ≤1536 且含「当需要/Use when」`);

// 3. 看板与 v2.1 主协议标记仍留在主文件（不因外置而丢失）
const markers = ['agent.mjs board', '默认展示协议', '白板', '标注', '无边面板', 'CUA', 'lint-board', 'studio_report', 'studio_library', '100 项交接'];
const miss = markers.filter((m) => !SKILL.includes(m));
if (!miss.length) ok('主协议标记留驻主文件', `${markers.length} 项齐全`);
else fail('主协议标记留驻主文件', `缺失: ${miss.join(', ')}`);

// 4. MCP 工具描述：全中文、长度收敛 80–320、单一真相源一致
const defs = [...MCP.matchAll(/\{\s*name:\s*'(studio_[a-z_]+)',\s*description:\s*'([^']*)'/g)].map((m) => ({ name: m[1], desc: m[2] }));
const names = defs.map((d) => d.name);
const sameNames = names.length === MCP_TOOL_NAMES.length && names.every((n) => MCP_TOOL_NAMES.includes(n));
if (sameNames) ok('MCP 工具与 manifest 一致', `${names.length} 项`);
else fail('MCP 工具与 manifest 一致', `mcp=${names.length} manifest=${MCP_TOOL_NAMES.length}`);
// 检测真正的英文句子（连续 ≥2 个英文词），不误伤 op=list|get 这类单参数枚举词
const en = defs.filter((d) => /\b[a-z]+\b(?:\s+[a-z]+\b)+/i.test(d.desc));
if (!en.length) ok('MCP 描述全中文', `${defs.length} 条`);
else fail('MCP 描述全中文', `${en.length} 条含英文句式: ${en.map((d) => d.name).join(', ')}`);
const long = defs.filter((d) => d.desc.length > 320);
const short = defs.filter((d) => d.desc.length < 80);
if (!long.length && !short.length) {
  const lens = defs.map((d) => d.desc.length);
  ok('MCP 描述长度收敛', `80–320 字符，极差 ${Math.max(...lens) - Math.min(...lens)}`);
} else fail('MCP 描述长度收敛', `超长: ${long.map((d) => d.name + '(' + d.desc.length + ')').join(',') || '无'}；过短: ${short.map((d) => d.name + '(' + d.desc.length + ')').join(',') || '无'}`);

console.log(`\nskills-mcp-guard: ${passed} 通过, ${failed} 失败`);
if (failed) process.exit(1);
