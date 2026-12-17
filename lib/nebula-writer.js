// 把轨道里落地/重组好的记忆写回 Nebula 主记忆（notes.jsonl）。
// 走 Nebula 自己的 xin.py add 入口，不直接改它的账本；写前先查有没有同句，避免重复。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { normalizeText, similarity } from './evidence.js';

const execFileP = promisify(execFile);

function candidateXinPaths() {
  const profile = process.env.DSH_PROFILE_DIR || path.join(os.homedir(), '.dsh', 'profiles', 'desktop');
  return [
    process.env.NEBULA_XIN,
    path.join(profile, 'node_modules', 'dsh-nebula-mind', 'python', 'xin.py'),
    path.join(os.homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', 'dsh-nebula-mind', 'python', 'xin.py'),
  ].filter(Boolean);
}

export function findXinScript() {
  for (const p of candidateXinPaths()) {
    try {
      if (fs.statSync(p).isFile()) return p;
    } catch { /* try next */ }
  }
  return null;
}

export function findNebulaPython() {
  const envPy = process.env.NEBULA_PYTHON;
  if (envPy && fs.existsSync(envPy)) return envPy;
  const runtimes = path.join(os.homedir(), '.dsh', 'dsh-runtimes');
  try {
    for (const name of fs.readdirSync(runtimes)) {
      const py = path.join(runtimes, name, 'dependencies', 'python', 'python.exe');
      if (fs.existsSync(py)) return py;
    }
  } catch { /* fall through */ }
  return 'python';
}

/** 主记忆 notes.jsonl 里是不是已有同一句；有就返回它，不重复写。 */
export function findExistingNote(nebulaDir, text) {
  const file = path.join(nebulaDir, 'notes.jsonl');
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  const wanted = normalizeText(text);
  let best = null;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const row = JSON.parse(trimmed);
      const t = String(row?.text ?? '').trim();
      if (!t) continue;
      const same = wanted && normalizeText(t) === wanted;
      const score = same ? 1 : similarity(t, text);
      if (score >= 0.999 || same || score >= 0.92) {
        if (!best || score > best.score) best = { id: row?.id ?? null, text: t, score };
      }
    } catch { /* 坏一行跳过 */ }
  }
  return best;
}

export async function writeToNebula(text, options = {}) {
  const clean = String(text ?? '').trim();
  if (!clean) return { ok: false, error: '空记忆不写回主记忆' };
  const nebulaDir = options.nebulaDir || path.join(os.homedir(), '.dsh', 'nebula-mind', 'memory');
  const via = options.via || '我自己想的';
  const imp = Number.isFinite(Number(options.imp)) ? Number(options.imp) : 0.7;

  const existing = findExistingNote(nebulaDir, clean);
  if (existing) {
    return {
      ok: true,
      existing: true,
      noteId: existing.id,
      message: `主记忆里已有同句 #${existing.id ?? '?'}，不重复写`,
    };
  }

  const xin = findXinScript();
  if (!xin) return { ok: false, error: '没找到 Nebula 的 xin.py' };
  const py = findNebulaPython();
  const env = { ...process.env, NEBULA_MIND: nebulaDir };
  const args = ['-X', 'utf8', xin, 'add', clean, '--imp', String(imp), '--via', via];
  try {
    const { stdout, stderr } = await execFileP(py, args, {
      cwd: path.dirname(nebulaDir),
      env,
      timeout: Math.max(3000, Number(options.timeoutMs) || 12000),
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    });
    const out = String(stdout ?? '').trim();
    const ids = [...out.matchAll(/记下 #(\d+)/g)];
    const noteId = ids.length ? Number(ids[ids.length - 1][1]) : null;
    if (!noteId) {
      const err = (String(stderr ?? '') || out || 'xin.py 没有返回编号').trim().slice(0, 240);
      return { ok: false, error: err };
    }
    return {
      ok: true,
      existing: false,
      noteId,
      message: (out.split(/\r?\n/).filter(Boolean).pop() || `已写进主记忆 #${noteId}`).slice(0, 200),
    };
  } catch (e) {
    const msg = String(e?.stderr || e?.message || e).trim().slice(0, 260);
    return { ok: false, error: msg };
  }
}

/**
 * orbit_remember 的双写：新轨道一出生就也在 Nebula 主记忆里落一条，
 * 并把 note id 绑回轨道。主记忆写失败不影响轨道本身。
 */
export async function mirrorOrbitMemory(store, orbitId, text, options = {}) {
  const wb = await writeToNebula(text, options);
  if (!wb.ok) return wb;
  if (wb.noteId === null || wb.noteId === undefined) {
    return { ...wb, ok: false, error: '写进主记忆但没有拿到编号，未绑定' };
  }
  const bind = await store.withWrite(() => store.bindNebulaRid(orbitId, wb.noteId, 'orbit_remember 自动镜像'));
  return { ...wb, bind };
}
