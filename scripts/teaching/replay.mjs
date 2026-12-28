import {readFileSync,mkdtempSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=mkdtempSync(join(tmpdir(),'learning-config-'));
const targets={codex:'.codex/hooks.json',claude:'.claude/settings.json',trae:'.trae-cn/hooks.json',workbuddy:'.workbuddy/settings.json',agy:'.gemini/config/hooks.json'};
function run(client,event,data={}){
 const cfg=JSON.parse(readFileSync(join(homedir(),targets[client]),'utf8'));
 const arr=cfg[client==='agy'?'sirui-learning':'hooks'][event].flatMap(x=>x.hooks||[x]);
 const expected='"'+process.execPath.replaceAll('\\','/')+'" --no-warnings "'+fileURLToPath(new URL('hook.mjs',import.meta.url)).replaceAll('\\','/')+'" '+client+' '+event;
 const selected=arr.filter(x=>x.command===expected);
 assert.equal(selected.length,1);
 const r=spawnSync(selected[0].command,{shell:true,encoding:'utf8',input:JSON.stringify({session_id:client,cwd:root,...data}),env:{...process.env,LESSON_TEST_ROOT:root}});
 assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
}
for(const c of Object.keys(targets)){
 if(c==='agy'){assert.ok(run(c,'PreInvocation').injectSteps);assert.equal(run(c,'PreToolUse',{toolCall:{name:'run_command'}}).decision,'deny');console.log(c,'PASS 2');continue}
 assert.ok(run(c,'UserPromptSubmit',{prompt:'讲解雨后反光'}).hookSpecificOutput);
 if(c==='codex')run(c,'Stop',{last_assistant_message:'专业表达｜镜面反射\n原理｜平整光滑的表面会集中反射光线\n请复述｜为什么雨后路面反光？'});
 else run(c,'Stop',{last_assistant_message:'先作答'});
 run(c,'UserPromptSubmit',{prompt:'继续'});
 assert.equal(run(c,'PreToolUse',{tool_name:'Bash'}).hookSpecificOutput.permissionDecision,'deny');
 console.log(c,'PASS 3')
}
