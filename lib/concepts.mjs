import {randomUUID} from 'node:crypto';
const key=s=>s.normalize('NFKC').toLowerCase().replace(/[\s_-]/g,'');
export function collect(st,r,args,fail){
  if(!r||r.kind!=='desk'||r.section!=='learn')fail(400,'请选择学习讲义台');
  if(!Array.isArray(args.items)||!args.items.length||args.items.length>500)fail(400,'每次收录 1–500 个概念');
  const docs=r.docs.slice(), ids=new Set(), time=new Date().toISOString();
  const clean=(v,max)=>{
    if(typeof v!=='string'||!key(v)||v.length>max)fail(400,'请检查名称或内容长度');
    return v.trim();
  };
  for(const row of args.items){
    if(!row||typeof row!=='object')fail(400,'条目无效');
    const title=clean(row.title,80), domain=clean(row.domain,36);
    const aliases=row.aliases??[];
    if(!Array.isArray(aliases)||aliases.length>24)fail(400,'别名最多 24 个');
    const names=new Set([title,...aliases.map(a=>clean(a,80))].map(key));
    const found=docs.filter(d=>key(d.concept?.domain||r.name)===key(domain)&&[d.title,...d.concept?.aliases||[]].some(n=>names.has(key(n))));
    if(found.length>1||found.some(d=>row.docId?d.id!==row.docId:key(d.title)!==key(title)))fail(409,'存在同名或别名冲突，请选择已有概念：'+title);
    const old=row.docId?docs.find(d=>d.id===row.docId):found[0];
    if(row.docId&&!old)fail(404,'找不到概念');
    const links=row.links??old?.concept?.links??[];
    if(!Array.isArray(links)||links.some(id=>id===old?.id||!docs.some(d=>d.id===id)))fail(400,'关联须指向其他已有概念');
    const d=old?{...old}:{id:'dc_'+randomUUID(),title,status:'draft',createdAt:time,blocks:row.text?[{id:'bk_'+randomUUID(),text:clean(row.text,20000)}]:[]};
    d.concept={domain,aliases:[...new Set(row.aliases===undefined?old?.concept?.aliases||[]:aliases.map(x=>x.trim()))],links:[...new Set(links)]};
    if(old&&old.title!==title)fail(409,'请从讲义台单独改名');
    if(old&&old.status==='locked'&&JSON.stringify(old.concept)!==JSON.stringify(d.concept))fail(423,'请先解锁讲义');
    d.updatedAt=time;
    if(old)docs[docs.indexOf(old)]=d;else docs.push(d);
    ids.add(d.id);
  }
  r.docs=docs;r.activeDocId ||= docs[0].id;
  return [...ids];
}
