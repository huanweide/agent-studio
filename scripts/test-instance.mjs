// 写入型检查只使用本进程创建的独立目录。不能从环境继承正式服务或侧栏地址。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
const serverFile=fileURLToPath(new URL('../server.mjs',import.meta.url));

export function testEnv(data,port) {
  const env={...process.env,HOST:'127.0.0.1',PORT:String(port),STUDIO_DATA:data,STUDIO_NO_BROWSER:'1'};
  for(const name of ['STUDIO_URL','STUDIO_TEST_ONLY','STUDIO_SIDEBAR','STUDIO_CODEX_ROOT'])delete env[name];
  return env;
}

// 独立侧栏专项脚本需要直接调用内存中的动作总线，从本进程监听句柄获取真实端口。
export async function openTestSidebar(){
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'studio-sidebar-test-'));
  Object.assign(process.env,{STUDIO_DATA:data,STUDIO_TEST_ONLY:'1',STUDIO_SIDEBAR:'1',PORT:'0',HOST:'127.0.0.1'});
  delete process.env.STUDIO_CODEX_ROOT;
  delete process.env.STUDIO_URL;
  const local=await import('../server.mjs');
  const {server}=local;
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const port=server.address().port;
  const url='http://127.0.0.1:'+port;
  async function dispose(){
    const closed=once(server,'close');
    server.close();
    server.closeAllConnections();
    await closed;
    fs.rmSync(data,{recursive:true,force:true,maxRetries:4,retryDelay:100});
  }
  try {
    const h=await (await fetch(url+'/api/health',{redirect:'error',signal:AbortSignal.timeout(3000)})).json();
    if(!h.ok||h.sidebar!==true||h.port!==port||h.dataDir!==data)throw Error('侧栏测试拒绝连接未知实例');
    process.env.STUDIO_URL=url;
    local.createProject({name:'我的工作台',template:'canvas'});
    return {...local,url,dispose};
  }catch(e){await dispose();throw e}
}

// 原型在缩放画布内，子文档元素稳定不代表外层坐标已经稳定。
export async function clickPreviewButton(page) {
  const frame=page.locator('.pv-body iframe').last();
  const button=frame.contentFrame().locator('button');
  await button.waitFor();
  await frame.evaluate(async el=>{
    let last='',stable=0;
    const end=performance.now()+5000;
    while(stable<8){
      await new Promise(requestAnimationFrame);
      if(!el.isConnected || performance.now()>end)throw Error('预览位置未稳定');
      const r=el.getBoundingClientRect();
      const key=[r.left,r.top,r.width,r.height].join(',');
      stable=key===last?stable+1:0;
      last=key;
    }
  });
  await button.click();
  return button.innerText();
}

export async function openJobs(page) {
  if(!await page.locator('#mode').isVisible()){
    if(await page.locator('#ar-open').isVisible())await page.click('#ar-open');
    await page.click('#ar-open-helper');
  }
  await page.selectOption('#mode','job');
}

async function start(data) {
  const probe=net.createServer();
  probe.listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const url='http://127.0.0.1:'+port;
  const proc=spawn(process.execPath,[serverFile],{env:testEnv(data,port),stdio:'ignore',windowsHide:true});
  try {
    const end=Date.now()+12000;
    while (Date.now()<end && proc.exitCode===null) {
      const r=await fetch(url+'/api/health',{redirect:'error',signal:AbortSignal.timeout(800)}).catch(()=>null);
      if(r?.ok){
        const h=await r.json();
        if(!h.ok||h.port!==port||h.sidebar!==false||h.dataDir!==data)throw Error('测试实例目录或端口不匹配，拒绝写入');
        return {url,port,proc};
      }
      await new Promise(done=>setTimeout(done,80));
    }
    throw Error('隔离服务启动失败，退出码 '+proc.exitCode);
  }catch(e){await stop(proc);throw e}
}

async function stop(proc){
  if (!proc || proc.exitCode!==null || proc.signalCode!==null)return;
  const closed=once(proc,'exit');
  proc.kill();
  await closed;
}

export async function withTestInstance(fn) {
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'agent-studio-check-'));
  const children=[];
  async function launch(){
    const instance=await start(data);
    children.push(instance.proc);
    return instance;
  }
  try {
    const {url}=await launch();
    return await fn({url,data,launch,stop});
  } finally {
    await Promise.all(children.map(stop));
    fs.rmSync(data,{recursive:true,force:true,maxRetries:4,retryDelay:100});
  }
}

// 固定的全功能样例和无协作者的教学样例均为本次新建，不按名字寻找或替换用户项目。
export async function browserProjects(url) {
  const post=async(route,body)=>{
    const r=await fetch(url+route,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    if(!r.ok)throw Error('构建浏览器样例失败 '+route+' '+r.status);
    return r.json();
  };
  const main=await post('/api/projects',{name:'画布验收',template:'studio'});
  const study=await post('/api/projects',{name:'独立导图验收',template:'study'});
  const {id}=main.project;
  const act=(action,args)=>post('/api/projects/'+id+'/action',{action,args});
  const canvas=main.state.rooms.find(r=>r.kind==='canvas'&&r.section==='work');
  const learn=main.state.rooms.find(r=>r.kind==='canvas'&&r.section==='learn');
  const desk=main.state.rooms.find(r=>r.kind==='desk'&&r.section==='learn');
  const diagram={kind:'svg',title:'分工',x:480,y:120,w:360,h:210,svg:'<svg xmlns="http://www.w3.org/2000/svg" width="360" height="210"><text x="32" y="98">画布与文档</text></svg>'};
  await act('agent.update',{add:true,name:'验收工位',glyph:'AG',status:'working',role:'验收'});
  const pv=await act('item.add',{roomId:canvas.id,kind:'preview',title:'交互原型',x:520,y:280,w:350,h:210,html:'<!doctype html><button>示范</button>'});
  await act('mark.create',{roomId:canvas.id,itemId:pv.result.item.id,text:'复核交互效果'});
  await act('item.add',{...diagram,roomId:learn.id});
  await act('doc.create',{roomId:desk.id,title:'公式与代码',text:'$$\\frac{T_{full\\_state}}{T_{ui}}$$\n\n```js\nconst view = 1;\n```'});
  await act('room.open',{roomId:canvas.id});
  await post('/api/projects/'+study.project.id+'/action',{action:'item.add',args:{...diagram,roomId:study.state.rooms[0].id}});
  return {main:id,study:study.project.id};
}
