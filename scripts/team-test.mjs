// 临时服务 + 真实 CLI：派给单个工位、领取、交证、退回重交、确认与重试。
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const run = promisify(execFile);
const cli = fileURLToPath(new URL('../agent.mjs', import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-team-'));
process.env.STUDIO_DATA = tmp;
process.env.STUDIO_TEST_ONLY = '1';
delete process.env.STUDIO_CODEX_ROOT;
const {server} = await import('../server.mjs');
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
async function post(url,body) {
  const r=await fetch(base+url,{method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await r.json();
  assert.ok(r.ok,data.error);
  return data;
}
try {
  const p=await post('/api/projects',{name:'协作测试',template:'canvas',asAgent:true,author:'统筹'});
  const pid=p.project.id;
  const act=(author,action,args)=>post('/api/projects/'+pid+'/agent',{author,action,args});
  for(const name of ['统筹','甲','乙']) await act(name,'agent.update',{add:true,name});
  const roomId=p.state.rooms.find(r=>r.kind==='canvas').id;
  const ref=(await act('统筹','item.add',{roomId,kind:'note',title:'接口',text:'待测'})).result.item.id;
  const dispatch=async to=>(await act('统筹','agent.task',{to,text:'测试接口',ref})).result.task.id;
  const [id,other]=await Promise.all([dispatch('甲'),dispatch('乙')]);
  const team=async (who,op='list',task=id,...args)=>{
    const {stdout}=await run(process.execPath,[cli,'team',pid,op,task,'--author='+who,'--json',...args],{env:{...process.env,STUDIO_URL:base}});
    return JSON.parse(stdout).tasks;
  };
  assert.deepEqual((await team('甲')).map(x=>x.id),[id]);
  assert.equal((await team('统筹')).length,2);
  await assert.rejects(team('乙','claim'),/本人关联/);
  await assert.rejects(team('统筹','claim'),/收件人/);
  await assert.rejects(team('甲','submit',id,'--text=未认领'),/先 claim/);
  await assert.rejects(team('甲','claim',id,'--ref=missing'),/不一致/);
  assert.equal((await team('甲','claim'))[0].stage,'已认领');
  assert.equal((await team('甲','claim'))[0].stage,'已认领');
  await assert.rejects(team('甲','submit'),/交付证据/);
  const a=(await team('甲','submit',id,'--text=只有输入'))[0];
  assert.equal(a.stage,'待复核');
  assert.equal(a.ref,ref);
  await assert.rejects(team('甲','submit',id,'--text=重复'),/请勿重复/);
  await assert.rejects(team('甲','accept',id,'--text=自查'),/派单方/);
  assert.equal((await team('统筹','reject',id,'--text=请补输出'))[0].stage,'已退回');
  assert.equal((await team('甲'))[0].reply,'请补输出');
  await team('甲','submit',id,'--text=输入甲，输出乙');
  assert.equal((await team('统筹','accept',id,'--text=核验通过'))[0].stage,'已结案');
  assert.equal((await team('甲')).length,0);
  assert.equal((await team('甲','list',id,'--all'))[0].evidence,'输入甲，输出乙');
  await team('乙','claim',other);
  const b=(await team('乙','submit',other,'--text=原卡同步'))[0];
  await act('统筹','agent.confirm',{askId:b.review,text:'已确认，模拟结案中断'});
  assert.equal((await team('统筹'))[0].stage,'待结案');
  assert.equal((await team('统筹','accept',other,'--text=重试'))[0].stage,'已结案');
  const st=(await (await fetch(base+'/api/projects/'+pid+'/state')).json()).state;
  assert.equal(st.messages.filter(m=>m.text.startsWith('[认领 '+id+']')).length,1);
  assert.equal(st.tasks.length,2);
  assert.ok(st.tasks.every(t=>t.status==='done' && t.reply.includes('复核：')));
  assert.match(st.tasks.find(t=>t.id===other).reply,/模拟结案中断/);
  console.log('PASS 两工位共用一张卡，领取、角色校验、交付、退回、重交、复核、断线续办与原任务回读');
} finally {
  server.closeAllConnections?.();
  await new Promise(resolve=>server.close(resolve));
  fs.rmSync(tmp,{recursive:true,force:true});
}
