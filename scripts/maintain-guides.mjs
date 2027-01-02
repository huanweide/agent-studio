// 在原有六域导图上维护源码索引。推送检查只读对象，不检出分支、不执行待推送源码。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
export const guide = 'skills/agent-studio/references/backend-domains.md';
const entry = 'docs/project-guides/agent-fw0n.md';
const begin = '<!-- studio:auto:begin -->', end = '<!-- studio:auto:end -->';
const code = /^(?:[\w-]+\.mjs|lib\/[\w/-]+\.(?:m?js|ts)|public\/[\w/-]+\.(?:m?js|ts|html|css))$/;
const clean = s => s.replace(/\r\n/g, '\n');
const wanted = f => f === guide || f === entry || f === 'package.json' || code.test(f) || /^scripts\/[\w-]+\.mjs$/.test(f);
const git = (args, opt = {}) => execFileSync('git', args, {cwd: root, encoding:'utf8', maxBuffer: 32*1024*1024, ...opt});
const list = (dir, prefix='') => fs.readdirSync(dir,{withFileTypes:true}).flatMap(e => {
  const rel = prefix + e.name;
  if (e.isDirectory() && /^(lib|public)(\/|$)/.test(rel)) return list(path.join(dir,e.name),rel+'/');
  return e.isFile() && code.test(rel) ? [rel] : [];
});
export function worktree() {
  const paths = [...list(root),guide,entry,'package.json',...fs.readdirSync(path.join(root,'scripts')).filter(x=>x.endsWith('.mjs')).map(x=>'scripts/'+x)];
  return new Map(paths.map(f=>[f,clean(fs.readFileSync(path.join(root,f),'utf8'))]));
}

