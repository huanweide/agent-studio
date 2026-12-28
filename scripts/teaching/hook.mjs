import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
import {homedir} from 'node:os';
import {mkdirSync,readFileSync} from 'node:fs';
import {warmth} from '../../lib/teaching-style.mjs';

const [client,event]=process.argv.slice(2);
const input=JSON.parse(readFileSync(0,'utf8'));
const dir=process.env.LESSON_TEST_ROOT||join(homedir(),'.shared-agents','learning-state');
mkdirSync(dir,{recursive:true});
const db=new DatabaseSync(join(dir,'lessons.sqlite'));
db.exec('PRAGMA busy_timeout=3500; CREATE TABLE IF NOT EXISTS project(k TEXT PRIMARY KEY,v TEXT); CREATE TABLE IF NOT EXISTS trace(client TEXT, event TEXT, time TEXT, result TEXT); BEGIN IMMEDIATE');
const hash=x=>createHash('sha256').update(x).digest('hex');
const path=input.cwd||input.workspacePaths?.[0]||process.cwd();
const sid=hash(client+':'+(input.session_id||input.conversationId||'default'));
const key=hash(client+':'+(input.session_id||input.conversationId||'default')+':'+resolve(path).toLowerCase());
const p=JSON.parse(db.prepare('SELECT v FROM project WHERE k=?').get(key)?.v||'{"turns":{}}');
const txt=v=>typeof v==='string'?v.trim():'';
const prompt=txt(input.prompt||input.user_prompt||input.lastUserInput);
const last=txt(input.last_assistant_message||input.lastAssistantMessage||input.assistantMessage||input.response||input.message).replaceAll('**','').replace(/^\s*[-*•] +/gm,'');
const tool=txt(input.tool_name||input.toolCall?.name);
let turn=p.turns[sid]||{},out={},result='ok';

// 严师教学提示（考点讲透、思维导图全题型覆盖、严格判卷）
const teaching=warmth+'先重构意图，教术语、因果与题型判定，不背死代码，优先工作室记录。未通过题会累计，不会就拆小步骤换讲法再考。「请复述」只考本轮已讲考点。收尾独立三行（空行隔开）：\n\n专业表达｜准确重写需求与核心术语\n\n原理｜因果、判定条件及可见效果\n\n请复述｜基于已讲考点的换条件追问，不代答。';
const review=warmth+'有未完成复述题（可继续提问，不会就先拆考点换讲法重讲）。先严格核对本人本轮回答，未答直接追问，不给提示放水，答错拿反例拆穿。判卷独立三行（空行隔开，勿加前缀）：\n\n引用｜逐字摘录本轮原话4到100字\n\n反馈｜指出对在哪个条件或错在哪个因果，至少8字\n\n判定｜通过 或 判定｜重答';
const briefSkip='本轮用户要求极简交付或免测：直接完成并给结果，无需强制三行收尾与复述题。';

const ctx=s=>{out={hookSpecificOutput:{hookEventName:event,additionalContext:s}}};
const emit=s=>{if(client==='agy')out={injectSteps:[{systemMessage:{systemMessage:s}}]};else ctx(s)};
const block=s=>{result='blocked';out={decision:'block',reason:s}};
const read=/^(Read|Glob|Grep|list_dir|read_file|view_file|search_files|studio_state|studio_ui|studio_brief|WebSearch|WebFetch|list_directory)$/i.test(tool);
const write=/^(Write|Edit|MultiEdit|apply_patch|create_file|write_to_file|replace_file_content|write_file|edit_file)$/i.test(tool);
const substantive=/开发|实现|重构|编写|写.{0,6}(代码|函数|网页|程序)|做.{0,6}(题|网页|系统|功能)|解题|讲解|教我|单片机|求解|计算题|下一题|vibe.?cod|implement|build a/i;
const trivial=/错别字|改个颜色|修正拼写|typo/i;
const skipRe=/不用汇报|无需汇报|不要汇报|只推代码|完成就\s*push|免测|跳过复述/i;

