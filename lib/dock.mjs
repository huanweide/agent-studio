import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// 只开放当前工作室的布局操作。网页不能指定进程、服务地址或任意工具。
export function verifyDockArrangement(state,{roomId,expectedRev,expectedCount}){
  const room=state.rooms.find(r=>r.id===roomId&&r.kind==='canvas');
  if(!room||state.ui.activeRoom!==room.id||!Number.isInteger(expectedRev)||state.meta.rev!==expectedRev)
    throw Error('画布已变化，请重新确认');
  // L2（2027-01-01）：expectedCount 变为可选——只传 expectedRev 的整理预览应用不受卡片数校验阻断
  if(Number.isInteger(expectedCount)&&room.items.filter(i=>!i.deleted).length!==expectedCount)
    throw Error('画布已变化，请重新确认');
  return room;
}
export function arrange(project,roomId,mode,port,expectedRev,expectedCount){
  if(!['auto','grid','flow','sections'].includes(mode))throw Error('布局无效');
  const cwd=fileURLToPath(new URL('../',import.meta.url));
  const child=spawn(process.execPath,[path.join(cwd,'mcp.mjs')],{cwd,windowsHide:true,stdio:['pipe','pipe','ignore'],
    env:{SystemRoot:process.env.SystemRoot,STUDIO_URL:'http://127.0.0.1:'+port,STUDIO_AUTHOR:'工作助手'}});
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{child.kill();reject(Error('整理超时，请先核对画布'))},15000);
    const send=(id,method,params)=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
    child.on('error',()=>reject(Error('MCP 启动失败')));
    child.stdin.on('error',()=>{});
    child.once('close',()=>{clearTimeout(timer);reject(Error('MCP 提前退出'))});
    createInterface({input:child.stdout}).on('line',line=>{
      try{
        const {id,result,error}=JSON.parse(line);
        if(error||result?.isError)throw Error('整理未完成，请检查画布内容');
        if(id===1){
          send(undefined,'notifications/initialized',{});
          send(2,'tools/call',{name:'studio_invoke',arguments:{project,action:'canvas.arrange',args:{roomId,mode,gapX:270,expectedRev,expectedCount}}});
        }else if(id===2){
          if(!result?.content?.[0]?.text?.includes('canvas.arrange'))throw Error('未收到整理回执');
          resolve({ok:true});child.stdin.end();
        }
      }catch(e){reject(e);child.kill()}
    });
    send(1,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'studio-dock',version:'1'}});
  });
}
