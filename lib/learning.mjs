import { randomUUID } from 'node:crypto';

const progress = new Set(['flow.start','flow.resume','flow.reset','flow.check','flow.setProgress','flow.advance','agent.task','agent.taskDone']);
export function needsPass(action,args) {
  return ['flow.start','flow.resume','flow.advance','flow.check','agent.task','agent.taskDone'].includes(action) ||
    (action==='flow.setProgress' && Math.round(Number(args.percent))>=100);
}
export function guardLearning(st, action, args, fail) {
  const unit = st.lessons?.at(-1);
  // 仅对受阻的流程或任务提供位置，不把答卷发给调用方。
  function blocked(message) {
    if (!progress.has(action)) return fail(409,message);
    const desks=st.rooms.filter(r=>r.section==='learn' && r.kind==='desk');
    const desk=desks.find(r=>r.id===unit?.roomId && r.docs.some(d=>d.id===unit.docId))
      || desks.find(r=>r.docs.length) || desks[0];
    const doc=desk?.docs.find(d=>d.id===unit?.docId) || desk?.docs.find(d=>d.id===desk.activeDocId) || desk?.docs[0];
    const practice={roomId:desk?.id??null,docId:doc?.id??null,unitId:unit && unit.status!=='passed'?unit.id:null};
    return fail(409,message,{practice});
  }
  if (!unit || unit.status === 'passed') {
    if (st.learningRequired && (!unit || unit.usedAt) && progress.has(action))
      blocked('本项目已启用强制学习，请先在学习区创建并通过新练习。');
    return;
  }
  if (progress.has(action) || action === 'learn.open' ||
      (action === 'room.delete' && args.roomId === unit.roomId) ||
      (action === 'doc.delete' && args.docId === unit.docId)) {
    blocked('学习区「'+unit.title+'」尚未通过，请先复述或完成纠错。');
  }
}

export function learn(st, action, args, actor, fail) {
  const field = (key, max=4000) => {
    const value = typeof args[key] === 'string' ? args[key].trim() : '';
    if (!value || value.length > max) fail(400, key+' 需填写 1 至 '+max+' 字');
    return value;
  };
  const time = new Date().toISOString();
  if(action==='learn.require'){
    if(actor.kind!=='human'||!actor.fromPage)fail(403,'请本人在学习区开启');
    st.learningRequired=true;
    return {title:'强制学习',status:'enabled'};
  }
  if (action === 'learn.open') {
    const room = st.rooms.find(r => r.id === args.roomId && r.section === 'learn' && r.kind === 'desk');
    const doc = room?.docs.find(d => d.id === args.docId);
    if (!doc) fail(400,'请选择学习区的讲义');
    const kind=args.kind==='transfer'?'transfer':'explain';
    if(kind==='transfer'){
      const history=(st.lessons||[]).filter(x=>x.docId===doc.id&&x.status==='passed');
      if(!history.some(x=>x.kind!=='transfer'))fail(409,'先完成一次独立复述');
      const norm=x=>x.normalize('NFKC').replace(/[\s\p{P}]/gu,'').toLowerCase();
      if(history.some(x=>norm(x.question)===norm(field('question',800))))fail(409,'请换一个新情境再练');
    }
    const unit = {kind,id:randomUUID(),roomId:room.id,docId:doc.id,title:doc.title,
      question:field('question',800),original:field('original'),reframe:field('reframe'),
      principle:field('principle'),status:'ready',attempts:[],time};
    (st.lessons ??= []).push(unit);
    room.activeDocId = doc.id;
    st.ui.activeRoom = room.id;
    return unit;
  }
  const unit = st.lessons?.at(-1);
  if (!unit || unit.id !== args.id) fail(409,'学习单元已变更，刷新后再试');
  if (action === 'learn.answer') {
    if (actor.kind !== 'human' || !actor.fromPage) fail(403,'请本人在学习区提交');
    if (!['ready','retry'].includes(unit.status) || args.round !== unit.attempts.length) fail(409,'请检查最新作答状态');
    const answer = field('answer');
    if (/^(继续|我懂了|懂了|下一题|通过|ok|好的?)[！!。\s]*$/i.test(answer)) fail(400,'请用自己的话解释具体原因');
    unit.attempts.push({id:randomUUID(),answer,time});
    unit.status='submitted';
  } else {
    if (actor.kind !== 'agent') fail(403,'需要 Agent 判卷');
    const attempt=unit.attempts.at(-1);
    if (unit.status!=='submitted' || attempt?.id !== args.attemptId) fail(409,'缺少对应的待评答案');
    if (typeof args.pass !== 'boolean') fail(400,'pass 必须是布尔值');
    const evidence=field('evidence');
    if (!attempt.answer.includes(evidence)) fail(400,'请引用本人答案中的原句');
    attempt.review={pass:args.pass,evidence,feedback:field('feedback'),by:actor.name,time};
    unit.status=args.pass?'passed':'retry';
  }
  return unit;
}
