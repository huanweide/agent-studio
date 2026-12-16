// agent工作室 · 存储层：目录约定 + 原子读写
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const DATA_DIR = process.env.STUDIO_DATA ? path.resolve(process.env.STUDIO_DATA) : path.join(ROOT, 'studio-data');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const TRASH_DIR = path.join(DATA_DIR, 'trash');
export const STUDIO_FILE = path.join(DATA_DIR, 'studio.json');

export function ensureDirs() {
  for (const d of [DATA_DIR, PROJECTS_DIR, TRASH_DIR]) fs.mkdirSync(d, { recursive: true });
}

export function nowIso() { return new Date().toISOString(); }

export function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

export function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 6)}`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 1), 'utf8');
  fs.renameSync(tmp, file);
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
  return { name: 'agent工作室', owner: '斯瑞', version: '1.0.0', createdAt: nowIso(), projects: [] };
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
