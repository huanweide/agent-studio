// 进程启动时固定页面、样式和脚本。禁止旧进程从工作树拼出另一版页面。
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {UI_ASSETS,UI_STATIC_FILES} from './manifest.mjs';

export function frontend(root) {
  const hash=createHash('sha256');
  const files=new Map();
  for (const name of UI_ASSETS) {
    const content=fs.readFileSync(path.join(root,'public',name));
    hash.update(content);
    files.set(name,content);
  }
  const uiHash=hash.digest('hex').slice(0,10);
  function index(sidebar=false) {
    const flags=sidebar?'data-review-links="1" data-mcp="1" ':'data-review-links="1" ';
    let html=files.get('index.html').toString('utf8').replace('<body ','<body '+flags);
    for(const name of UI_STATIC_FILES) {
      html=html.replaceAll('"/'+name+'"','"/'+name+'?v='+uiHash+'"');
    }
    return html;
  }
  return {uiHash,index,asset:name=>files.get(name)};
}

// 即使没有更新版本号，已运行的后端也能与工作树逐项对照。
export function backendHash(root) {
  const hash=createHash('sha256');
  const libs=fs.readdirSync(path.join(root,'lib')).filter(f=>f.endsWith('.mjs')).sort();
  for(const file of ['server.mjs','package.json',...libs.map(f=>'lib/'+f)]) {
    const bytes=fs.readFileSync(path.join(root,file));
    hash.update(file+'\0'+bytes.length+'\0').update(bytes);
  }
  return hash.digest('hex').slice(0,16);
}
