window.createAssistant=function({panel,open,context,api,act,poll,practiceNav,review,draft,clearDraft,resize}){
  panel.innerHTML=`
    <header><strong>工作助手</strong><button id="new-chat">新对话</button><button id="settings">设置</button><button id="cp-hide" aria-label="收起助手">›</button></header><div id="quick-actions"><button id="quick-tidy" title="整理项目：清孤儿连线/失效批注/过期确认">整理</button><button id="quick-clean" title="一键清理回收站卡片与已处理确认">一键清理</button><button id="quick-purge" title="清除已停用的 Agent 工位">清停用</button></div>
    <small id="cp-project"></small>
    <nav><select id="threads" aria-label="历史会话"></select><button id="jobs">任务</button><button id="reviews">评审</button></nav>
    <section id="cp-feed" aria-live="polite"></section>
    <footer>
      <div id="cp-info" role="status"></div><div id="refs"></div>
      <textarea id="cp-input" aria-label="消息" rows="3" placeholder="输入问题或制作要求…"></textarea>
      <div><select id="mode" aria-label="工作模式"><option value="chat">对话</option><option value="prototype">制作原型</option><option value="job">委派任务</option></select><button id="attach">引用选中</button><button id="marks">批注</button><button id="cp-send">发送</button></div>
      <small id="hint"></small>
    </footer>
    <dialog id="preferences"><form>
      <header><strong>工作室设置</strong><button type="button" id="close-settings">关闭</button></header>
      <h3>模型与连接</h3>
      <label>Gemini API Key<input type="password" autocomplete="off" id="key-input" placeholder="输入新密钥，不回显旧值"></label>
      <p>验证会向 Google 发送短请求，成功后替换本机用户级 GEMINI_API_KEY，其他使用该变量的程序也会受影响。</p>
      <button type="button" id="key-save">验证并保存密钥</button><output id="key-state"></output>
      <label>对话与原型模型<select name="model"><option value="deepseek-chat">DeepSeek · chat（本机兜底）</option><option value="Qwen/Qwen2.5-7B-Instruct">硅基流动 · Qwen2.5-7B（测试）</option><option value="deepseek-ai/DeepSeek-V3">硅基流动 · DeepSeek-V3</option><option value="gemini-flash-latest">Google · Flash</option><option value="gemini-flash-lite-latest">Google · Flash Lite</option></select></label>
      <p>密钥只读 Windows 用户环境变量 SILICONFLOW_API_KEY / DEEPSEEK_API_KEY / GEMINI_API_KEY（不写进页面文件）。测试会发送一条短请求。</p>
      <button type="button" id="test-model">测试连接</button> <output></output>
      <h3>对话与隐私</h3>
      <label>历史轮数<select name="depth"><option>2</option><option>4</option><option>8</option><option>12</option></select></label>
      <label>发送快捷键<select name="shortcut"><option value="enter">Enter</option><option value="ctrl">Ctrl + Enter</option></select></label>
      <label>外发前确认<input type="checkbox" name="confirm"></label>
      <p>对话和原型请求会发往 Google，包含指定轮数的历史问答及本次附加内容。会话保存在本机项目目录。</p>
      <h3>定时清理（工作室管家）</h3>
      <label>开启自动清理<input type="checkbox" id="hk-enabled"></label>
      <label>间隔（分钟）<input type="number" id="hk-every" min="1" max="20160" step="1"></label>
      <p>定时器在工作室服务内运行：定期整理结构、清理过期回收站与已处理确认（自动清理只清超过 24 小时的软删卡片）；「清除停用 agent」请用顶栏「一键清理」旁口令或右栏按钮。</p>
      <button type="button" id="hk-save">保存定时设置</button> <button type="button" id="hk-run-all" title="立即整理+清理全部项目">立即整理+清理全部</button> <output id="hk-state"></output>
      <h3>任务连接</h3>
      <p>本机 MCP · studio-desktop<br>提交后等待客户端领取。批准前仅讨论，批准后原会话可执行。不会自动唤醒外部客户端。</p>
      <button type="submit" id="save-settings">保存设置</button>
    </form></dialog>`;
  open.textContent='助手';
  const $=id=>panel.querySelector('#'+id);
  const feed=$('cp-feed'),input=$('cp-input'),send=$('cp-send'),mode=$('mode'),prefs=$('preferences'),form=prefs.querySelector('form');
  const defaults={model:'deepseek-chat',depth:'4',confirm:true,shortcut:'enter'};
  let settings={...defaults,...JSON.parse(localStorage.getItem('studio.preferences')||'{}')};
  let project='',data={},refs=[],marks=false,loading=false,seq=0,timer,stamp='',visible=false;
  const msg=t=>$('cp-info').textContent=t;
  const key=()=> 'studio.compose:'+project+':'+(mode.value==='job'?'task':data.thread?.id||'new');
  const request=(action,extra={})=>api('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Request':'assistant'},body:JSON.stringify({project,thread:data.thread?.id,action,...extra})});
  function button(parent,title,fn){
    const el=document.createElement('button');el.textContent=title;parent.append(el);
    el.onclick=async()=>{el.disabled=true;try{await fn()}catch(e){msg(e.message)}finally{el.disabled=false}};
    return el;
  }
  function line(tag,text){
    const el=document.createElement(tag);el.textContent=text;feed.append(el);return el;
  }
  function layout(){
    const show=visible&&(localStorage.getItem('assistant-open-v2')??'false')==='true';
    document.documentElement.classList.toggle('assistant-open',show);
    panel.hidden=open.hidden=!visible;
  }
  function toggle(value){localStorage.setItem('assistant-open-v2',value);layout();requestAnimationFrame(resize)}
  open.onclick=()=>toggle(true);$('cp-hide').onclick=()=>toggle(false);
  panel.onkeydown=e=>e.stopPropagation();
  $('settings').onclick=async()=>{
    for(const k in settings)if(form.elements[k])form.elements[k][k==='confirm'?'checked':'value']=settings[k];
    form.querySelector('output:not(#key-state)').textContent='';prefs.showModal();
    try{const hk=await api('/api/housekeeping');const sc=hk.schedule||{};$('hk-enabled').checked=!!sc.enabled;$('hk-every').value=sc.everyMinutes||360;$('hk-state').textContent=(sc.enabled?'已开启':'已关闭')+(sc.lastRunAt?' · 上次 '+new Date(sc.lastRunAt).toLocaleString():'')+(sc.nextRunAt?' · 下次 '+new Date(sc.nextRunAt).toLocaleString():'');}catch(e){$('hk-state').textContent=e.message}
  };
  $('hk-save').onclick=async()=>{
    const out=$('hk-state');out.textContent='保存中…';
    try{const r=await api('/api/housekeeping',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'config',enabled:$('hk-enabled').checked,everyMinutes:Number($('hk-every').value)||360})});out.textContent='已保存：'+(r.schedule.enabled?'每 '+r.schedule.everyMinutes+' 分钟':'已关闭');}
    catch(e){out.textContent=e.message}
  };
  $('hk-run-all').onclick=async()=>{
    const out=$('hk-state');out.textContent='正在整理+清理…';
    try{const r=await api('/api/housekeeping',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'run'})});const t=(r.report&&r.report.totals)||{};out.textContent='已清理：回收站卡片 '+(t.purgedItems||0)+' · 已处理确认 '+(t.prunedAsks||0)+' · 过期回收站目录 '+((r.report&&r.report.trashRemoved)||[]).length;await poll(true);}
    catch(e){out.textContent=e.message}
  };
  $('close-settings').onclick=()=>prefs.close();
  $('test-model').onclick=async e=>{
    const out=form.querySelector('output:not(#key-state)'),btn=e.target;
    btn.disabled=true;out.textContent='连接中…';
    try{await request('test',{model:form.elements.model.value});out.textContent='已收到模型回复'}
    catch(err){out.textContent=err.message}finally{btn.disabled=false}
  };
  form.onsubmit=e=>{
    e.preventDefault();settings={...Object.fromEntries(new FormData(form)),confirm:form.elements.confirm.checked};
    localStorage.setItem('studio.preferences',JSON.stringify(settings));prefs.close();controls();
  };
  function controls(){
    const job=mode.value==='job',running=data.thread?.messages.at(-1)?.status==='running';
    send.textContent=running&&!job?'停止':'发送';send.disabled=loading||!data.threads;
    mode.disabled=$('jobs').disabled=$('new-chat').disabled=loading;
    $('hint').textContent=job?'先讨论，等待外部助手领取':(settings.shortcut==='ctrl'?'Ctrl + Enter':'Enter')+' 发送 · '+settings.depth+' 轮历史 · '+(settings.model.includes('lite')?'Flash Lite':'Flash');
    $('marks').textContent='批注 '+draft().notes.length;
    const list=$('refs');list.replaceChildren();
    for(const ref of refs)button(list,ref.title+' ×',()=>{refs=refs.filter(r=>r!==ref);controls()});
    if(marks)button(list,'附带批注 ×',()=>{marks=false;controls()});
  }
  function draw(){
    syncDock();
    const c=context(),job=mode.value==='job';
    controls();
    const signature=JSON.stringify([job,project,data.thread?.id,data.thread?.messages.map(m=>[m.id,m.status,m.published]),c.reviews.map(r=>[r.id,r.status,r.failure,r.revisionId,r.deliveryId,r.proposal])]);
    if(signature===stamp)return;
    stamp=signature;feed.replaceChildren();
    $('threads').disabled=job||!data.threads?.length;
    $('threads').replaceChildren(...(data.threads||[]).map(t=>new Option(t.name+(t.status==='running'?' · 生成中':''),t.id,false,t.id===data.thread?.id)));
    if(!$('threads').length)$('threads').add(new Option('新对话',''));
    $('jobs').textContent=job?'返回对话':'任务 '+c.reviews.filter(r=>r.status!=='accepted').length;
    const approvals=c.reviews.filter(r=>r.status==='proposed').length;
    if(!job&&approvals)$('jobs').textContent='待批准 '+approvals;
    if(job){
      if(!c.reviews.length)line('p','输入任务并发送。外部助手领取后，方案和交付结果会显示在这里。');
      for(const r of c.reviews){
        line('small',c.labels[r.status]+' · '+new Date(r.createdAt).toLocaleString());
        line('blockquote',r.notes.map(n=>n.text).join('\n'));
        if(r.proposal)line('p',r.proposal);
        if(r.delivery){line('small',r.artifact?'原型已更新':r.previews?.length?'已新增原型':'文字回执');line('p',r.delivery)}
        if(r.status==='delivered')button(feed,'验收通过',async()=>{if(confirm('确认已检查本轮成果？'))await act('review.accept',{id:r.id,deliveryId:r.deliveryId})});
        if(r.failure)line('p',r.failure);
        if(r.status==='proposed')button(feed,'批准执行',async()=>{if(confirm('批准这份方案并交给原助手执行？'))await act('review.approve',{id:r.id,revisionId:r.revisionId})});
        if(r.assignee==='local-owner'&&['submitted','approved'].includes(r.status))line('small',r.failure||'等待绑定的原助手处理');
        if(!r.assignee&&['submitted','approved'].includes(r.status))button(feed,'复制领取指令',async()=>{
          await navigator.clipboard.writeText('请用 studio_feedback 读取项目 '+project+' 的评审 '+r.id+'。用原会话领取，退回后全程附当前 revisionId，讨论阶段仅回复方案，批准后执行并交付。');msg('已复制');
        });
      }
    }else{
      if(!data.thread?.messages.length){line('h3','从当前画布开始');line('p','选中便签后点「引用选中」，或切换到「制作原型」生成可交互的页面。')}
      for(const m of data.thread?.messages||[]){
        line('small',new Date(m.created||m.createdAt).toLocaleString()+' · '+(m.mode==='prototype'?'原型':'对话'));
        line('blockquote',m.text);
        if(m.refs.length)line('small','引用 '+m.refs.map(r=>r.title+(r.rev?' v'+r.rev:'')).join('、'));
        line('p',m.status==='running'?'正在生成…':m.status==='stopped'?'已停止':m.error||m.answer);
        if(['failed','stopped'].includes(m.status))button(feed,'恢复到输入框',()=>{
          if(input.value&&!confirm('替换当前草稿？'))return;
          mode.value=m.mode;refs=m.refs;input.value=m.text;input.oninput();controls();input.focus();
        });
        if(m.status==='done'&&!m.published&&!m.command){
          const publish=async replace=>{
            if(replace&&!confirm('更新被引用的原型？旧版本会归档。'))return;
            const pid=project,tid=data.thread.id;
            const result=await request('publish',{id:m.id,replace});
            const itemId=result.thread.messages.find(x=>x.id===m.id)?.published;
            if(itemId&&pid===project)await act('view.focus',{itemId});
            if(pid===project){await poll(true);if(tid===data.thread?.id)await load('read',tid)}
          };
          button(feed,'放到画布',()=>publish(false));
          if(m.html&&m.refs.filter(r=>r.asset).length===1)button(feed,'更新原型',()=>publish(true));
        }
        if(m.published)button(feed,'定位成果',()=>act('view.focus',{itemId:m.published}));
      }
    }
    feed.scrollTop=feed.scrollHeight;
  }
  async function load(action='read',thread=data.thread?.id,extra={}){
    const n=++seq,old=key();
    clearTimeout(timer);
    try{
      const result=await request(action,{thread,...extra});
      if(n!==seq)return;
      data=result;
      if(data.thread)localStorage.setItem('thread:'+project,data.thread.id);
      if(old!==key()||action==='new'){input.value=sessionStorage.getItem(key())||'';refs=[];marks=false}
      draw();
      if(data.threads.some(t=>t.status==='running'))timer=setTimeout(()=>load().catch(e=>msg(e.message)),1100);
    }catch(e){
      if(n===seq){msg(e.message);if(action==='read')timer=setTimeout(()=>load().catch(()=>{}),4000)}
      throw e;
    }
  }
  $('threads').onchange=e=>load('read',e.target.value).catch(()=>{});
  $('new-chat').onclick=()=>{mode.value='chat';input.value=sessionStorage.getItem(key())||'';load('new').catch(()=>{})};
  $('jobs').onclick=()=>{mode.value=mode.value==='job'?'chat':'job';mode.onchange()};
  $('reviews').onclick=review;
  mode.onchange=()=>{input.value=sessionStorage.getItem(key())||'';msg('');draw()};
  $('attach').onclick=()=>{
    const selected=context().selected;
    if(!selected.length)return msg('请先选中画布上的卡片');
    if(selected.length>6)return msg('最多选择六张卡片');
    refs=selected.map(i=>({id:i.id,title:i.title||i.kind,asset:i.asset,rev:i.assetRev}));
    msg('引用便签正文、原型源码，其他卡片仅附说明');controls();
  };
  $('marks').onclick=()=>{if(!draft().notes.length)return msg('按 C 在画布添加批注，Enter 保存');marks=!marks;controls()};
  input.oninput=()=>sessionStorage.setItem(key(),input.value);
  input.onkeydown=e=>{
    if(!e.isComposing&&e.key==='Enter'&&!e.shiftKey&&(settings.shortcut==='enter'||e.ctrlKey||e.metaKey)){
      e.preventDefault();if(send.textContent!=='停止')send.click();
    }
  };
  async function runCommand(text){
    const c=context();if(!c)return false;
    const id=crypto.randomUUID();
    try{
      const res=await request('command',{text,room:c.room,id});
      if(!res||!res.handled)return false;
      if(c.project!==context()?.project || c.room!==context()?.room)return 'blocked';
      if(res.command?.practice){
        if(run.disabled) sessionStorage.setItem('studio.dock:'+project,box.value);
        practiceNav.offer(res.command.practice,{assistant:true,dock:run.disabled});
        return 'blocked';
      }
      data=res;
      if(res.thread)localStorage.setItem('thread:'+project,res.thread.id);
      draw();
      if(c.project===project)await poll(true);
      return true;
    }catch(e){msg(e.message);return true}
  }
  $('quick-tidy').onclick=()=>runCommand('整理');
  $('quick-clean').onclick=()=>runCommand('一键清理');
  $('quick-purge').onclick=()=>runCommand('清除停用 agent');
  send.onclick=async()=>{
    const c=context(),pid=project,raw=input.value,job=mode.value==='job',last=data.thread?.messages.at(-1);
    msg('');
    if(!job&&last?.status==='running'){await load('stop',data.thread.id,{id:last.id}).catch(()=>{});return}
    if(!job&&raw.trim()){
      const handled=await runCommand(raw.trim());
      if(handled==='blocked')return;
      if(handled){if(input.value===raw){input.value='';input.oninput()}return}
    }
    const d=draft(),notes=marks?d.notes:[],snapshot=JSON.stringify(d);
    const text=[raw.trim(),...notes.map(n=>'批注 '+(n.itemId||'画布')+' '+JSON.stringify(n.region||{x:n.x,y:n.y})+' '+n.text)].filter(Boolean).join('\n');
    if(!text)return msg('请输入内容或附带批注');
    if(!job&&settings.confirm&&!confirm('向 Google 发送本次输入、最多 '+settings.depth+' 轮问答、'+refs.length+' 张引用卡片（含原型源码）和 '+notes.length+' 条批注？'))return;
    loading=true;input.readOnly=true;$('threads').disabled=true;controls();
    try{
      if(job){
        const batch=[...notes,...refs.map(r=>({roomId:c.room,itemId:r.id,asset:r.asset,text:'引用 '+r.title}))];
        if(raw.trim())batch.push({roomId:c.room,text:raw.trim(),x:80,y:60});
        if(!await act('review.submit',{id:marks?d.id:crypto.randomUUID(),notes:batch,intent:'discuss'}))return;
        if(project===pid&&marks&&snapshot===JSON.stringify(draft()))clearDraft();
      }else{
        if(!data.thread){const selected=refs,withMarks=marks,oldKey=key();await load('new');if(project!==pid)return;refs=selected;marks=withMarks;input.value=raw;input.oninput();sessionStorage.removeItem(oldKey)}
        await load('send',data.thread.id,{id:crypto.randomUUID(),text,room:c.room,refs,mode:mode.value,model:settings.model,depth:settings.depth});
      }
      if(project===pid){if(input.value===raw){input.value='';input.oninput()}refs=[];marks=false}
    }catch(e){msg(e.message)}finally{loading=false;input.readOnly=false;stamp='';if(context())draw()}
  };
  const dock=document.createElement('section');
  dock.id='robot-dock';
  dock.innerHTML='<div id="dock-result" role="status"></div><div class="dock-row"><button id="dock-settings" title="模型设置">设置</button><input id="dock-text" autocomplete="off" placeholder="问助手：整理 / 一键清理 / 清除停用 agent / 给青砖发任务：… / 定时清理每2小时"><button id="dock-run">发送</button><button id="dock-close" aria-label="关闭底栏助手">×</button></div>';
  const trigger=document.createElement('button');
  trigger.id='dock-btn';trigger.textContent='✦ 助手';
  document.querySelector('#toolbar').append(trigger);
  document.querySelector('#main').append(dock);
  dock.hidden=true;
  const result=dock.querySelector('#dock-result'),box=dock.querySelector('input'),run=dock.querySelector('#dock-run');
  let tracking=null,dockProject='';
  function openDock(){
    dock.hidden=false;
    if(innerWidth<1100)toggle(false);
    box.focus();
  }
  trigger.onclick=()=>dock.hidden?openDock():dock.hidden=true;
  dock.querySelector('#dock-close').onclick=()=>dock.hidden=true;
  dock.querySelector('#dock-settings').onclick=()=>{toggle(true);$('settings').click()};
  dock.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape')dock.hidden=true;
    if(e.key==='Enter'&&!e.isComposing&&e.target===box){e.preventDefault();run.click()}
  };
  function syncDock(){
    if(!visible||project!==dockProject){
      dock.hidden=true;tracking=null;dockProject=visible?project:'';
      box.value=visible ? sessionStorage.getItem('studio.dock:'+project)||'' : '';
      if(visible)sessionStorage.removeItem('studio.dock:'+project);
      result.replaceChildren();
    }
    if(!tracking)return;
    const m=data.thread?.messages.find(m=>m.id===tracking);
    if(!m||m.status==='running')return;
    tracking=null;
    result.textContent=m.answer||m.error||'已停止';
    if(m.status==='done'&&!m.published&&!m.command){
      const publish=async replace=>{
        if(replace&&!confirm('更新原型并保留旧版？'))return;
        const pid=project;
        const response=await request('publish',{id:m.id,replace});
        if(project!==pid)return;
        const itemId=response.thread.messages.find(row=>row.id===m.id).published;
        await act('view.focus',{itemId});result.textContent='已放到画布';
        await load();
      };
      button(result,'放到画布',()=>publish(false));
      if(m.html&&m.refs.filter(r=>r.asset).length===1)button(result,'更新原卡',()=>publish(true));
    }
  }
  run.onclick=async()=>{
    const text=box.value.trim(),c=context();
    if(!text||!c||loading)return;
    const edit=text.match(/^(?:请|帮我)?(?:将|把)?(?:选中的?)?(?:便签|文字|内容)(?:修改为|改成|改为)[：:\s]*(.+)$/);
    if(edit){
      const item=c.selected[0];
      if(c.selected.length!==1||item.kind!=='note'){result.textContent='请先选中一张便签';return}
      result.textContent='将「'+item.title+'」改为：'+edit[1];
      button(result,'确认修改',async()=>{
        if(context()?.project!==c.project||context()?.room!==c.room||box.value.trim()!==text){result.textContent='目标已变化，请重新发送';return}
        const done=await act('item.update',{id:item.id,expectedText:item.text,text:edit[1]});
        result.textContent=done?'已更新原便签':'修改失败，请重新核对便签';
        if(done)box.value='';
      }).id='dock-edit';
      return;
    }
    if(/(整理|排列|排版|对齐|布局|重新排)/.test(text)&&/(面板|画布|卡片|排版|布局|排列|对齐|网格|矩阵)/.test(text)&&!/(清理|停用|agent|任务)/i.test(text)){
      const layout=/网格|矩阵/.test(text)?'grid':/流程|连线/.test(text)?'flow':/分区|分类/.test(text)?'sections':'auto';
      const title={grid:'网格',flow:'流程',sections:'分区',auto:'自动'}[layout];
      result.textContent='将按'+title+'布局重新排列当前面板的 '+c.count+' 张卡片，保留内容。';
      button(result,'确认整理',async()=>{
        if(context()?.project!==c.project||context()?.room!==c.room||box.value.trim()!==text){result.textContent='内容已变化，请重新发送';return}
        try{
          await request('arrange',{room:c.room,count:c.count,rev:c.rev,layout});
          if(context()?.project!==c.project||context()?.room!==c.room)return;
          await act('view.fit',{roomId:c.room});await poll(true);
          result.textContent='已整理 '+c.count+' 张卡片 · '+title+'布局';box.value='';
        }catch(e){result.textContent=e.message}
      }).id='dock-apply';
      return;
    }
    if(data.thread?.messages.at(-1)?.status==='running'){result.textContent='正在生成，请等待或在侧栏停止';return}
    if(!data.threads)return;
    const before=data.thread?.messages.at(-1)?.id;
    const prior={mode:mode.value,text:input.value,refs,marks};
    mode.value=/原型|网页|页面|HTML|修改.*卡片/i.test(text)||c.selected.some(it=>it.previewMode==='html')&&/改|调整|换|添加|删除/.test(text)?'prototype':'chat';
    refs=c.selected.slice(0,6).map(i=>({id:i.id,title:i.title||i.kind,asset:i.asset,rev:i.assetRev}));
    marks=false;input.value=text;run.disabled=true;
    try{
      await send.onclick();
      if(c.project!==project)return;
      const m=data.thread?.messages.at(-1);
      if(m&&m.id!==before){tracking=m.id;result.textContent='正在生成…';box.value='';syncDock()}
      else result.textContent=$('cp-info').textContent||'未发送';
    }finally{
      run.disabled=false;
      if(c.project===project){mode.value=prior.mode;refs=prior.refs;marks=prior.marks;input.value=prior.text;input.oninput();draw()}
    }
  };
  $('key-save').onclick=async()=>{
    const key=$('key-input').value.trim();$('key-input').value='';
    const out=$('key-state');out.textContent='正在验证…';$('key-save').disabled=true;
    try{await request('save-key',{key,model:form.elements.model.value});out.textContent='已验证并保存到 Windows 用户环境'}
    catch(e){out.textContent=e.message}
    finally{$('key-save').disabled=false}
  };
  prefs.addEventListener('close',()=>{$('key-input').value=''});

  return ()=>{
    const c=context();visible=!!c;layout();
    if(!c){syncDock();clearTimeout(timer);seq++;project='';return}
    $('cp-project').textContent=c.name;
    if(project!==c.project){
      project=c.project;data={};refs=[];marks=false;msg('');mode.value='chat';
      input.value=sessionStorage.getItem(key())||'';
      load('read',localStorage.getItem('thread:'+project)).catch(()=>{});
    }
    draw();
  };
};

