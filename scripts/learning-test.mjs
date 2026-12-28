import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir,homedir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
process.env.STUDIO_DATA=mkdtempSync(join(tmpdir(),'studio-learn-'));
process.env.STUDIO_TEST_ONLY='1';
const {createProject,invoke,loadProject,server}=await import('../server.mjs');
const p=createProject({name:'学习回归',template:'canvas'});
const bot={kind:'agent',name:'教学测试'};
const run=(action,args={},actor=bot)=>invoke(p.id,action,args,actor).result;
run('room.create',{section:'learn',kind:'desk',name:'术语课'});
const roomId=loadProject(p.id).state.rooms.find(r=>r.kind==='desk'&&r.section==='learn').id;
const docId=run('doc.create',{roomId,title:'土狼时间',text:'离开平台后短暂保留起跳资格。'}).doc.id;
const spec={roomId,docId,original:'走出边缘也能跳',reframe:'土狼时间 100ms',principle:'保留起跳资格',question:'宽限从何时开始？'};
run('learn.require',{}, {kind:'human',fromPage:true});
assert.throws(()=>run('flow.advance'),/新练习/);
const {id}=run('learn.open',spec).unit;
const locked=()=>{for(const op of ['flow.start','flow.resume','flow.reset','flow.advance','flow.check','flow.setProgress','agent.task','agent.taskDone','learn.open'])assert.throws(()=>run(op,spec),/尚未通过/);};
locked();
const page={kind:'human',fromPage:true,name:'测试'};
assert.throws(()=>run('learn.answer',{id,round:0,answer:'代答'}),/本人/);
assert.throws(()=>run('learn.answer',{id,round:0,answer:'继续'},page),/解释/);
assert.throws(()=>run('learn.grade',{id}),/待评/);
const answer=(round,answer)=>run('learn.answer',{id,answer,round},page);
const unit=()=>loadProject(p.id).state.lessons.at(-1);
const grade=(pass,evidence)=>run('learn.grade',{id,attemptId:unit().attempts.at(-1).id,pass,evidence,feedback:pass?'说清了离地后仍能跳':'请区分起跳与落地'});
let browser;
try{
 let tab;
 if(process.argv.includes('--edge')){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const pw=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||join(homedir(),'node_modules/playwright-core'));
  browser=await pw.chromium.launch({channel:'msedge',headless:true});
  tab=await browser.newPage();tab.setDefaultTimeout(4500);
  tab.on('pageerror',e=>console.error(e.message));
  await tab.goto('http://127.0.0.1:'+server.address().port+'/?project='+p.id+'&room='+roomId);
 }
 const submit=async(round,text)=>{
  if(!tab)return answer(round,text);
  await tab.locator('#learn-answer textarea').fill(text);
  await tab.locator('#learn-answer button').click();
  await tab.locator('#learn-auto').waitFor();
 };
 await submit(0,'落地前开始');
 locked();
 const old=unit().attempts[0].id;
 assert.throws(()=>grade(true,'错误引用'),/引用/);
 grade(false,'落地前');
 locked();
 if(tab)await tab.reload();
 await submit(1,'离地后短时间保留跳跃资格');
 assert.throws(()=>run('learn.grade',{id,attemptId:old,pass:true}),/待评/);
 grade(true,'离地后');
 assert.equal(unit().status,'passed');
 if(tab){await tab.reload();await tab.locator('.learn-box.passed').waitFor();}
 run('room.create',{kind:'flow',name:'测试流程'});
 const flowId=loadProject(p.id).state.rooms.find(r=>r.kind==='flow').id;
 run('flow.add',{roomId:flowId,name:'第一项'});
 run('flow.check',{roomId:flowId});
 assert.throws(()=>run('flow.advance'),/新练习/);
 assert.equal(run('learn.open',spec).unit.status,'ready');
 console.log('PASS 学习门禁、本人通道、纠错、重答、过期评价、再锁定',tab?'Edge':'');
}finally{await browser?.close();server.close();}
