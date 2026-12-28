import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {MCP_TOOL_NAMES} from '../lib/manifest.mjs';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-connection-'));
const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const url='http://127.0.0.1:'+port;
const env={...process.env,HOST:'127.0.0.1',PORT:String(port),STUDIO_DATA:temp,STUDIO_SIDEBAR:'1'};
delete env.STUDIO_CODEX_ROOT;delete env.GEMINI_API_KEY;
const child=spawn(process.execPath,['server.mjs'],{cwd:root,env,stdio:['ignore','ignore','pipe']});
let logs='';child.stderr.on('data',b=>logs+=b);
try{
  let health;
  for(let i=0;i<50;i++){
    try{health=await (await fetch(url+'/api/health',{signal:AbortSignal.timeout(200)})).json();break}catch{}
    await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(health?.ok,true,logs);
  const r=await fetch(url+'/api/projects',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'connection-test',template:'canvas'})});
  assert.equal(r.ok,true);
  const {project:{id}}=await r.json();
  const run=(data,project)=>spawnSync(process.execPath,['scripts/check-connection.mjs','--url='+url,'--data='+data,'--project='+project],{cwd:root,encoding:'utf8',timeout:16000});
  const good=run(temp,id);assert.equal(good.status,0,good.stderr);assert.equal(JSON.parse(good.stdout).tools,MCP_TOOL_NAMES.length);
  console.log(`PASS actual health, exact project and ${MCP_TOOL_NAMES.length}-tool MCP roundtrip: `+good.stdout.trim());
  const wrongData=run(temp+'-different',id);assert.equal(wrongData.status,1);assert.match(wrongData.stderr,/数据目录不一致/);
  const wrongProject=run(temp,'prj-nonexistent');assert.equal(wrongProject.status,1);assert.match(wrongProject.stderr,/准确的项目 ID/);
  console.log('PASS actual wrong data directory and missing project rejected');
}finally{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit').catch(()=>{});}fs.rmSync(temp,{recursive:true,force:true});}