// 本页只保存返回位置，不保存答案、口令或待重放的写操作。
window.createPracticeNav = function ({context, act, focusStage, showAssistant, showRail, toast}) {
  const nav = document.createElement('aside');
  nav.id = 'practice-nav';
  nav.hidden = true;
  nav.setAttribute('aria-label','学习导航');
  nav.setAttribute('aria-live','polite');
  const text = document.createElement('span');
  const go = document.createElement('button');
  const close = document.createElement('button');
  go.type = close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label','关闭学习导航');
  nav.append(text,go,close);
  document.body.append(nav);
  let project, route;
  const key = () => 'studio.practice.back:' + project;
  function save(value) {
    route = value;
    try {
      if(value) sessionStorage.setItem(key(),JSON.stringify(value));
      else sessionStorage.removeItem(key());
    } catch { /* 禁用会话存储时仅保留本页记录 */ }
    render();
  }
  close.onclick = () => save(null);
  function render() {
    const c = context();
    if (project !== c?.id) {
      project = c?.id;
      route = null;
      if (project) {
        try { route=JSON.parse(sessionStorage.getItem(key())||'null'); } catch { /* 旧记录不可用 */ }
      }
    }
    nav.hidden = !c || !route;
    if(nav.hidden)return;
    const last=c.state.lessons?.at(-1);
    const blocked=last && last.status!=='passed';
    const here=c.room.id===route.roomId && (!route.docId || c.room.activeDocId===route.docId);
    const needsNew=c.state.learningRequired && (!last || last.usedAt);
    const back=route.visited && (here || (!blocked && !needsNew));
    const label=route.stageId?'回流程':route.assistant?'回助手':route.rail?'回工位':'返回';
    text.textContent=back ? (blocked?'练习未完成':needsNew?'需新练习':'本轮通过') :
      blocked ? (last.status==='retry'?'待纠正':last.status==='submitted'?'待判卷':'待复述') : needsNew?'需新练习':'返回原步骤';
    go.textContent=back || (!blocked&&!needsNew) ? label : '去练习';
    go.onclick=()=>navigate(back || (!blocked&&!needsNew));
  }
  function offer(practice, {stageId,assistant=false,rail=false,dock=false}={}) {
    const c=context();
    if(!c)return;
    if(!practice.roomId)return toast('请先创建学习区讲义台');
    save({...practice,from:c.room.id,stageId,assistant,rail,dock,visited:false});
  }
  async function navigate(back) {
    const {id,state,room}=context(), saved=route;
    const same=()=>context()?.id===id && route===saved;
    const last=state.lessons?.at(-1);
    let dest=state.rooms.find(r=>r.id===(back?saved.from:saved.roomId));
    if(!back && last && last.status!=='passed') {
      dest=state.rooms.find(r=>r.id===last.roomId);
      saved.roomId=last.roomId;
      saved.docId=last.docId;
    }
    if(!dest || (!back && (dest.section!=='learn'||dest.kind!=='desk'))){
      save(null);
      toast('原位置已失效，请重新选择空间');
      return;
    }
    go.disabled=true;
    try {
      if(!back && saved.docId && dest.activeDocId!==saved.docId){
        if(!await act('doc.select',{roomId:dest.id,docId:saved.docId}) || !same())return;
      }
      if(dest.id!==room.id && (!await act('room.open',{roomId:dest.id}) || !same()))return;
      if(!same()||context().room.id!==dest.id)return;
      if(back){
        save(null);
        if(saved.stageId)focusStage(saved.stageId);
        else if(saved.assistant)showAssistant(saved.dock);
        else if(saved.rail)showRail();
      }else{
        save({...saved,visited:true});
        const box=document.querySelector('#view-desk .learn-box:not(details),#view-desk #learn-open,#view-desk #doc-input');
        if(!box)return;
        if(box.id==='learn-open')box.closest('details').open=true;
        box.tabIndex=-1;
        box.focus({preventScroll:true});
        box.scrollIntoView({block:'center'});
      }
    } finally { go.disabled=false; }
  }
  return {render,offer};
};
