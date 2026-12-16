// agent工作室 · 模板与工作区工厂
// 模板只决定「初始建哪几个工作区 + 什么骨架内容」，不绑定任何业务；建完之后用同一套动作能力。
import { shortId, nowIso } from './store.mjs';

export const ROOM_KINDS = [
  { id: 'canvas', name: '画布', tagline: '无限画布：图卡 / 便签 / 说明卡 / 连线 / 批注' },
  { id: 'desk', name: '文档台', tagline: '多篇文档：可追加、可改写、可锁定' },
  { id: 'flow', name: '流程台', tagline: '阶段队列：谁做到哪一步、卡在哪' },
];

export function defaultRoster() {
  return [{
    id: 'a_main', name: '小工', role: '工作室助手', glyph: '工', color: '#7C5CFC',
    status: 'idle', doing: '', roomId: null, itemId: null, progress: 0,
  }];
}

export function newCanvasRoom(name, section = 'work') {
  return { id: shortId('rm'), kind: 'canvas', section: section === 'learn' ? 'learn' : 'work', name: name || '画布', createdAt: nowIso(), zones: [], items: [], edges: [], marks: [] };
}
export function newDeskRoom(name, section = 'work') {
  return { id: shortId('rm'), kind: 'desk', section: section === 'learn' ? 'learn' : 'work', name: name || '文档台', createdAt: nowIso(), docs: [], activeDocId: null };
}
export function newFlowRoom(name, section = 'work') {
  return { id: shortId('rm'), kind: 'flow', section: section === 'learn' ? 'learn' : 'work', name: name || '流程台', createdAt: nowIso(), flow: { status: 'idle', stages: [] } };
}
export function newRoom(kind, name, section = 'work') {
  if (kind === 'canvas') return newCanvasRoom(name, section);
  if (kind === 'desk') return newDeskRoom(name, section);
  if (kind === 'flow') return newFlowRoom(name, section);
  throw new Error(`未知工作区类型：${kind}（可选 canvas / desk / flow）`);
}

// 便签卡高度估算（服务端放批注锚点、排布、导出都用它；前端渲染后会按实测高度覆盖）
export function estimateNoteH(it) {
  const w = Number(it.w) || 300;
  const title = String(it.title || '');
  const text = String(it.text || '');
  const perLine = Math.max(8, Math.floor((w - 30) / 13));
  const titleLines = title ? Math.ceil(title.length / Math.max(6, Math.floor((w - 30) / 14))) : 0;
  const textLines = text ? text.split('\n').reduce((s, ln) => s + Math.max(1, Math.ceil(ln.length / perLine)), 0) : 0;
  return Math.round(46 + titleLines * 21 + textLines * 21 + 26);
}

export function noteItem(x, y, w, title, text, extra = {}) {
  return {
    id: shortId('it'), kind: 'note', x, y, w, title, text,
    ai: false, by: 'human', author: '工作室', role: '说明',
    review: 'pending', deleted: false, createdAt: nowIso(), ...extra,
  };
}
export function docOf(title, texts, status = 'draft') {
  const t = nowIso();
  return {
    id: shortId('dc'), title, status, createdAt: t, updatedAt: t,
    blocks: texts.map((text) => ({ id: shortId('bk'), text })),
  };
}
export function stageOf(name, note, status = 'pending', progress = 0) {
  return { id: shortId('st'), name, note: note || '', status, progress };
}

function canvasStarter(room) {
  room.items.push(noteItem(60, 60, 320, '从这里开始',
    '自由模式常开：左键拖空白平移、滚轮直接缩放、双击空白贴便签；点卡片进入交互，按 Esc 退出。\n左下角「回收站」可找回被删的卡。'));
  return room;
}

function learnCanvasStarter(room) {
  room.items.push(noteItem(60, 60, 340, '学习区画布',
    '放架构思维导图（SVG）或交互式教学 HTML（preview）：直接滚轮缩放、点击「↗ 新窗口」全屏精读。'));
  return room;
}

function learnDeskRoom(name) {
  const r = newDeskRoom(name || '讲义与说明', 'learn');
  const d = docOf('学习说明', [
    '# 讲义与架构说明\n\n支持 Markdown、表格、代码块、数学公式 `$E=mc^2$` 与内嵌 `svg` 矢量图。',
    '让 Agent 通过 `doc.create` / `doc.append` 直接把一章讲义或架构拆解贴到这里。',
  ]);
  r.docs.push(d); r.activeDocId = d.id;
  return r;
}

