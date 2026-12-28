import {spawnSync} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=mkdtempSync(join(tmpdir(),'teach-test-'));
const hook=fileURLToPath(new URL('hook.mjs',import.meta.url));
function run(c,e,data={},cwd='C:/example'){
 const r=spawnSync(process.execPath,['--no-warnings',hook,c,e],{input:JSON.stringify({cwd,session_id:c,...data}),encoding:'utf8',env:{...process.env,LESSON_TEST_ROOT:root}});
 assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
}
const ask=(c,prompt)=>run(c,'UserPromptSubmit',{prompt});
const stop=(c,last_assistant_message)=>run(c,'Stop',{last_assistant_message});
const check=(c,cwd='C:/example')=>run(c,'PreToolUse',{tool_name:'Write'},cwd);

// 1. 基础教学与判卷（各端各自隔离，且 PreToolUse 不再硬拦阻断）
for(const c of ['codex','claude','trae']){
 assert.ok(ask(c,'教我单片机').hookSpecificOutput.additionalContext);
 assert.equal(stop(c,'完毕').decision,'block');
 stop(c,'专业表达｜低电平点亮发光二极管\n原理｜输出低电平形成电流回路\n请复述｜为什么低电平能点亮？');
 assert.deepEqual(check(c),{});
 // 其他端（agy）同目录不可被 codex/claude/trae 的 pending 传染拦截
 assert.deepEqual(run('agy','PreToolUse',{toolCall:{name:'run_command'}},'C:/example'),{});
 assert.ok(run('agy','PreInvocation',{lastUserInput:'帮我修个bug-'+c},'C:/example').injectSteps?.[0]?.systemMessage?.systemMessage?.includes('专业表达'));
 // 同一端自己的判卷逻辑仍严格校验引用
 ask(c,'低电平一定会亮');stop(c,'引用｜低电平一定会亮\n反馈｜还要看接线能否形成回路\n判定｜重答');
 ask(c,'低电平形成电流回路');
 stop(c,'引用｜形成电流回路\n反馈｜解释了电流路径与点亮的关系\n判定｜通过');
 console.log(c,'PASS (隔离 + 无互锁)');
}

// 2. 按轮幂等去重 + 工具回调不覆写 turn.required + 免测豁免 + agy Stop 空正文保护
const agyRoot='C:/dedup-test';
assert.ok(run('agy','PreInvocation',{lastUserInput:'帮我查个东西'},agyRoot).injectSteps);
for(let i=0;i<4;i++){
 assert.deepEqual(run('agy','PreInvocation',{lastUserInput:'帮我查个东西'},agyRoot),{});
}
run('agy','PreToolUse',{toolCall:{name:'write_file'}},agyRoot);
assert.deepEqual(run('agy','PreInvocation',{lastUserInput:'帮我查个东西'},agyRoot),{});
assert.equal(run('agy','Stop',{last_assistant_message:'改好了'},agyRoot).decision,'block');
run('agy','Stop',{last_assistant_message:'改好了'},agyRoot);

const skipRoot='C:/skip-test';
const skipMsg=run('agy','PreInvocation',{lastUserInput:'优化一下，不用汇报，完成就push'},skipRoot);
assert.ok(skipMsg.injectSteps?.[0]?.systemMessage?.systemMessage?.includes('免测'));
run('agy','PreToolUse',{toolCall:{name:'write_file'}},skipRoot);
assert.deepEqual(run('agy','Stop',{last_assistant_message:'已推送。'},skipRoot),{});
const fresh=run('agy','PreInvocation',{lastUserInput:'优化一下，不用汇报，完成就push'},skipRoot);
assert.ok(fresh.injectSteps);

const noMsgRoot='C:/agy-nomsg';
run('agy','PreInvocation',{lastUserInput:'开发一个小功能'},noMsgRoot);
assert.deepEqual(run('agy','Stop',{},noMsgRoot),{});
assert.deepEqual(run('agy','PreToolUse',{toolCall:{name:'write_file'}},noMsgRoot),{});
console.log('去重注入、状态保留、免测豁免、agy Stop 空正文保护、跨端零互锁 PASS');
