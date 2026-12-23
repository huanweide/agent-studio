// 此脚本运行在不具备同源权限的本地预览中，只转发导航手势。
(()=>{
  if(parent===window)return;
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
    send('pan',{clientX:e.clientX-drag.x,clientY:e.clientY-drag.y});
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
