#!/usr/bin/env node
// agent工作室 · 看板可展示性体检（给斯瑞看的板子必须是「能一眼看懂」的状态）
// 用法：node scripts/lint-board.mjs <项目id或名称片段> [--room=id|名称] [--json]
// 退出码：0 全过（可有 warning）；1 有 error（照提示修复后再展示）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const BASE = process.env.STUDIO_URL || 'http://127.0.0.1:8780';
const argv = process.argv.slice(2);
const ref = argv.find((a) => !a.startsWith('--'));
const flags = {};
for (const a of argv) if (a.startsWith('--')) { const i = a.indexOf('='); if (i > 0) flags[a.slice(2, i)] = a.slice(i + 1); else flags[a.slice(2)] = true; }
const errors = [], warns = [], oks = [];
const ok = (l, d = '') => oks.push(`✓ ${l}${d ? ' — ' + d : ''}`);
const bad = (l, d = '') => errors.push(`✗ ${l}${d ? ' — ' + d : ''}`);
const warn = (l, d = '') => warns.push(`⚠ ${l}${d ? ' — ' + d : ''}`);

async function main() {
  if (!ref) { console.error('用法：node scripts/lint-board.mjs <项目> [--room=..]'); process.exitCode = 1; return; }
  let studio;
  try { studio = await (await fetch(BASE + '/api/studio')).json(); } catch (e) { console.error(`✗ 连不上 agent-studio 服务 ${BASE}：${e.message}（先 node server.mjs）`); process.exitCode = 1; return; }
  const list = (studio.projects || []).filter((p) => !p.error);
  let p = list.find((x) => x.id === ref);
  if (!p) { const m = list.filter((x) => (x.name || '').includes(ref)); if (m.length === 1) p = m[0]; }
  if (!p) { console.error(`✗ 找不到项目「${ref}」`); process.exitCode = 1; return; }
  const st = (await (await fetch(`${BASE}/api/projects/${p.id}/state`)).json());
  const state = st.state || st;
  let room = null;
  if (flags.room) room = state.rooms.find((r) => r.id === flags.room || (r.name || '').includes(String(flags.room)));
  if (!room) room = state.rooms.find((r) => r.id === (state.ui && state.ui.activeRoom));
  if (!room) room = state.rooms.find((r) => r.kind === 'canvas' && r.section !== 'learn') || state.rooms[0];
  if (!room) { bad('项目里没有房间'); return report(p); }
  if (state.ui && state.ui.activeRoom && state.ui.activeRoom !== room.id) warn('活动工作区不是待看房间', `activeRoom=${state.ui.activeRoom}，本次检查 ${room.name}（${room.id}）——用 agent.mjs open 或 board 切过去`);
  else ok('活动工作区 = 待看房间', `${room.name}（${room.id}）`);
  const items = (room.items || []).filter((i) => !i.deleted);
  if (items.length === 0) bad('房间是空的', '先 item.add 再展示');
  else ok('房间有卡片', `${items.length} 张`);
  // 标题
  const untitled = items.filter((i) => !String(i.title || i.caption || i.text || '').trim());
  if (untitled.length) bad('有卡片没有标题/说明', untitled.map((i) => i.id).join(', '));
  else ok('每张卡都有标题或说明');
  // 图片资产必须真的在盘上
  const pid = p.id;
  const assetDir = path.join(ROOT, 'studio-data', 'projects', pid, 'assets');
  const missing = [];
  let visual = 0;
  for (const it of items) {
    if (it.kind === 'svg' && it.assetFile) { visual++; if (!fs.existsSync(path.join(assetDir, it.assetFile))) missing.push(it.id + ':' + it.assetFile); }
    if (it.kind === 'image') { visual++; const a = String(it.asset || ''); const f = a.split('/').pop(); if (!a.startsWith(`/p/${pid}/assets/`) || !f || !fs.existsSync(path.join(assetDir, f))) missing.push(it.id + ':' + a); }
    if (it.kind === 'preview') visual++;
  }
  if (missing.length) bad('图片/导图资产缺失（会显示裂图）', missing.join('; '));
  else if (!visual) bad('没有一张图/导图/原型', '带图展示铁律：至少一张真实渲染图');
  else ok('视觉卡片资产齐全', `${visual} 张图/导图/原型`);
  // 分区
  const zones = room.zones || [];
  if (!zones.length) bad('没有分区框', '用 zone.add { name, itemIds } 包出「已交付 / 待批注」等语义分区');
  else ok('有语义分区', zones.map((z) => z.name).join(' | '));
  const inside = (it, z) => { const cx = it.x + (it.w || 240) / 2, cy = it.y + Math.min(60, (it.h || 120) / 2); return cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h; };
  if (zones.length) {
    const loose = items.filter((it) => !zones.some((z) => inside(it, z)));
    if (loose.length) bad('有卡片不在任何分区里', loose.slice(0, 6).map((i) => (i.title || i.caption || i.id).slice(0, 18)).join(' | '));
    else ok('所有卡片都归入分区');
    // 分区互相重叠（边框相碰允许 8px）
    const overl = [];
    for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) {
      const a = zones[i], b = zones[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 8 && oy > 8) overl.push(`${a.name.slice(0, 12)} × ${b.name.slice(0, 12)}`);
    }
    if (overl.length) warn('分区框相互重叠', overl.join('; ') + ' —— 拉大行距后 zone.add 重算或删旧 zone');
    else ok('分区框互不重叠');
  }
  // 待批注/待处理提示
  const marks = (room.marks || []).filter((m) => (m.status || 'open') === 'open');
  const noAnchor = marks.filter((m) => m.anchor && m.anchor.itemId && !items.some((i) => i.id === m.anchor.itemId));
  if (noAnchor.length) bad('有批注锚定的卡片不存在', noAnchor.map((m) => m.id).join(', '));
  else if (marks.length) ok('待批注都有落点', `${marks.length} 条`);
  else ok('没有待处理批注');
  // 流程台
  for (const r of state.rooms) {
    if (r.kind === 'flow' && r.flow && Array.isArray(r.flow.stages)) {
      const badSt = r.flow.stages.filter((s) => !['pending', 'running', 'done'].includes(s.status));
      if (badSt.length) bad('流程台阶段状态非法', badSt.map((s) => s.name + '=' + s.status).join(', '));
      else ok(`流程台「${r.name}」状态合法`, `${r.flow.stages.filter((s) => s.status === 'done').length}/${r.flow.stages.length} 已打勾`);
    }
  }
  report(p);
}
function report(p) {
  for (const l of oks) console.log(l);
  for (const l of warns) console.log(l);
  for (const l of errors) console.log(l);
  console.log(`\nBoard lint「${p.name}」: ${oks.length} 通过, ${warns.length} 警告, ${errors.length} 失败`);
  process.exitCode = errors.length ? 1 : 0;
}
main().catch((e) => { console.error('✗ ' + (e.message || e)); process.exitCode = 1; });
