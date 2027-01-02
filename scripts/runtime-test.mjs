// 创建一次性源码副本，验证运行中改文件不会混发新旧脚本。绝不改正式目录。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {test,after} from 'node:test';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-live-'));
const repo=fileURLToPath(new URL('../',import.meta.url));
for(const f of ['server.mjs','lib','public','package.json'])fs.cpSync(path.join(repo,f),path.join(root,f),{recursive:true});
const data=path.join(root,'candidate');
process.env.STUDIO_DATA=data;
process.env.STUDIO_TEST_ONLY='1';
delete process.env.STUDIO_CODEX_ROOT;
delete process.env.STUDIO_SIDEBAR;
// 先在空目录中初始化隔离保护，再放入冷启动恢复样本。
await import(pathToFileURL(path.join(root,'lib','store.mjs')));
const demo=path.join(data,'projects','example');
fs.mkdirSync(demo,{recursive:true});
fs.writeFileSync(path.join(data,'studio.json'),'{"projects":["example"]}');
fs.writeFileSync(path.join(demo,'project.json'),'{"id":"example","name":"临时"}');
fs.writeFileSync(path.join(demo,'state.json'),'{"meta":{"rev":1},"rooms":[]}');
const pending=path.join(demo,'commit.pending.json');
fs.writeFileSync(pending,'{"rev":1,"project":{"id":"example","name":"恢复后"},"events":[]}');
const {server}=await import(pathToFileURL(path.join(root,'server.mjs')));
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const url='http://127.0.0.1:'+server.address().port;
after(async()=>{
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  fs.rmSync(root,{recursive:true,force:true});
});
test('写入型侧栏测试不准硬编码端口',()=>{
  for(const script of ['review-edge','owned-edge','element','resize','dock']){
    const code=fs.readFileSync(path.join(repo,'scripts',script+'-test.mjs'),'utf8');
    assert.ok(!/127\.0\.0\.1:\d+/.test(code) && code.includes('openTestSidebar('),
      script+' 请使用 test-instance.mjs 的 openTestSidebar，禁止向现有端口写入');
  }
});
test('侧栏样例使用自己的监听句柄，且只在临时目录内建项',async()=>{
  const {openTestSidebar}=await import('./test-instance.mjs');
  const side=await openTestSidebar();
  try{
    const h=await (await fetch(side.url+'/api/health')).json();
    assert.equal(h.sidebar,true);
    assert.equal(h.projects,1);
    assert.notEqual(h.dataDir,data);
    assert.equal(h.port,side.server.address().port);
    assert.equal(new URL(side.url).port,String(h.port));
  }finally{await side.dispose()}
});
test('子服务不继承禁止监听的变量或其他工作室地址',async()=>{
  const {testEnv}=await import('./test-instance.mjs');
  const env=testEnv(data,19478);
  assert.equal(env.STUDIO_TEST_ONLY,undefined);
  assert.equal(env.STUDIO_URL,undefined);
  assert.equal(env.STUDIO_DATA,data);
  assert.equal(env.HOST,'127.0.0.1');
});
test('运行中的进程只发布启动时同一批前端文件',async()=>{
  const page=await fetch(url+'/');
  assert.match(page.headers.get('cache-control'),/no-store/);
  const html=await page.text();
  const asset=html.match(/src="(\/app\.js\?v=[^"]+)"/)[1];
  const src=await (await fetch(url+asset)).text();
  const file=path.join(root,'public','app.js');
  const prior=fs.readFileSync(file);
  try {
    fs.appendFileSync(file,'\n// 修改后等待重启');
    const received=await (await fetch(url+asset)).text();
    assert.equal(received===src,true,'同一资源指纹下不应混出新脚本');
  } finally { fs.writeFileSync(file,prior); }
});
test('主服务核验能分辨同版本旧后端、错目录、旧首页和索引漂移',async()=>{
  const {checkMain}=await import('./check-live.mjs');
  const probe=(overrides={})=>checkMain({root,url,data,...overrides});
  const good=await probe();
  assert.equal(fs.existsSync(pending),true,'只读核验不可触发恢复或删除提交记录');
  assert.equal(good.projects,1);
  await assert.rejects(probe({data:path.join(root,'wrong')}),/数据目录/);
  const index=path.join(data,'studio.json'),orig=fs.readFileSync(index);
  fs.writeFileSync(index,JSON.stringify({projects:['new-id']}));
  await assert.rejects(probe(),/索引/);
  fs.writeFileSync(index,orig);
  const homepage=path.join(root,'public','index.html');
  const old=fs.readFileSync(homepage);
  fs.appendFileSync(homepage,'\n<!-- 新版 -->');
  await assert.rejects(probe(),/前端/);
  fs.writeFileSync(homepage,old);
  fs.appendFileSync(path.join(root,'lib','reviews.mjs'),'\n// 仅后端变化');
  await assert.rejects(probe(),/后端/);
});
