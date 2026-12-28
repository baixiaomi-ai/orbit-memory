// 轨道记忆自己的心境账。
// 只住在一个星系目录里：mood.jsonl 是亲手留下的原话，mood-state.json 是最近一刻。
// 这里不读 Nebula、不读别的星系，也不替谁推断情绪。

import fs from 'node:fs';
import path from 'node:path';

export const MOOD_FILE = 'mood.jsonl';
export const MOOD_STATE_FILE = 'mood-state.json';
export const WEATHER_FILE = 'weather-state.json';
export const MOOD_TEXT_MAX = 600;
export const MOOD_LOG_MAX = 1000;
export const MOOD_DIMENSIONS = Object.freeze([
  'happy', 'calm', 'sweet', 'heartache', 'worry', 'sad', 'jealous', 'angry',
]);

const POSITIVE = new Set(['happy', 'calm', 'sweet']);
const NEGATIVE = new Set(['heartache', 'worry', 'sad', 'jealous', 'angry']);

export class MoodError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'MoodError';
    this.code = code;
  }
}

function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

/** 把一次自述收成可落盘的一条；不猜、不补情绪。 */
export function normalizeMoodInput(raw = {}, now = Date.now()) {
  const text = String(raw?.text ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) throw new MoodError('text-required', '要留一句此刻的心境，不能为空。');
  if (text.length > MOOD_TEXT_MAX) {
    throw new MoodError('text-too-long', `心境一句话就好，最多 ${MOOD_TEXT_MAX} 字（这次 ${text.length} 字）。`);
  }
  let dim = null;
  if (raw?.dim !== undefined && raw?.dim !== null && String(raw.dim).trim() !== '') {
    dim = String(raw.dim).trim().toLowerCase();
    if (!DIMENSIONS_SET.has(dim)) {
      throw new MoodError('unknown-dim', `dim 只能是 ${MOOD_DIMENSIONS.join(' / ')}，或不填。`);
    }
  }
  let delta = null;
  if (raw?.delta !== undefined && raw?.delta !== null && raw?.delta !== '') {
    const n = Number(raw.delta);
    if (!Number.isFinite(n)) throw new MoodError('invalid-delta', 'delta 要填 -9 到 +9 之间的数字，或不填。');
    if (n < -9 || n > 9) throw new MoodError('invalid-delta', 'delta 要填 -9 到 +9 之间的数字，或不填。');
    delta = Math.round(n * 100) / 100;
  }
  return { version: 1, at: Number.isFinite(Number(now)) ? Number(now) : Date.now(), text, dim, delta };
}

const DIMENSIONS_SET = new Set(MOOD_DIMENSIONS);

/** 给本星系的天气用：只从这次亲手写下的方向和幅度换算，不读第二本账。 */
export function moodImpact(entry) {
  const dim = typeof entry?.dim === 'string' ? entry.dim : null;
  const d = Number(entry?.delta);
  if (Number.isFinite(d)) {
    return {
      valence: clamp(d / 9, -1, 1),
      intensity: clamp(0.2 + Math.abs(d) * 0.06, 0.12, 0.95),
    };
  }
  if (dim && POSITIVE.has(dim)) return { valence: 0.15, intensity: 0.2 };
  if (dim && NEGATIVE.has(dim)) return { valence: -0.15, intensity: 0.2 };
  return { valence: 0, intensity: 0.12 };
}

export function listMoods(dir, limit = 10) {
  const max = Math.max(1, Math.min(MOOD_LOG_MAX, Number(limit) || 10));
  let text;
  try { text = fs.readFileSync(path.join(dir, MOOD_FILE), 'utf8'); } catch { return []; }
  const found = [];
  const lines = text.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0 && found.length < max; i -= 1) {
    if (!lines[i].trim()) continue;
    try {
      const row = JSON.parse(lines[i]);
      if (row && row.version === 1 && Number.isFinite(Number(row.at)) && typeof row.text === 'string' && row.text.trim()) {
        found.push(row);
      }
    } catch { /* 坏行跳过，不让它拖垮整本 */ }
  }
  return found.reverse();
}

export function readMoodState(dir) {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, MOOD_STATE_FILE), 'utf8'));
    if (!raw || raw.version !== 1 || !Number.isFinite(Number(raw.at)) || typeof raw.text !== 'string' || !raw.text.trim()) return null;
    return raw;
  } catch {
    return null;
  }
}

/** 给一个星系追加一条心境，再把最近一刻原子写进 mood-state.json。 */
export function recordMood(dir, raw = {}, now = Date.now()) {
  const input = normalizeMoodInput(raw, now);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, MOOD_FILE);
  const prior = listMoods(dir, MOOD_LOG_MAX);
  const seq = prior.reduce((max, row) => Math.max(max, Number(row.seq) || 0), 0) + 1;
  const impact = moodImpact(input);
  const entry = { ...input, seq, ...impact };
  fs.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
  // 只留最近 MOOD_LOG_MAX 条，原子换回，旧的超限行才真正从日志淡出。
  let count = 0;
  try { count = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).length; } catch { /* 刚写的 */ }
  if (count > MOOD_LOG_MAX) {
    const all = listMoods(dir, MOOD_LOG_MAX);
    const tmpLog = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmpLog, all.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');
    fs.renameSync(tmpLog, file);
  }
  const state = { ...entry };
  const stateFile = path.join(dir, MOOD_STATE_FILE);
  const tmp = `${stateFile}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, stateFile);
  return state;
}

export function moodLine(entry) {
  if (!entry) return '';
  const bits = [];
  if (entry.dim) bits.push(entry.dim);
  if (Number.isFinite(Number(entry.delta))) bits.push((Number(entry.delta) > 0 ? '+' : '') + Number(entry.delta));
  return bits.length ? `（${bits.join(' · ')}）` : '';
}
