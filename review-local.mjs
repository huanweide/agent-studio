import path from 'node:path';
import fs from 'node:fs';
import {once} from 'node:events';
import {run} from './lib/codex.mjs';
import {watchOwned} from './lib/wake.mjs';
const port=18863;
const folder=path.resolve(process.env.STUDIO_REVIEW_HOME||'review-local');
const root=path.join(folder,'workspace'),binding=path.join(folder,'owner.json');
fs.mkdirSync(root,{recursive:true});
Object.assign(process.env,{HOST:'127.0.0.1',PORT:String(port),STUDIO_DATA:path.join(folder,'data'),STUDIO_SIDEBAR:'1',STUDIO_LOW:'1'});
delete process.env.STUDIO_CODEX_ROOT;
const {server,invoke,saveCtx,createProject,loadProject}=await import('./server.mjs');
if(!server.listening)await once(server,'listening');
let ctx,owner;
if(fs.existsSync(binding)){
  owner=JSON.parse(fs.readFileSync(binding,'utf8'));
  ctx=loadProject(owner.project);
  if(owner.root!==root||ctx.state.codexThread!==owner.thread)throw Error('绑定已改变，停止恢复');
}else{
  const task=process.argv.slice(2).join(' ').trim();
  if(!task)throw Error('首次启动请传入原型要求');
  const result=await run('No tools. No file edits. Return exactly one fenced html block containing a complete standalone HTML document with no external resources. '+task,null,root,false);
  const html=result.answer.match(/<html\b[\s\S]*<\/html>/i)?.[0];
  if(!html)throw Error('未收到完整原型');
  ctx=createProject({name:'原型评审',template:'canvas'});
  const room=ctx.state.rooms.find(r=>r.kind==='canvas');
  const {item}=invoke(ctx.id,'item.add',{roomId:room.id,kind:'preview',title:'阶段原型',html},{kind:'agent',name:'Codex'}).result;
  invoke(ctx.id,'view.focus',{itemId:item.id});
  ctx.state.ownedCard=item.id;ctx.state.codexThread=result.thread;ctx.state.codexRoot=root;saveCtx(ctx);
  owner={root,project:ctx.id,thread:result.thread,card:item.id};
  fs.writeFileSync(binding,JSON.stringify(owner),{flag:'wx'});
}
watchOwned(ctx,owner,{invoke,saveCtx});
console.log('READY http://127.0.0.1:'+port+'/#p='+ctx.id);
