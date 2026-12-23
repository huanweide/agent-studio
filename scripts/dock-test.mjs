import fs from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
Object.assign(process.env,{STUDIO_SIDEBAR:'1',STUDIO_DATA:fs.mkdtempSync(os.tmpdir()+'/dock-'),PORT:'18869',HOST:'127.0.0.1'});
const {server,invoke,loadProject}=await import('../server.mjs');
const b=await chromium.launch({channel:'msedge'});
try{
const p=await b.newPage({viewport:{width:1440,height:900}});
p.setDefaultTimeout(4500);p.on('pageerror',e=>console.error(e.message));
const url='http://127.0.0.1:18869';
const pid=(await(await fetch(url+'/api/studio')).json()).projects[0].id;
const card=invoke(pid,'item.add',{kind:'note',title:'贴纸测试',x:800,y:200,text:'内容'}).result.item;
invoke(pid,'view.focus',{itemId:card.id});
await p.goto(url);
await p.waitForSelector('#dock-btn');
await p.keyboard.press('c');await p.locator('[data-id="'+card.id+'"]').first().click();
await p.fill('#cmp-ta','修改此处');await p.keyboard.press('Enter');
const sticker=await p.locator('.draft-sticker').boundingBox();
const box=await p.locator('[data-id="'+card.id+'"]').first().boundingBox();
assert(sticker.x>=box.x+box.width);
await p.keyboard.press('Escape');await p.click('#dock-btn');
await p.fill('#dock-text','整理一下面板');await p.press('#dock-text','Enter');
await p.click('#dock-apply');
await p.waitForFunction(()=>document.querySelector('#dock-result').textContent.includes('已整理'));
assert.notEqual(loadProject(pid).state.rooms[0].items.find(i=>i.id===card.id).x,800);
await p.keyboard.press('v');
await p.locator('[data-id="'+card.id+'"]').first().click();
await p.fill('#dock-text','把便签改为：今天完成');
await p.press('#dock-text','Enter');
await p.click('#dock-edit');
assert.equal(loadProject(pid).state.rooms[0].items.find(i=>i.id===card.id).text,'今天完成');
await p.click('#dock-settings');await p.fill('#key-input','invalid');await p.click('#key-save');
await p.waitForFunction(()=>document.querySelector('#key-state').textContent.includes('格式'));
assert.equal(await p.inputValue('#key-input'),'');
await p.click('#close-settings');
if(process.argv.includes('--live')){
 p.on('dialog',d=>d.accept());
 await p.fill('#dock-text','只回复数字 73652');
 await p.press('#dock-text','Enter');
 await p.waitForFunction(()=>document.querySelector('#dock-result').textContent.includes('73652'),null,{timeout:90000});
 console.log('LIVE reply PASS');
}
await p.setViewportSize({width:420,height:800});
assert(await p.locator('#dock-text').isVisible());
console.log('PASS sticker, MCP layout, key validation, narrow dock');
}finally{await b.close();server.close();server.closeAllConnections()}
