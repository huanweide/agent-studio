// 此脚本运行在不具备同源权限的本地预览中，只转发导航手势。
(()=>{
  if(parent===window)return;
  // One document-bound port. Never send raw DOM strings or input values.
  const ticket=new URL(location.href).searchParams.get('pin');
  if(ticket && /^[a-f0-9-]{36}$/.test(ticket)){
    const pinTags={"button":"按钮","a":"链接","h1":"标题","h2":"标题","h3":"标题","img":"图片","nav":"导航"}, pinWords=["保存","取消","提交","确认","确定","清零","重置","开始","暂停","继续","下一步","上一步","完成一次","完成一次 ＋","查看详情","返回","关闭","添加","删除","编辑","登录","注册","搜索","下载","分享","预览","应用","采用","Save","Cancel","Submit","Reset","Next","Back"];
    const {port1,port2}=new MessageChannel();
    port1.onmessage=({data})=>{
      const {x,y}=data||{},reply={};
      if(![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return;
      const hit=document.elementFromPoint(x*innerWidth,y*innerHeight);
      if(hit && !hit.closest('form,input,textarea,select,option,[contenteditable],[role=textbox],[data-private],iframe')){
        const el=hit.closest('button,a,h1,h2,h3,img,nav');
        if(el && !el.querySelector('input,textarea,select,[contenteditable],[data-private]')){
          reply.tag=el.localName;
          const leaf=el.childElementCount===1 ? el.firstElementChild : el;
          const node=leaf.childNodes.length===1 ? leaf.firstChild : null;
          if(['button','a'].includes(reply.tag)&&node?.nodeType===3&&node.length<=24&&leaf.getClientRects().length)
            reply.word=pinWords.indexOf(node.data.trim());
        }
      }
      data.port?.postMessage(reply);
    };
    addEventListener('pagehide',()=>port1.close(),{once:true});
    parent.postMessage({studioPin:ticket},'*',[port2]);
  }
  let held=false,drag=null;
  const send=(kind,e,delta=0)=>parent.postMessage({studioGesture:1,kind,x:e.clientX,y:e.clientY,delta,ctrl:e.ctrlKey||e.metaKey},'*');
  const edit=e=>e.target.closest?.('input,textarea,select,[contenteditable=true]');
  addEventListener('keydown',e=>{
    if(e.code==='Space'&&!edit(e)){held=true;if(e.target.tagName!=='BUTTON')e.preventDefault()}
  },true);
  addEventListener('keyup',e=>{if(e.code==='Space')held=false},true);
  addEventListener('blur',()=>{held=false;drag=null});
  addEventListener('pointerdown',e=>{
    if(e.button===1||(e.button===0&&held)){
      e.preventDefault();e.stopImmediatePropagation();
      drag={id:e.pointerId,x:e.clientX,y:e.clientY};
      document.documentElement.setPointerCapture(e.pointerId);
    }else if(e.button===0)send('select',e);
  },true);
  addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.x=e.clientX;drag.y=e.clientY;
    send('pan',{clientX:dx,clientY:dy});
  },true);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])addEventListener(type,()=>{drag=null},true);
  addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault()},true);
  addEventListener('wheel',e=>{
    if(!e.ctrlKey&&!e.metaKey){
      for(let el=e.target;el;el=el.parentElement){
        const root=el===document.scrollingElement;
        if(!root&&!/auto|scroll/.test(getComputedStyle(el).overflowY))continue;
        if(e.deltaY>0?el.scrollHeight-el.clientHeight-el.scrollTop>1:el.scrollTop>0)return;
      }
    }
    e.preventDefault();e.stopImmediatePropagation();
    send('zoom',e,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1));
  },{capture:true,passive:false});
})();
