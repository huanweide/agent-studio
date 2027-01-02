// 用空白副本重放导入顺序事故。即使回归失败，测试也够不到开发者的项目。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {test,after} from 'node:test';

const repo=fileURLToPath(new URL('../',import.meta.url));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-isolation-'));
after(()=>fs.rmSync(root,{recursive:true,force:true}));
for(const f of ['server.mjs','package.json','public','lib','scripts/continuity-test.mjs']){
  fs.cpSync(path.join(repo,f),path.join(root,f),{recursive:true});
}
function run(file,extra={}){
  const env={...process.env};
  for(const k of ['STUDIO_URL','STUDIO_DATA','STUDIO_TEST_ONLY','STUDIO_SIDEBAR','STUDIO_CODEX_ROOT'])delete env[k];
  return spawnSync(process.execPath,[file],{cwd:root,env:{...env,...extra},windowsHide:true,timeout:45000,encoding:'utf8'});
}
test('完整连续性回归不能生成默认项目或沿用父进程目录',()=>{
  const inherited=path.join(root,'inherited');
  fs.mkdirSync(inherited);
  const result=run('scripts/continuity-test.mjs',{STUDIO_DATA:inherited});
  assert.equal(result.status,0,result.stderr+' '+result.stdout.slice(-400));
  assert.deepEqual(fs.readdirSync(inherited),[],'测试跨入了父进程数据目录');
  assert.equal(fs.existsSync(path.join(root,'studio-data')),false);
});
test('先加载事务再指定临时目录时，首次写入前必须失败',()=>{
  fs.writeFileSync(path.join(root,'scripts/early-test.mjs'),`
    import {recoverPending} from '../lib/tx.mjs';
    process.env.STUDIO_DATA=process.env.NEW_DIR;
    process.env.STUDIO_TEST_ONLY='1';
    const {createProject}=await import('../server.mjs');
    createProject({name:'测试目录不应写入',template:'studio'});
  `);
  const alt=fs.mkdtempSync(path.join(root,'late-'));
  const result=run('scripts/early-test.mjs',{NEW_DIR:alt});
  assert.notEqual(result.status,0,'过早绑定默认目录未被拦截');
  assert.match(result.stderr,/STUDIO_DATA/);
  assert.equal(fs.existsSync(path.join(root,'studio-data')),false);
});
test('直接指定工作室正式目录和桌面侧栏目录也拒绝',()=>{
  fs.writeFileSync(path.join(root,'scripts/direct-test.mjs'),"import {loadStudio} from '../lib/store.mjs';loadStudio();");
  for(const dir of ['studio-data','desktop-data']){
    const result=run('scripts/direct-test.mjs',{STUDIO_DATA:path.join(root,dir)});
    assert.notEqual(result.status,0,dir);
    assert.match(result.stderr,/STUDIO_DATA/);
  }
});
test('过期的项目列表不能覆盖其他进程的新项目',()=>{
  const data=fs.mkdtempSync(path.join(root,'index-'));
  fs.writeFileSync(path.join(root,'writer.mjs'),`
    import {createProject} from './server.mjs';
    import {spawnSync} from 'node:child_process';
    createProject({name:'甲'});
    const other=spawnSync(process.execPath,['--input-type=module','-e',"import {createProject} from './server.mjs';createProject({name:'乙'})"],{encoding:'utf8',timeout:10000,windowsHide:true});
    if(other.status!==0)throw Error(other.stderr);
    try{createProject({name:'丙'})}catch(e){if(!/索引.*变化/.test(e.message))throw e}
  `);
  const result=run('writer.mjs',{STUDIO_DATA:data,STUDIO_TEST_ONLY:'1'});
  assert.equal(result.status,0,result.stderr);
  const indexed=JSON.parse(fs.readFileSync(path.join(data,'studio.json'))).projects;
  const actual=fs.readdirSync(path.join(data,'projects'));
  assert.deepEqual(indexed.sort(),actual.sort(),'旧进程覆盖了新索引或遗留无索引的项目');
  assert.ok(actual.length>=2);
});
test('合法的空索引也不能掩盖磁盘里的项目',()=>{
  const data=fs.mkdtempSync(path.join(root,'empty-index-'));
  const dir=path.join(data,'projects','retained');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'project.json'),'{"id":"retained"}');
  const index=path.join(data,'studio.json');
  fs.writeFileSync(index,'{"projects":[]}');
  fs.writeFileSync(path.join(root,'mismatch.mjs'),"import {createProject} from './server.mjs';createProject({name:'不应创建'});");
  const r=run('mismatch.mjs',{STUDIO_DATA:data,STUDIO_TEST_ONLY:'1'});
  assert.notEqual(r.status,0,'索引与项目目录不一致时必须拒写');
  assert.match(r.stderr,/索引/);
  assert.equal(fs.readFileSync(index,'utf8'),'{"projects":[]}');
});
test('仍在使用的旧锁不能被第二个写入者抢占',()=>{
  const data=fs.mkdtempSync(path.join(root,'busy-index-'));
  fs.writeFileSync(path.join(root,'owner.mjs'),`
    import fs from 'node:fs';
    import {STUDIO_FILE,withFileLock} from './lib/store.mjs';
    withFileLock(STUDIO_FILE,()=>{
      const old=new Date(Date.now()-11000);
      fs.utimesSync(STUDIO_FILE+'.lock',old,old);
      withFileLock(STUDIO_FILE,()=>{},40);
    });
  `);
  const result=run('owner.mjs',{STUDIO_DATA:data});
  assert.notEqual(result.status,0,'第二位写入者抢到了仍被持有的锁');
  assert.match(result.stderr,/文件锁/);
});
test('损坏的索引不能被默认为空工作室',()=>{
  const data=fs.mkdtempSync(path.join(root,'invalid-'));
  const index=path.join(data,'studio.json');
  fs.writeFileSync(index,'{"projects":[');
  fs.writeFileSync(path.join(root,'load.mjs'),"import {loadStudio} from './lib/store.mjs';loadStudio();");
  const result=run('load.mjs',{STUDIO_DATA:data});
  assert.notEqual(result.status,0);
  assert.equal(fs.readFileSync(index,'utf8'),'{"projects":[');
});
