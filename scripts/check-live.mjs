// 只读核对主实例。禁止跳转到外部主机，不输出项目名称、路径或业务数据。
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {frontend,backendHash} from '../lib/runtime.mjs';
import {UI_STATIC_FILES} from '../lib/manifest.mjs';
import {inspectIndex} from '../lib/project-index.mjs';
import {validateUrl} from './check-connection.mjs';
const repo=fileURLToPath(new URL('../',import.meta.url));
const requireMatch=(ok,message)=>{if(!ok)throw Error(message)};
const canonical=v=>process.platform==='win32'?path.resolve(v).toLowerCase():path.resolve(v);

export async function checkMain({root=repo,url='http://127.0.0.1:8780',data=path.join(root,'studio-data')}={}) {
  const origin=validateUrl(url);
  async function read(route,asset=false){
    const r=await fetch(origin+route,{redirect:'error',signal:AbortSignal.timeout(6000)});
    requireMatch(r.ok,route+' HTTP '+r.status);
    if(!asset)return r.json();
    requireMatch(/\bno-store\b/i.test(r.headers.get('cache-control')||''),route+' 未禁用过期缓存');
    return Buffer.from(await r.arrayBuffer());
  }
  const health=await read('/api/health');
  requireMatch(health.ok===true && health.sidebar===false && health.port===Number(new URL(origin).port),'端口或主服务身份不一致');
  requireMatch(health.dataDir && canonical(health.dataDir)===canonical(data),'数据目录不一致，检查启动目录和 STUDIO_DATA');
  const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'))).version;
  requireMatch(health.version===version,'运行版本与源码不同，请重启主工作室');
  const expected=frontend(root);
  const serverId=backendHash(root);
  requireMatch(health.uiHash===expected.uiHash,'前端资源与工作树不同，请重启主工作室');
  requireMatch(health.backendHash===serverId,'后端代码与工作树不同，请重启主工作室');
  const live=await read('/api/live');
  requireMatch(live.uiHash===expected.uiHash && live.backendHash===serverId,'实时刷新信号与主服务版本不一致');
  const page=(await read('/',true)).toString('utf8');
  requireMatch(page===expected.index(false) && page.includes('data-review-links="1"'),'首页与当前主工作室不一致');
  for(const name of UI_STATIC_FILES) {
    const entry='/'+name+'?v='+expected.uiHash;
    if(name!=='preview-gestures.js')requireMatch(page.includes('"'+entry+'"'),name+' 缺少指纹');
    requireMatch((await read(entry,true)).equals(expected.asset(name)),name+' 内容与工作树不同');
  }
  const saved=inspectIndex(data,health);
  return {ok:true,version,port:health.port,uiHash:expected.uiHash,backendHash:serverId,assets:UI_STATIC_FILES.length,projects:saved.length};
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{ console.log(JSON.stringify(await checkMain())); }
  catch(e){ console.error('主实例核验失败：'+e.message);process.exitCode=1; }
}
