import {localOwner} from './reviews.mjs';
import {bridge,run} from './codex.mjs';
export function nextRound(ctx,owner){
  if(ctx.id!==owner.project||!owner.thread||ctx.state.codexThread!==owner.thread)return;
  return ctx.state.reviews?.find(r=>r.intent==='discuss'&&!r.failure&&r.notes.length&&
    r.notes.every(n=>n.anchor.itemId===owner.card&&n.target?.asset)&&
    ((r.status==='submitted'&&(!r.session || (r.revisionId && r.session==='desktop-'+ctx.id && r.thread===owner.thread)))||(r.status==='approved'&&r.session==='desktop-'+ctx.id&&r.thread===owner.thread)));
}

// 只有本机明确启动的原型工作进程可领取，不给网页提供任意线程恢复接口。
export function watchOwned(ctx,owner,{invoke,saveCtx,runner=run}){
  if(!owner.root||ctx.state.codexRoot!==owner.root||!owner.card)throw Error('工作目录或卡片归属不符');
  const agent=bridge(owner.root,(pid,key,args,actor)=>invoke(pid,key,args,{...actor,[localOwner]:true}),saveCtx,async(prompt,thread,_,write)=>{
    if(thread!==owner.thread)throw Error('会话已变化');
    return runner('No tools, no file changes. '+(write?'Only return updated HTML.':'Only discuss the proposal in Chinese.')+'\n'+prompt,thread,owner.root,false);
  },true);
  let busy=false;
  const tick=async()=>{
    if(busy)return;
    const r=nextRound(ctx,owner);
    if(!r)return;
    busy=true;
    try{
      const it=ctx.state.rooms.flatMap(room=>room.items||[]).find(item=>item.id===owner.card);
      if(!it||it.deleted||r.notes.some(n=>n.target.asset!==it.asset))throw Error('原卡已变化，请重新批注');
      await agent.dispatch(ctx,r.id,r.status==='approved',r.revisionId)}
    catch(e){
      const active=ctx.state.reviews?.find(it=>it.id===r.id);
      if(!ctx.needsRecovery && active && !active.failure && active.revisionId===r.revisionId){
        active.failure=e.message;ctx.state.meta.rev++;saveCtx(ctx);
      }
    }
    finally{busy=false}
  };
  const timer=setInterval(()=>tick().catch(()=>clearInterval(timer)),500);
  return ()=>clearInterval(timer);
}
