// 只读检查。不能在核验过程中加载项目、恢复未完成的事务或修复索引。
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

export const PROJECT_ID_RE=/^[a-z0-9][a-z0-9-]{0,48}$/;
export function indexHash(ids){
  return createHash('sha256').update(JSON.stringify(ids)).digest('hex').slice(0,20);
}
export function readIndex(data){
  let studio;
  try{studio=JSON.parse(fs.readFileSync(path.join(data,'studio.json'),'utf8'))}
  catch{throw Error('工作室项目索引不可读，请核对 studio.json，原文件已保留')}
  const ids=studio?.projects;
  if (!Array.isArray(ids) || new Set(ids).size!==ids.length ||
      !ids.every(id=>typeof id==='string' && PROJECT_ID_RE.test(id))) {
    throw Error('工作室项目索引无效，请核对 studio.json，原文件已保留');
  }
  const root=path.join(data,'projects');
  const dirs=new Set(fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name));
  if (dirs.size!==ids.length || !ids.every(id=>dirs.has(id))){
    throw Error('项目索引与磁盘目录不一致，已停止改写，请核对 studio.json 和 projects');
  }
  return studio;
}

export function inspectIndex(data,health,{rejectPending=false}={}){
  const {projects}=readIndex(data);
  if(projects.length!==health.projects || indexHash(projects)!==health.indexHash){
    throw Error('主服务与磁盘项目索引不一致，请停止写入并复核');
  }
  for(const id of projects){
    const dir=path.join(data,'projects',id);
    if(!['project.json','state.json'].every(f=>fs.existsSync(path.join(dir,f))))throw Error('索引中的项目缺少必要文件');
    if(rejectPending && fs.existsSync(path.join(dir,'commit.pending.json')))throw Error('存在待恢复项目，停止只读连接核验');
  }
  return projects;
}