function reviewRoom(name) {
  const r = newCanvasRoom(name || '评审板');
  r.zones = [
    { id: shortId('z'), name: '待审区 · 在这里挑', x: 0, y: 120, w: 1560, h: 800 },
    { id: shortId('z'), name: '定稿区', x: 1640, y: 120, w: 900, h: 800 },
  ];
  r.items.push(noteItem(40, 20, 460, '评审板怎么用',
    '让 LLM 把候选产出（图卡 / 便签）放进待审区；卡片右上角可点「保留 / 不行 / 删」；在批注里写清选哪个、为什么。'));
  return r;
}

function deskRoom(name) {
  const r = newDeskRoom(name || '文档台');
  const d = docOf('项目说明', [
    '目标：用一两句话写清楚这个项目要交付什么。',
    '范围：做什么、不做什么。',
    '约束：风格、时间、技术或资源上的限制。',
    '验收：什么样算完成。',
  ]);
  r.docs.push(d); r.activeDocId = d.id;
  return r;
}

function flowRoom(name) {
  const r = newFlowRoom(name || '流程台');
  r.flow.stages = [
    stageOf('准备', '需求 / 输入 / 资源是否齐了'),
    stageOf('制作', '主要产出物'),
    stageOf('校验', '检查、验收、返工'),
    stageOf('交付', '导出、归档、收尾'),
  ];
  return r;
}

export const PROJECT_TEMPLATES = [
  {
    id: 'canvas', name: '空白画布', color: '#5B4BD6',
    tagline: '一块无限画布，自由创作',
    description: '一个画布工作区，放一张「从这里开始」便签。适合从零开始的视觉 / 方案共创。',
    build(name) { return { rooms: [canvasStarter(newCanvasRoom('主画布'))] }; },
  },
  {
    id: 'review', name: '评审板', color: '#D6336C',
    tagline: '待审区 + 定稿区，多方案并排等你裁决',
    description: '画布工作区，预置两个分区和一张使用说明。适合让 LLM 摆出多个候选、人来保留 / 否决。',
    build(name) { return { rooms: [reviewRoom('评审板')] }; },
  },
  {
    id: 'desk', name: '文档台', color: '#1D9E75',
    tagline: '一份结构化文档：目标 / 范围 / 约束 / 验收',
    description: '文档工作区，预置一份《项目说明》。适合规格、报告、长文等文字产出。',
    build(name) { return { rooms: [deskRoom('文档台')] }; },
  },
  {
    id: 'flow', name: '流程台', color: '#C2501F',
    tagline: '把一件事拆成阶段，逐段推进、留痕',
    description: '流程工作区，预置准备 / 制作 / 校验 / 交付四个阶段。进度由人或 LLM 显式上报。',
    build(name) { return { rooms: [flowRoom('流程台')] }; },
  },
  {
    id: 'studio', name: '全功能工作区', color: '#B8860B',
    tagline: '工作区（画布+文档+流程）+ 学习区（架构导图+讲义）',
    description: '兼顾工作产出与顺便学习/多 Agent 交接：左侧工作区放产出，学习区放架构导图与讲义。',
    build(name) {
      return {
        rooms: [
          canvasStarter(newCanvasRoom('主画布', 'work')),
          deskRoom('文档台'),
          flowRoom('流程台'),
          learnCanvasStarter(newCanvasRoom('架构与导图', 'learn')),
          learnDeskRoom('讲义与说明'),
        ],
      };
    },
  },
  {
    id: 'study', name: '学习与教学', color: '#2F6FEB',
    tagline: '纯学习区：思维导图画布 + 讲义台（Markdown/公式/SVG/交互 HTML）',
    description: '适合单纯学习、讲题、画思维导图、放 Gemini 交互式教学网页，无需工作流程台。',
    build(name) {
      return {
        rooms: [
          learnCanvasStarter(newCanvasRoom('思维导图', 'learn')),
          learnDeskRoom('讲义台'),
        ],
      };
    },
  },
];

export function templateMeta() {
  return PROJECT_TEMPLATES.map((t) => ({
    id: t.id, name: t.name, color: t.color, tagline: t.tagline, description: t.description,
    rooms: t.build('示例').rooms.map((r) => ({ kind: r.kind, name: r.name, section: r.section || 'work' })),
  }));
}

export function buildProjectState(templateId, name) {
  const tpl = PROJECT_TEMPLATES.find((t) => t.id === templateId) || PROJECT_TEMPLATES[0];
  const built = tpl.build(name);
  const rooms = built.rooms;
  const iso = nowIso();
  return {
    meta: { rev: 1, template: tpl.id, createdAt: iso, updatedAt: iso },
    rooms,
    roster: defaultRoster(),
    ui: {
      activeRoom: rooms[0].id, tool: 'select', selection: [], openMarkId: null,
      cam: null, vp: { w: 1400, h: 860 }, seq: 0,
    },
  };
}
