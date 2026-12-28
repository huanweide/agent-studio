import fs from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const hook=fileURLToPath(new URL('hook.mjs',import.meta.url)).replaceAll('\\','/');
const exe=process.execPath.replaceAll('\\','/');
const targets={workbuddy:'.workbuddy/settings.json',codex:'.codex/hooks.json',claude:'.claude/settings.json',trae:'.trae-cn/hooks.json',agy:'.gemini/config/hooks.json'};
for(const [c,name] of Object.entries(targets)){
 try{
 const f=join(homedir(),name);
 const original=fs.existsSync(f)?fs.readFileSync(f,'utf8'):'{}';
 const cfg=JSON.parse(original.replace(/^\uFEFF/,''));
 const group=c==='agy'?'sirui-learning':'hooks';
 const events=c==='agy'?['PreInvocation','PreToolUse','Stop']:['UserPromptSubmit','PreToolUse','Stop'];
 const hooks=cfg[group]??={};
 for(const e of events){
 const list=hooks[e]??=[];
 const command='"'+exe+'" --no-warnings "'+hook+'" '+c+' '+e;
 if(JSON.stringify(list).includes('teaching/hook.mjs'))continue;
 const cmd={type:'command',command,timeout:10};
 list.push(e==='PreInvocation'?cmd:{...(e==='PreToolUse'?{matcher:'.*'}:{}),hooks:[cmd]});
 }
 if(process.argv.includes('--apply') && JSON.stringify(JSON.parse(original.replace(/^\uFEFF/,'')))!==JSON.stringify(cfg)){
 if(fs.existsSync(f)&&fs.readFileSync(f,'utf8')!==original)throw Error('配置已变更');
 const tmp=f+'.learning-'+process.pid;
 fs.writeFileSync(tmp,JSON.stringify(cfg,null,2)+'\n',{flag:'wx',mode:0o600});
 JSON.parse(fs.readFileSync(tmp,'utf8'));fs.renameSync(tmp,f);
 }
 const actual=fs.existsSync(f)?fs.readFileSync(f,'utf8'):'';
 console.log(c,events.length,(actual.match(/teaching\/hook.mjs/g)||[]).length);
 }catch(e){console.log(c,e.code||e.name)}
}

