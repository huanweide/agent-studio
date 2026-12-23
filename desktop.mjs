import {spawn} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
const root=process.env.STUDIO_CODEX_ROOT;
if(!root||!path.isAbsolute(root)||!fs.statSync(root).isDirectory())throw Error('请选择项目文件夹');
const {server,createProject}=await import('./server.mjs');
const index=path.join(process.env.STUDIO_DATA||'studio-data','studio.json');
if(!fs.existsSync(index)||!JSON.parse(fs.readFileSync(index,'utf8')).projects.length)createProject({name:'我的工作台',template:'canvas'});
function show(){
  const url='http://127.0.0.1:'+server.address().port;
  const edge=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles].filter(Boolean).map(p=>path.join(p,'Microsoft/Edge/Application/msedge.exe')).find(p=>fs.existsSync(p));
  if(edge)spawn(edge,['--app='+url],{stdio:'ignore'}).on('error',()=>console.log(url));
  console.log('工作室地址',url);
}
if(server.listening)show();else server.once('listening',show);
