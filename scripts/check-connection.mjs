// Explicit read-only preflight before changing a client's MCP endpoint.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const expectedTools=['studio_projects','studio_templates','studio_capabilities','studio_create_project','studio_upload','studio_state','studio_ui','studio_invoke','studio_feedback','studio_brief','studio_open','studio_export','studio_board','studio_team'];
const uiFiles=['index.html','styles.css','render-md.js','assistant.js','preview-gestures.js','app.js'];
const identityPath=p=>process.platform==='win32'?path.resolve(p).toLowerCase():path.resolve(p);
export function validateUrl(value){
  const u=new URL(value);
  if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||u.username||u.password||u.pathname!=='/'||u.search||u.hash)
    throw Error('必须指定明确的本机 HTTP 地址和端口，例如 http://127.0.0.1:8793');
  return u.origin;
}
export function verifyHealth(h,{url,data,version,uiHash}){
  if(!h||h.ok!==true||h.sidebar!==true||Number(h.port)!==Number(new URL(url).port))
    throw Error('目标不是指定的桌面工作室实例');
  if(typeof h.dataDir!=='string'||identityPath(h.dataDir)!==identityPath(data))
    throw Error('数据目录不一致，停止迁移');
  if(h.version!==version||h.uiHash!==uiHash)
    throw Error('运行服务与候选源码的版本或前端指纹不一致，停止迁移');
}
export function verifyProject(list,id){
  if(!Array.isArray(list?.projects)||!list.projects.some(p=>p.id===id&&!p.error))
    throw Error('目标实例没有准确的项目 ID 或项目无法读取');
}
export function verifyMcp(messages,id,version){
  const byId=new Map(messages.map(m=>[m.id,m]));
  const init=byId.get(1)?.result?.serverInfo;
  if(init?.name!=='agent-studio'||init?.version!==version)throw Error('MCP 服务名称或版本不一致');
  const names=byId.get(2)?.result?.tools?.map(t=>t.name);
  if(!names||names.length!==expectedTools.length||!expectedTools.every(n=>names.includes(n)))throw Error('MCP 工具清单不一致');
  const reply=byId.get(3)?.result;
  if(reply?.isError||!reply?.content?.[0]?.text)throw Error('MCP 项目读取失败');
  const manifest=JSON.parse(reply.content[0].text);
  if(manifest.project?.id!==id||!Array.isArray(manifest.rooms))throw Error('MCP 返回了非目标项目');
}
export async function check({url,data,project}){
  url=validateUrl(url);
  if(!data||!path.isAbsolute(data)||!project||!/^[a-z0-9][a-z0-9-]*$/.test(project))
    throw Error('需要 --data=<绝对数据目录> 与 --project=<准确项目ID>');
  const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
  const hash=createHash('sha256');
  for(const name of uiFiles)hash.update(fs.readFileSync(path.join(root,'public',name)));
  const uiHash=hash.digest('hex').slice(0,10);
  async function get(endpoint){
    const r=await fetch(url+endpoint,{redirect:'error',signal:AbortSignal.timeout(3000)});
    if(!r.ok)throw Error('工作室读取失败: HTTP '+r.status);
    return r.json();
  }
  verifyHealth(await get('/api/health'),{url,data,version,uiHash});
  verifyProject(await get('/api/studio'),project);
  const requests=[
    {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18'}},
    {jsonrpc:'2.0',id:2,method:'tools/list'},
    {jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'studio_ui',arguments:{project}}},
  ];
  const proc=spawnSync(process.execPath,[path.join(root,'mcp.mjs')],{
    cwd:root,env:{...process.env,STUDIO_URL:url},input:requests.map(x=>JSON.stringify(x)).join('\n')+'\n',
    encoding:'utf8',timeout:12000,maxBuffer:16*1024*1024,windowsHide:true
  });
  if(proc.error||proc.status!==0)throw Error('MCP 进程失败或超时');
  verifyMcp(proc.stdout.trim().split('\n').map(s=>JSON.parse(s)),project,version);
  // No project contents, credentials, config writes or model requests.
  return {ok:true,url,version,uiHash,project,tools:expectedTools.length};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const args=Object.fromEntries(process.argv.slice(2).map(arg=>{
      const m=arg.match(/^--(url|data|project)=(.+)$/);if(!m)throw Error('使用 --url=... --data=... --project=...');return [m[1],m[2]];
    }));
    console.log(JSON.stringify(await check(args),null,2));
  }catch(e){console.error('连接核验失败：'+e.message);process.exitCode=1;}
}
