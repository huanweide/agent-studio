// 空间是长期职责，一件事可以有多个工位。只在配置了共享区的项目启用。
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, PROJECT_ID_RE, nowIso} from './store.mjs';

const clean = (v,n=100) => String(v ?? '').trim().slice(0,n);
const equal = (a,b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export function guide(id) {
  if (!PROJECT_ID_RE.test(id)) return;
  const file = 'docs/project-guides/' + id + '.md';
  const full = path.join(ROOT, file);
  const stat = fs.lstatSync(full,{throwIfNoEntry:false});
  if (stat?.isFile() && stat.size <= 4096) return {file, text: fs.readFileSync(full,'utf8').trim()};
}

export function configure(ctx, areas, fail) {
  const st=ctx.state;
  if (!Array.isArray(areas) || areas.length>8) fail(400,'请传入最多八个职责区');
  if (st.joint?.length) fail(409,'先完成正在合作的事项，再调整分区');
  const next = areas.map(x=>({name:clean(x?.name,16), roomId:clean(x?.roomId,40)}));
  for (const {name,roomId} of next) {
    const r=st.rooms.find(x=>x.id===roomId);
    if (!name || r?.kind!=='canvas' || r.section==='learn' ||
        next.filter(x=>x.name===name || x.roomId===roomId).length!==1) fail(400,'须使用不同的现有工作画布和区名');
    if (st.roster.some(x=>x.worktree?.rooms?.includes(roomId))) fail(409,'有工位独占该画布，请先交接');
  }
  for(const room of st.rooms){
    const area=next.find(x=>x.roomId===room.id);
    if(area) {room.originalName??=room.name; room.name=area.name;}
    else if(room.originalName){room.name=room.originalName; delete room.originalName;}
  }
  ctx.project.areas=next;
}

export function current(st,actor) {
  return st.joint?.find(t=>t.members.some(x=>x.kind===actor.kind && equal(x.name,actor.name)));
}

export function join(ctx,args,actor,fail) {
  const {state:st,project:{areas}}=ctx;
  const topic=clean(args.topic||args.name,60);
  const previous=current(st,actor);
  const existing=topic && st.joint?.find(t=>equal(t.topic,topic));
  const contract=clean(args.agreement,160);
  if(existing?.agreement && contract && contract!==existing.agreement)
    fail(409,'共同约定有差异，先和同伴对齐：'+existing.agreement);
  if(args.part && topic && previous && previous!==existing) fail(409,'请先用 room.finish 收尾「'+previous.topic+'」，再切换事项');
  const label=clean(args.area,16);
  const stripSuffix=(s)=>s.replace(/区$/,'').trim().toLowerCase();
  const matched=label ? (
    areas.find(x=>x.name===label||x.roomId===label)
    || areas.find(x=>stripSuffix(x.name)===stripSuffix(label))
  ) : undefined;
  if(label && !matched) fail(400,'请选择已有职责区：'+areas.map(x=>x.name).join('、'));
  const hint=/3d|模型动作|骨骼|网格|立绘|衣装/i.test(topic)?'3D区':
    /前端|UI|界面|排版|交互|页面/i.test(topic)?'前端区':
    /后端|规则|数据|存档|接口|结算|API/i.test(topic)?'后端区':
    /剧情|角色设定|故事|小说|创作|文案/.test(topic)?'创作区':'';
  const area=areas.find(x=>x.roomId===existing?.roomId)||matched||areas.find(x=>x.name===hint)||areas.find(x=>x.name===topic);
  if(!area) fail(400,'先用 node agent.mjs enter '+ctx.id+' 查看须知与分工，再用 area 选择 '+areas.map(x=>x.name).join('、'));
  const room=st.rooms.find(r=>r.id===area.roomId);
  if(!room) fail(409,'该共享区已失效，请检查项目配置');
  if(!topic || !clean(args.part)) {
    if(args.topic || args.part || args.agreement || args.need) fail(400,'协作须填写 topic 和 part，查看只需传 area');
    return {room};
  }
  const job=existing || {topic,roomId:room.id,agreement:'',members:[]};
  const member=job.members.find(x=>x.kind===actor.kind && equal(x.name,actor.name));
  const row=member||{name:actor.name,kind:actor.kind};
  row.part=clean(args.part||row.part||args.name||actor.name);
  row.need=clean(args.need??row.need);
  row.area=(matched||area).name;
  if(!member)job.members.push(row);
  if(contract)job.agreement=contract;
  if(!existing)(st.joint??=[]).push(job);
  return {room,job};
}

// 只回收该事项明确标为临时的卡。别人正在使用、批注或引用的卡留给人处理。
export function finish(st,actor) {
  const job=current(st,actor);
  if(!job) return {removed:0};
  job.members=job.members.filter(x=>x.kind!==actor.kind || !equal(x.name,actor.name));
  if(job.members.length) return {removed:0,remaining:job.members.length};
  st.joint=st.joint.filter(x=>x!==job);
  const room=st.rooms.find(r=>r.id===job.roomId);
  let removed=0;
  for(const it of room.items) {
    if(it.draftTopic!==job.topic) continue;
    delete it.draftTopic;
    if(it.deleted || it.review || st.roster.some(a=>a.report?.itemId===it.id) ||
       (st.handoffs||[]).some(h=>h.status==='pending' && [h.prev?.from?.itemId,h.prev?.to?.itemId].includes(it.id)) ||
       room.items.some(x=>!x.deleted && (x.anchorId===it.id || x.images?.some(i=>i.refId===it.id))) ||
       room.marks.some(m=>m.anchor?.itemId===it.id) ||
       room.edges.some(e=>e.from===it.id||e.to===it.id) ||
       (room.zones||[]).some(z=>z.itemIds?.includes(it.id)) ||
       [...(st.tasks||[]),...(st.asks||[]),...(st.handoffs||[])].some(t=>t.itemId===it.id || String(t.ref||'').includes(it.id))) continue;
    it.deleted=true; it.deletedAt=nowIso(); removed++;
    st.ui.selection=(st.ui.selection||[]).filter(id=>id!==it.id);
  }
  return {removed};
}

export function entryText(p) {
  const lines = [p.name+' · '+p.id];
  if(p.guide) lines.push(p.guide.file,p.guide.text);
  else if(p.description) lines.push(p.description);
  if(p.areas?.length) lines.push('共享区 · '+p.areas.map(x=>x.name+' '+x.roomId).join(' / '));
  for(const job of p.joint||[]) lines.push('- '+job.topic+' · '+job.roomId+' · '+job.agreement+' · '+
    job.members.map(x=>x.name+'（'+x.area+'）'+x.part+(x.need?' 需要'+x.need:'')).join(' / '));
  for(const t of p.pending||[]) lines.push('待办 · '+t.id+' · '+t.title+' → '+t.to);
  return lines.join('\n');
}
