import {randomUUID,createHash} from 'node:crypto';

const pinTags={"button":"按钮","a":"链接","h1":"标题","h2":"标题","h3":"标题","img":"图片","nav":"导航"}, pinWords=["保存","取消","提交","确认","确定","清零","重置","开始","暂停","继续","下一步","上一步","完成一次","完成一次 ＋","查看详情","返回","关闭","添加","删除","编辑","登录","注册","搜索","下载","分享","预览","应用","采用","Save","Cancel","Submit","Reset","Next","Back"];

export const localOwner=Symbol('local-owner');
export function review(state, action, args, actor, fail, stack, replacePreview) {
  const clean = value => typeof value === 'string' ? value.trim() : '';
  const rounds = state.reviews || [];
  const now = new Date().toISOString();
  const id = clean(args.id);
  if (!id || id.length > 100) fail(400,'缺少评审编号');
  const old = rounds.find(x => x.id === id);
  if (action === 'review.submit') {
    if (actor.kind !== 'human') fail(403,'仅本人可提交');
    // 旧批注直接建立关联。内容和位置由当前项目取回，禁止夹带其他草稿。
    let source;
    if (args.sourceMarkId !== undefined) {
      if (!clean(args.sourceMarkId) || args.notes !== undefined) fail(400,'请单独选择一条批注');
      if (args.intent !== 'discuss') fail(409,'已有批注须先讨论');
      const room = state.rooms.find(r=>r.kind==='canvas' && r.marks.some(m=>m.id===args.sourceMarkId));
      source = room?.marks.find(m=>m.id===args.sourceMarkId);
      if (!source) fail(404,'原批注已失效');
      if (old && old.sourceMarkId===source.id && source.reviewId===id) return old;
      if (old || source.reviewId || source.status!=='open') fail(409,'批注已处理或已关联评审');
      args = {...args,notes:[{...source.anchor,roomId:room.id,text:source.text}]};
    }
    if (!['discuss','execute'].includes(args.intent) || !Array.isArray(args.notes) || !args.notes.length || args.notes.length > 200)
      fail(400,'请选择提交方式并提供 1–200 条意见');
    const digest = createHash('sha256').update(JSON.stringify([args.intent,args.notes])).digest('hex');
    if (old) {
      if(old.digest !== digest) fail(409,'该轮已经提交，请刷新核对');
      return old;
    }
    const notes = args.notes.map(n => {
      const room = state.rooms.find(r=>r.id===n?.roomId && r.kind==='canvas');
      if(!room || !clean(n.text)) fail(400,'请检查房间和意见内容');
      const item = n.itemId && room.items.find(i=>i.id===n.itemId && !i.deleted);
      if(n.itemId && !item) fail(409,'目标已删除，请重新批注');
      if(!item && ![n.x,n.y].every(Number.isFinite)) fail(400,'缺少坐标');
      const anchor = item ? {itemId:item.id} : {x:n.x,y:n.y};
      if(item && n.asset && n.asset!==item.asset)fail(409,'原型版本变化，请对照原稿重新批注');
      if(n.region){
        if(!['x','y','w','h'].every(k=>Number.isFinite(n.region[k])&&n.region[k]>=0&&n.region[k]<=1))fail(400,'批注范围无效');
        anchor.region={x:n.region.x,y:n.region.y,w:n.region.w,h:n.region.h};
        const el=n.element;
        if(el && item?.previewMode==='html' && n.asset && n.asset===item.asset &&
           n.region.w===0 && n.region.h===0 && typeof el.tag==='string' && el.tag.length<=6 && Object.hasOwn(pinTags,el.tag) &&
           [el.x,el.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)){
          const label=['button','a'].includes(el.tag)&&pinWords.includes(el.label)?el.label:pinTags[el.tag];
          anchor.element={tag:el.tag,label,x:el.x,y:el.y};
        }
      }
      return {markId:source?.id || randomUUID(),roomId:room.id,roomName:room.name,anchor,text:clean(n.text),
        target:item ? {title:item.title, url:item.url,asset:item.asset,hash:createHash('sha256').update(JSON.stringify([item.html,item.svg,item.url,item.asset,item.text])).digest('hex')} : null};
    });
    const owned=state.ownedCard&&notes.some(n=>n.anchor.itemId===state.ownedCard);
    if(owned&&(args.intent!=='discuss'||notes.some(n=>n.anchor.itemId!==state.ownedCard)))fail(409,'原助手仅处理同卡先讨论评审');
    const round={...(owned?{assignee:'local-owner'}:{}),id,digest,intent:args.intent,status:'submitted',notes,createdAt:now};
    if (source) {
      source.reviewId=id;
      round.sourceMarkId=source.id;
    } else for(const n of notes){
      const r=state.rooms.find(r=>r.id===n.roomId);
      const anchor={...n.anchor};
      if(anchor.itemId) Object.assign(anchor,{dx:8,dy:stack(r,r.items.find(i=>i.id===anchor.itemId),n.text)});
      r.marks.push({id:n.markId,reviewId:id,anchor,text:n.text,status:'open',author:'human',authorName:actor.name,createdAt:now,closedAt:null,replies:[]});
    }
    state.reviews=[...rounds,round];
    return round;
  }
  if(!old) fail(404,'找不到评审');
  if(!['review.accept','review.return'].includes(action) && args.revisionId!==old.revisionId)
    fail(409,'评审已退回，请重新读取当前方案');
  const currentPreview = (roomId,itemId,asset) => {
    const item = state.rooms.find(r=>r.id===roomId)?.items.find(i=>i.id===itemId && !i.deleted);
    if(!asset || item?.kind!=='preview' || item.previewMode!=='html' || item.asset!==asset)
      fail(409,'原型已变化，请重新核对');
    return item;
  };
  if(action==='review.accept' || action==='review.return'){
    if(actor.kind!=='human') fail(403,'仅本人可验收或退回');
    if(old.status!=='delivered') fail(409,'请等待交付');
    if((args.deliveryId!==undefined || old.history?.length) && args.deliveryId!==old.deliveryId)
      fail(409,'交付版本已变化，请重新核对');
    if(old.artifact){
      const {roomId,itemId,asset}=old.artifact;
      currentPreview(roomId,itemId,asset);
    }
    if(action==='review.return'){
      const reason=clean(args.text);
      if(!reason || reason.length>2000)fail(400,'请写明退回原因，最多 2000 字');
      (old.history??=[]).push({reason,at:now,deliveryId:old.deliveryId,proposal:old.proposal,
        delivery:old.delivery,artifact:old.artifact,previews:old.previews});
      // 下一轮对照刚交付的版本，历史仍可追溯到初稿。
      if(old.artifact) for(const n of old.notes){
        if(n.anchor.itemId===old.artifact.itemId && n.target)n.target.asset=old.artifact.asset;
      }
      for(const key of ['delivery','proposal','artifact','previews','deliveryId','failure'])delete old[key];
      old.revisionId=randomUUID();
      old.intent='discuss';
      old.status='submitted';
    }else old.status='accepted';
  } else if(action==='review.approve'){
    if(actor.kind!=='human') fail(403,'仅本人可批准');
    if(old.status!=='proposed') fail(409,'请等待方案');
    old.status='approved';
  } else {
    if(actor.kind!=='agent') fail(403,'请从主 Agent 接口处理');
    if(old.assignee==='local-owner'&&!actor[localOwner])fail(403,'仅原助手可处理此轮');
    const session=clean(args.session);
    if(!session || (old.session && old.session!==session)) fail(409,'请使用领取本轮的会话标识');
    if(action==='review.claim'){
      if(!['approved','submitted'].includes(old.status)) fail(409,'本轮已被领取');
      old.session=session;
      old.status=old.intent==='execute'||old.status==='approved'?'executing':'discussing';
    }else{
      const proposing=action==='review.propose';
      if(old.status!==(proposing?'discussing':'executing') || !clean(args.text)) fail(409,'请检查评审状态和回复');
      if(args.preview!==undefined){
        const {itemId,html}=args.preview||{};
        if(proposing || !clean(itemId) || !clean(html)) fail(400,'执行交付需要目标卡和完整 HTML');
        const note=old.notes.find(n=>n.anchor.itemId===itemId);
        if(!note) fail(409,'该卡不在本轮批注中');
        const item=currentPreview(note.roomId,itemId,note.target?.asset);
        replacePreview(item,html);
        old.artifact={roomId:note.roomId,itemId,asset:item.asset,previous:note.target.asset};
      }
      old[proposing?'proposal':'delivery']=clean(args.text);
      if(!proposing)old.deliveryId=randomUUID();
      old.status=proposing?'proposed':'delivered';
    }
  }
  old.updatedAt=now;
  return old;
}
