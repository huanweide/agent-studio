// 只组合工作室已有的任务、通讯和确认单。认领消息不等于实际启动模型。
function requiredText(value, max, field) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max) throw Error(`${field}须有 1–${max} 字`);
  return text;
}

export function taskRows(state, seat, all = false) {
  return (state.tasks || []).filter(t =>
    (all || t.status === 'open') && [t.to, t.fromId, ...(t.to === '*' ? [seat.id] : [])].includes(seat.id)
  ).map(t => {
    const marker = `[复核 ${t.id}] `;
    const ask = (state.asks || []).findLast(a =>
      a.from === t.to && a.to === t.fromId && a.text.startsWith(marker));
    const claim = (state.messages || []).findLast(m =>
      m.from === t.toName && m.to === t.fromName && m.text.startsWith(`[认领 ${t.id}] `));
    const stage = t.status !== 'open' ? (t.status === 'done' ? '已结案' : '已关闭')
      : ask?.status === 'open' ? '待复核'
        : ask?.status === 'confirmed' ? '待结案'
          : ask?.status === 'rejected' ? '已退回'
            : claim ? '已认领' : '待认领';
    return { id:t.id, title:t.title, task:t.text, from:t.fromName, to:t.toName, stage,
      ref:t.ref || ask?.ref || claim?.ref || null,
      evidence:ask?.text.slice(marker.length) || t.reply || '', reply:ask?.reply || '',
      review:ask?.id || null, reviewer:ask?.repliedBy || null };
  });
}

export async function team({ base, args, flags, author, getJson, postJson }) {
  const [pid, op = 'list', id] = args;
  const capabilities = (await getJson('/api/capabilities')).capabilities || [];
  const names = new Set(capabilities.map(x => x.action));
  const missing = ['agent.task','agent.msg','agent.ask','agent.confirm','agent.taskDone'].filter(x=>!names.has(x));
  if (missing.length) throw Error(`${base} 缺少协作动作 ${missing.join('、')}。核对 STUDIO_URL，主工作室默认 8780，侧栏可能使用独立数据。未写入。`);
  const project = (await getJson('/api/studio')).projects.find(p=>p.id===pid && !p.error);
  if (!project) throw Error(`${base} 没有可用项目 ${pid}。请用 projects 核对端口及精确项目 ID，未写入。`);
  const path = '/api/projects/' + encodeURIComponent(pid);
  const { state } = await getJson(path + '/state');
  const seats = state.roster.filter(a=>a.name===author);
  if (!author || seats.length!==1 || seats[0].status==='disabled') throw Error('用 --author=工位名 指定唯一有效工位');
  const seat = seats[0];
  const list = all => taskRows(state, seat, all);
  const output = (data) => ({base, project:pid, name:project.name, author, ...data});
  if (op === 'list') return output({tasks:list(!!flags.all)});
  const t = state.tasks?.find(t=>t.id===id);
  const row = list(true).find(r=>r.id===id);
  if (!t || !row || t.status!=='open') throw Error('未找到本人关联的开放任务，请刷新收件箱');
  if (t.to==='*' || !t.fromId || t.to===t.fromId) throw Error('请先按具体工位分派双人任务，广播不提供独占认领');
  if (![t.to,t.fromId].every(key=>state.roster.some(a=>a.id===key && a.status!=='disabled'))) throw Error('派单方或执行方工位已失效');
  const ref = flags.ref || row.ref;
  if (row.ref && row.ref!==ref) throw Error('卡片与原任务不一致');
  if (ref && !state.rooms.some(r=>r.items?.some(i=>!i.deleted && i.id===ref)) &&
      !state.atlas?.nodes?.some(n=>n.id===ref)) throw Error('关联卡片已不存在，请核对项目和卡片');
  async function invoke(action, params) {
    const ret = await postJson(path+'/agent', { action, args:params, author });
    return ret.result;
  }
  if (op==='claim' || op==='submit') {
    if (seat.id!==t.to) throw Error('只有收件人可认领或提交');
    if (row.stage==='待复核' || row.stage==='待结案') throw Error('已有待处理的复核单，请勿重复提交');
    if (op==='claim') {
      if (row.stage==='已认领') return output({tasks:[row]});
      const text = requiredText(flags.text || t.title, 480, '认领说明');
      await invoke('agent.msg',{to:t.fromId,text:`[认领 ${id}] ${text}`,ref});
    } else {
      if (row.stage==='待认领') throw Error('请先 claim 认领本任务，再提交结果');
      const text = requiredText(flags.text, 270, '交付证据');
      await invoke('agent.ask',{to:t.fromId,text:`[复核 ${id}] ${text}`,ref});
    }
  } else if (op==='accept' || op==='reject') {
    if (seat.id!==t.fromId) throw Error('只有派单方可复核');
    const text = requiredText(flags.text, 90, '复核结论');
    if (row.stage==='待复核') {
      await invoke('agent.confirm',{askId:row.review,reject:op==='reject',text});
    } else if (op!=='accept' || row.stage!=='待结案' || row.reviewer!==author) {
      throw Error('没有待复核的交付结果');
    }
    // 两次调用间若中断，可再执行 accept，沿用首次复核结论。
    if (op==='accept') {
      const verdict = row.stage==='待结案'?row.reply:text;
      await invoke('agent.taskDone',{taskId:id,text:`交付：${row.evidence} · 复核：${verdict}`});
    }
  } else throw Error('操作应为 list、claim、submit、accept 或 reject');
  const updated = (await getJson(path+'/state')).state;
  return output({tasks:taskRows(updated,seat,true).filter(r=>r.id===id)});
}

export function formatTeam({base,project,name,author,tasks}) {
  const lines = [`${base} · ${name} [${project}] · ${author}`];
  if (!tasks.length) lines.push('没有待办');
  for (const t of tasks) {
    lines.push(`[${t.stage}] ${t.id} · ${t.from} → ${t.to} · ${t.task}${t.ref?' · '+t.ref:''}`);
    if (t.evidence) lines.push('  交付：'+t.evidence);
    if (t.reply) lines.push('  复核：'+t.reply);
  }
  return lines.join('\n');
}
