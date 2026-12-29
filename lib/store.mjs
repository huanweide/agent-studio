// agent工作室 · 存储层：目录约定 + 原子读写（含 Windows EPERM 退避重试与跨进程轻量文件锁）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const DATA_DIR = process.env.STUDIO_DATA ? path.resolve(process.env.STUDIO_DATA) : path.join(ROOT, 'studio-data');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const TRASH_DIR = path.join(DATA_DIR, 'trash');
export const STUDIO_FILE = path.join(DATA_DIR, 'studio.json');

const SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(ms) {
  try { Atomics.wait(SLEEP_BUF, 0, 0, Math.max(1, ms)); } catch {
    const end = Date.now() + Math.max(1, ms);
    while (Date.now() < end) { /* fallback */ }
  }
}

export function ensureDirs() {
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

/** 轻量跨进程独占文件锁（基于 openSync 'wx'，自动回收 >10s 僵尸锁） */
export function withFileLock(targetFile, fn, timeoutMs = 4000) {
  fs.mkdirSync(path.dirname(targetFile), { recursive: true });
  const lockFile = `${targetFile}.lock`;
  const deadline = Date.now() + timeoutMs;
  let fd = null;
  while (Date.now() < deadline) {
    try {
      fd = fs.openSync(lockFile, 'wx');
      fs.writeSync(fd, `${process.pid}:${Date.now()}`);
      break;
    } catch (err) {
      if (err?.code !== 'EEXIST') throw err;
      try {
        const st = fs.statSync(lockFile);
        if (Date.now() - st.mtimeMs > 10000) fs.rmSync(lockFile, { force: true });
      } catch { /* ignore */ }
      sleepSync(8 + Math.floor(Math.random() * 16));
    }
  }
  if (fd === null) throw new Error(`获取文件锁超时：${path.basename(targetFile)}`);
  try {
    return fn();
  } finally {
    try { fs.closeSync(fd); } catch { /* ignore */ }
    try { fs.rmSync(lockFile, { force: true }); } catch { /* ignore */ }
  }
}

export function shortId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function slugId(name) {
  const base = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 18);
  return `${base || 'prj'}-${Math.random().toString(36).slice(2, 6)}`;
}

export const PROJECT_ID_RE = /^[a-z0-9][a-z0-9-]{0,48}$/;

export function projectDir(pid) { return path.join(PROJECTS_DIR, pid); }

export function defaultStudio() {
  return { name: 'agent工作室', owner: '本人', version: '1.0.0', createdAt: nowIso(), projects: [] };
}

export function loadStudio() {
  ensureDirs();
  const s = readJson(STUDIO_FILE, null);
  if (s && Array.isArray(s.projects)) return { ...defaultStudio(), ...s };
  const fresh = defaultStudio();
  writeJson(STUDIO_FILE, fresh);
  return fresh;
}

export function saveStudio(studio) { writeJson(STUDIO_FILE, studio); }
