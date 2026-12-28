// TDD 契约测试：阶段 C（自增长「提示词概念」图书馆 + 互动小效果）
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.STUDIO_DATA = mkdtempSync(join(tmpdir(), 'studio-lib-'));
process.env.STUDIO_TEST_ONLY = '1';

const { createProject, invoke, loadProject, server } = await import('../server.mjs');
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

async function jsonReq(method, path, body) {
  const r = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data, text };
}

try {
  // 1. 首次自动播种 >=10 条提示词概念，必含玻璃态/悬浮态/渐进式披露
  const initRes = await jsonReq('GET', '/api/library');
  assert.equal(initRes.status, 200, `GET /api/library 应返回 200，实际 ${initRes.status}`);
  const items = initRes.data.items;
  assert.ok(Array.isArray(items) && items.length >= 10, `应自动播种 >=10 条概念，实际 ${items?.length}`);
  const names = items.map((x) => x.term);
  for (const must of ['玻璃态', '悬浮态', '渐进式披露']) {
    assert.ok(names.includes(must), `种子库必含「${must}」`);
  }
  const glass = items.find((x) => x.term === '玻璃态');
  assert.ok(glass.oneLiner && glass.everyday && glass.promptTemplate && glass.hasDemo, '词条应含大白话/提示词模板/互动小效果');

  // 2. 检索与分类筛选
  const qRes = await jsonReq('GET', '/api/library?q=' + encodeURIComponent('毛玻璃'));
  assert.equal(qRes.status, 200);
  assert.ok(qRes.data.items.some((x) => x.term === '玻璃态'), '别名「毛玻璃」应命中「玻璃态」');

  const gRes = await jsonReq('GET', '/api/library?group=' + encodeURIComponent('前端展开与交互提示词'));
  assert.ok(gRes.data.items.length >= 2 && gRes.data.items.every((x) => x.group === '前端展开与交互提示词'));

  // 3. 自增长去重合并
  const beforeCount = items.length;
  const up1 = await jsonReq('POST', '/api/library/upsert', {
    items: [{
      term: '防抖',
      en: 'Debounce',
      group: '前端展开与交互提示词',
      aliases: ['debounce', '输入防抖'],
      oneLiner: '等用户停手一会儿再发请求，别每敲一个字就查一次。',
      everyday: '搜索框打字别一直卡',
      promptTemplate: '给搜索输入加上 250ms debounce 防抖，取消未完成的旧请求。',
    }],
  });
  assert.equal(up1.status, 200);
  const debId = up1.data.ids[0];
  const after1 = await jsonReq('GET', '/api/library');
  assert.equal(after1.data.items.length, beforeCount + 1);

  // 先标记掌握度和笔记
  const mk = await jsonReq('PATCH', `/api/library/${debId}`, { mastery: 'mastered', notes: '搜索框必加' });
  assert.equal(mk.status, 200);

  // 再次按别名提交，应去重合并、hits++、不丢掌握度与笔记
  const up2 = await jsonReq('POST', '/api/library/upsert', {
    items: [{
      term: '防抖',
      aliases: ['防抖函数'],
      promptTemplate: '搜索框与窗口 resize 统一加上 200ms debounce 防抖。',
    }],
  });
  assert.equal(up2.status, 200);
  assert.equal(up2.data.ids[0], debId, '别名重复提交应合并到同一条');
  const after2 = await jsonReq('GET', `/api/library/${debId}`);
  assert.equal(after2.data.item.hits, 2, 'hits 应从 1 增至 2');
  assert.equal(after2.data.item.mastery, 'mastered', '合并不得丢 mastery');
  assert.equal(after2.data.item.notes, '搜索框必加', '合并不得丢 notes');
  assert.ok(after2.data.item.aliases.includes('防抖函数'), '应合并新别名');
  assert.equal((await jsonReq('GET', '/api/library')).data.items.length, beforeCount + 1, '总数不得重复增加');

  const mRes = await jsonReq('GET', '/api/library?mastery=mastered');
  assert.ok(mRes.data.items.some((x) => x.id === debId));

  // 4. Demo 沙箱安全路由
  const demoRes = await jsonReq('GET', `/library/demo/${glass.id}`);
  assert.equal(demoRes.status, 200);
  assert.ok((demoRes.text || '').includes('<!doctype html') || (demoRes.text || '').includes('<html'), 'demo 应为完整离线 HTML');
  const demoHead = await fetch(`${base}/library/demo/${glass.id}`);
  assert.ok((demoHead.headers.get('content-security-policy') || '').includes("default-src 'none'"), 'demo 应带 CSP 沙箱头');
  const demo404 = await jsonReq('GET', '/library/demo/nonexistent_id');
  assert.equal(demo404.status, 404);

  // 5. 动作总线 + learn.collect 自增长联动
  const p = createProject({ name: '图书馆联动', template: 'canvas' });
  invoke(p.id, 'library.mark', { id: glass.id, mastery: 'practicing', notes: '模糊度 12px 最好看' }, { kind: 'human', name: '本人' });
  assert.equal((await jsonReq('GET', `/api/library/${glass.id}`)).data.item.mastery, 'practicing');

  invoke(p.id, 'room.create', { section: 'learn', kind: 'desk', name: '提示词学习' }, { kind: 'agent', name: '助教' });
  const lRoom = loadProject(p.id).state.rooms.find((r) => r.section === 'learn' && r.kind === 'desk');
  invoke(p.id, 'learn.collect', {
    roomId: lRoom.id,
    items: [{ title: '节流', domain: '前端展开与交互提示词', aliases: ['Throttle'], text: '固定间隔最多执行一次，适合滚动监听。' }],
  }, { kind: 'agent', name: '助教' });
  const afterCollect = await jsonReq('GET', '/api/library?q=' + encodeURIComponent('Throttle'));
  assert.ok(afterCollect.data.items.some((x) => x.term === '节流'), 'learn.collect 应自动沉淀进全局提示词图书馆');

  console.log(`PASS library-test | seed=${beforeCount} | totalAfter=${after1.data.items.length + 1} | glassDemo=${demoRes.text.length}B`);
} finally {
  server.close();
}