if(event==='UserPromptSubmit'||event==='PreInvocation'){
  const promptHash=hash(prompt);
  const pendingId=p.pending?.id||'';
  const hasTurn=typeof turn.created==='number';
  // 只有新轮次（无 turn / 新用户消息 / 待答状态变化）才重建 turn，防止工具回调清零 required/retry
  const isNewTurn=!hasTurn||turn.promptHash!==promptHash||(turn.id||'')!==pendingId;
  if(isNewTurn){
    const isExempt=!p.pending&&(trivial.test(prompt)||skipRe.test(prompt));
    turn={
      created:Date.now(),
      promptHash,
      id:pendingId||undefined,
      required:!isExempt&&substantive.test(prompt),
      simple:isExempt,
      retry:(turn.id||'')===pendingId&&turn.promptHash===promptHash?turn.retry:false,
    };
    if(p.pending){
      result='waiting';
      if(!p.pending.missing&&prompt.length>=4&&!/^(?:请|直接|那就|好|好了|我懂了|我知道了|跳过|别讲了|继续|下一题|下一个|做|开发|功能|往下|吧|[。！!，,\s])+$/i.test(prompt)){
        // 仅保存本轮短片段摘要，供逐字引用核对
        turn.quotes=[];
        for(let i=0;i<=Math.min(prompt.length,2048)-4;i++)turn.quotes.push(hash(i+':'+prompt.slice(i,i+4)));
      }
    }
  }

  const mode=p.pending?.missing?'missing':p.pending?'review':turn.simple?'skip':'teaching';
  const injectKey=hash(mode+'|'+pendingId+'|'+promptHash);
  // 按轮幂等去重：同一用户消息 + 同一待答状态只注入一次，后续工具返回直接 {}
  if(turn.lastInjectKey===injectKey){
    result='dedup';
  }else{
    const message=mode==='missing'?'上轮漏教，先补课。'+teaching:mode==='review'?review+' 本题：'+p.pending.q:mode==='skip'?briefSkip:teaching;
    emit(message);
    turn.lastInjectKey=injectKey;
  }
}else if(event==='PreToolUse'){
  // 不再用跨端/全局 PreToolUse 阻断工具执行；只记录是否发生写操作，避免客户端互相锁死
  if((write||(/^(Bash|shell|shell_command|exec_command|run_command|PowerShell)$/i.test(tool)&&/Set-Content|Add-Content|Out-File|apply_patch|writeFile|write_text|write_bytes|\btee\s|\s>+\s*[^&]/i.test(input.tool_input?.command||input.tool_input?.cmd||'')))&&!turn.simple)turn.required=true;
}else if(event==='Stop'){
  // agy 等客户端的 Stop 可能不透传助手正文；拿不到文本时不做盲拦，避免无限重试或误标 missing
  if(client==='agy'&&!last){
    result='skip_no_msg';
  }else{
  const field=k=>last.match(new RegExp('(?:^|\\n)\\s*'+k+'[｜|：:]\\s*([^\\n]+)'))?.[1].trim()||'';
  if(p.pending?.missing){
    if(field('请复述').length>=6&&field('原理').length>=8&&field('专业表达').length>=4){p.pending={id:randomUUID(),q:field('请复述').slice(0,240)};result='waiting'}else result='missing';
  }else if(p.pending){
    const quote=field('引用').replace(/^[「“"]|[」”"]$/g,''),fb=field('反馈'),verdict=field('判定').replace(/[。.!！]+$/,'');
    const valid=turn.id===p.pending.id&&quote.length>=4&&quote.length<=100&&turn.quotes?.some((_,j)=>[...Array(quote.length-3).keys()].every(i=>turn.quotes[j+i]===hash((j+i)+':'+quote.slice(i,i+4))))&&fb.length>=8;
    if(valid&&verdict==='通过'){delete p.pending;result='passed'}
    else if(valid&&verdict==='重答')result='retry';
    else if((verdict||turn.required)&&!turn.retry&&!input.stop_hook_active){turn.retry=true;block(review+' 引用须为本轮原文4至100字，未答直接追问。')}
  }else if(turn.required||(!turn.simple&&field('请复述'))){
    const question=field('请复述');
    if(question.length>=6&&field('原理').length>=8&&field('专业表达').length>=4){
      p.pending={id:randomUUID(),q:question.slice(0,180)};result='waiting';
    }else if(!turn.retry&&!input.stop_hook_active){turn.retry=true;block(teaching+' 每项独占一行，使用全角竖线。')}
    else {p.pending={id:randomUUID(),missing:true,q:'请补充上个任务的专业表达、原理和复述题。'};result='missing'}
  }
  }
  if(result!=='blocked')turn={};
}
for(const [id,t] of Object.entries(p.turns))if(Date.now()-(t.created||0)>86400000)delete p.turns[id];
if(Object.keys(turn).length)p.turns[sid]=turn;else delete p.turns[sid];
db.prepare('INSERT OR REPLACE INTO project VALUES (?,?)').run(key,JSON.stringify(p));
db.prepare("INSERT INTO trace VALUES (?,?,datetime('now'),?)").run(client,event,result);
db.exec("DELETE FROM trace WHERE rowid <= (SELECT MAX(rowid)-1000 FROM trace); COMMIT");
db.close();
process.stdout.write(JSON.stringify(out));
