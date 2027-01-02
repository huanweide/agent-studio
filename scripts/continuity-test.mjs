// 只用临时项目。针对失败后的下一步操作验证，防止缓存把错误带回存档。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { test, after } from 'node:test';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-continuity-'));
process.env.STUDIO_DATA=root;
process.env.STUDIO_TEST_ONLY='1';
delete process.env.STUDIO_CODEX_ROOT;
// 事务模块也会加载存储，必须在划定独立目录后再导入。
const {recoverPending}=await import('../lib/tx.mjs');
const {bridge}=await import('../lib/codex.mjs');
const {createProject,loadProject,invoke,server,saveCtx}=await import('../server.mjs');
await new Promise(done=>server.listen(0,'127.0.0.1',done));
after(async()=>{
  server.closeAllConnections();
  await new Promise(done=>server.close(done));
  fs.rmSync(root,{recursive:true,force:true});
});
const person={kind:'human',fromPage:true,name:'本人'};
const worker={kind:'agent',name:'验收员'};
function sample(){
  const {id}=createProject({name:'核验',template:'studio'});
  const context=()=>loadProject(id);
  const roomId=context().state.rooms.find(r=>r.kind==='canvas').id;
  const run=(op,args={},actor=person)=>invoke(id,op,args,actor).result;
  const request=async (route,body)=>{
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/projects/'+id+'/'+route,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
    });
    return {code:r.status,body:await r.json()};
  };
  const batch=(...ops)=>request('batch',{asHuman:true,ops});
  return {context,roomId,run,batch,request};
}
const invalid={action:'item.update',args:{id:'$unknown'}};
test('失败批次保留旧图字节，成功换图才切换版本',async()=>{
  const {run,roomId,context,batch}=sample();
  const svg='<svg xmlns="http://www.w3.org/2000/svg"><title>原图</title></svg>';
  const {item}=run('item.add',{roomId,kind:'svg',svg});
  const dir=path.join(context().dir,'assets');
  const file=path.join(dir,item.assetFile);
  const original=fs.readFileSync(file,'utf8'),before=fs.readdirSync(dir);
  const update={action:'item.update',args:{id:item.id,svg:svg.replace('原图','改图')}};
  assert.equal((await batch(update,invalid)).code,400);
  assert.equal(fs.existsSync(file),true,'撤销更新后原图仍须存在');
  assert.equal(fs.readFileSync(file,'utf8'),original);
  assert.deepEqual(fs.readdirSync(dir),before);
  const saved=run(update.action,update.args).item;
  assert.match(fs.readFileSync(path.join(dir,saved.assetFile),'utf8'),/改图/);
});
test('素材写到一半失败不留下残片',()=>{
  const {run,roomId,context}=sample();
  const {item}=run('item.add',{roomId,kind:'svg',svg:'<svg></svg>'});
  const dir=path.join(context().dir,'assets'),files=fs.readdirSync(dir);
  const write=fs.writeFileSync;
  try{
    fs.writeFileSync=(file,...rest)=>{
      if(typeof file==='number'||path.dirname(file)===dir){write(file,'<sv');throw Error('模拟素材写满')}
      return write(file,...rest);
    };
    assert.throws(()=>run('item.update',{id:item.id,svg:'<svg><title>新</title></svg>'}),/模拟素材写满/);
  }finally{fs.writeFileSync=write}
  assert.deepEqual(fs.readdirSync(dir),files);
});
test('批次在第一步前排除共享词库写入，显式关闭同步仍可收集',async()=>{
  const {context,batch}=sample();
  const roomId=context().state.rooms.find(r=>r.section==='learn'&&r.kind==='desk').id;
  const args={roomId,items:[{title:'示范概念',domain:'示范',text:'示范正文'}]};
  const rejected=await batch({action:'learn.collect',args});
  assert.equal(rejected.code,400);
  assert.equal((await batch({action:'learn.collect',args:{...args,syncLibrary:false}})).code,200);
  assert.equal((await batch({action:' library.upsert ',args:{items:args.items}})).code,400);
});
test('400 条事件满窗时撤销整批还原首尾与顺序',async()=>{
  const {context,batch}=sample(),ctx=context();
  ctx.events=Array.from({length:400},(_,i)=>({seq:i+1}));
  ctx.evSeq=400;
  const before=structuredClone(ctx.events);
  assert.equal((await batch({action:'project.update',args:{name:'不保存'}},invalid)).code,400);
  assert.equal(ctx.evSeq,400);
  assert.deepEqual(ctx.events,before);
});
test('重放只补未落盘的事件，容忍末行半写',()=>{
  const dir=fs.mkdtempSync(path.join(root,'recover-'));
  const paths=Object.fromEntries(['stateFile','projectFile','eventsFile','pendingFile'].map(k=>[k,path.join(dir,k)]));
  const events=[{seq:2},{seq:3}];
  fs.writeFileSync(paths.stateFile,JSON.stringify({meta:{rev:3,updatedAt:'新'}}));
  fs.writeFileSync(paths.projectFile,JSON.stringify({name:'甲',updatedAt:'旧'}));
  fs.writeFileSync(paths.eventsFile,'{"seq":1}\n{"seq":2}\n{"se');
  for(let i=0;i<2;i++){
    fs.writeFileSync(paths.pendingFile,JSON.stringify({rev:3,at:'新',project:{name:'乙',updatedAt:'旧'},events}));
    assert.ok(recoverPending(paths));
  }
  assert.deepEqual(fs.readFileSync(paths.eventsFile,'utf8').trim().split('\n').map(s=>JSON.parse(s).seq),[1,2,3]);
  assert.deepEqual(JSON.parse(fs.readFileSync(paths.projectFile)),{name:'乙',updatedAt:'新'});
});
test('状态已保存后，事件写入中断也不丢素材，下一次操作先恢复',()=>{
  const {context,run,roomId}=sample(),dir=context().dir;
  const append=fs.appendFileSync;
  let failed=false;
  try{
    fs.appendFileSync=(file,...rest)=>{
      if(!failed && path.basename(file)==='events.jsonl'){failed=true;throw Error('模拟写入中断')}
      return append(file,...rest);
    };
    try{run('item.add',{roomId,kind:'preview',title:'中断预览',html:'<p>已保存</p>'})}
    catch(e){assert.match(e.message,/模拟写入中断/)}
  }finally{fs.appendFileSync=append}
  assert.ok(failed);
  run('project.update',{name:'后续改名'});
  const disk=JSON.parse(fs.readFileSync(path.join(dir,'state.json')));
  const card=disk.rooms.find(r=>r.id===roomId).items.find(it=>it.title==='中断预览');
  assert.ok(card && fs.existsSync(path.join(dir,'assets',card.assetFile)),'中断后不得回滚已生效的状态和素材');
  const events=fs.readFileSync(path.join(dir,'events.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(events.filter(e=>e.ref===card.id).length,1);
  assert.ok(!fs.existsSync(path.join(dir,'commit.pending.json')));
});
test('批注转评审只关联原批注，重复、冲突、删除与权限均有保护',()=>{
  const {run,context,roomId}=sample();
  const {item}=run('item.add',{roomId,kind:'note',text:'原稿'});
  const {mark}=run('mark.create',{roomId,itemId:item.id,text:'调整间距'});
  const args={id:'r-original',intent:'discuss',sourceMarkId:mark.id};
  assert.throws(()=>run('review.submit',args,worker),e=>e.status===403);
  const submit=data=>run('review.submit',data);
  submit(args);
  const seq=context().evSeq,rev=context().state.meta.rev;
  submit(args);
  assert.equal(context().evSeq,seq);
  assert.equal(context().state.meta.rev,rev);
  const st=context().state;
  assert.equal(st.reviews.length,1);
  assert.equal(st.reviews[0].notes[0].markId,mark.id);
  assert.equal(st.reviews[0].notes[0].anchor.itemId,item.id);
  assert.deepEqual(st.rooms.find(r=>r.id===roomId).marks.map(m=>m.reviewId),[args.id]);
  assert.throws(()=>submit({...args,id:'conflict'}),e=>e.status===409);
  assert.throws(()=>submit({...args,intent:'execute'}),e=>e.status===409);
  assert.throws(()=>submit({...args,notes:[{roomId,text:'夹带',x:0,y:0}]}),e=>e.status===400);
  const next=run('mark.create',{roomId,itemId:item.id,text:'第二条'}).mark;
  run('item.delete',{id:item.id});
  assert.throws(()=>submit({...args,id:'r2',sourceMarkId:next.id}),e=>[404,409].includes(e.status));
});
test('退回保留旧回执和理由，重新讨论后才可再交付',()=>{
  const {run,context,roomId}=sample();
  const id='return-test',claim={id,session:'demo'};
  const submit={id,intent:'execute',notes:[{roomId,x:0,y:1,text:'补图例'}]};
  run('review.submit',submit);
  run('review.claim',claim,worker);
  run('review.deliver',{...claim,text:'第一版'},worker);
  const back={id,text:'还缺单位',deliveryId:context().state.reviews[0].deliveryId};
  assert.throws(()=>run('review.return',back,worker),e=>e.status===403);
  assert.throws(()=>run('review.return',{...back,text:' '}),e=>e.status===400);
  run('review.return',back);
  const retry={...claim,revisionId:context().state.reviews[0].revisionId};
  assert.equal(run('review.claim',retry,worker).status,'discussing');
  assert.throws(()=>run('review.deliver',{...claim,text:'抢先提交'},worker),e=>e.status===409);
  run('review.propose',{...retry,text:'补齐单位'},worker);
  assert.throws(()=>run('review.approve',{id}),e=>e.status===409,'旧批准不得用于新提案');
  run('review.approve',{id,revisionId:retry.revisionId});
  assert.throws(()=>run('review.claim',claim,worker),e=>e.status===409);
  run('review.claim',retry,worker);
  assert.throws(()=>run('review.deliver',{...claim,text:'第一版'},worker),e=>e.status===409);
  run('review.deliver',{...retry,text:'第二版'},worker);
  assert.throws(()=>run('review.return',back),e=>e.status===409);
  const review=context().state.reviews[0];
  assert.equal(review.history[0].reason,back.text);
  assert.equal(review.history[0].delivery,'第一版');
  assert.equal(review.delivery,'第二版');
  run('review.accept',{id,deliveryId:review.deliveryId});
});
for(const phase of ['before','after'])test('模拟助手交付中断 '+phase,async()=>{
  const {context,run,roomId}=sample(),ctx=context(),id='bridge-job';
  run('review.submit',{id,intent:'execute',notes:[{roomId,text:'正文',x:1,y:2}]});
  const mock=bridge(root,invoke,saveCtx,async()=>({thread:'demo-thread',answer:'本轮回执'}),true);
  const rename=fs.renameSync,append=fs.appendFileSync;
  let count=0;
  try{
    fs.renameSync=(from,to)=>{
      if(phase==='before'&&path.basename(to)==='state.json'&&++count===2)throw Error('模拟中断');
      return rename(from,to);
    };
    fs.appendFileSync=(file,body,...rest)=>{
      if(phase==='after'&&path.basename(file)==='events.jsonl'&&body.includes('review.deliver'))throw Error('模拟中断');
      return append(file,body,...rest);
    };
    await assert.rejects(mock.dispatch(ctx,id,true),/模拟中断/);
  }finally{fs.renameSync=rename;fs.appendFileSync=append}
  const round=context().state.reviews[0];
  assert.equal(round.status,phase==='before'?'submitted':'delivered');
  if(phase==='before')await mock.dispatch(ctx,id,true);
  const disk=JSON.parse(fs.readFileSync(path.join(ctx.dir,'state.json')));
  assert.equal(disk.reviews[0].status,'delivered');
  const countDelivered=fs.readFileSync(path.join(ctx.dir,'events.jsonl'),'utf8').trim().split('\n').map(JSON.parse)
    .filter(e=>e.action==='review.deliver').length;
  assert.equal(countDelivered,1);
  assert.ok(!fs.existsSync(path.join(ctx.dir,'commit.pending.json')));
});
test('学习拦截给出真实题目位置，普通失败不带跳转提示',async()=>{
  const {run,context,request}=sample();
  const docRoom=context().state.rooms.find(r=>r.kind==='desk'&&r.section==='learn');
  const docId=docRoom.docs[0]?.id||run('doc.create',{roomId:docRoom.id,title:'讲义',text:'示范'}).doc.id;
  const {unit}=run('learn.open',{roomId:docRoom.id,docId,original:'原始',reframe:'表达',principle:'原因',question:'问题'});
  const blocked=await request('action',{action:'flow.check',args:{}});
  assert.equal(blocked.code,409);
  assert.deepEqual(blocked.body.practice,{roomId:docRoom.id,docId,unitId:unit.id});
  const other=await request('action',{action:'doc.select',args:{roomId:docRoom.id,docId:'失效'}});
  assert.equal(other.body.practice,undefined);
});
