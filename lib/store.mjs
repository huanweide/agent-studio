// agent工作室 · 存储层：目录约定 + 原子读写（含 Windows EPERM 退避重试与跨进程轻量文件锁）
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {readIndex,PROJECT_ID_RE} from './project-index.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const DATA_DIR = process.env.STUDIO_DATA ? path.resolve(process.env.STUDIO_DATA) : path.join(ROOT, 'studio-data');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const TRASH_DIR = path.join(DATA_DIR, 'trash');
export const STUDIO_FILE = path.join(DATA_DIR, 'studio.json');

// 默认库仅供实际应用使用。测试入口在首次解析路径及启动时各检查一次，
// 避免传递依赖比测试脚本更早加载，随后改环境变量却仍落到旧目录。
const testEntry = /-(?:test|integration)\.mjs$/i.test(path.basename(process.argv[1] || ''));
function physicalPath(p) {
  if (fs.existsSync(p)) return fs.realpathSync(p);
  if (path.dirname(p) === p) throw Error('找不到存储根目录');
  return path.join(physicalPath(path.dirname(p)),path.basename(p));
}
function assertDataScope(initial=false) {
  if (!testEntry && process.env.STUDIO_TEST_ONLY !== '1') return;
  const configured = process.env.STUDIO_DATA;
  if (!configured || !path.isAbsolute(configured) || path.resolve(configured) !== DATA_DIR) {
    throw Error('测试必须先设置独立 STUDIO_DATA 再导入任何存储模块，禁止中途更换数据目录');
  }
  const resolved = physicalPath(DATA_DIR);
  for(const name of ['studio-data','desktop-data']){
    const rel = path.relative(physicalPath(path.join(ROOT,name)),resolved);
    if (!rel || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..'+path.sep))) {
      throw Error('测试 STUDIO_DATA 指向正式目录，拒绝启动');
    }
  }
  if (initial && testEntry && fs.existsSync(STUDIO_FILE)) {
    throw Error('测试 STUDIO_DATA 必须是新建的独立目录');
  }
}
assertDataScope(true);

const SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(ms) {
  try { Atomics.wait(SLEEP_BUF, 0, 0, Math.max(1, ms)); } catch {
    const end = Date.now() + Math.max(1, ms);
    while (Date.now() < end) { /* fallback */ }
  }
}

export function ensureDirs() {
  assertDataScope();
  for (const d of [DATA_DIR, PROJECTS_DIR, TRASH_DIR]) fs.mkdirSync(d, { recursive: true });
}

export function nowIso() { return new Date().toISOString(); }

export function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

/** Windows 下多进程覆盖同文件偶发 EPERM/EBUSY/EACCES，使用指数退避重试确保原子替换可靠 */
export function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const payload = JSON.stringify(obj, null, 1);
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  fs.writeFileSync(tmp, payload, 'utf8');
  let lastErr = null;
  for (let i = 0; i < 16; i++) {
    try {
      fs.renameSync(tmp, file);
      return;
    } catch (err) {
      lastErr = err;
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(err?.code)) break;
      sleepSync(Math.min(80, 6 * (i + 1)));
    }
  }
  try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
  throw lastErr;
}

// 文件锁只由原持有者释放，避免大项目写入超过固定时长后被抢占。
export function withFileLock(targetFile,fn,timeoutMs=4000) {
  fs.mkdirSync(path.dirname(targetFile),{recursive:true});
  const lockFile=targetFile+'.lock';
  const lease=process.pid+':'+randomUUID();
  const deadline=Date.now()+timeoutMs;
  while(true){
    let fd;
    try { fd=fs.openSync(lockFile,'wx'); }
    catch(error){
      if(error.code!=='EEXIST')throw error;
      if(Date.now()>=deadline)throw Error('获取文件锁超时，请核对持有进程：'+path.basename(targetFile));
      sleepSync(8+Math.floor(Math.random()*16));
      continue;
    }
    try {
      fs.writeFileSync(fd,lease);
      return fn();
    } finally {
      fs.closeSync(fd);
      if(fs.existsSync(lockFile) && fs.readFileSync(lockFile,'utf8')===lease)fs.unlinkSync(lockFile);
    }
  }
}

export function shortId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function slugId(name) {
  const base = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 18);
  return `${base || 'prj'}-${Math.random().toString(36).slice(2, 6)}`;
}

export {PROJECT_ID_RE};

export function projectDir(pid) { return path.join(PROJECTS_DIR, pid); }

export function defaultStudio() {
  return { name: 'agent工作室', owner: '本人', version: '1.0.0', createdAt: nowIso(), projects: [] };
}

export function loadStudio() {
  ensureDirs();
  return withFileLock(STUDIO_FILE,()=>{
    if(fs.existsSync(STUDIO_FILE))return {...defaultStudio(),...readIndex(DATA_DIR)};
    if(fs.readdirSync(PROJECTS_DIR).length)throw Error('已有项目但缺少索引，请恢复 studio.json');
    const fresh=defaultStudio();
    writeJson(STUDIO_FILE,fresh);
    return fresh;
  });
}

// 建项、移入回收站与索引提交共用一把锁。旧进程遇到变化先退出，不能覆盖其他进程。
export function updateProjects(studio,apply) {
  return withFileLock(STUDIO_FILE,()=>{
    const current=readIndex(DATA_DIR);
    if (JSON.stringify(current.projects)!==JSON.stringify(studio.projects)) {
      throw Error('项目索引已变化，请重启当前实例后重试');
    }
    const undo=apply(current.projects);
    try { writeJson(STUDIO_FILE,current); }
    catch(error) { undo(); throw error; }
    studio.projects=current.projects;
  });
}
