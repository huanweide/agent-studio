// agent工作室 · 助手口令：把「整理 / 一键清理 / 定时清理 / 清除停用 agent / 派任务」等自然语言
// 解析成确定意图并走统一 invoke 总线执行；解析不命中返回 handled:false，交回大模型对话。
// 纯解析函数可单测；执行函数由 server 注入 invoke 与定时配置读写。

const HELP_TEXT = [
  '助手能做这些（直接发这句话即可）：',
  '· 整理 —— 清孤儿连线/失效批注/过期确认，不动正文',
  '· 一键清理 —— 清空回收站卡片、已处理确认与过期数据',
  '· 清除停用 agent —— 删除所有已停用的工位',
  '· 停用 青砖 / 启用 青砖 —— 停用或恢复某个工位',
  '· 给青砖发任务：检查接口 —— 给某 Agent 派任务 / 通知；也可说「通知 青砖：…」',
  '· 定时清理每 2 小时 / 关闭定时清理 / 定时清理状态 —— 查看或设置自动清理',
  '· 状态 —— 看当前项目与清理概况',
  '· 总结成导图：<长文或要点> —— 按换行/编号把文字自动铺成左→右思维导图（零 API 消耗）',
].join('\n');

function stripPolite(raw) {
  let t = String(raw ?? '').replace(/\r/g, '').trim();
  t = t.replace(/^[，。！？、\s]+/, '').replace(/[，。！？、\s]+$/, '');
  for (let i = 0; i < 3; i++) {
    const n = t.replace(/^(?:请|麻烦|请帮我|帮我|你帮我|替我|现在|立刻|马上|去)\s*/, '');
    if (n === t) break;
    t = n;
  }
  return t.replace(/^(?:助手|小助手|管家)\s*[，,：:]?\s*/, '').trim();
}

const TARGET = '([^\\s，,：:]{1,24})';

export function parseAssistantCommand(raw) {
  const t = stripPolite(raw);
  if (!t) return null;

  // 1) 定时清理（先于泛清理/停用，避免「停用定时清理」被当成停用工位）
  if (/^(?:查看)?\s*(?:定时|自动)\s*清理\s*(?:状态|时间|计划|设置)?$/.test(t)) return { type: 'schedule', show: true };
  if (/^(?:开启|打开|启动|开)\s*(?:定时|自动)\s*清理$/.test(t)) return { type: 'schedule', enabled: true };
  if (/^(?:关闭|关掉|停用|关)\s*(?:定时|自动)\s*清理$/.test(t)) return { type: 'schedule', enabled: false };
  let m = t.match(/^(?:设置?)?\s*(?:定时|自动)\s*清理\s*(?:每|间隔|每隔)?\s*(\d+)\s*(分钟|小时)\s*一次?$/);
  if (m) {
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > 0) return { type: 'schedule', enabled: true, everyMinutes: m[2] === '小时' ? n * 60 : n };
  }
  m = t.match(/^(?:设置?)?\s*(?:定时|自动)\s*清理\s*(?:间隔|每)\s*(\d+)\s*(分钟|小时)$/);
  if (m) {
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > 0) return { type: 'schedule', enabled: true, everyMinutes: m[2] === '小时' ? n * 60 : n };
  }

  // 2) 清除停用 Agent
  if (/(?:清除|清空|清掉|删除|移除|清理)\s*(?:所有)?\s*(?:已)?(?:停用|禁用)的?\s*(?:agent|工位)/i.test(t)
    || /^(?:清|清理|清除)停用(?:agent|Agent|工位)?$/.test(t)) return { type: 'purgeDisabled' };

  // 3) 派任务 / 通知（放在停用、清理之前）
  for (const re of [
    new RegExp('^(?:给|向)\\s*' + TARGET + '\\s*(?:发(?:送)?(?:一个)?(?:任务|消息)|派(?:发)?(?:一个)?(?:任务|活)|安排(?:任务)?|留言)\\s*[：:，,]?\\s*([\\s\\S]+)$'),
    new RegExp('^(?:派任务给|发任务给|安排任务给)\\s*' + TARGET + '\\s*[：:，,\\s]\\s*([\\s\\S]+)$'),
    new RegExp('^(?:通知|告诉|提醒|转告)\\s*' + TARGET + '\\s*[：:，,\\s]\\s*([\\s\\S]+)$'),
    new RegExp('^(?:给|向)\\s*' + TARGET + '\\s*[：:]\\s*([\\s\\S]{2,})$'),
  ]) {
    m = t.match(re);
    if (m && m[1] && String(m[2] || '').trim()) {
      const to = m[1].trim();
      const text = m[2].trim();
      if (!/^(?:定时|自动)清理$/.test(to)) return { type: 'task', to, text };
    }
  }

  // 4) 清理 / 整理
  if (/^(?:一键)?清理(?:一下|回收站|垃圾|缓存|工作室|项目|数据)?$/.test(t) || /^清空回收站$/.test(t)) return { type: 'cleanup' };
  if (/^(?:整理|收拾|规整)(?:一下)?(?:工作室|项目|数据|状态)?$/.test(t) && !/(?:画布|面板|排版|布局|排列)/.test(t)) return { type: 'tidy' };

  // 5) 停用 / 启用单个工位
  m = t.match(new RegExp('^(?:停用|禁用|下线|暂停)\\s*' + TARGET + '\\s*(?:[，,：:]\\s*(.*))?$'));
  if (m) return { type: 'disable', name: m[1].trim(), reason: (m[2] || '').trim() };
  m = t.match(new RegExp('^(?:启用|恢复|重新启用)\\s*' + TARGET + '$'));
  if (m) return { type: 'enable', name: m[1].trim() };

  // 5.5) 按需总结成思维导图（离线确定性拆解，零 API 消耗）
  m = t.match(/^(?:总结成(?:思维)?导图|梳理成(?:思维)?导图|生成(?:思维)?导图|总结导图|整理成(?:思维)?导图)\s*[：:，,\s]\s*([\s\S]{4,})$/);
  if (m && String(m[1] || '').trim()) return { type: 'mindmap', text: String(m[1]).trim() };

  // 6) 状态 / 帮助
  if (/^(?:状态|概况|助手状态|工作室状态|看下状态|看看状态|巡检|清理状态)$/.test(t)) return { type: 'status' };
  if (/^(?:帮助|help|你会什么|你能做什么|助手能做什么|怎么用)$/i.test(t)) return { type: 'help' };

  return null;
}

