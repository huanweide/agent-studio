import fs from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {chromium} from 'playwright-core';
const url='http://127.0.0.1:18855';
Object.assign(process.env,{STUDIO_DATA:fs.mkdtempSync(os.tmpdir()+'/sidebar-'),STUDIO_URL:url,PORT:'18855',HOST:'127.0.0.1',STUDIO_SIDEBAR:'1'});
const {server}=await import('../server.mjs');
const proc=spawn(process.execPath,['mcp.mjs'],{windowsHide:true});
const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
let id=0;
async function call(name,args={}){
  proc.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}})+'\n');
  const {result}=JSON.parse((await lines.next()).value);
  assert(!result.isError,result.content[0].text.slice(0,120));
  return result.content[0].text;
}
const b=await chromium.launch({channel:'msedge'});
try{
const p=await b.newPage();p.setDefaultTimeout(6000);
p.on('pageerror',e=>console.error(e.message));
p.on('dialog',d=>d.type()==='confirm'?d.accept():d.dismiss());
await p.goto(url);
const project=(await (await fetch(url+'/api/studio')).json()).projects[0].id;
const invoke=(action,args)=>call('studio_invoke',{project,action,args});
const state=async()=>JSON.parse(await call('studio_state',{project})).state;
const room=(await state()).rooms.find(r=>r.kind==='canvas');
await invoke('item.add',{roomId:room.id,kind:'preview',title:'首击与滚动',html:'<button style="width:100%;height:80px" onclick="this.textContent=1">0</button><div style="height:900px">Scroll</div>',w:460,h:380});
await p.reload();
const card=p.locator('.card.preview').last(),note=p.locator('.card.note').first();
const world=()=>p.locator('#world').evaluate(e=>e.style.transform);
const frame=p.frameLocator('.pv-body iframe').last();
for(const width of [1440,420,1440]){
  await p.setViewportSize({width,height:900});await card.waitFor();await p.waitForTimeout(650);
  const a=await card.boundingBox(),n=await note.boundingBox(),bar=await p.locator('#toolbar').boundingBox();
  console.log(width,a);if(width===420)assert.ok(a.width>=320);
  assert.ok(a.x>=0&&a.x+a.width<=width+1&&a.y+a.height<bar.y);
  assert.ok(n.x+n.width<=a.x||n.y+n.height<=a.y||a.y+a.height<=n.y);
  const box=await p.locator('.pv-body iframe').last().boundingBox();
  await p.mouse.click(box.x+box.width/2,box.y+box.width*.08);
  assert.equal(await frame.locator('button').innerText(),'1');
  await frame.locator('button').evaluate(b=>b.textContent='0');
  await p.screenshot({path:os.tmpdir()+'/studio-resize-'+width+'.png'});
}
const iframe=p.locator('.pv-body iframe').last();
const box=await iframe.boundingBox(),n=await note.boundingBox();
await p.mouse.move(box.x+80,box.y+90);
const before=await world();
await p.mouse.wheel(0,180);await p.waitForTimeout(300);
assert.ok(await frame.locator('html').evaluate(e=>e.ownerDocument.scrollingElement.scrollTop>0));
assert.equal(await world(),before);
await p.mouse.down({button:'middle'});await p.mouse.move(n.x+30,n.y+30,{steps:12});await p.mouse.up({button:'middle'});
await p.waitForTimeout(250);assert.notEqual(await world(),before);
const moved=await world();
await p.mouse.move(990,200);await p.mouse.wheel(0,-100);await p.waitForTimeout(300);
const manual=await world();assert.notEqual(manual,moved);
await p.setViewportSize({width:1100,height:800});await p.waitForTimeout(600);
assert.equal(await world(),manual);
await p.click('#zoom-fit');await p.waitForTimeout(450);
await p.locator('[data-pv-toggle]').last().click();await p.waitForTimeout(450);
await p.setViewportSize({width:420,height:800});await p.waitForTimeout(650);
const focus=await card.boundingBox();
assert.ok(focus.x>=0 && focus.x+focus.width<=421);
assert.equal(await p.locator('.preview.selected').count(),1);
console.log('PASS resize, no overlap, click, iframe scroll, middle drag across cards, zoom, manual camera');
}finally{proc.stdin.end();await b.close();server.close();server.closeAllConnections()}
