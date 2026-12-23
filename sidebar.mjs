import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const cwd=fileURLToPath(new URL('.',import.meta.url));
const data=path.join(cwd,'desktop-data');
const url='http://127.0.0.1:8793';
async function ready(){
  let r;
  try{r=await fetch(url+'/api/health',{signal:AbortSignal.timeout(1500),redirect:'error'})}
  catch(e){if(e.cause?.code==='ECONNREFUSED')return false;throw e}
  const info=await r.json();
  if(!r.ok||info.sidebar!==true||path.resolve(info.dataDir)!==data)throw Error('8793 已有其他服务，请先核对端口');
  return true;
}
if(!(await ready())){
  const env={...process.env,HOST:'127.0.0.1',PORT:'8793',STUDIO_DATA:data,STUDIO_SIDEBAR:'1'};
  delete env.STUDIO_CODEX_ROOT;delete env.STUDIO_TEST_ONLY;
  const child=spawn(process.execPath,['server.mjs'],{cwd,env,detached:true,windowsHide:true,stdio:'ignore'});
  child.unref();
  for(let n=0;n<40;n++){
    await new Promise(resolve=>setTimeout(resolve,150));
    if(await ready())break;
  }
  if(!(await ready()))throw Error('工作室启动失败，请检查 8793 端口');
}
if(process.argv.includes('--open')){
  const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
  spawn(edge,['--app='+url],{stdio:'ignore',detached:true}).unref();
}else{
  process.env.STUDIO_URL=url;
  await import('./mcp.mjs');
}
