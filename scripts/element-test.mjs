import fs from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {chromium} from 'playwright-core';
import {openTestSidebar} from './test-instance.mjs';
const {url,dispose}=await openTestSidebar();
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
const html='<style>body{margin:0}button,input{display:block;height:54px;width:100%;box-sizing:border-box}</style><button onclick="document.title=1"><span>保存</span></button><button>取消</button><input type=password value="private-fixture"><button>用户隐私123456</button>';
await invoke('item.add',{roomId:room.id,kind:'preview',title:'元素测试',html,w:450,h:330});
await p.reload();
const frame=p.locator('.pv-body iframe').last();
const inside=p.frameLocator('.pv-body iframe').last();
await inside.locator('button').first().waitFor();
await p.waitForTimeout(550);let box=await frame.boundingBox();
const click=async(y,drag=false)=>{
 const x=box.x+box.width/2,top=box.y+y*box.width/450;
 await p.mouse.move(x,top);await p.mouse.down();
 if(drag)await p.mouse.move(x+42,top+38,{steps:5});
 await p.mouse.up();
};
await click(26);
assert.equal(await inside.locator('body').evaluate(b=>b.ownerDocument.title),'1');
await p.click('#stage',{position:{x:32,y:115}});
await p.keyboard.press('c');
await p.waitForSelector('#stage[data-tool=pin]');
for(const [y,text,drag] of [[26,'保存意见'],[80,'取消意见'],[136,'输入区'],[190,'未知标签'],[26,'框选',true]]){
 await click(y,drag);await p.fill('#cmp-ta',text);await p.keyboard.press('Enter');await p.locator('#cmp-ta').waitFor({state:'hidden'});
}
await p.keyboard.press('Control+Enter');
await p.locator('#review-panel').getByText('统一提交',{exact:true}).click();
await p.locator('#review-panel').getByText('复制给主 Agent').waitFor();
const round=JSON.parse(await call('studio_feedback',{project})).reviews.at(-1);
assert.equal(round.notes.length,5);
const [a,b2,c,d,e]=round.notes.map(n=>n.anchor);
assert.equal(a.element?.tag,'button');
assert.equal(a.element.label,'保存');
assert.equal(b2.element.label,'取消');
assert.equal(c.element,undefined);
assert.equal(d.element?.label,'按钮');
assert.ok(e.region.w>0&&!e.element);
assert.doesNotMatch(JSON.stringify(round),/private-fixture|用户隐私/);
assert.ok(round.notes[0].target.asset);
console.log('Edge + MCP rapid notes PASS',JSON.stringify(a));
const panel=p.locator('#review-panel');
await panel.getByText('关闭',{exact:true}).click();
await p.route('https://fixture.invalid/**',route=>route.fulfill({contentType:'text/html',body:'<button>保存</button><script>parent.postMessage({studioPin:"a".repeat(36),tag:"button",label:"保存"},"*",[new MessageChannel().port2])</script>'}));
await invoke('item.update',{id:a.itemId,url:'https://fixture.invalid/'});
await p.reload();
await inside.locator('button').first().waitFor();
await p.waitForTimeout(500);box=await frame.boundingBox();
await p.keyboard.press('c');await p.waitForSelector('#stage[data-tool=pin]');
await click(20);await p.fill('#cmp-ta','外部坐标');await p.keyboard.press('Control+Enter');
await panel.getByText('统一提交',{exact:true}).click();
await panel.getByText('外部坐标',{exact:false}).first().waitFor();
const external=JSON.parse(await call('studio_feedback',{project})).reviews.at(-1);
assert.equal(external.notes[0].text,'外部坐标');
assert.ok(external.notes[0].anchor.region&&!external.notes[0].anchor.element);
console.log('URL card with simulated foreign message: coordinate fallback PASS');
}finally{proc.stdin.end();await b.close();await dispose()}