// 通过 blob 哈希读取暂存区或推送目标。一次读取全部内容，保留多字节路径及换行。
export function snapshot(oid) {
  const items = git(oid ? ['ls-tree','-rz',oid] : ['ls-files','--stage','-z']).split('\0').filter(Boolean);
  const files = [];
  for (const row of items) {
    const i = row.indexOf('\t'), file = row.slice(i+1);
    if (!wanted(file)) continue;
    const [mode, second, third] = row.slice(0,i).split(' ');
    assert(/^100(644|755)$/.test(mode) && (oid ? second === 'blob' : third === '0'), '拒绝链接或未解决冲突 '+file);
    files.push([file,oid ? third : second]);
  }
  const buf = git(['cat-file','--batch'],{encoding:null,input:files.map(f=>f[1]+'\n').join('')});
  let pos=0;
  return new Map(files.map(([file,id])=>{
    const start=buf.indexOf(10,pos)+1;
    const [hash,type,size]=buf.toString('ascii',pos,start-1).split(' ');
    assert(hash===id && type==='blob' && Number.isSafeInteger(+size),'Git 对象读取不完整');
    pos=start+Number(size)+1;
    return [file,clean(buf.toString('utf8',start,pos-1))];
  }));
}
function strings(source, key) {
  const body = source.split('export const '+key)[1]?.split(']')[0];
  assert(body && /^\s*=\s*\[/.test(body),'清单缺少 '+key);
  return Array.from(body.matchAll(/['"]([\w./-]+)['"]/g),m=>m[1]);
}
function same(a,b,what) {
  const extra=a.filter(x=>!b.includes(x)),missing=b.filter(x=>!a.includes(x));
  assert(!extra.length&&!missing.length&&new Set(a).size===a.length&&new Set(b).size===b.length,
    what+' 不一致或重复，左侧独有 ['+extra+']，右侧独有 ['+missing+']');
}
// 业务约束由回归测试证明，源码定位按实际行号刷新。目录中的 actor 标签不能替代运行时判断。
const scenarios = [
  ['保存批注草稿', '草稿', '仅此浏览器，尚未提交评审'],
  ['批注提交评审', 'review.submit', '已生成批注，勿再另建。同轮同内容去重，改内容 409，Agent 提交 403'],
  ['退回交付', 'review.return', '本人给出退回原因，重新讨论。旧批准与旧回执不可复用'],
  ['流程受阻', 'flow.check', '学习受阻返回练习位置，回到流程后由本人重新操作'],
  ['直接加项目批注', 'mark.create', '不建评审轮次。空文字 400，失效卡片 404'],
  ['批注关单', 'mark.resolve', '人和 Agent 均可，需已有 markId'],
  ['批注重开', 'mark.reopen', '人和 Agent 均可，需已有 markId'],
  ['新增卡片', 'item.add', '新建对象，返回新 id'],
  ['编辑或移动卡片', 'item.update', '复用原 id，已删除先恢复'],
  ['文档追加段落', 'doc.append', '锁定 423，失效 docId 不可回退到另一文档'],
  ['切换文档状态', 'doc.setStatus', '改变锁定状态，不写正文'],
];
const inline = s => '`'+s+'`';
export function routes(files) {
  const app = files.get('public/app.js').split('\n');
  const server = files.get('server.mjs').split('\n');
  const catalog = files.get('lib/capabilities.mjs');
  const mcp = files.get('mcp.mjs');
  const find = (rows, text) => {
    const line = rows.findIndex(row=>row.includes(text));
    assert(line >= 0, '入口已变化，需核对前后端指引 '+text);
    return line+1;
  };
  for (const key of ['action','agent','batch']) {
    find(server, "sub === '"+key+"' && req.method === 'POST'");
    const caller=key==='action'?app.join('\n'):mcp;
    assert(caller.includes('/api/projects/') && caller.includes('/'+key+'`'), '缺少调用端 '+key);
  }
  const excluded = files.get('lib/batch.mjs').match(/GLOBAL_SIDE_EFFECT\s*=\s*new Set\(\[([^\]]+)\]/)?.[1];
  assert(excluded,'批次限制已变化，请核对');
  const rows = [
    '### 先看前端意图，再选后端动作','',
    '项目内 POST 入口　人用 `/api/projects/:id/action`，Agent 用同前缀的 `/agent`。普通单步共用 `invokeChecked → invoke → invokeCore`，身份和权限分别核对。',
    '',
    '| 前端意图 | 复用动作 | 入口行号（app.js → server.mjs） | 何时拆开或被拦 |',
    '|---|---|---|---|',
  ];
  for(const [label,name,rule] of scenarios) {
    if(name==='草稿') {
      rows.push('| '+label+' | `localStorage` | '+find(app,'localStorage.setItem(draftKey(),JSON.stringify(draft))')+' → 本机 | '+rule+' |');
      continue;
    }
    const line=find(server,"case '"+name+"':");
    const hits=app.flatMap((s,i)=>s.includes("act('"+name+"'")||s.includes('data-act="'+name+'"')?[i+1]:[]);
    if(name!=='mark.create') assert(hits.length,'找不到页面动作 '+name);
    const declared=[...catalog.matchAll(/['"]?action['"]?\s*:\s*['"]([\w.]+)['"]/g)].some(m=>m[1]===name);
    assert(declared,'动作未登记 '+name);
    const review=name==='review.submit'?' → reviews.mjs '+find(files.get('lib/reviews.mjs').split('\n'),"action === 'review.submit'"):'';
    rows.push('| '+label+' | '+inline(name)+' | '+(hits.join('、')||'直接调用')+' → '+line+review+' | '+rule+' |');
  }
  const single=[...excluded.matchAll(/['"]([\w.]+)['"]/g)].map(m=>inline(m[1]));
  assert(single.length,'缺少不可批量执行的动作');
  rows.push('', '跨工作区写入　受 `guardRoomWrite` 保护的动作会拒绝越界 Agent（409）。先核对归属。批量 `/batch` 必须把 '+single.join('、')+' 拆成单步。');
  return rows;
}

export function generate(files) {
  const doc=files.get(guide), brief=files.get(entry);
  assert(doc && brief,'缺少职责导图或项目须知');
  assert(Buffer.byteLength(brief)<=4096 && brief.includes(guide) && brief.includes('guides:refresh'),'接手指引超出 4096 字节或缺少维护入口');
  assert(doc.split(begin).length===2 && doc.split(end).length===2 && doc.indexOf(begin)<doc.indexOf(end),'导图自动区标记损坏');
  const version=JSON.parse(files.get('package.json')).version;
  const server=files.get('server.mjs')?.match(/const VERSION = '([^']+)'/)?.[1];
  const mcp=files.get('mcp.mjs')?.match(/serverInfo:\s*\{\s*name:\s*'agent-studio',\s*version:\s*'([^']+)'/)?.[1];
  assert(version && server===version && mcp===version,'版本不一致 package='+version+' server='+server+' MCP='+mcp);
  const manual=doc.slice(0,doc.indexOf(begin));
  const domains=manual.split('\n').filter(line=>/^\| 0[1-6] /.test(line));
  assert(domains.length===6&&domains.every((line,i)=>line.startsWith('| 0'+(i+1)+' ')),'职责域须按 01 至 06 排列');
  const owners=new Set();
  for (const row of domains) {
    const paths=[...row.split('|')[2].matchAll(/`([\w./-]+)`/g)].map(m=>m[1]);
    assert(paths.length,'空职责域 '+row.split('|')[1]);
    for (const f of paths) {
      assert(files.has(f),'导图所列文件不存在 '+f);
      assert(!owners.has(f),'正本重复归属 '+f); owners.add(f);
    }
    for (const [,f] of row.matchAll(/`(scripts\/[\w-]+\.mjs)`/g)) assert(files.has(f),'回归入口不存在 '+f);
  }
  for(const key of ['frontend-mastery','test:studio-ui','guides:audit','guides:refresh']) {
    assert(doc.includes(key) && brief.includes(key),'维护入口缺失 '+key);
  }
  const sources=[...files.keys()].filter(f=>code.test(f)).sort();
  for(const f of sources.filter(f=>!f.startsWith('public/'))) assert(owners.has(f),'请在原导图第二列补齐职责归属 '+f);
  const manifest=files.get('lib/manifest.mjs');
  const ui=strings(manifest,'UI_ASSETS'), tools=strings(manifest,'MCP_TOOL_NAMES');
  const html=files.get('public/index.html');
  const refs=Array.from(html.matchAll(/(?:src|href)=["']\/([\w./-]+\.(?:m?js|css))["']/g),m=>m[1]);
  const embedded=Array.from(files.get('server.mjs').matchAll(/(?:frontendFiles\.asset\(|path\.join\(PUBLIC_DIR,)\s*['"]([\w./-]+\.(?:m?js|css))['"]\)/g),m=>m[1]);
  same(ui,['index.html',...refs,...embedded],'前端清单与页面及服务端加载项');
  same(ui,sources.filter(f=>f.startsWith('public/')).map(f=>f.slice(7)),'前端清单与磁盘');
  same(tools,Array.from(files.get('mcp.mjs').matchAll(/\{\s*name:\s*['"](studio_[a-z_]+)['"]\s*,\s*description:/g),m=>m[1]),'MCP 清单与实现');
  const lines=[...routes(files),'','### 随源码更新的定位信息 · v'+version,'',
    '首页及直接引用（'+(refs.length+1)+' 项）　'+['index.html',...refs].map(f=>'`'+f+'`').join(' → '),
    '', '服务端单独加载　'+embedded.map(f=>'`'+f+'`').join('、'),
    '', '工具入口（'+tools.length+' 项）　'+tools.map(t=>'`'+t+'`').join('、'),''];
  for (const [f,names] of [['server.mjs',['invoke','invokeCore','commitSingleTx']],['lib/tx.mjs',['beginTx','commitTx','rollbackTx']],['public/app.js',['renderCanvas']]]) {
    const rows=files.get(f).split('\n');
    const locations=names.map(n=>{
      const i=rows.findIndex(l=>l.trimStart().startsWith('function '+n+'(')||l.trimStart().startsWith('export function '+n+'('));
      assert(i>=0,'找不到已登记的函数 '+f+' / '+n+'，请复核导图和检查规则');
      return '`'+n+'` L'+(i+1);
    });
    lines.push('- `'+f+'`　'+locations.join('、'));
  }
  return doc.slice(0,doc.indexOf(begin)+begin.length)+'\n'+lines.join('\n')+'\n'+doc.slice(doc.indexOf(end));
}
export function refresh(files, mode) {
  const next=generate(files), prev=files.get(guide);
  if(next===prev) return;
  assert(['refresh','pre-commit'].includes(mode),'提交中的导图已过期，请运行 npm run guides:refresh 并把导图加入本次提交');
  const file=path.join(root,guide);
  const raw=fs.readFileSync(file,'utf8');
  assert(clean(raw)===prev,'导图含未暂存修改，自动维护已暂停。请先核对 '+guide);
  const result=raw.includes('\r\n')?next.replace(/\n/g,'\r\n'):next;
  fs.writeFileSync(file,result);
  if(mode==='pre-commit') {
    // 只把本次计算的内容放入索引，不暂存随后出现的其他编辑。
    const hash=git(['hash-object','-w','--stdin'],{input:next}).trim();
    git(['update-index','--cacheinfo','100644,'+hash+','+guide]);
  }
  console.log('已刷新原导图的接口速查、前端资源、工具和函数定位'+(mode==='pre-commit'?'（已随本次提交暂存）':''));
}

// 只在临时源码副本中做静态分析，不调用模型、不装插件、不写工作室数据。
export const calls = [
  ['server_invoke','lib_tx_begintx'],
  ['server_invoke','server_invokecore'],
  ['server_invoke','server_commitsingletx'],
  ['server_commitsingletx','lib_tx_committx'],
  ['server_invoke','lib_tx_rollbacktx'],
  ['server_commitsingletx','lib_events_bus_publish']
];
export function judge(g, findings, count, log=console.log) {
  assert(findings.analysis?.coverage?.parseErrors?.length===0,'Archify 源码解析不完整');
  assert(!g.failed?.length,'Graphify 提取失败 '+JSON.stringify(g.failed));
  const edges = new Set(g.links.filter(e=>e.relation==='calls'&&e.confidence==='EXTRACTED').map(e=>e.source+'>'+e.target));
  const missing = calls.filter(([a,b])=>!edges.has(a+'>'+b));
  assert(!missing.length,'Graphify 未证实调用，请复查源码或同步规则：'+missing.map(x=>x.join(' → ')).join('、'));
  assert(count>0 && Array.isArray(findings.diagnostics),'Archify 未完成分析');
  const issues=findings.diagnostics;
  const blockers=issues.filter(x=>x.severity==='error'||['coupling/import-cycle','coupling/cycle'].includes(x.code));
  const hot=issues.filter(x=>x.code==='complexity/function').sort((a,b)=>b.evidence.complexity-a.evidence.complexity)[0];
  log('Graphify 已核对 '+calls.length+' 条调用。Archify 分析 '+count+' 个文件，警告 '+findings.summary.warnings+'，提示 '+findings.summary.info+'。');
  if(hot) log('优先复核 '+hot.subject.file+' L'+hot.subject.line+' '+hot.subject.function+'，圈复杂度 '+hot.evidence.complexity+'（提示）');
  for (const x of issues.filter(x=>x.code.startsWith('coupling/')).slice(0,6)) log(x.code+' · '+(x.subject?.file || x.subject?.module || x.message));
  assert(!blockers.length,'有循环依赖或错误级诊断，请复核：'+blockers.map(x=>x.message).slice(0,3).join('；'));
}
export function audit(files) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-check-'));
  const src=path.join(dir,'src'),out=path.join(dir,'arch');
  const bin=process.env.STUDIO_ARCHIFY_CLI || path.join(os.homedir(),'.local','share','studio-tools','archify','bin','archify.mjs');
  const opt={cwd:src,timeout:90000,encoding:'utf8',windowsHide:true,env:{...process.env,PYTHONUTF8:'1',npm_config_offline:'true',npm_config_ignore_scripts:'true'}};
  const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
  try {
    assert(fs.existsSync(bin),'缺少 Archify 命令行。请配置 STUDIO_ARCHIFY_CLI 指向已审计的 bin/archify.mjs');
    let count=0;
    for(const [f,txt] of files) {
      if(!code.test(f)||!/[.](m?js|ts)$/.test(f)) continue;
      const name=path.resolve(src,f);
      assert(name.startsWith(src+path.sep),'拒绝越界路径');
      fs.mkdirSync(path.dirname(name),{recursive:true});
      fs.writeFileSync(name,txt); count++;
    }
    const receipt=JSON.parse(execFileSync(process.execPath,[bin,'code-analysis','check',src,'--out',out,'--language','ts','--fail-on','never','--json'],opt));
    assert(receipt.status==='ok' && receipt.files===count,'Archify 覆盖不完整 '+receipt.files+'/'+count);
    const report=json(path.join(out,'findings.json'));
    // 直接取原始调用边。update 的 --no-viz 在 0.9.139 不可用。
    const py=process.env.STUDIO_GRAPHIFY_PYTHON || path.join(
      execFileSync('uv',['tool','dir'],opt).trim(),'graphifyy',process.platform==='win32'?'Scripts/python.exe':'bin/python');
    assert(fs.existsSync(py),'未找到 graphifyy 的 Python，请配置 STUDIO_GRAPHIFY_PYTHON');
    const extract=`
from pathlib import Path
from graphify.extract import extract
import json
paths=sorted(p for p in Path('.').rglob('*') if p.suffix in ('.mjs','.js','.ts'))
data=extract(paths)
calls=[{k:e[k] for k in ('source','target','relation','confidence')} for e in data['edges'] if e['relation']=='calls' and e['source'] in ('server_invoke','server_commitsingletx')]
Path('../calls.json').write_text(json.dumps(dict(links=calls,failed=data['failed_sources'])),encoding='utf8')`;
    execFileSync(py,['-I','-X','utf8','-c',extract],opt);
    judge(json(path.join(dir,'calls.json')),report,count);
  } finally {
    // 仅回收本进程创建的临时目录。
    if (path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('studio-check-')) fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
  }
}
export function targets(text) {
  const unique=new Set();
  for(const line of text.split(/\r?\n/).filter(x=>x.trim())) {
    const [local,oid,remote,old,...rest]=line.trim().split(/\s+/);
    assert(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid)&&remote&&old&&!rest.length,'推送引用格式异常');
    if(!/^0+$/.test(oid)&&oid!==old) unique.add(oid);
  }
  return unique;
}
export function main(mode) {
  if(mode==='find') {
    const term=process.argv.slice(3).join(' ').toLowerCase().trim();
    const table=routes(worktree());
    const matches=table.filter(line=>line.startsWith('| ') && !line.startsWith('| 前端意图') && line.toLowerCase().includes(term));
    const selection=[...table.slice(0,6), ...matches, '', table.at(-1)];
    if(term && matches.length===0) console.log('未收录该意图，请查 lib/capabilities.mjs 和实际处理分支。');
    console.log(selection.join('\n'));
    return;
  }
  if(mode==='pre-push'){
    for(const id of targets(fs.readFileSync(0,'utf8'))){
      console.log('核对待推送版本 '+id.slice(0,12));
      const files=snapshot(id);
      refresh(files,mode); audit(files);
    }
    return;
  }
  assert(['check','refresh','audit','pre-commit'].includes(mode),'未知维护命令');
  const files=mode==='pre-commit'?snapshot():worktree();
  refresh(files,mode);
  console.log('✓ 六域职责、前端入口、MCP 清单与导图定位一致');
  if(mode==='audit') audit(files);
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try{main(process.argv[2]||'check');}
  catch(e){console.error('工作室指引检查失败：'+e.message.slice(0,650));process.exitCode=1;}
}