export { HELP_TEXT };

function fmtSchedule(s) {
  if (!s) return '定时清理未初始化';
  const state = s.enabled ? '已开启' : '已关闭';
  const every = s.everyMinutes >= 60 ? `${Math.round((s.everyMinutes / 60) * 10) / 10} 小时` : `${s.everyMinutes} 分钟`;
  return `定时清理${state} · 每 ${every}${s.nextRunAt ? ' · 下次 ' + new Date(s.nextRunAt).toLocaleString() : ''}${s.lastRunAt ? ' · 上次 ' + new Date(s.lastRunAt).toLocaleString() : ''}`;
}

// opts: { pid, roomId, actor, invoke, schedule?: {get,set}, state? }
export async function executeAssistantCommand(text, opts = {}) {
  const intent = parseAssistantCommand(text);
  if (!intent) return { handled: false };
  const { pid, actor = { kind: 'human', name: '助手' }, invoke, schedule, state } = opts;
  const run = (action, args = {}) => invoke(pid, action, args, actor).result;

  try {
    if (intent.type === 'help') return { handled: true, ok: true, message: HELP_TEXT, intent };
    if (intent.type === 'schedule') {
      if (!schedule) return { handled: true, ok: false, message: '当前环境未接入定时清理配置，无法设置（请在 8780 主服务里操作）', intent };
      if (intent.show) return { handled: true, ok: true, message: fmtSchedule(schedule.get()), intent };
      const patch = {};
      if (intent.enabled !== undefined) patch.enabled = intent.enabled;
      if (intent.everyMinutes !== undefined) patch.everyMinutes = intent.everyMinutes;
      const s = schedule.set(patch);
      return { handled: true, ok: true, message: '已更新：' + fmtSchedule(s), intent, schedule: s };
    }
    if (intent.type === 'status') {
      const st = state || {};
      const items = (st.rooms || []).filter((r) => r.kind === 'canvas').reduce((n, r) => n + (r.items || []).filter((i) => !i.deleted).length, 0);
      const deleted = (st.rooms || []).filter((r) => r.kind === 'canvas').reduce((n, r) => n + (r.items || []).filter((i) => i.deleted).length, 0);
      const openMarks = (st.rooms || []).filter((r) => r.kind === 'canvas').reduce((n, r) => n + (r.marks || []).filter((x) => x.status === 'open').length, 0);
      const roster = st.roster || [];
      const disabled = roster.filter((a) => a.status === 'disabled').length;
      const openAsks = (st.asks || []).filter((q) => q.status === 'open').length;
      const openTasks = (st.tasks || []).filter((q) => q.status === 'open').length;
      const line = `工作室状态：卡片 ${items} 张 · 待处理批注 ${openMarks} · 协作 Agent ${roster.length} 个${disabled ? `（停用 ${disabled}）` : ''} · 待决断/待回应 ${openAsks} 条 · 任务 ${openTasks} 条 · 回收站 ${deleted} 张`;
      const sch = schedule ? '｜' + fmtSchedule(schedule.get()) : '';
      return { handled: true, ok: true, message: line + sch, intent };
    }
    if (intent.type === 'tidy') {
      const r = run('studio.tidy', {});
      const total = r.removedEdges + r.removedMarks + r.prunedAsks + r.cleanedSelection + r.cleanedOpenMark + (r.fixedProgress || 0);
      const msg = total
        ? `已整理：孤儿连线 ${r.removedEdges} 条 · 失效批注 ${r.removedMarks} 条 · 已处理确认 ${r.prunedAsks} 条 · 无效选中 ${r.cleanedSelection} 项`
        : '已经整洁，没有需要整理的脏数据（排布局请用「整理画布」）';
      return { handled: true, ok: true, message: msg, intent, report: r };
    }
    if (intent.type === 'cleanup') {
      const r = run('studio.cleanup', {});
      const msg = `一键清理完成：回收站卡片 ${r.purgedItems} 张 · 相关批注 ${r.purgedMarks} 条 · 孤儿连线 ${r.removedEdges} 条 · 已处理确认 ${r.prunedAsks} 条`;
      return { handled: true, ok: true, message: msg, intent, report: r };
    }
    if (intent.type === 'purgeDisabled') {
      const r = run('agent.purgeDisabled', {});
      const msg = r.removed.length
        ? `已清除停用 Agent ${r.removed.length} 个：${r.removed.join('、')}（同步关闭确认 ${r.removedAsks || 0}、任务 ${r.removedTasks || 0}）`
        : '当前没有停用的 Agent，无需清除';
      return { handled: true, ok: true, message: msg, intent, result: r };
    }
    if (intent.type === 'disable') {
      const r = run('agent.disable', { name: intent.name, reason: intent.reason });
      return { handled: true, ok: true, message: `已停用「${r.agent.name}」${intent.reason ? '：' + intent.reason : ''}`, intent };
    }
    if (intent.type === 'enable') {
      const r = run('agent.enable', { name: intent.name });
      return { handled: true, ok: true, message: `已启用「${r.agent.name}」，状态待命`, intent };
    }
    if (intent.type === 'task') {
      const r = run('agent.task', { from: '助手', to: intent.to, text: intent.text, title: intent.text.slice(0, 40) });
      return { handled: true, ok: true, message: `已把任务交给「${r.task.toName}」：${r.task.text}`, intent, task: r.task };
    }
    if (intent.type === 'mindmap') {
      const raw = String(intent.text || '').replace(/\r/g, '').trim();
      const chunks = raw.split(/\n{2,}|\n(?=(?:[#>*•\-·]|\d+[.、)）]|[一二三四五六七八九十]+[、.．]))/).map((s) => s.trim()).filter(Boolean);
      const parts = chunks.length >= 2 ? chunks : raw.split(/[。；;\n]+/).map((s) => s.trim()).filter((s) => s.length >= 2);
      const firstLine = (parts[0] || raw).replace(/^[#*\-\d.、\s]+/, '').trim();
      const rootTitle = (firstLine.split(/[：:]/)[0] || firstLine).slice(0, 22) || '思维导图总览';
      const branches = (parts.length > 1 ? parts.slice(0, 9) : [raw]).slice(0, 8);
      const roomArg = opts.roomId ? { roomId: opts.roomId } : {};
      const rootRes = run('item.add', {
        ...roomArg, kind: 'note', ai: true, author: '工作助手', role: '导图总览',
        title: rootTitle, summary: `共梳理 ${branches.length} 条分支，点开卡片看详情`, text: raw.slice(0, 2000), tags: ['mindmap'],
      });
      const rootId = rootRes && rootRes.item && rootRes.item.id;
      const createdIds = [];
      for (const b of branches) {
        const clean = b.replace(/^[#>*•\-·]+\s*/, '').trim();
        if (!clean) continue;
        const colon = clean.split(/[：:]/);
        const title = (colon.length > 1 ? colon[0] : clean).replace(/^\d+[.、)）]\s*/, '').trim().slice(0, 24) || '要点';
        const body = colon.length > 1 ? colon.slice(1).join('：').trim() : clean;
        const sum = body.replace(/\s+/g, ' ').slice(0, 42);
        const addRes = run('item.add', {
          ...roomArg, kind: 'note', ai: true, author: '工作助手', role: '导图分支',
          title, summary: sum, text: clean.slice(0, 1800), tags: ['mindmap'],
        });
        const cid = addRes && addRes.item && addRes.item.id;
        if (cid) {
          createdIds.push(cid);
          if (rootId) run('edge.add', { ...roomArg, from: rootId, to: cid, kind: 'arrow', label: '' });
        }
      }
      if (rootId && createdIds.length) {
        try { run('canvas.arrange', { ...roomArg, mode: 'flow', direction: 'LR', gapX: 110, gapY: 42 }); } catch { /* 非画布工作区跳过排布 */ }
      }
      return { handled: true, ok: true, message: `已梳理成思维导图：「${rootTitle}」＋ ${createdIds.length} 条分支，并自动左→右排版（点开任意卡片看全文）。`, intent, rootId, branches: createdIds.length };
    }
  } catch (e) {
    return { handled: true, ok: false, message: (e && e.message) || String(e), intent, practice:e?.extra?.practice };
  }
  return { handled: false };
}
