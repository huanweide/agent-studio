// agent工作室 · 自增长「提示词概念」图书馆（跨项目持久保存 · 去重合并 · 内置离线互动小效果）
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DATA_DIR, nowIso, readJson, writeJson, withFileLock } from './store.mjs';

export function libraryFile() {
  const dir = process.env.STUDIO_DATA ? path.resolve(process.env.STUDIO_DATA) : DATA_DIR;
  return path.join(dir, 'library.json');
}

export function normKey(s) {
  return String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s_\-—·()（）/]/g, '');
}

const BASE_CSS = `*{box-sizing:border-box}html,body{margin:0;height:100%;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;font-size:12.5px;color:#111827;background:#FAFAFA;-webkit-font-smoothing:antialiased}.wrap{min-height:100%;padding:14px;display:flex;flex-direction:column;gap:10px;justify-content:center}`;

function demoGlass() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .stage{position:relative;height:178px;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;background:linear-gradient(125deg,#4F46E5 0%,#06B6D4 48%,#F59E0B 100%);display:flex;align-items:center;justify-content:center;gap:14px;padding:14px}
  .blob{position:absolute;border-radius:999px;filter:blur(2px);opacity:.9;animation:fl 5s ease-in-out infinite alternate}
  .b1{width:110px;height:110px;background:#EC4899;left:12%;top:-18px}
  .b2{width:130px;height:130px;background:#22C55E;right:14%;bottom:-30px;animation-delay:1s}
  .b3{width:70px;height:70px;background:#FDE047;left:46%;top:36%}
  @keyframes fl{from{transform:translate(0,0)}to{transform:translate(16px,14px)}}
  .card{position:relative;z-index:2;width:230px;padding:16px;border-radius:14px;color:#111827;border:1px solid rgba(255,255,255,.55);background:rgba(255,255,255,.42);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 10px 30px rgba(0,0,0,.18);transition:all .18s}
  .card.plain{backdrop-filter:none;-webkit-backdrop-filter:none;background:rgba(255,255,255,.42);opacity:.48;box-shadow:none}
  .card b{display:block;font-size:14px;margin-bottom:4px}
  .card p{margin:0;font-size:11.5px;line-height:1.45}
  .ctrl{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:8px 12px;flex-wrap:wrap}
  .btn{border:1px solid #E5E7EB;background:#F4F4F5;color:#374151;font:inherit;font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:7px;cursor:pointer}
  .btn.on{background:#111827;color:#fff;border-color:#111827}
  input[type=range]{accent-color:#4F46E5;flex:1;min-width:110px}
  .mono{font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#4F46E5;font-weight:700}
  </style></head><body><div class="wrap">
  <div class="stage"><div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div>
    <div id="c" class="card"><b id="ct">✨ 玻璃态 Glassmorphism</b><p id="cp">只把背后彩球磨砂虚化，上面的文字依然锐利清晰，还有一圈亮白玻璃边。</p></div>
  </div>
  <div class="ctrl">
    <button class="btn on" id="m-glass">玻璃态（推荐）</button>
    <button class="btn" id="m-plain">普通半透明 opacity</button>
    <span style="color:#6B7280">模糊度</span><input id="r" type="range" min="0" max="24" value="14"><span class="mono" id="rv">14px</span>
  </div></div>
  <script>
  const c=document.getElementById('c'),ct=document.getElementById('ct'),cp=document.getElementById('cp'),r=document.getElementById('r'),rv=document.getElementById('rv');
  const mg=document.getElementById('m-glass'),mp=document.getElementById('m-plain');
  let glass=true;
  function upd(){
    rv.textContent=r.value+'px';
    if(glass){c.classList.remove('plain');c.style.backdropFilter='blur('+r.value+'px)';c.style.webkitBackdropFilter='blur('+r.value+'px)';ct.textContent='✨ 玻璃态 Glassmorphism';cp.textContent='只把背后彩球磨砂虚化，上面的文字依然锐利清晰，还有一圈亮白玻璃边。';}
    else{c.classList.add('plain');c.style.backdropFilter='none';c.style.webkitBackdropFilter='none';ct.textContent='😵 普通半透明 opacity';cp.textContent='连文字一起变淡发灰，背后花色全透进来，眼睛累到看不清。';}
    mg.classList.toggle('on',glass);mp.classList.toggle('on',!glass);
  }
  mg.onclick=()=>{glass=true;upd()};mp.onclick=()=>{glass=false;upd()};r.oninput=upd;upd();
  </script></body></html>`;
}

function demoHover() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .card{position:relative;background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:16px;min-height:142px;display:flex;flex-direction:column;justify-content:space-between;cursor:pointer}
  .card.good{transition:transform .18s cubic-bezier(.2,.8,.2,1),box-shadow .18s ease,border-color .18s ease}
  .card.good:hover,.card.good.locked{transform:translateY(-5px);box-shadow:0 14px 28px rgba(17,24,39,.10);border-color:#4F46E5}
  .act{position:absolute;right:12px;top:12px;opacity:0;transform:translateY(3px);transition:all .16s ease;background:#111827;color:#fff;font-size:10.5px;font-weight:600;padding:3px 8px;border-radius:99px}
  .card.good:hover .act,.card.good.locked .act{opacity:1;transform:translateY(0)}
  .tag{font-size:10.5px;color:#6B7280;background:#F4F4F5;padding:2px 7px;border-radius:6px;width:fit-content}
  .good .tag{background:#EEF2FF;color:#4F46E5}
  .title{font-weight:700;font-size:13.5px;margin:8px 0 4px}
  .desc{color:#6B7280;font-size:11.5px;line-height:1.45}
  .bar{display:flex;justify-content:space-between;align-items:center;background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:7px 12px}
  .btn{border:1px solid #E5E7EB;background:#F4F4F5;color:#111827;font:inherit;font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:7px;cursor:pointer}
  .btn.on{background:#4F46E5;color:#fff;border-color:#4F46E5}
  </style></head><body><div class="wrap">
  <div class="row">
    <div class="card"><span class="tag">无悬浮反馈</span><div><div class="title">死板卡片</div><div class="desc">鼠标放上来纹丝不动，用户不确定这里能不能点。</div></div></div>
    <div class="card good" id="good"><span class="act">点击打开 ↗</span><span class="tag">精致悬浮态 Hover</span><div><div class="title">有呼吸感的卡片</div><div class="desc">轻抬 -5px + 柔影扩散 + 细边变色 + 操作按钮优雅浮现。</div></div></div>
  </div>
  <div class="bar"><span style="color:#6B7280">把鼠标放到右边卡片上感受一下，或点右侧按钮定格观察</span><button class="btn" id="lk">定格悬浮态</button></div>
  </div><script>
  const g=document.getElementById('good'),lk=document.getElementById('lk');
  lk.onclick=()=>{const on=g.classList.toggle('locked');lk.classList.toggle('on',on);lk.textContent=on?'取消定格':'定格悬浮态';};
  </script></body></html>`;
}

function demoProgressive() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}
  .box{background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:12px}
  .hd{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
  .hd b{font-size:12px}
  .cnt{font-size:10px;font-family:ui-monospace,Menlo,monospace;padding:2px 6px;border-radius:99px;font-weight:700}
  .cnt.bad{background:#FEF2F2;color:#DC2626}.cnt.ok{background:#ECFDF3;color:#059669}
  .fld{display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid #F3F4F6;font-size:11.5px;color:#374151}
  .fld:last-child{border-bottom:0}
  .sw{width:26px;height:14px;border-radius:99px;background:#E5E7EB;position:relative;flex:none}
  .sw.on{background:#111827}.sw::after{content:"";position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:99px;background:#fff;transition:.15s}.sw.on::after{left:14px}
  .tog{margin-top:8px;width:100%;border:1px dashed #D1D5DB;background:#F9FAFB;color:#4F46E5;font:inherit;font-size:11.5px;font-weight:600;padding:6px;border-radius:8px;cursor:pointer;text-align:left}
  .tog:hover{background:#EEF2FF;border-color:#4F46E5}
  .extra{overflow:hidden;max-height:0;opacity:0;transition:max-height .24s ease,opacity .2s ease}
  .extra.open{max-height:200px;opacity:1;margin-top:6px}
  </style></head><body><div class="wrap"><div class="row">
  <div class="box"><div class="hd"><b>反例：全部糊脸上</b><span class="cnt bad">噪音 8 项</span></div>
    <div class="fld"><span>自动保存</span><span class="sw on"></span></div><div class="fld"><span>暗色模式</span><span class="sw"></span></div>
    <div class="fld"><span>防抖毫秒数</span><span>250ms</span></div><div class="fld"><span>日志级别</span><span>warn</span></div>
    <div class="fld"><span>缓存过期</span><span>300s</span></div><div class="fld"><span>CORS 白名单</span><span>127.0.0.1</span></div>
    <div class="fld"><span>最大重试</span><span>3</span></div><div class="fld"><span>代理超时</span><span>15s</span></div>
  </div>
  <div class="box"><div class="hd"><b>正例：渐进式披露</b><span class="cnt ok" id="nc">噪音 2 项</span></div>
    <div class="fld"><span>自动保存</span><span class="sw on"></span></div><div class="fld"><span>暗色模式</span><span class="sw"></span></div>
    <button class="tog" id="tg">▸ 展开高级设置（6 项）</button>
    <div class="extra" id="ex">
      <div class="fld"><span>防抖毫秒数</span><span>250ms</span></div><div class="fld"><span>日志级别</span><span>warn</span></div>
      <div class="fld"><span>缓存过期</span><span>300s</span></div><div class="fld"><span>CORS 白名单</span><span>127.0.0.1</span></div>
      <div class="fld"><span>最大重试</span><span>3</span></div><div class="fld"><span>代理超时</span><span>15s</span></div>
    </div>
  </div></div></div><script>
  const tg=document.getElementById('tg'),ex=document.getElementById('ex'),nc=document.getElementById('nc');
  tg.onclick=()=>{const o=ex.classList.toggle('open');tg.textContent=o?'▾ 收起高级设置':'▸ 展开高级设置（6 项）';nc.textContent=o?'当前展开 8 项':'噪音 2 项';};
  </script></body></html>`;
}

function demoAccordionDrawer() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px;position:relative;overflow:hidden;min-height:175px}
  .box{background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px}
  .acc-h{width:100%;text-align:left;border:1px solid #E5E7EB;background:#F9FAFB;padding:7px 9px;border-radius:8px;font:inherit;font-weight:600;font-size:11.5px;cursor:pointer;display:flex;justify-content:space-between}
  .acc-b{font-size:11px;color:#4B5563;padding:4px 9px 6px;display:none;line-height:1.45}
  .acc.open .acc-h{background:#111827;color:#fff;border-color:#111827}
  .acc.open .acc-b{display:block}
  .open-dr{border:0;background:#4F46E5;color:#fff;font:inherit;font-weight:600;padding:8px 12px;border-radius:8px;cursor:pointer;margin-top:auto}
  .drawer-mask{position:fixed;inset:0;background:rgba(17,24,39,.25);opacity:0;pointer-events:none;transition:.2s}
  .drawer-mask.on{opacity:1;pointer-events:auto}
  .drawer{position:fixed;top:0;right:0;bottom:0;width:210px;background:#fff;border-left:1px solid #E5E7EB;box-shadow:-10px 0 30px rgba(0,0,0,.12);padding:14px;transform:translateX(100%);transition:transform .22s cubic-bezier(.2,.8,.2,1);display:flex;flex-direction:column;gap:8px;z-index:5}
  .drawer.on{transform:translateX(0)}
  </style></head><body><div class="wrap"><div class="row">
  <div class="box"><b style="font-size:11.5px;color:#6B7280">手风琴 Accordion（点开互斥）</b>
    <div class="acc open"><button class="acc-h"><span>1. 什么是手风琴？</span><span>▾</span></button><div class="acc-b">像风琴一样，同时只展开一条，避免页面无限拉长。</div></div>
    <div class="acc"><button class="acc-h"><span>2. 什么时候用？</span><span>▸</span></button><div class="acc-b">FAQ、参数分组、多层规则说明。</div></div>
    <div class="acc"><button class="acc-h"><span>3. 跟抽屉有啥区别？</span><span>▸</span></button><div class="acc-b">手风琴留在原地展开，抽屉从边缘滑出盖一层。</div></div>
  </div>
  <div class="box"><b style="font-size:11.5px;color:#6B7280">侧滑抽屉 Drawer</b>
    <p style="margin:6px 0;color:#4B5563;line-height:1.5">不跳走、不丢失当前阅读位置，点一下从右边滑出详情面板。</p>
    <button class="open-dr" id="od">查看详情（滑出抽屉）→</button>
  </div></div></div>
  <div class="drawer-mask" id="dm"></div>
  <aside class="drawer" id="dr"><div style="display:flex;justify-content:space-between;align-items:center"><b>详情抽屉</b><button id="cd" style="border:0;background:#F3F4F6;border-radius:6px;width:24px;height:24px;cursor:pointer">×</button></div>
  <p style="color:#4B5563;line-height:1.55;margin:0">背后的页面还安稳待在原地，看完点空白或 × 一秒收回去。</p></aside>
  <script>
  document.querySelectorAll('.acc-h').forEach(b=>b.onclick=()=>{
    const p=b.parentElement,was=p.classList.contains('open');
    document.querySelectorAll('.acc').forEach(x=>{x.classList.remove('open');x.querySelector('.acc-h span:last-child').textContent='▸';});
    if(!was){p.classList.add('open');b.querySelector('span:last-child').textContent='▾';}
  });
  const dr=document.getElementById('dr'),dm=document.getElementById('dm');
  const setD=on=>{dr.classList.toggle('on',on);dm.classList.toggle('on',on);};
  document.getElementById('od').onclick=()=>setD(true);
  document.getElementById('cd').onclick=dm.onclick=()=>setD(false);
  </script></body></html>`;
}

function demoCmdK() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .bar{display:flex;gap:8px;align-items:center;justify-content:center;flex-direction:column}
  .trigger{border:1px solid #D1D5DB;background:#fff;color:#4B5563;padding:8px 14px;border-radius:10px;font:inherit;cursor:pointer;display:flex;align-items:center;gap:14px;box-shadow:0 2px 6px rgba(0,0,0,.04);min-width:250px;justify-content:space-between}
  .trigger:hover{border-color:#111827;color:#111827}
  kbd{font-family:ui-monospace,Menlo,monospace;font-size:10px;border:1px solid #E5E7EB;background:#F9FAFB;padding:1px 5px;border-radius:5px}
  .pal{width:min(360px,96%);background:#fff;border:1px solid #E5E7EB;border-radius:12px;box-shadow:0 16px 40px rgba(0,0,0,.14);overflow:hidden}
  .pal input{width:100%;border:0;border-bottom:1px solid #E5E7EB;padding:9px 12px;font:inherit;outline:none}
  .item{padding:7px 12px;display:flex;justify-content:space-between;cursor:pointer;font-size:12px}
  .item:hover{background:#F3F4F6}
  .item small{color:#9CA3AF;font-family:ui-monospace,Menlo,monospace;font-size:10px}
  .res{font-size:11.5px;color:#059669;min-height:16px}
  </style></head><body><div class="wrap"><div class="bar">
  <button class="trigger" id="tg"><span>🔍 搜索项目、术语、动作…</span><kbd>Ctrl+K</kbd></button>
  <div class="pal" id="pal"><input id="q" placeholder="试试输入：玻璃 / 暗色 / 报告…"><div id="ls"></div></div>
  <div class="res" id="rs">提示：输入关键词过滤，点一条立即执行</div>
  </div></div><script>
  const data=[['打开「玻璃态」演示','术语'],['切换极简现代白 / 深空暗色','外观'],['新建活报告','报告'],['适应画布全板','视图'],['导出交接速览','协作']];
  const ls=document.getElementById('ls'),q=document.getElementById('q'),rs=document.getElementById('rs');
  function rd(){const k=q.value.trim();const hit=data.filter(x=>!k||x[0].includes(k)||x[1].includes(k));
    ls.innerHTML=hit.map(x=>'<div class="item"><span>'+x[0]+'</span><small>'+x[1]+'</small></div>').join('')||'<div style="padding:10px;text-align:center;color:#9CA3AF">无匹配项</div>';
    ls.querySelectorAll('.item').forEach(el=>el.onclick=()=>{rs.textContent='✓ 已执行：'+el.firstChild.textContent;});}
  q.oninput=rd;document.getElementById('tg').onclick=()=>{q.focus();};rd();
  </script></body></html>`;
}

function demoOptimistic() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .card{background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:8px}
  .btn{border:1px solid #E5E7EB;background:#F9FAFB;color:#111827;font:inherit;font-weight:600;padding:8px 12px;border-radius:9px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:.12s}
  .btn.liked{background:#FEF2F2;border-color:#FCA5A5;color:#DC2626}
  .st{font-size:11px;color:#6B7280;min-height:16px}
  .opt{background:#fff;border:1px solid #E5E7EB;border-radius:9px;padding:7px 11px;display:flex;align-items:center;gap:7px;font-size:11.5px;color:#374151}
  </style></head><body><div class="wrap"><div class="row">
  <div class="card"><b>传统等待（慢半拍）</b><button class="btn" id="b1">♡ 点赞（0）</button><div class="st" id="s1">点完等 800ms 服务器确认才变红</div></div>
  <div class="card"><b>乐观更新（跟手秒回）</b><button class="btn" id="b2">♡ 点赞（0）</button><div class="st" id="s2">0ms 秒变红，后台悄悄同步</div></div>
  </div><label class="opt"><input type="checkbox" id="fail"> 勾选模拟「网络失败」（看右边如何自动回滚）</label></div>
  <script>
  let n1=0,n2=0,l1=false,l2=false;
  const b1=document.getElementById('b1'),s1=document.getElementById('s1'),b2=document.getElementById('b2'),s2=document.getElementById('s2'),f=document.getElementById('fail');
  b1.onclick=()=>{b1.disabled=true;b1.textContent='⏳ 提交中…';s1.textContent='正在干等服务器…';setTimeout(()=>{b1.disabled=false;if(f.checked){s1.textContent='× 失败，状态未变';b1.textContent=(l1?'♥':'♡')+' 点赞（'+n1+'）';return;}l1=!l1;n1+=l1?1:-1;b1.classList.toggle('liked',l1);b1.textContent=(l1?'♥':'♡')+' 点赞（'+n1+'）';s1.textContent='等了 800ms 才响应';},800);};
  b2.onclick=()=>{const pl=l2,pn=n2;l2=!l2;n2+=l2?1:-1;b2.classList.toggle('liked',l2);b2.textContent=(l2?'♥':'♡')+' 点赞（'+n2+'）';s2.textContent='✓ 0ms 秒亮！后台同步中…';setTimeout(()=>{if(f.checked){l2=pl;n2=pn;b2.classList.toggle('liked',l2);b2.textContent=(l2?'♥':'♡')+' 点赞（'+n2+'）';s2.textContent='↺ 失败已自动回滚到原状';}else{s2.textContent='✓ 后台确认落盘成功';}},800);};
  </script></body></html>`;
}

function demoCulling() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .board{position:relative;border:1px solid #E5E7EB;border-radius:12px;background:#fff;padding:12px;display:grid;grid-template-columns:repeat(12,1fr);gap:5px;overflow:hidden}
  .cell{height:24px;border-radius:5px;background:#F3F4F6;border:1px solid #E5E7EB;transition:all .12s;font-size:8.5px;display:flex;align-items:center;justify-content:center;color:#9CA3AF}
  .cell.live{background:#DCFCE7;border-color:#22C55E;color:#166534;font-weight:700}
  .vp{position:absolute;top:6px;bottom:6px;width:28%;border:2px solid #4F46E5;border-radius:10px;background:rgba(79,70,229,.08);pointer-events:none;transition:left .06s linear}
  .ctrl{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:7px 12px}
  input{flex:1;accent-color:#4F46E5}
  .stat{font-family:ui-monospace,Menlo,monospace;font-size:11px;font-weight:700;color:#059669;white-space:nowrap}
  </style></head><body><div class="wrap">
  <div class="board" id="bd"><div class="vp" id="vp" style="left:12%"></div></div>
  <div class="ctrl"><span style="color:#6B7280">拖动屏幕视野</span><input id="sl" type="range" min="0" max="72" value="12"><span class="stat" id="st">已渲染 12 / 48</span></div>
  </div><script>
  const bd=document.getElementById('bd'),vp=document.getElementById('vp'),sl=document.getElementById('sl'),st=document.getElementById('st');
  const cells=[];for(let i=0;i<48;i++){const d=document.createElement('div');d.className='cell';d.textContent=i+1;bd.appendChild(d);cells.push(d);}
  function upd(){
    const L=Number(sl.value);vp.style.left=L+'%';
    const vr=vp.getBoundingClientRect();let cnt=0;
    for(const c of cells){const r=c.getBoundingClientRect();const hit=!(r.right<vr.left||r.left>vr.right);c.classList.toggle('live',hit);if(hit)cnt++;}
    st.textContent='已渲染 '+cnt+' / 48（其余卸载省内存）';
  }
  sl.oninput=upd;setTimeout(upd,20);window.onresize=upd;
  </script></body></html>`;
}

function demoDeclarative() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .box{background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:7px}
  pre{margin:0;background:#111827;color:#E5E7EB;border-radius:8px;padding:8px;font-family:ui-monospace,Menlo,monospace;font-size:10px;line-height:1.45;overflow:auto}
  .kpi{display:flex;justify-content:space-between;align-items:center;border:1px solid #E5E7EB;background:#FAFAFA;border-radius:8px;padding:7px 10px}
  .kpi b{font-size:15px;color:#059669}
  .acts{display:flex;gap:6px}.acts button{flex:1;border:1px solid #E5E7EB;background:#fff;border-radius:7px;padding:5px;font:inherit;font-size:11px;font-weight:600;cursor:pointer}.acts button.ok{background:#ECFDF3;border-color:#86EFAC;color:#15803D}
  </style></head><body><div class="wrap"><div class="row">
  <div class="box"><b style="font-size:11.5px;color:#DC2626">旧：AI 裸写 HTML（费 token 易丑）</b><pre>&lt;div style="background:linear-gradient(...);padding:17px"&gt;
  &lt;h3 style="color:#ff0"&gt;延迟&lt;/h3&gt;
  &lt;!-- 180 行内联样式 --&gt;
&lt;/div&gt;</pre><small style="color:#6B7280">风格打架 · 不能点拍板 · ~3900 token</small></div>
  <div class="box"><b style="font-size:11.5px;color:#059669">新：声明式 UI（只传结构数据）</b><pre>{ "type":"kpi-strip",
  "label":"延迟", "after":"12ms" }</pre>
  <div class="kpi"><span>延迟（自动套当前皮肤）</span><b>12ms</b></div>
  <div class="acts"><button class="ok" id="ak">✓ 采纳</button><button id="rj">✕ 退回</button></div>
  <small id="msg" style="color:#6B7280">风格 100% 统一 · ~520 token</small></div></div></div><script>
  document.getElementById('ak').onclick=()=>{document.getElementById('msg').textContent='✓ 已直接回写 studio_feedback：accepted';};
  document.getElementById('rj').onclick=()=>{document.getElementById('msg').textContent='✕ 已直接回写 studio_feedback：rejected';};
  </script></body></html>`;
}

function demoSse() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .box{background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:7px}
  .bar{height:8px;border-radius:99px;background:#F3F4F6;overflow:hidden}.fill{height:100%;width:0;background:#DC2626;transition:width .08s linear}.fill.ok{background:#059669}
  .go{border:0;background:#111827;color:#fff;font:inherit;font-weight:600;padding:8px 14px;border-radius:9px;cursor:pointer}
  .st{font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#4B5563}
  </style></head><body><div class="wrap">
  <button class="go" id="go">⚡ 模拟服务端产生一条新消息</button>
  <div class="row">
    <div class="box"><b>轮询 Polling（每隔 900ms 问一次）</b><div class="bar"><div class="fill" id="f1"></div></div><div class="st" id="s1">待触发</div></div>
    <div class="box"><b>SSE 推送（连着管道立刻推）</b><div class="bar"><div class="fill ok" id="f2"></div></div><div class="st" id="s2">待触发</div></div>
  </div></div><script>
  let t;document.getElementById('go').onclick=()=>{
    clearInterval(t);const f1=document.getElementById('f1'),f2=document.getElementById('f2'),s1=document.getElementById('s1'),s2=document.getElementById('s2');
    f1.style.width='0%';f2.style.width='0%';s1.textContent='等待下一次定时询问…';s2.textContent='推送中…';
    setTimeout(()=>{f2.style.width='100%';s2.textContent='✓ 12ms 瞬间收到！';},20);
    let p=0;const t0=performance.now();
    t=setInterval(()=>{p+=10;f1.style.width=p+'%';if(p>=100){clearInterval(t);s1.textContent='✓ 等了 '+Math.round(performance.now()-t0)+'ms 才刷到';}},68);
  };</script></body></html>`;
}

function demoAtomicBatch() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .box{background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:7px}
  .steps{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
  .sp{padding:6px 0;text-align:center;border-radius:6px;background:#F3F4F6;font-size:10.5px;color:#6B7280;font-weight:600}
  .sp.ok{background:#DCFCE7;color:#15803D}.sp.err{background:#FEE2E2;color:#DC2626}.sp.rb{background:#EEF2FF;color:#4F46E5}
  .go{border:0;background:#4F46E5;color:#fff;font:inherit;font-weight:600;padding:8px 14px;border-radius:9px;cursor:pointer}
  .st{font-size:11px;color:#4B5563}
  </style></head><body><div class="wrap">
  <button class="go" id="go">▶ 执行 4 步建板（第 3 步故意报错）</button>
  <div class="row">
    <div class="box"><b>普通逐条执行</b><div class="steps" id="l1"><div class="sp">1</div><div class="sp">2</div><div class="sp">3</div><div class="sp">4</div></div><div class="st" id="s1">未开始</div></div>
    <div class="box"><b>原子批事务 Batch</b><div class="steps" id="l2"><div class="sp">1</div><div class="sp">2</div><div class="sp">3</div><div class="sp">4</div></div><div class="st" id="s2">未开始</div></div>
  </div></div><script>
  document.getElementById('go').onclick=()=>{
    const a=[...document.querySelectorAll('#l1 .sp')],b=[...document.querySelectorAll('#l2 .sp')];
    [...a,...b].forEach(x=>x.className='sp');
    setTimeout(()=>{a[0].className='sp ok';b[0].className='sp ok';},120);
    setTimeout(()=>{a[1].className='sp ok';b[1].className='sp ok';},260);
    setTimeout(()=>{
      a[2].className='sp err';b[2].className='sp err';
      document.getElementById('s1').textContent='× 留下 2 张半截脏卡片！';
      setTimeout(()=>{b.forEach(x=>x.className='sp rb');document.getElementById('s2').textContent='✓ 已自动全部回滚，0 残留';},220);
    },420);
  };</script></body></html>`;
}

function seedTerms() {
  const now = nowIso();
  const mk = (o) => ({
    mastery: 'new',
    notes: '',
    hits: 1,
    createdAt: now,
    updatedAt: now,
    source: { by: '内置提示词种子库' },
    ...o,
  });
  return [
    mk({
      id: 'tm_glassmorphism', term: '玻璃态', en: 'Glassmorphism', group: '前端视觉提示词',
      aliases: ['毛玻璃', '磨砂玻璃', 'frosted glass', 'backdrop-filter'],
      everyday: '我想做那种透透的、能隐约看到后面颜色的高级磨砂卡片，但字不能糊。',
      oneLiner: '只把卡片背后的画面做高斯模糊，再配一圈半透明亮白细边，上面的文字保持 100% 锐利。',
      promptTemplate: '把悬浮顶栏/弹窗做成克制的 Glassmorphism（玻璃态）：background 用半透明纯色，搭配 backdrop-filter: blur(12px)，加 1px 半透明高光边框和柔影，确保文字对比度 ≥ 4.5:1。',
      confusedWith: '普通半透明（opacity）会让文字也跟着变淡看不清；玻璃态（backdrop-filter）只虚化背景不伤前景字。',
      whenToUse: '浮在彩色画布上的顶栏、弹窗、命令面板、导航条。别在长篇正文大块文字下滥用。',
      demoCaption: '拖动滑块看模糊度，再点切换对比「玻璃态 vs 普通半透明」',
      demoHtml: demoGlass(), links: ['tm_hover_elevation', 'tm_declarative_ui'],
    }),
    mk({
      id: 'tm_hover_elevation', term: '悬浮态', en: 'Hover State & Elevation', group: '前端视觉提示词',
      aliases: ['悬停态', '浮起效果', '鼠标移上去动一下', 'hover'],
      everyday: '鼠标移到卡片上我想让它稍微浮起来一点，看起来高级、能点。',
      oneLiner: '鼠标停在元素上方时，通过微抬（-4px）、柔影扩散、边框变亮与次级按钮淡入，立刻告诉用户「我是活的、能点」。',
      promptTemplate: '为可交互卡片补充精致 Hover Elevation（悬浮态）：transition 160–200ms cubic-bezier(.2,.8,.2,1)，悬停时 translateY(-3px)、边框切换强调色、投影适度扩散，操作按钮柔和浮现。',
      confusedWith: 'Active（按下去那一瞬间）和 Focus（键盘 Tab 选中）是另外两种状态，精致 UI 通常三者配齐。',
      whenToUse: '可点击卡片、列表项、图标按钮。别让纯装饰背景乱动。',
      demoCaption: '把鼠标放到右边卡片上感受微抬，或点「定格悬浮态」细看阴影和按钮',
      demoHtml: demoHover(), links: ['tm_glassmorphism', 'tm_progressive_disclosure'],
    }),
    mk({
      id: 'tm_progressive_disclosure', term: '渐进式披露', en: 'Progressive Disclosure', group: '前端展开与交互提示词',
      aliases: ['先藏起来点开看', '按需展开', '折叠高级选项', '分层展示'],
      everyday: '设置项太多别全糊我脸上，先露最常用的，高级的收起来我想看再点开。',
      oneLiner: '首屏只摆 20% 高频核心信息，把 80% 低频细节收进可展开入口里，让界面第一眼清爽高级。',
      promptTemplate: '采用 Progressive Disclosure（渐进式披露）：默认视图只展示核心结论与 2–3 个高频控件；低频参数、原始代码和历史日志收进可展开折叠区或详情抽屉。',
      confusedWith: '不是把重要功能藏到找不到的角落，而是按使用频率分层——高频露面、低频一步展开。',
      whenToUse: '表单、AI 协作栏、长报告、参数面板。',
      demoCaption: '点右边虚线按钮展开/收起高级设置，对比左右视觉噪音',
      demoHtml: demoProgressive(), links: ['tm_accordion_drawer', 'tm_command_palette'],
    }),
    mk({
      id: 'tm_accordion_drawer', term: '手风琴与侧滑抽屉', en: 'Accordion & Drawer', group: '前端展开与交互提示词',
      aliases: ['折叠面板', '侧边抽屉', '滑出面板', 'accordion', 'drawer'],
      everyday: '点标题往下展开一条，或者点详情从右边滑出一块面板看完再关掉。',
      oneLiner: '手风琴是在原地上下折叠条目（常互斥）；侧滑抽屉是从屏幕边缘推出来看详情，不丢失当前阅读位置。',
      promptTemplate: '分组说明用互斥 Accordion（手风琴，点击一条自动收起其他）；卡片/报告详情用右侧滑出的 Drawer（抽屉，半透明遮罩，支持点空白与 Esc 关闭）。',
      confusedWith: 'Dialog/Modal（居中弹窗）用于强制拍板或确认；Drawer 更适合边看主画面边查详情。',
      whenToUse: '多条 FAQ 用手风琴；查看代码片段、批注历史或词条详情用抽屉。',
      demoCaption: '左点手风琴体验互斥折叠，右点按钮体验右侧滑出抽屉',
      demoHtml: demoAccordionDrawer(), links: ['tm_progressive_disclosure'],
    }),
    mk({
      id: 'tm_command_palette', term: '命令面板', en: 'Command Palette (Ctrl+K)', group: '前端展开与交互提示词',
      aliases: ['全局搜索', '快捷键搜索', 'cmd+k', 'ctrl+k', 'command menu'],
      everyday: '页面东西太多翻不过来，我想按个快捷键弹框一搜就直接跳过去。',
      oneLiner: '按 Ctrl+K / Cmd+K 唤出居中的模糊搜索浮层，既能秒跳项目/卡片/文档，也能直接敲指令执行动作。',
      promptTemplate: '添加全局 Command Palette（Ctrl/Cmd+K 命令面板）：统一模糊索引项目、空间、卡片、报告和快捷动作，支持 ↑↓ 选择、Enter 执行、Esc 关闭。',
      confusedWith: '普通搜索框只查当前列表数据；命令面板是「跳转 + 执行命令」双合一中枢。',
      whenToUse: '工作区 ≥ 5 个、卡片 ≥ 30 张或动作繁多的效率工具。',
      demoCaption: '在搜索框输入「玻璃」或「报告」，点击结果体验秒执行',
      demoHtml: demoCmdK(), links: ['tm_progressive_disclosure', 'tm_hover_elevation'],
    }),
    mk({
      id: 'tm_optimistic_ui', term: '乐观更新', en: 'Optimistic UI', group: '前端展开与交互提示词',
      aliases: ['秒响应', '先改界面再落盘', '回滚', 'optimistic'],
      everyday: '我点一下按钮别老转圈圈等半天，先立刻给我变状态，后台自己慢慢存。',
      oneLiner: '用户操作后 0ms 先把界面改成成功态，后台异步请求；万一真的失败再自动回滚并提示原因。',
      promptTemplate: '为高频操作实现 Optimistic UI（乐观更新）：点击瞬间更新本地界面并记录快照，异步请求成功后静默确认；失败时自动回滚快照并给出明确错误提示。',
      confusedWith: '不是伪造成功——必须配有真实的错误回滚逻辑。',
      whenToUse: '点赞、勾选、拖动卡片、切换状态标签。别用在不可逆删库/付款按钮上。',
      demoCaption: '先正常点两边感受速度差，再勾选「模拟网络失败」看右边自动回滚',
      demoHtml: demoOptimistic(), links: ['tm_sse_push', 'tm_atomic_batch'],
    }),
    mk({
      id: 'tm_viewport_culling', term: '视口剔除', en: 'Viewport Culling', group: '前端视觉提示词',
      aliases: ['大画布优化', '视野裁剪', '防卡顿', 'virtualization'],
      everyday: '画布上几百张卡一拖动就卡成 PPT，能不能只画屏幕上看得见的那几张。',
      oneLiner: '先算屏幕视野范围（加一圈缓冲），视野外的卡片暂不渲染或隐藏，大幅降低 DOM 和重绘开销。',
      promptTemplate: '给画布加上 Viewport Culling（视口剔除）：监听相机平移缩放，在 requestAnimationFrame 中仅渲染视野矩形+缓冲圈内的卡片与连线，确保 300+ 节点依然丝滑 60fps。',
      confusedWith: '无限列表常用「虚拟滚动」，二维自由画布对应叫「视口剔除」。',
      whenToUse: '同屏数据超过 40–50 张卡片或复杂图谱时。',
      demoCaption: '拖动滑块移动蓝色屏幕视野框，观察绿色渲染区和计数器变化',
      demoHtml: demoCulling(), links: ['tm_optimistic_ui'],
    }),
    mk({
      id: 'tm_declarative_ui', term: '声明式界面', en: 'Declarative UI / A2UI', group: 'AI 协作提示词',
      aliases: ['json渲染', '别让ai写html', 'a2ui', '结构化报告', '活报告'],
      everyday: '别让 AI 每次瞎写一大堆 HTML 报告了，丑还费额度，让它只给数据由工作室统一画。',
      oneLiner: 'AI 不输出裸 HTML/CSS，只输出紧凑的 JSON 组件结构，由前端用统一设计系统原生渲染并绑定点击拍板。',
      promptTemplate: '不要手写裸 HTML 报告，改为 Declarative UI（声明式 JSON 组件树）：使用 kpi-strip / compare-table / decision-gate 等预设组件提交紧凑数据，支持原位采纳/退回与版本 Diff。',
      confusedWith: 'HTML/iframe 适合做一次性交互小玩具；正式交付报告与可复用面板优先用声明式组件。',
      whenToUse: 'AI 交付报告、对比表、审批卡、可交互仪表盘。',
      demoCaption: '对比左边的裸 HTML 和右边的声明式 JSON 卡片，点「采纳/退回」试效果',
      demoHtml: demoDeclarative(), links: ['tm_glassmorphism', 'tm_atomic_batch'],
    }),
    mk({
      id: 'tm_sse_push', term: '服务端推送', en: 'SSE (Server-Sent Events)', group: '后端与架构提示词',
      aliases: ['实时推送', '别轮询', 'event stream', 'sse', '长连接'],
      everyday: '别让网页每秒傻乎乎反复问后端“变没变”了，后端有变化自己推给前端。',
      oneLiner: '浏览器和服务器拉一条单向长连接，有新状态时后端瞬间推送极小通知，告别定时全量轮询。',
      promptTemplate: '用 SSE（Server-Sent Events，text/event-stream）替换高频定时轮询：状态变更立即推送增量事件，带心跳保活和断线重连兜底。',
      confusedWith: 'WebSocket 是双向全双工（适合聊天/游戏）；单向状态推送用 SSE 更轻、零依赖、原生自带重连。',
      whenToUse: '多人/多 Agent 共享看板、进度条、实时日志、自动刷新。',
      demoCaption: '点上方按钮同时触发，直观对比轮询等待和 SSE 瞬间到达',
      demoHtml: demoSse(), links: ['tm_optimistic_ui', 'tm_atomic_batch'],
    }),
    mk({
      id: 'tm_atomic_batch', term: '原子批事务', en: 'Transactional Batch', group: '后端与架构提示词',
      aliases: ['打包提交', '批处理', '回滚', 'batch', 'atomicity'],
      everyday: '建十张卡连九条线别一个个慢吞吞发二十次，打包一次发过去，中间错了就全撤销。',
      oneLiner: '把一串操作打成一次请求、一次写盘；要么全部成功，要么任意一步失败就 100% 回滚不留半截垃圾。',
      promptTemplate: '提供 Transactional Batch（原子批事务）接口：支持 $ref 引用前一步产出的 ID，执行前做状态快照，任意一步报错全量回滚，全部成功才单次落盘并广播事件。',
      confusedWith: '普通循环 Promise.all 失败会留下半成品脏数据；原子批事务保证「全成或全无」。',
      whenToUse: 'AI 批量建卡连线、导入导出、多表联动修改。',
      demoCaption: '点按钮故意让第 3 步报错，对比左边的半截脏数据和右边的全量回滚',
      demoHtml: demoAtomicBatch(), links: ['tm_sse_push', 'tm_declarative_ui'],
    }),
  ];
}

const libCache = { file: '', mtimeMs: -1, data: null };

export function loadLibrary() {
  const file = libraryFile();
  try {
    const st = fs.statSync(file);
    if (libCache.file === file && libCache.mtimeMs === st.mtimeMs && libCache.data) {
      return libCache.data;
    }
    const data = readJson(file, null);
    if (data && Array.isArray(data.items) && data.items.length > 0) {
      libCache.file = file;
      libCache.mtimeMs = st.mtimeMs;
      libCache.data = data;
      return data;
    }
  } catch { /* 不存在则初始化 */ }
  const fresh = { version: 1, updatedAt: nowIso(), items: seedTerms() };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeJson(file, fresh);
  try {
    libCache.file = file;
    libCache.mtimeMs = fs.statSync(file).mtimeMs;
    libCache.data = fresh;
  } catch { /* ignore */ }
  return fresh;
}

export function saveLibrary(lib) {
  const file = libraryFile();
  lib.updatedAt = nowIso();
  writeJson(file, lib);
  try {
    libCache.file = file;
    libCache.mtimeMs = fs.statSync(file).mtimeMs;
    libCache.data = lib;
  } catch { libCache.mtimeMs = -1; }
  return lib;
}

function readLibraryFresh() {
  const file = libraryFile();
  const data = readJson(file, null);
  if (data && Array.isArray(data.items) && data.items.length > 0) return data;
  return { version: 1, updatedAt: nowIso(), items: seedTerms() };
}

function stripDemo(item) {
  const { demoHtml, ...rest } = item;
  return {
    ...rest,
    hasDemo: !!(demoHtml && String(demoHtml).trim()),
    demoUrl: demoHtml ? `/library/demo/${encodeURIComponent(item.id)}` : null,
  };
}

export function queryLibrary({ q = '', group = '', mastery = '' } = {}) {
  const lib = loadLibrary();
  const nq = normKey(q);
  const ng = String(group || '').trim();
  const nm = String(mastery || '').trim();

  const groups = Array.from(new Set(lib.items.map((x) => x.group).filter(Boolean)));
  const stats = {
    total: lib.items.length,
    mastered: lib.items.filter((x) => x.mastery === 'mastered').length,
    practicing: lib.items.filter((x) => x.mastery === 'practicing').length,
    withDemo: lib.items.filter((x) => !!(x.demoHtml && x.demoHtml.trim())).length,
  };

  let items = lib.items;
  if (ng && ng !== 'all') items = items.filter((x) => x.group === ng);
  if (nm && nm !== 'all') items = items.filter((x) => (x.mastery || 'new') === nm);
  if (nq) {
    items = items.filter((x) => {
      const hay = [x.term, x.en, x.group, x.oneLiner, x.everyday, x.promptTemplate, ...(x.aliases || [])].join(' ');
      return normKey(hay).includes(nq);
    });
  }
  return { items: items.map(stripDemo), groups, stats, updatedAt: lib.updatedAt };
}

export function getTerm(id) {
  const lib = loadLibrary();
  const found = lib.items.find((x) => x.id === id);
  if (!found) return null;
  return { ...found, hasDemo: !!(found.demoHtml && found.demoHtml.trim()), demoUrl: found.demoHtml ? `/library/demo/${encodeURIComponent(found.id)}` : null };
}

function matchExisting(items, row) {
  if (row.id) {
    const byId = items.find((x) => x.id === row.id);
    if (byId) return byId;
  }
  const keys = new Set([row.term, row.en, ...(Array.isArray(row.aliases) ? row.aliases : [])].map(normKey).filter(Boolean));
  if (!keys.size) return null;
  return items.find((x) => {
    const xKeys = [x.term, x.en, ...(x.aliases || [])].map(normKey).filter(Boolean);
    return xKeys.some((k) => keys.has(k));
  }) || null;
}

export function upsertTerms(input, meta = {}) {
  const rows = Array.isArray(input) ? input : [input];
  return withFileLock(libraryFile(), () => {
    const lib = readLibraryFresh();
    const now = nowIso();
    const ids = [];
    let added = 0, merged = 0;

    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') continue;
      const term = String(raw.term || raw.title || '').trim().slice(0, 60);
      if (!term) continue;
      const aliases = Array.from(new Set((Array.isArray(raw.aliases) ? raw.aliases : []).map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 24);
      const links = Array.from(new Set((Array.isArray(raw.links) ? raw.links : []).map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 16);
      const existing = matchExisting(lib.items, { id: raw.id, term, en: raw.en, aliases });

      if (existing) {
        if (raw.en) existing.en = String(raw.en).trim().slice(0, 80);
        if (raw.group && String(raw.group).trim()) existing.group = String(raw.group).trim().slice(0, 32);
        if (raw.oneLiner) existing.oneLiner = String(raw.oneLiner).trim().slice(0, 400);
        if (raw.everyday) existing.everyday = String(raw.everyday).trim().slice(0, 400);
        if (raw.promptTemplate) existing.promptTemplate = String(raw.promptTemplate).trim().slice(0, 800);
        if (raw.confusedWith) existing.confusedWith = String(raw.confusedWith).trim().slice(0, 400);
        if (raw.whenToUse) existing.whenToUse = String(raw.whenToUse).trim().slice(0, 400);
        if (raw.demoCaption) existing.demoCaption = String(raw.demoCaption).trim().slice(0, 160);
        if (raw.demoHtml && String(raw.demoHtml).trim().length <= 120000) existing.demoHtml = String(raw.demoHtml);
        existing.aliases = Array.from(new Set([...(existing.aliases || []), ...aliases])).slice(0, 24);
        existing.links = Array.from(new Set([...(existing.links || []), ...links])).slice(0, 16);
        existing.hits = (Number(existing.hits) || 1) + 1;
        existing.updatedAt = now;
        ids.push(existing.id);
        merged += 1;
      } else {
        const id = raw.id && /^tm_[A-Za-z0-9_-]{2,40}$/.test(String(raw.id))
          ? String(raw.id)
          : 'tm_' + randomUUID().replace(/-/g, '').slice(0, 8);
        const item = {
          id,
          term,
          en: String(raw.en || '').trim().slice(0, 80),
          group: String(raw.group || raw.domain || '提示词概念').trim().slice(0, 32) || '提示词概念',
          aliases,
          oneLiner: String(raw.oneLiner || raw.text || '').trim().slice(0, 400),
          everyday: String(raw.everyday || '').trim().slice(0, 400),
          promptTemplate: String(raw.promptTemplate || '').trim().slice(0, 800),
          confusedWith: String(raw.confusedWith || '').trim().slice(0, 400),
          whenToUse: String(raw.whenToUse || '').trim().slice(0, 400),
          demoCaption: String(raw.demoCaption || '').trim().slice(0, 160),
          demoHtml: raw.demoHtml && String(raw.demoHtml).trim().length <= 120000 ? String(raw.demoHtml) : '',
          links,
          mastery: 'new',
          notes: String(raw.notes || '').trim().slice(0, 1000),
          hits: 1,
          source: { by: meta.by || 'Agent', project: meta.project || null },
          createdAt: now,
          updatedAt: now,
        };
        lib.items.push(item);
        ids.push(id);
        added += 1;
      }
    }
    saveLibrary(lib);
    return { ids, added, merged, total: lib.items.length };
  });
}

function checkConflict(items, currentId, nextTerm, nextEn, nextAliases) {
  const keys = new Set([nextTerm, nextEn, ...(nextAliases || [])].map(normKey).filter(Boolean));
  for (const other of items) {
    if (other.id === currentId) continue;
    const otherKeys = [other.term, other.en, ...(other.aliases || [])].map(normKey).filter(Boolean);
    const hit = otherKeys.find((k) => keys.has(k));
    if (hit) {
      const err = new Error(`词条或别名冲突：与已有概念「${other.term}」重复（${hit}）`);
      err.status = 409;
      throw err;
    }
  }
}

export function updateTerm(id, patch = {}) {
  return withFileLock(libraryFile(), () => {
    const lib = readLibraryFresh();
    const item = lib.items.find((x) => x.id === id);
    if (!item) return null;
    const nextTerm = patch.term !== undefined && String(patch.term).trim() ? String(patch.term).trim().slice(0, 60) : item.term;
    const nextEn = patch.en !== undefined ? String(patch.en || '').trim().slice(0, 80) : item.en;
    const nextAliases = Array.isArray(patch.aliases)
      ? Array.from(new Set(patch.aliases.map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 24)
      : (item.aliases || []);
    if (patch.term !== undefined || patch.en !== undefined || patch.aliases !== undefined) {
      checkConflict(lib.items, item.id, nextTerm, nextEn, nextAliases);
    }
    item.term = nextTerm;
    item.en = nextEn;
    item.aliases = nextAliases;
    if (patch.mastery !== undefined) {
      const m = String(patch.mastery);
      if (!['new', 'practicing', 'mastered'].includes(m)) {
        const err = new Error('mastery 须为 new / practicing / mastered');
        err.status = 400;
        throw err;
      }
      item.mastery = m;
    }
    if (patch.notes !== undefined) item.notes = String(patch.notes || '').slice(0, 1000);
    if (patch.group !== undefined && String(patch.group).trim()) item.group = String(patch.group).trim().slice(0, 32);
    if (patch.oneLiner !== undefined) item.oneLiner = String(patch.oneLiner || '').slice(0, 400);
    if (patch.everyday !== undefined) item.everyday = String(patch.everyday || '').slice(0, 400);
    if (patch.promptTemplate !== undefined) item.promptTemplate = String(patch.promptTemplate || '').slice(0, 800);
    if (patch.confusedWith !== undefined) item.confusedWith = String(patch.confusedWith || '').slice(0, 400);
    if (patch.whenToUse !== undefined) item.whenToUse = String(patch.whenToUse || '').slice(0, 400);
    if (Array.isArray(patch.links)) item.links = Array.from(new Set(patch.links.map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 16);
    item.updatedAt = nowIso();
    saveLibrary(lib);
    return { ...item, hasDemo: !!(item.demoHtml && item.demoHtml.trim()), demoUrl: item.demoHtml ? `/library/demo/${encodeURIComponent(item.id)}` : null };
  });
}

export function deleteTerm(id) {
  return withFileLock(libraryFile(), () => {
    const lib = readLibraryFresh();
    const idx = lib.items.findIndex((x) => x.id === id);
    if (idx < 0) return false;
    lib.items.splice(idx, 1);
    saveLibrary(lib);
    return true;
  });
}
