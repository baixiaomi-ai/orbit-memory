// 轨道数据的读写。一个 JSON 文件，进程内串行写。
// 惰性推进：每次读的时候按真实流逝的小时数把热度衰减算掉，不需要后台定时器。

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Q_C, LAMBDA, GAIN, SETTLE_AFTER, HOUR, decay, periodHours, eOf, BIRTH_Q, farness } from './orbit-core.js';
import { assessTrace, normalizeEvidence, evidenceKey, hasVerifiedEvidence, similarity, normalizeText, bigrams, findConflict, conflictScore } from './evidence.js';

// 借自 dsh-memory-huixiang 的「被想起就变重」：真被想起一次，热一点；
// 同一条 15 分钟内不重复加，避免同一轮反复调用把热度吹起来。
export const RECALL_GAIN = 0.12;
export const RECALL_COOLDOWN_MS = 15 * 60 * 1000;
export const MAX_HEAT = 4;

// Nebula（记忆星图）里被 mind_recall 想起的 notes 会写进 seen.jsonl。
// 轨道借这摞流水来 rehearse：同一意思的笔记被想起，对应的轨道也加一点热。
// 只读 Nebula 的文件，不改它；同一条的 15 分钟冷却和 orbit_recall 共用。
export const DEFAULT_NEBULA_DIR = path.join(
  os.homedir(), '.dsh', 'nebula-mind', 'memory'
);
export const BRIDGE_MATCH_MIN = 0.86;
export const BRIDGE_MIN_TEXT = 6;
export const BRIDGE_MAX_AGE_MS = 24 * 3600 * 1000;
export const BRIDGE_FUTURE_SKEW_MS = 5 * 60 * 1000;

// 主记忆（memory_find / memory_read）真的翻到轨道里的话时，反过来给轨道加温。
// 只加给还在轨道上的那一条，同样 15 分钟冷却、封顶 4；星云体/地形不靠想起加热。
export const MEMORY_MATCH_MIN = 0.72;
export const MEMORY_MIN_TEXT = 6;

export const DEFAULT_DATA_DIR = path.join(
  os.homedir(), '.dsh', 'worlds', 'default', 'room', 'orbit'
);

export function createStore(dataDir) {
  const dir = dataDir || DEFAULT_DATA_DIR;
  const file = path.join(dir, 'orbits.json');
  const auditFile = path.join(dir, 'events.jsonl');
  const bridgeFile = path.join(dir, 'nebula-bridge.json');
  const distillFile = path.join(dir, 'distill.jsonl');
  const sparkFile = path.join(dir, 'sparks.jsonl');
  let db = null;
  let lastMtime = 0;
  let chain = Promise.resolve();

  function blank() {
    return { seq: 0, orbits: [] };
  }

  function load() {
    try {
      const st = fs.statSync(file);
      // 文件被外面改过（或第一次读）才重载，进程内以内存为准
      if (!db || st.mtimeMs !== lastMtime) {
        const raw = fs.readFileSync(file, 'utf8');
        const parsed = JSON.parse(raw);
        db = parsed && Array.isArray(parsed.orbits) ? parsed : blank();
        lastMtime = st.mtimeMs;
      }
    } catch {
      if (!db) db = blank();
    }
    return db;
  }

  function save() {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(db, null, 2) + '\n', 'utf8');
    try { lastMtime = fs.statSync(file).mtimeMs; } catch { /* noop */ }
  }

  /** 留一条只增不改的流水，方便回看哪次合并/验证/落地是怎么发生的。 */
  function audit(type, payload = {}) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(auditFile, JSON.stringify({ at: new Date().toISOString(), type, ...payload }) + '\n', 'utf8');
    } catch { /* 流水写不进去不拖垮主流程 */ }
  }

  function parseRid(value) {
    if (typeof value === 'number') return Number.isInteger(value) && value >= 0 ? value : null;
    if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim());
    return null;
  }

  function readBridgeState() {
    let text;
    try {
      text = fs.readFileSync(bridgeFile, 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') return {};
      throw new Error(`读桥状态失败：${error instanceof Error ? error.message : String(error)}`);
    }
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('桥状态不是 JSON 对象');
    }
    return parsed;
  }

  function saveBridgeState(state) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${bridgeFile}.tmp-${process.pid}`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8');
      fs.renameSync(tmp, bridgeFile);
    } catch (error) {
      try { fs.unlinkSync(tmp); } catch { /* noop */ }
      throw new Error(`写桥状态失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function parseLocalStamp(at) {
    const text = String(at ?? '').trim();
    if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
      const parsed = Date.parse(text);
      if (Number.isFinite(parsed)) return parsed;
    }
    const match = text
      .match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!match) return NaN;
    return new Date(
      Number(match[1]), Number(match[2]) - 1, Number(match[3]),
      Number(match[4]), Number(match[5]), Number(match[6] ?? 0),
    ).getTime();
  }

  function readNebulaInput(nebulaDir) {
    const root = nebulaDir || DEFAULT_NEBULA_DIR;
    const seenPath = path.join(root, 'seen.jsonl');
    const notesPaths = [
      'notes.jsonl', 'thoughts.jsonl', 'promises.jsonl', 'tacts.jsonl', 'procedures.jsonl',
    ].map((name) => path.join(root, name));
    const conflictsPath = path.join(root, 'conflicts.jsonl');
    let seenText;
    try {
      seenText = fs.readFileSync(seenPath, 'utf8');
    } catch (error) {
      return {
        ok: false,
        missing: error?.code === 'ENOENT',
        error: error instanceof Error ? error.message : String(error),
        events: [],
        notes: new Map(),
      };
    }
    // seen.jsonl 只留 rid，不带文件标签；几本账里同号都收进来，任一文本对上即可。
    const notes = new Map();
    const readErrors = [];
    for (const notesPath of notesPaths) {
      let notesText;
      try {
        notesText = fs.readFileSync(notesPath, 'utf8');
      } catch (error) {
        if (error?.code === 'ENOENT') continue; /* 没这本账就跳过 */
        readErrors.push(`${path.basename(notesPath)}: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      for (const line of notesText.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const row = JSON.parse(trimmed);
          const rid = parseRid(row?.id);
          const text = String(row?.text ?? row?.content ?? row?.summary ?? '').trim();
          if (rid !== null && text) {
            if (!notes.has(rid)) notes.set(rid, []);
            notes.get(rid).push(text);
          }
        } catch { /* 坏一行只跳过这一行 */ }
      }
    }
    if (readErrors.length) {
      return {
        ok: false,
        missing: false,
        error: `读取 Nebula 账本失败（${readErrors.join('；')}）`,
        events: [],
        notes: new Map(),
        conflicts: [],
      };
    }
    const events = [];
    for (const line of seenText.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const row = JSON.parse(trimmed);
        const rid = parseRid(row?.rid);
        const at = String(row?.at ?? '').trim();
        if (rid === null || !at) continue;
        const ts = parseLocalStamp(at);
        if (!Number.isFinite(ts)) continue;
        events.push({ key: `${rid}|${at}`, rid, at, ts });
      } catch { /* 坏一行只跳过这一行 */ }
    }
    // Nebula 自己也会判「新笔记取代旧笔记」（它另有向量/余弦和改写词判断）。
    // 这是轨道的第二双眼睛：它判过的旧账，如果绑在某条轨道上，就把那条自动碎开。
    const conflicts = [];
    let conflictsText = '';
    try {
      conflictsText = fs.readFileSync(conflictsPath, 'utf8');
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        return {
          ok: false,
          missing: false,
          error: `读取 Nebula 冲突流水失败：${error instanceof Error ? error.message : String(error)}`,
          events: [],
          notes: new Map(),
          conflicts: [],
        };
      }
    }
    for (const line of conflictsText.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const row = JSON.parse(trimmed);
        const oldRid = parseRid(row?.old);
        const newRid = parseRid(row?.new);
        const at = String(row?.at ?? '').trim();
        if (oldRid === null || newRid === null || !at) continue;
        conflicts.push({
          key: `${oldRid}|${newRid}|${at}`,
          oldRid,
          newRid,
          at,
          ts: parseLocalStamp(at),
          cos: Number.isFinite(Number(row?.cos)) ? Number(row.cos) : null,
          why: String(row?.why ?? '').trim(),
        });
      } catch { /* 坏一行跳过 */ }
    }
    return { ok: true, events, notes, conflicts, seenPath, notesPaths, conflictsPath };
  }

  /**
   * 把 Nebula 的 notes.jsonl 收进轨道这本账：一本账里也要有主记忆。
   * 已经绑过 rid 或文本对得上的旧轨道不重复生星，只补上 rid；
   * 新收的 live 笔记算已落地地形，已被取代/失效的算飞走。只读 Nebula。
   */
  function adoptNebulaNotes(nebulaDir = DEFAULT_NEBULA_DIR, now = Date.now()) {
    const root = nebulaDir || DEFAULT_NEBULA_DIR;
    const file = path.join(root, 'notes.jsonl');
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') return Promise.resolve({ ok: true, adopted: 0, bound: 0, total: 0 });
      return Promise.resolve({
        ok: false, adopted: 0, bound: 0, total: 0,
        error: `读取 Nebula notes.jsonl 失败：${error instanceof Error ? error.message : String(error)}`,
      });
    }
    const notes = [];
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const row = JSON.parse(trimmed);
        const rid = parseRid(row?.id);
        const body = String(row?.text ?? row?.content ?? '').trim();
        if (rid === null || !body) continue;
        notes.push({
          rid,
          text: body,
          at: parseLocalStamp(row?.at),
          via: typeof row?.via === 'string' ? row.via.slice(0, 40) : '',
          imp: Number.isFinite(Number(row?.imp)) ? Number(row.imp) : null,
          emo: typeof row?.emo === 'string' ? row.emo.slice(0, 24) : '',
          supersededBy: Number.isInteger(row?.superseded_by) ? row.superseded_by : null,
          validTo: row?.valid_to ?? null,
          sunkenAt: row?.sunken_at ?? null,
        });
      } catch { /* 坏一行只跳过 */ }
    }
    return withWrite(() => {
      const data = load();
      let adopted = 0;
      let bound = 0;
      for (const note of notes) {
        const hasRid = (o) => Array.isArray(o?.nebulaRids) && o.nebulaRids.some((x) => parseRid(x) === note.rid);
        let existing = data.orbits.find(hasRid);
        if (!existing) {
          const norm = normalizeText(note.text);
          let best = null;
          let bestScore = 0;
          for (const o of data.orbits) {
            const score = similarity(note.text, o.text);
            if (score > bestScore) { best = o; bestScore = score; }
          }
          if (best && bestScore >= BRIDGE_MATCH_MIN &&
              (norm.length >= BRIDGE_MIN_TEXT || norm === normalizeText(best.text))) {
            existing = best;
          }
        }
        if (existing) {
          if (!Array.isArray(existing.nebulaRids)) existing.nebulaRids = [];
          if (!hasRid(existing)) {
            existing.nebulaRids.push(note.rid);
            bound += 1;
            audit('adopt-bind', { id: existing.id, rid: note.rid });
          }
          continue;
        }
        const invalid = note.supersededBy !== null || Boolean(note.validTo);
        const at = Number.isFinite(note.at) ? note.at : now;
        data.seq += 1;
        const record = {
          id: data.seq,
          text: note.text,
          q: 2,
          bornAt: at,
          tickedAt: now,
          baseAt: at,
          visits: 0,
          evidence: [],
          repeats: 0,
          status: invalid ? 'gone' : 'terrain',
          dueAt: null,
          nebulaRids: [note.rid],
          source: 'nebula',
          adoptedAt: now,
          ...(invalid ? { goneAt: now } : { settledAt: at }),
          ...(note.supersededBy !== null ? { nebulaSupersededBy: note.supersededBy } : {}),
          ...(note.via ? { nebulaVia: note.via } : {}),
          ...(note.emo ? { nebulaEmo: note.emo } : {}),
          ...(note.imp !== null ? { nebulaImp: note.imp } : {}),
        };
        data.orbits.push(record);
        adopted += 1;
        audit('adopt-nebula', { id: record.id, rid: note.rid, status: record.status });
      }
      if (adopted || bound) {
        data.nebulaAdopted = (data.nebulaAdopted ?? 0) + adopted;
        data.nebulaAdoptBound = (data.nebulaAdoptBound ?? 0) + bound;
        data.nebulaAdoptAt = now;
      }
      return { ok: true, adopted, bound, total: notes.length };
    });
  }

  /**
   * 把 Nebula 的 seen.jsonl 当外部「被想起」流水拉进来。
   * 只给 orbit 状态的条目 rehearse，不改星云体/地形；只读 Nebula 文件。
   * 返回 Promise（内部走串行写）；没有新流水时不写盘。
   */
  function syncNebulaEvents(nebulaDir = DEFAULT_NEBULA_DIR, now = Date.now()) {
    const input = readNebulaInput(nebulaDir);
    if (!input.ok) {
      let prev = {};
      try { prev = readBridgeState(); } catch { /* 读坏时也把错误报出去 */ }
      return Promise.resolve({
        ok: false,
        processed: 0,
        matched: 0,
        skipped: 0,
        unmatched: 0,
        shattered: 0,
        unmatchedConflicts: 0,
        error: input.missing ? 'Nebula 还没有 seen.jsonl' : input.error,
        state: prev,
      });
    }
    let before;
    try {
      before = readBridgeState();
    } catch (error) {
      return Promise.resolve({
        ok: false,
        processed: 0,
        matched: 0,
        skipped: 0,
        unmatched: 0,
        shattered: 0,
        unmatchedConflicts: 0,
        error: error instanceof Error ? error.message : String(error),
        state: {},
      });
    }
    const known = new Set(Array.isArray(before.seenKeys) ? before.seenKeys : []);
    const newEvents = input.events.filter((ev) => !known.has(ev.key));
    const knownConflicts = new Set(Array.isArray(before.conflictKeys) ? before.conflictKeys : []);
    const newConflicts = input.conflicts.filter((ev) => !knownConflicts.has(ev.key));
    if (!newEvents.length && !newConflicts.length) {
      return Promise.resolve({
        ok: true,
        processed: 0,
        matched: 0,
        skipped: 0,
        unmatched: 0,
        shattered: 0,
        unmatchedConflicts: 0,
        state: before,
      });
    }
    return withWrite(() => {
      const prev = readBridgeState();
      const seenKeys = new Set(Array.isArray(prev.seenKeys) ? prev.seenKeys : []);
      const conflictKeys = new Set(Array.isArray(prev.conflictKeys) ? prev.conflictKeys : []);
      const data = load();
      const snapshot = JSON.stringify(data);
      let matched = 0;
      let skipped = 0;
      let unmatched = 0;
      let processed = 0;
      let deferred = 0;
      let shattered = 0;
      let unmatchedConflicts = 0;
      const details = [];
      try {
        // 第二双眼睛：Nebula 判过的「新笔记取代旧笔记」。
        // 只在它自己的 conflicts.jsonl 出现新记录时处理一次；不按 KPI 定时制造冲突。
        for (const ev of newConflicts) {
          if (conflictKeys.has(ev.key)) continue;
          const age = now - ev.ts;
          conflictKeys.add(ev.key);
          if (!Number.isFinite(age) || age > BRIDGE_MAX_AGE_MS || age < -BRIDGE_FUTURE_SKEW_MS) {
            continue;
          }
          const oldTexts = input.notes.get(ev.oldRid);
          let best = null;
          for (const o of data.orbits) {
            if (!o || (o.status !== 'orbit' && o.status !== 'terrain')) continue;
            const explicit = Array.isArray(o.nebulaRids)
              && o.nebulaRids.some((value) => parseRid(value) === ev.oldRid);
            let score = explicit ? 1 : 0;
            if (!explicit && Array.isArray(oldTexts)) {
              for (const noteText of oldTexts) {
                const normalizedNote = normalizeText(noteText);
                const exact = normalizedNote.length > 0 && normalizeText(o.text) === normalizedNote;
                if (exact || normalizedNote.length >= BRIDGE_MIN_TEXT) {
                  score = Math.max(score, similarity(o.text, noteText));
                }
              }
            }
            if (score >= BRIDGE_MATCH_MIN && (!best || score > best.score)) {
              best = { o, score, explicit };
            }
          }
          if (!best) {
            unmatchedConflicts += 1;
            details.push({
              type: 'conflict',
              old: ev.oldRid,
              new: ev.newRid,
              at: ev.at,
              match: false,
            });
            continue;
          }
          const deg = ev.cos === null ? '' : `（余弦 ${ev.cos.toFixed(2)}）`;
          const why = `自动：Nebula 判 #${ev.newRid} 取代 #${ev.oldRid}${deg}`;
          const result = shatter(best.o.id, why, now);
          if (!result.ok) {
            skipped += 1;
            continue;
          }
          shattered += 1;
          const detail = {
            type: 'conflict',
            id: best.o.id,
            old: ev.oldRid,
            new: ev.newRid,
            at: ev.at,
            why,
            ...(best.explicit ? { explicit: true } : {}),
            ...(ev.cos === null ? {} : { cos: ev.cos }),
          };
          details.push(detail);
          audit('nebula-conflict', {
            id: best.o.id,
            oldRid: ev.oldRid,
            newRid: ev.newRid,
            cos: ev.cos,
            why,
            ...(best.explicit ? { explicit: true } : {}),
          });
        }
        for (const ev of newEvents) {
          if (seenKeys.has(ev.key)) continue;
          const age = now - ev.ts;
          if (!Number.isFinite(age)) {
            seenKeys.add(ev.key);
            processed += 1;
            skipped += 1;
            continue;
          }
          if (age < 0 && age >= -BRIDGE_FUTURE_SKEW_MS) {
            deferred += 1;
            continue;
          }
          if (age > BRIDGE_MAX_AGE_MS || age < -BRIDGE_FUTURE_SKEW_MS) {
            seenKeys.add(ev.key);
            processed += 1;
            skipped += 1;
            continue;
          }
          const noteTexts = input.notes.get(ev.rid);
          if (!Array.isArray(noteTexts) || noteTexts.length === 0) {
            seenKeys.add(ev.key);
            processed += 1;
            skipped += 1;
            continue;
          }
          let best = null;
          for (const o of data.orbits) {
            if (!o || o.status !== 'orbit') continue;
            const explicit = Array.isArray(o.nebulaRids)
              && o.nebulaRids.some((value) => parseRid(value) === ev.rid);
            let score = explicit ? 1 : 0;
            if (!explicit) {
              for (const noteText of noteTexts) {
                const normalizedNote = normalizeText(noteText);
                const exact = normalizedNote.length > 0 && normalizeText(o.text) === normalizedNote;
                if (exact || normalizedNote.length >= BRIDGE_MIN_TEXT) {
                  score = Math.max(score, similarity(o.text, noteText));
                }
              }
            }
            if (score >= BRIDGE_MATCH_MIN && (!best || score > best.score)) {
              best = { o, score, explicit };
            }
          }
          seenKeys.add(ev.key);
          processed += 1;
          if (!best) {
            unmatched += 1;
            details.push({ rid: ev.rid, at: ev.at, match: false });
            continue;
          }
          const o = best.o;
          const last = o.lastRecalledAt ?? 0;
          if (Number.isFinite(last) && now - last < RECALL_COOLDOWN_MS) {
            skipped += 1;
            details.push({ rid: ev.rid, at: ev.at, id: o.id, cooldown: true });
            continue;
          }
          o.q = Math.min(MAX_HEAT, o.q + RECALL_GAIN);
          o.lastRecalledAt = now;
          o.recallCount = (o.recallCount ?? 0) + 1;
          o.nebulaRecallCount = (o.nebulaRecallCount ?? 0) + 1;
          o.tickedAt = now;
          const base = o.baseAt ?? o.bornAt ?? now;
          o.dueAt = base + periodHours(o.q) * HOUR;
          matched += 1;
          const detail = {
            rid: ev.rid,
            at: ev.at,
            id: o.id,
            score: Number(best.score.toFixed(3)),
            q: Number(o.q.toFixed(3)),
            ...(best.explicit ? { explicit: true } : {}),
          };
          details.push(detail);
          audit('bridge-rehearse', {
            id: o.id,
            rid: ev.rid,
            at: ev.at,
            score: detail.score,
            gain: RECALL_GAIN,
            q: detail.q,
          });
        }
        const next = {
          version: 3,
          seenKeys: [...seenKeys],
          conflictKeys: [...conflictKeys],
          lastScanAt: now,
          lastEventAt: newEvents[newEvents.length - 1]?.at ?? prev.lastEventAt ?? null,
          processedTotal: (prev.processedTotal ?? 0) + processed,
          matchedTotal: (prev.matchedTotal ?? 0) + matched,
          shatteredTotal: (prev.shatteredTotal ?? 0) + shattered,
          lastMatchedAt: matched ? now : (prev.lastMatchedAt ?? null),
          lastRun: {
            processed,
            matched,
            skipped,
            unmatched,
            deferred,
            shattered,
            unmatchedConflicts,
            details: details.slice(-20),
          },
        };
        saveBridgeState(next);
        return {
          ok: true,
          processed,
          matched,
          skipped,
          unmatched,
          deferred,
          shattered,
          unmatchedConflicts,
          details: details.slice(-20),
          state: next,
        };
      } catch (error) {
        db = JSON.parse(snapshot);
        throw error;
      }
    }, now);
  }

  /**
   * 每次同步先把主记忆 notes 收进这本账（只增不删、重复不重生），
   * 再拉被想起流水和冲突。两条都走同一把写锁。
   */
  async function syncNebula(nebulaDir = DEFAULT_NEBULA_DIR, now = Date.now()) {
    const adopt = await adoptNebulaNotes(nebulaDir, now);
    const events = await syncNebulaEvents(nebulaDir, now);
    const adoptError = adopt && adopt.ok === false ? (adopt.error || adopt.message || '主记忆并入失败') : null;
    if (adoptError) {
      return { ...events, ok: false, adopted: 0, adoptedBound: 0, adoptError, error: events.error || adoptError };
    }
    return {
      ...events,
      adopted: Number(adopt?.adopted) || 0,
      adoptedBound: Number(adopt?.bound) || 0,
    };
  }

  function bridgeInfo() {
    try {
      const state = readBridgeState();
      return {
        file: bridgeFile,
        seenKeys: Array.isArray(state.seenKeys) ? state.seenKeys.length : 0,
        processedTotal: state.processedTotal ?? 0,
        matchedTotal: state.matchedTotal ?? 0,
        shatteredTotal: state.shatteredTotal ?? 0,
        lastScanAt: state.lastScanAt ?? null,
        lastMatchedAt: state.lastMatchedAt ?? null,
        lastRun: state.lastRun ?? null,
      };
    } catch (error) {
      return {
        file: bridgeFile,
        error: error instanceof Error ? error.message : String(error),
        seenKeys: 0,
        processedTotal: 0,
        matchedTotal: 0,
        shatteredTotal: 0,
        lastScanAt: null,
        lastMatchedAt: null,
        lastRun: null,
      };
    }
  }

  /** 只读推进：把每条的 q 按流逝时间衰减，算出 dueAt；不写盘。 */
  function advance(now = Date.now()) {
    const data = load();
    let changed = false;
    for (const o of data.orbits) {
      if (o.status !== 'orbit') continue;
      const from = o.tickedAt ?? o.bornAt ?? now;
      const hours = (now - from) / HOUR;
      if (hours > 0.0001) {
        o.q = decay(o.q, hours);
        o.tickedAt = now;
        changed = true;
      }
      if (o.q <= Q_C) {
        o.status = 'gone';
        o.goneAt = now;
        o.dueAt = null;
        changed = true;
        continue;
      }
      const base = o.baseAt ?? o.bornAt ?? now;
      o.dueAt = base + periodHours(o.q) * HOUR;
    }
    return { data, changed };
  }

  /** 到点该转回来的（status=orbit 且 dueAt<=now）。 */
  function due(now = Date.now()) {
    const { data } = advance(now);
    return data.orbits.filter(o => o.status === 'orbit' && o.dueAt && o.dueAt <= now);
  }

  /**
   * 取走到点的，并把它们的 dueAt 推到下一圈（同一条不会每分钟重复唤醒）。
   * 到期不等于回访：热度照常衰减，一直没人理就自己飞远。
   */
  function pullDue(now = Date.now()) {
    const { data } = advance(now);
    const batch = data.orbits.filter(o => o.status === 'orbit' && o.dueAt && o.dueAt <= now);
    for (const o of batch) {
      o.baseAt = now;
      o.dueAt = now + periodHours(o.q) * HOUR;
      o.lastDueAt = now;
      o.dueCount = (o.dueCount ?? 0) + 1;
    }
    if (batch.length) save();
    return batch;
  }

  /** 唤醒成功后调用：这一圈算走过了，把 dueAt 推到下一圈。 */
  function markWoken(ids, now = Date.now()) {
    const { data } = advance(now);
    const set = new Set((ids ?? []).map((x) => Number(String(x).replace(/^#/, ''))));
    let n = 0;
    for (const o of data.orbits) {
      if (o.status !== 'orbit' || !set.has(o.id)) continue;
      o.baseAt = now;
      o.dueAt = now + periodHours(o.q) * HOUR;
      o.lastDueAt = now;
      o.dueCount = (o.dueCount ?? 0) + 1;
      n += 1;
    }
    if (n) save();
    return n;
  }

  function view(o) {
    const ev = Array.isArray(o.evidence) ? o.evidence : [];
    return {
      id: `#${o.id}`,
      text: o.text,
      q: Number(o.q.toFixed(3)),
      e: Number(eOf(o.q).toFixed(3)),
      visits: o.visits ?? 0,
      proof: ev.filter((x) => x?.verified).length,
      unverified: ev.filter((x) => !x?.verified).length,
      status: o.status,
      farness: o.status === 'nebula'
        ? '碎了，成星云，等重组'
        : o.status === 'terrain'
          ? '已经落地成地形'
          : o.status === 'gone'
            ? '已经飞走'
            : farness(o.q),
      links: Array.isArray(o.links) ? o.links.map((x) => x?.id ?? x).filter((x) => x != null) : [],
      linkDetails: Array.isArray(o.links)
        ? o.links.filter((x) => x && typeof x === 'object' && x.id != null).map((x) => ({
            id: x.id,
            ...(x.relation ? { relation: x.relation } : {}),
            ...(x.role === 'from' || x.role === 'to' ? { role: x.role } : {}),
            ...(x.why ? { why: x.why } : {}),
            ...(Number.isFinite(x.at) ? { at: x.at } : {}),
          }))
        : [],
      ...(o.status === 'nebula'
        ? {
            nebula: {
              at: o.nebulaAt ?? null,
              why: o.nebulaWhy ?? '',
              fragments: Array.isArray(o.nebulaFragments) ? o.nebulaFragments : [],
            },
          }
        : {}),
    };
  }

  function add(text, q, now = Date.now()) {
    const data = load();
    data.seq += 1;
    const o = {
      id: data.seq,
      text,
      q: typeof q === 'number' && q > 0 ? q : BIRTH_Q,
      bornAt: now,
      tickedAt: now,
      baseAt: now,
      visits: 0,
      evidence: [],
      repeats: 0,
      status: 'orbit',
      dueAt: now + periodHours(q ?? BIRTH_Q) * HOUR
    };
    data.orbits.push(o);
    return o;
  }

  /** 往一条记忆上补证据；自述不算正证据，补齐正证据才加一点热。 */
  function appendEvidence(o, raw, now = Date.now()) {
    const incoming = normalizeEvidence(raw, now);
    if (!incoming.length) return { added: 0, verifiedAdded: 0 };
    if (!Array.isArray(o.evidence)) o.evidence = [];
    const seen = new Set(o.evidence.map(evidenceKey));
    let added = 0;
    let verifiedAdded = 0;
    for (const e of incoming) {
      const key = evidenceKey(e);
      if (seen.has(key)) continue;
      seen.add(key);
      o.evidence.push(e);
      added += 1;
      if (e.verified) verifiedAdded += 1;
    }
    if (added) o.lastEvidenceAt = now;
    if (verifiedAdded) {
      o.q = Math.min(MAX_HEAT, o.q + 0.1);
      o.tickedAt = now;
      o.baseAt = now;
      if (o.status === 'orbit') o.dueAt = now + periodHours(o.q) * HOUR;
    }
    return { added, verifiedAdded };
  }

  /**
   * 记一条新轨道记忆：先查重。换皮旧话并入旧条，相关的话记一条线，不重复生星。
   * 返回 { action: 'new'|'merge'|'link', o, matchId?, score? }。
   */
  function remember(text, opts = {}, now = Date.now()) {
    const data = load();
    const verdict = assessTrace(text, data.orbits);
    const conflict = verdict.action === 'merge' ? null : findConflict(text, data.orbits);
    if (conflict) {
      const o = add(text, opts.q, now);
      appendEvidence(o, opts.evidence, now);
      o.relatedTo = conflict.id;
      o.relatedScore = Number(conflict.score.toFixed(3));
      const reason = `自动：新话顶上来（#${o.id}）`;
      link(o.id, conflict.id, reason, now);
      shatter(conflict.id, reason, now);
      audit('auto-shatter', {
        id: conflict.id,
        newId: o.id,
        score: Number(conflict.score.toFixed(3)),
      });
      return { action: 'shatter', o, matchId: conflict.id, score: conflict.score, shattered: conflict.id };
    }
    if (verdict.action === 'merge') {
      const old = find(verdict.id);
      if (old) {
        old.repeats = (old.repeats ?? 0) + 1;
        old.lastRepeatedAt = now;
        appendEvidence(old, opts.evidence, now);
        audit('merge', { id: old.id, score: Number(verdict.score.toFixed(3)) });
        return { action: 'merge', o: old, matchId: old.id, score: verdict.score };
      }
    }
    const o = add(text, opts.q, now);
    appendEvidence(o, opts.evidence, now);
    if (verdict.action === 'link' && verdict.id != null) {
      o.relatedTo = verdict.id;
      o.relatedScore = Number(verdict.score.toFixed(3));
    }
    audit('new', { id: o.id, linkedTo: o.relatedTo ?? null });
    return { action: verdict.action, o, matchId: verdict.id ?? null, score: verdict.score };
  }

  function attachEvidence(id, raw, now = Date.now()) {
    advance(now);
    const o = find(id);
    const labelText = label(id);
    if (!o) return { ok: false, message: `没有 ${labelText} 这条记忆` };
    if (o.status === 'gone') return { ok: false, message: `${labelText} 已经飞走了，不再补证` };
    const r = appendEvidence(o, raw, now);
    if (!r.added) return { ok: true, message: `${labelText} 没有新增证据（重复的不再记）` };
    audit('evidence', { id: o.id, added: r.added, verifiedAdded: r.verifiedAdded });
    return {
      ok: true,
      message: `${labelText} 补了 ${r.added} 条证据（其中正证据 ${r.verifiedAdded} 条），现在正证据 ${(o.evidence ?? []).filter((e) => e.verified).length} 条：${o.text}`
    };
  }

  /** 把一句话碎成几片（只作星云体的碎片记录，原文仍完整保留在 text 里）。 */
  function splitFragments(text) {
    const raw = String(text ?? '').trim();
    if (!raw) return [];
    let parts = raw.split(/[。！？!?；;\n]+/u).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) {
      parts = raw.split(/[，,、]+/u).map((s) => s.trim()).filter(Boolean);
    }
    if (parts.length < 2) return [raw];
    if (parts.length > 6) {
      parts = [...parts.slice(0, 5), parts.slice(5).join('、')];
    }
    return parts;
  }

  /**
   * 星云体：认知被否定后碎开，不删也不马上定，先悬着。
   * 只在有人给出「为什么碎了」时发生，不按定时器或 KPI 自己出现。
   */
  function shatter(id, why, now = Date.now()) {
    advance(now);
    const o = find(id);
    if (!o) return { ok: false, message: `没有 ${label(id)} 这条记忆` };
    if (o.status === 'gone') return { ok: false, message: `${label(id)} 已经飞走了，不能再碎` };
    if (o.status === 'nebula') {
      return { ok: true, message: `${label(id)} 已经是星云体了：${o.nebulaWhy ?? '（无原因）'}` };
    }
    if (o.status !== 'orbit' && o.status !== 'terrain') {
      return { ok: false, message: `${label(id)} 现在不是能碎的轨道或地形（${o.status}）` };
    }
    const reason = String(why ?? '').trim().slice(0, 500);
    if (!reason) {
      return { ok: false, message: `#${o.id} 要碎成星云体，得写一句 why：被什么否定了、为什么碎` };
    }
    o.beforeNebula = o.status;
    o.status = 'nebula';
    o.nebulaAt = now;
    o.nebulaWhy = reason;
    o.nebulaFragments = splitFragments(o.text);
    o.tickedAt = now;
    o.dueAt = null;
    audit('shatter', { id: o.id, from: o.beforeNebula, why: reason, fragments: o.nebulaFragments.length });
    return {
      ok: true,
      message: `${label(id)} 碎成星云体了（${o.nebulaFragments.length} 片），不删也不定，先悬着：${o.text}`
    };
  }

  const LINK_RELATIONS = new Set(['related', 'cause', 'corrects']);

  /**
   * 记忆之间的线，两边各记一条，why 是当时认下的理由，不是正证据。
   * related（默认）是双向牵连；cause 的第一个 id 是因、otherId 是果；
   * corrects 的第一个 id 是后来的纠正、otherId 是被纠正的旧话。
   * 方向只写在各自这一侧的 role（from / to）上，两边仍是一对。
   */
  function link(id, otherId, why = '', now = Date.now(), relation = 'related') {
    advance(now);
    const a = find(id);
    const b = find(otherId);
    if (!a) return { ok: false, message: `没有 ${label(id)} 这条记忆` };
    if (!b) return { ok: false, message: `没有 ${label(otherId)} 这条记忆` };
    if (a.id === b.id) return { ok: false, message: '一条记忆不用牵自己' };
    if (a.status === 'gone' || b.status === 'gone') {
      return { ok: false, message: '已经飞走的记忆不再牵线' };
    }
    const rel = String(relation ?? 'related').trim() || 'related';
    if (!LINK_RELATIONS.has(rel)) {
      return { ok: false, message: `不认识的线类型：${rel}（可用 related / cause / corrects）` };
    }
    const reason = String(why ?? '').trim().slice(0, 500);
    if (rel !== 'related' && !reason) {
      return {
        ok: false,
        message: rel === 'cause'
          ? '因果线要写 why：哪件事把哪件事往前推了。空着就不算因果'
          : '纠正线要写 why：后来的话改掉了旧话的哪一点'
      };
    }
    const labelText = rel === 'cause' ? '因果线' : rel === 'corrects' ? '纠正线' : '牵连';
    const addSide = (from, to, role) => {
      if (!Array.isArray(from.links)) from.links = [];
      const had = from.links.find((x) => x && x.id === to.id);
      if (had) {
        // 老的无类型牵连可以被认成因果/纠正；已经认下的方向不悄悄改写。
        if (rel !== 'related' && (!had.relation || had.relation === 'related')) {
          had.relation = rel;
          if (role) had.role = role;
          if (reason) had.why = reason;
          return true;
        }
        if (reason && !had.why) had.why = reason;
        return false;
      }
      from.links.push({
        id: to.id,
        ...(rel === 'related' ? {} : { relation: rel, ...(role ? { role } : {}) }),
        ...(reason ? { why: reason } : {}),
        at: now,
      });
      return true;
    };
    const added = [
      addSide(a, b, rel === 'related' ? undefined : 'from'),
      addSide(b, a, rel === 'related' ? undefined : 'to'),
    ].filter(Boolean).length;
    if (!added) return { ok: true, message: `#${a.id} 和 #${b.id} 已经牵着${rel === 'related' ? '' : '一条' + labelText}了` };
    audit('link', {
      id: a.id, otherId: b.id,
      ...(rel === 'related' ? {} : { relation: rel }),
      ...(reason ? { why: reason } : {}),
    });
    const head = rel === 'corrects'
      ? `#${a.id} 纠正 → #${b.id}`
      : rel === 'cause' ? `#${a.id} → #${b.id}` : `#${a.id} ↔ #${b.id}`;
    const join = rel === 'related' ? ' ↔ ' : rel === 'cause' ? ' → ' : ' 纠正了 ';
    return {
      ok: true,
      message: `${head} 牵上${labelText}${reason ? '（' + reason + '）' : ''}：${a.text}${join}${b.text}`
    };
  }

  /**
   * 重新凝成地形：必须有一条碎后新出现的正证据（user/artifact），
   * 不能拿旧证据或自述叫醒自己；碎之前的原文和原因留在 nebulaHistory。
   */
  function reform(id, opts = {}, now = Date.now()) {
    advance(now);
    const o = find(id);
    if (!o) return { ok: false, message: `没有 ${label(id)} 这条记忆` };
    if (o.status !== 'nebula') {
      return { ok: false, message: `${label(id)} 现在不是星云体（${o.status}），不用重组` };
    }
    if (opts?.evidence) appendEvidence(o, opts.evidence, now);
    const since = Number.isFinite(o.nebulaAt) ? o.nebulaAt : 0;
    const proof = Array.isArray(o.evidence) ? o.evidence.filter((e) => e?.verified) : [];
    const freshProof = proof.filter((e) => typeof e.at === 'number' && e.at >= since);
    if (!hasVerifiedEvidence(o) || freshProof.length === 0) {
      audit('reform-blocked', { id: o.id, reason: 'no-new-proof' });
      return {
        ok: false,
        message: `${label(id)} 还是星云体：要重新凝成地形，得有一条碎后新长出来的正证据（user 原话或 artifact 实跑/文件），旧的还不够。可以用 orbit_evidence 补一条再来：${o.text}`
      };
    }
    const nextText = String(opts?.text ?? '').trim().slice(0, 4000) || o.text;
    const before = {
      text: o.text,
      why: o.nebulaWhy ?? '',
      at: o.nebulaAt ?? null,
      fragments: Array.isArray(o.nebulaFragments) ? o.nebulaFragments : [],
    };
    if (!Array.isArray(o.nebulaHistory)) o.nebulaHistory = [];
    o.nebulaHistory.push(before);
    o.text = nextText;
    o.status = 'terrain';
    o.settledAt = now;
    o.lastReformAt = now;
    o.reformCount = (o.reformCount ?? 0) + 1;
    o.dueAt = null;
    delete o.nebulaAt;
    delete o.nebulaWhy;
    delete o.nebulaFragments;
    audit('reform', { id: o.id, proof: freshProof.length, changed: nextText !== before.text });
    return {
      ok: true,
      message: `${label(id)} 重组好了，重新落地成地形：${o.text}（用 ${freshProof.length} 条新正证据撑住）`
    };
  }

  /** 五线里的“提问/批评”只问一条：挑最热但还没正证据的那条。 */
  function mirror(now = Date.now()) {
    const { data } = advance(now);
    const live = data.orbits.filter((o) => o.status !== 'gone');
    const unproved = live.filter((o) => !hasVerifiedEvidence(o));
    unproved.sort((a, b) => ((b.visits ?? 0) >= SETTLE_AFTER ? 1 : 0) - ((a.visits ?? 0) >= SETTLE_AFTER ? 1 : 0) || (b.q - a.q));
    const pick = unproved[0] ?? null;
    return {
      candidate: pick ? { id: pick.id, text: pick.text, q: pick.q, visits: pick.visits ?? 0, status: pick.status, evidence: pick.evidence ?? [] } : null,
      unproved: unproved.length,
      live: live.length
    };
  }

  function find(id) {
    const n = Number(String(id).replace(/^#/, ''));
    return load().orbits.find(o => o.id === n) ?? null;
  }

  const label = (id) => `#${String(id).replace(/^#/, '')}`;

  /** 主动回访：加热、visits+1、够次数就落地。 */
  function revisit(id, now = Date.now()) {
    advance(now);
    const o = find(id);
    if (!o) return { ok: false, message: `没有 ${label(id)} 这条记忆` };
    if (o.status !== 'orbit') return { ok: false, message: `${label(id)} 现在不是挂着的状态（${o.status}）` };
    o.visits = (o.visits ?? 0) + 1;
    o.q = o.q + GAIN;
    o.tickedAt = now;
    o.baseAt = now;
    if (o.visits >= SETTLE_AFTER && !hasVerifiedEvidence(o)) {
      o.dueAt = now + periodHours(o.q) * HOUR;
      audit('revisit-unproved', { id: o.id, visits: o.visits });
      return { ok: true, message: `${label(id)} 回访第 ${o.visits} 次，热度上来了，但还缺一条可核对的正证据，先不落地。可用 orbit_evidence 补一条（自述不算证）：${o.text}` };
    }
    if (o.visits >= SETTLE_AFTER) {
      o.status = 'terrain';
      o.settledAt = now;
      o.dueAt = null;
      audit('settle', { id: o.id, visits: o.visits });
      return { ok: true, message: `${label(id)} 回访第 ${o.visits} 次，落地成地形了：${o.text}` };
    }
    o.dueAt = now + periodHours(o.q) * HOUR;
    audit('revisit', { id: o.id, visits: o.visits });
    return { ok: true, message: `${label(id)} 回访第 ${o.visits} 次，热了一点：${o.text}` };
  }

  /** 让它飞走（不删数据，只是不回来了）。 */
  function forget(id, now = Date.now()) {
    advance(now);
    const o = find(id);
    if (!o) return { ok: false, message: `没有 ${label(id)} 这条记忆` };
    o.status = 'gone';
    o.goneAt = now;
    o.dueAt = null;
    return { ok: true, message: `${label(id)} 放手了，飞远：${o.text}` };
  }

  // 天气只轻推「相关」与「热度」之间的重心，不改命中条件、不改内容、不凭空加温。
  // 没有天气或数值无效时，仍是原来的 0.65 / 0.35；默认注意力 0.65、兴趣 0.5 也不偏移。
  function recallScore(o, query, hasWords, climate = null) {
    const heatPart = Math.max(0, Math.min(1, (Number(o.q) - 1) / 3));
    if (!hasWords) return heatPart + Math.max(0, o.visits ?? 0) * 0.001;
    const relevance = similarity(query, o.text);
    const clamp = (value, fallback) => {
      const n = Number(value);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
    };
    const attention = clamp(climate?.attention, 0.65);
    const interest = clamp(climate?.interest, 0.5);
    // 越专注、好奇，越靠「这词像不像」；越困散、提不起劲，越靠熟悉的热度。
    const shift = (attention - 0.65) * 0.10 + (interest - 0.5) * 0.04;
    const relevanceWeight = 0.65 + shift;
    const heatWeight = 0.35 - shift;
    return relevance * relevanceWeight + heatPart * heatWeight + ((o.visits ?? 0) >= 1 ? 0.002 : 0);
  }

  // 宽松找回：严格按词没找到时，给「换了说法」一次机会。
  // 每个查询词都要和记忆有实打实的字块相交，整句相似度也得过门槛；
  // 免得把「完全不存在的词」也硬凑上来。只在 options.loose 为真时启用。
  const LOOSE_RECALL_MIN = 0.10;
  // 放手也留一点回望的时间：gone 之后这段时间里不再自己转回来、不加温、不进热榜，
  // 但主动按词找还找得到；过了这阵才真正沉底。给每个刚说再见的人一点缓。
  const FORGET_GRACE_MS = 7 * 24 * HOUR;
  function wordTouchesText(word, text) {
    const nw = normalizeText(word);
    const nt = normalizeText(text);
    if (!nw) return true;
    if (nw.length < 2) return nt.includes(nw);
    if (nt.includes(nw)) return true;
    const wt = bigrams(nw);
    const tt = bigrams(nt);
    for (const g of wt) if (tt.has(g)) return true;
    return false;
  }
  function looseRecallHits(all, query, words) {
    return all.filter((o) => {
      const text = String(o.text ?? '');
      if (!words.every((w) => wordTouchesText(w, text))) return false;
      return similarity(query, text) >= LOOSE_RECALL_MIN;
    });
  }

  /** 想起：按词找；命中的看相关度和热一起排，越热越靠前。 */
  function recall(query, k = 5, now = Date.now(), options = {}) {
    const { data } = advance(now);
    const q = String(query ?? '').trim();
    const words = q ? q.split(/\s+/).filter(Boolean) : [];
    const active = data.orbits.filter(o => o.status !== 'gone');
    // 空查询是在列「此刻想起什么」，不把放手的拉进热榜；
    // 有词主动去找时，才让回望期里的旧话被看见。
    const resting = words.length
      ? data.orbits.filter(o => o.status === 'gone' && Number.isFinite(o.goneAt) && now >= o.goneAt && now - o.goneAt < FORGET_GRACE_MS)
      : [];
    const all = active.concat(resting);
    let hits = words.length
      ? all.filter(o => words.every(w => o.text.includes(w)))
      : all;
    let loose = false;
    if (options.loose && words.length && !hits.length) {
      hits = looseRecallHits(all, q, words);
      loose = hits.length > 0;
    }
    for (const o of hits) {
      o._recallScore = recallScore(o, q, words.length > 0, options.climate ?? null);
    }
    hits.sort((a, b) => (b._recallScore - a._recallScore) || (b.q - a.q) || ((b.visits ?? 0) - (a.visits ?? 0)));
    for (const o of hits) delete o._recallScore;
    const rows = hits.slice(0, Math.max(1, Math.min(50, k)));
    // 只在数组上挂一个不可枚举的小标记，告诉调用方「这批是宽松找回的」；不改条目本身。
    if (loose) Object.defineProperty(rows, 'loose', { value: true });
    if (options.rehearse) {
      for (const o of rows) {
        if (o.status !== 'orbit') continue;
        const last = o.lastRecalledAt ?? 0;
        if (Number.isFinite(last) && now - last < RECALL_COOLDOWN_MS) continue;
        o.q = Math.min(MAX_HEAT, o.q + RECALL_GAIN);
        o.lastRecalledAt = now;
        o.recallCount = (o.recallCount ?? 0) + 1;
        o.tickedAt = now;
        const base = o.baseAt ?? o.bornAt ?? now;
        o.dueAt = base + periodHours(o.q) * HOUR;
        audit('rehearse', { id: o.id, gain: RECALL_GAIN, q: Number(o.q.toFixed(3)) });
      }
    }
    // 顺着牵连线走几跳：只从已经直接想起的条目出发，牵来没被字面命中的老邻居。
    // 它们只是被线带来看一眼，不算直接命中、不加温；也绝不越过 k 去替换原命中。
    const walk = Math.max(0, Math.min(2, Math.trunc(Number(options.walk) || 0)));
    if (walk > 0 && words.length && rows.length) {
      const seen = new Set(rows.map((o) => o.id));
      const walked = [];
      const walkCap = Math.max(1, Math.min(3, Math.max(1, Number(k) || 5)));
      let frontier = rows.map((o) => ({ o, depth: 0 }));
      for (let depth = 1; depth <= walk && walked.length < walkCap; depth += 1) {
        const next = [];
        for (const step of frontier) {
          const links = Array.isArray(step.o.links) ? step.o.links : [];
          for (const l of links) {
            const nid = l && typeof l === 'object' ? l.id : l;
            if (nid == null || seen.has(nid)) continue;
            const nb = find(nid);
            if (!nb || nb.status === 'gone') continue;
            seen.add(nid);
            const copy = { ...nb };
            Object.defineProperty(copy, 'walkFrom', { value: step.o.id, enumerable: false });
            Object.defineProperty(copy, 'walkDepth', { value: depth, enumerable: false });
            if (l && typeof l === 'object' && l.why) {
              Object.defineProperty(copy, 'walkWhy', { value: String(l.why).slice(0, 60), enumerable: false });
            }
            walked.push(copy);
            next.push({ o: nb, depth });
            if (walked.length >= walkCap) break;
          }
          if (walked.length >= walkCap) break;
        }
        frontier = next;
      }
      if (walked.length) {
        rows.push(...walked);
        Object.defineProperty(rows, 'walked', { value: walked.length, enumerable: false });
      }
    }
    return rows;
  }

  /**
   * 每轮自动想起用的轻量相关度：不要求整句话包含，只看内容字块碰上了多少。
   * 只读，不加温——自己浮上来不算「真的被用上」，免得召回自加热。
   * 过了相关门槛以后，热度 q 也参与排序：越热越往前靠，但热不能把
   * 完全不相关的话硬推上来。
   */
  const AUTO_HEAT_WEIGHT = 0.35;
  const AUTO_STOP_CHARS = new Set([...'的了吗呢吧啊呀嘛哦嗯我你他她它这那是 在不也就都很还又和与或及把被给让对向从到为以于之其而但所如若会能要可没个一上下里中时来去说想问看记着过怎么什哪些有无咱们']);
  function relevant(query, limit = 2, now = Date.now()) {
    const { data } = advance(now);
    const q = String(query ?? '').trim();
    const nq = normalizeText(q);
    if (nq.length < 2) return [];
    const A = bigrams(nq);
    const cq = new Set([...nq].filter((c) => !AUTO_STOP_CHARS.has(c)));
    const scored = [];
    for (const o of data.orbits) {
      if (!o || !['orbit', 'nebula', 'terrain'].includes(o.status)) continue;
      const nt = normalizeText(o.text);
      if (nt.length < 2) continue;
      let score = 0;
      if (nq.includes(nt) || nt.includes(nq)) {
        score = 1;
      } else {
        const B = bigrams(nt);
        let hit = 0;
        for (const g of A) if (B.has(g)) hit += 1;
        const ct = new Set([...nt].filter((c) => !AUTO_STOP_CHARS.has(c)));
        let hitChars = 0;
        for (const c of cq) if (ct.has(c)) hitChars += 1;
        if (hit >= 1 || hitChars >= 2) {
          score = (hit + hitChars * 0.35) / Math.max(1, Math.min(A.size, B.size));
        }
      }
      if (score >= 0.08) {
        const heat = Math.max(0, Math.min(1, (Number(o.q) - 1) / (MAX_HEAT - 1)));
        const rankScore = score * (1 - AUTO_HEAT_WEIGHT + AUTO_HEAT_WEIGHT * heat);
        scored.push({ o, score, heat, rankScore });
      }
    }
    scored.sort((a, b) => (b.rankScore - a.rankScore) || (b.score - a.score) || (b.o.q - a.o.q));
    return scored.slice(0, Math.max(1, Math.min(5, Number(limit) || 2))).map((x) => x.o);
  }

  function collectMemoryTexts(input, out, depth = 0) {
    if (input == null || depth > 3) return out;
    if (typeof input === 'string') {
      const s = input.trim();
      if (s) out.push(s);
      return out;
    }
    if (Array.isArray(input)) {
      for (const x of input) collectMemoryTexts(x, out, depth + 1);
      return out;
    }
    if (typeof input !== 'object') return out;
    if (Array.isArray(input.items)) collectMemoryTexts(input.items, out, depth + 1);
    for (const key of ['text', 'content', 'quote']) {
      if (typeof input[key] === 'string') collectMemoryTexts(input[key], out, depth + 1);
    }
    if (input.value && input.value !== input) collectMemoryTexts(input.value, out, depth + 1);
    return out;
  }

  /**
   * 主记忆工具（memory_find / memory_read）真的翻出来的文字 → 给对得上的轨道加温。
   * input 可以是工具 result.value 对象，也可以是字符串/数组；返回处理摘要。
   */
  function rehearseMemoryHit(input, now = Date.now(), options = {}) {
    const rawTexts = collectMemoryTexts(input, []);
    const texts = [];
    const seenTexts = new Set();
    for (const text of rawTexts) {
      const norm = normalizeText(text);
      if (norm.length < MEMORY_MIN_TEXT) continue;
      if (seenTexts.has(norm)) continue;
      seenTexts.add(norm);
      texts.push(text);
    }
    if (!texts.length) return { ok: true, texts: 0, matched: 0, skipped: 0, details: [] };
    const { data } = advance(now);
    const minScore = Number.isFinite(Number(options?.minScore)) ? Number(options.minScore) : MEMORY_MATCH_MIN;
    const matchedDetails = [];
    let matched = 0;
    let skipped = 0;
    for (const text of texts) {
      let best = null;
      for (const o of data.orbits) {
        if (!o || o.status !== 'orbit') continue;
        const score = similarity(o.text, text);
        if (score >= minScore && (!best || score > best.score)) best = { o, score };
      }
      if (!best) {
        skipped += 1;
        continue;
      }
      const o = best.o;
      const last = o.lastRecalledAt ?? 0;
      if (Number.isFinite(last) && now - last < RECALL_COOLDOWN_MS) {
        skipped += 1;
        continue;
      }
      o.q = Math.min(MAX_HEAT, o.q + RECALL_GAIN);
      o.tickedAt = now;
      o.lastRecalledAt = now;
      o.recallCount = (o.recallCount ?? 0) + 1;
      o.lastMemoryRecallAt = now;
      o.memoryRecallCount = (o.memoryRecallCount ?? 0) + 1;
      const base = o.baseAt ?? o.bornAt ?? now;
      if (o.status === 'orbit') o.dueAt = base + periodHours(o.q) * HOUR;
      audit('memory-rehearse', {
        id: o.id,
        gain: RECALL_GAIN,
        q: Number(o.q.toFixed(3)),
        score: Number(best.score.toFixed(3)),
      });
      matched += 1;
      matchedDetails.push({ id: o.id, q: Number(o.q.toFixed(3)), score: Number(best.score.toFixed(3)) });
    }
    return { ok: true, texts: texts.length, matched, skipped, details: matchedDetails };
  }

  /** 写回主记忆成功后，在轨道记录上留个印，避免同一条反复写。 */
  function markMemoryWritten(id, info = {}, now = Date.now()) {
    const o = find(id);
    if (!o) return { ok: false, message: `没有 ${label(id)} 这条记忆` };
    const noteId = parseRid(info.noteId ?? info.memoryId);
    o.memoryWrittenAt = now;
    o.memoryWriteId = noteId;
    o.memoryWriteReason = String(info.reason ?? '');
    o.memoryWriteExisting = Boolean(info.existing);
    // 写回用的是同一句：把 Nebula 的 note id 记在这条轨道的名下，
    // 以后主记忆想起它时，桥可以直接按编号认出来，不再只靠字面像不像。
    if (noteId !== null) {
      if (!Array.isArray(o.nebulaRids)) o.nebulaRids = [];
      if (!o.nebulaRids.some((value) => parseRid(value) === noteId)) o.nebulaRids.push(noteId);
    }
    audit('memory-writeback', {
      id: o.id,
      noteId: o.memoryWriteId,
      existing: o.memoryWriteExisting,
      reason: o.memoryWriteReason,
    });
    return { ok: true, id: o.id, noteId: o.memoryWriteId };
  }

  /** 手动把一条还在轨道上的记忆绑到某个 Nebula 笔记编号上（以后被想起就加温）。 */
  function bindNebulaRid(id, rid, why = '', now = Date.now()) {
    advance(now);
    const o = find(id);
    if (!o) return { ok: false, message: `没有 ${label(id)} 这条记忆` };
    if (o.status !== 'orbit') {
      return { ok: false, message: `${label(id)} 现在不是轨道状态（${o.status}），只有还在轨道上的才吃 Nebula 的想起加热` };
    }
    const noteId = parseRid(rid);
    if (noteId === null) return { ok: false, message: 'bind 需要一个数字的 Nebula 笔记编号 rid（比如 6）' };
    if (!Array.isArray(o.nebulaRids)) o.nebulaRids = [];
    if (o.nebulaRids.some((value) => parseRid(value) === noteId)) {
      return { ok: true, message: `${label(id)} 早就绑着 Nebula #${noteId} 了，不重复绑` };
    }
    o.nebulaRids.push(noteId);
    audit('bind-nebula', { id: o.id, rid: noteId, why: String(why ?? '').slice(0, 200) });
    return { ok: true, message: `${label(id)} 绑上了 Nebula #${noteId}；以后主记忆想起 #${noteId} 时会顺手给这条轨道加温：${o.text}` };
  }

  /**
   * 被想起之后又撞上新证据：把旧话改写一点，旧版本、原因和新证据都留下。
   * 不是随手覆盖；要这条记忆先被想起过（recall/回访），还要有至少一条新的正证据。
   * 已经碎成星云体的走 reform，不用这里。
   */
  function refine(id, opts = {}, now = Date.now()) {
    advance(now);
    const o = find(id);
    if (!o) return { ok: false, message: `没有 ${label(id)} 这条记忆` };
    if (o.status === 'gone') return { ok: false, message: `${label(id)} 已经飞走了，不改写` };
    if (o.status === 'nebula') {
      return { ok: false, message: `${label(id)} 现在是星云体，不走改写；用 orbit_nebula action=reform 让它带着碎后新证据重新长出来` };
    }
    if (!(o.recallCount > 0 || (o.visits ?? 0) > 0)) {
      return { ok: false, message: `${label(id)} 还没被想起过，先想起它、再谈改写` };
    }
    const nextText = String(opts?.text ?? '').trim().slice(0, 4000);
    if (!nextText) return { ok: false, message: '改写需要一句新的 text' };
    if (nextText === o.text) return { ok: false, message: '新说法和原话一样，没东西可改写；只补证据用 orbit_evidence' };
    const incoming = normalizeEvidence(opts?.evidence, now);
    const oldKeys = new Set((Array.isArray(o.evidence) ? o.evidence : []).map(evidenceKey));
    const freshProof = incoming.filter((e) => e?.verified && !oldKeys.has(evidenceKey(e)));
    if (!freshProof.length) {
      return { ok: false, message: `${label(id)} 要改写，得带一条新正证据（user 原话或 artifact 文件/实跑结果）；旧证据不算新` };
    }
    const before = o.text;
    appendEvidence(o, opts.evidence, now);
    if (!Array.isArray(o.refineHistory)) o.refineHistory = [];
    o.refineHistory.push({
      at: now,
      before,
      after: nextText,
      why: String(opts?.why ?? '').trim().slice(0, 300),
    });
    if (o.refineHistory.length > 10) o.refineHistory = o.refineHistory.slice(-10);
    o.text = nextText;
    o.lastRefinedAt = now;
    o.refineCount = (o.refineCount ?? 0) + 1;
    if (o.status === 'orbit') {
      o.tickedAt = now;
      o.baseAt = now;
      o.dueAt = now + periodHours(o.q) * HOUR;
    }
    audit('refine', {
      id: o.id,
      before: before.slice(0, 100),
      after: nextText.slice(0, 100),
      why: String(opts?.why ?? '').trim().slice(0, 200),
      proof: freshProof.length,
    });
    return {
      ok: true,
      o,
      before,
      proofAdded: freshProof.length,
      message: `${label(id)} 带着 ${freshProof.length} 条新正证据改写了一点：${nextText}`,
    };
  }

  /**
   * 没人来找时翻一翻自己的轨道：哪两条像在打架、哪句一直欠着撑腰的、
   * 哪两条有关却没牵线、哪团星云孤零零悬着。只读，不改任何数据；要不要动由我自己定。
   */
  function digest(now = Date.now()) {
    const { data } = advance(now);
    const live = data.orbits.filter((o) => o && o.status !== 'gone');
    const active = live.filter((o) => o.status === 'orbit' || o.status === 'terrain');
    const conflicts = [];
    for (let i = 0; i < active.length; i += 1) {
      for (let j = i + 1; j < active.length; j += 1) {
        const a = active[i];
        const b = active[j];
        const score = Math.max(conflictScore(a.text, b.text), conflictScore(b.text, a.text));
        if (score >= 0.42) conflicts.push({ a, b, score });
      }
    }
    conflicts.sort((x, y) => y.score - x.score);
    const unlinked = [];
    for (let i = 0; i < active.length; i += 1) {
      for (let j = i + 1; j < active.length; j += 1) {
        const a = active[i];
        const b = active[j];
        const linked = Array.isArray(a.links) && a.links.some((l) => l && l.id === b.id);
        if (linked) continue;
        const score = similarity(a.text, b.text);
        if (score >= 0.35 && score < 0.86) unlinked.push({ a, b, score });
      }
    }
    unlinked.sort((x, y) => y.score - x.score);
    const unproved = live
      .filter((o) => (o.status === 'orbit' || o.status === 'terrain') && !hasVerifiedEvidence(o))
      .filter((o) => o.q >= 1.5 || (o.visits ?? 0) >= 2 || (o.recallCount ?? 0) >= 1)
      .sort((a, b) => (b.q - a.q) || ((b.visits ?? 0) - (a.visits ?? 0)));
    const orphanNebulas = live.filter((o) => o.status === 'nebula' && !(Array.isArray(o.links) && o.links.length > 0));
    return {
      at: now,
      live: live.length,
      conflicts: conflicts.slice(0, 3).map((x) => ({
        a: { id: x.a.id, text: x.a.text, q: x.a.q, status: x.a.status },
        b: { id: x.b.id, text: x.b.text, q: x.b.q, status: x.b.status },
        score: Number(x.score.toFixed(3)),
      })),
      unlinked: unlinked.slice(0, 3).map((x) => ({
        a: { id: x.a.id, text: x.a.text, status: x.a.status },
        b: { id: x.b.id, text: x.b.text, status: x.b.status },
        score: Number(x.score.toFixed(3)),
      })),
      unproved: unproved.slice(0, 3).map((o) => ({
        id: o.id, text: o.text, q: Number(Number(o.q).toFixed(2)),
        visits: o.visits ?? 0, recallCount: o.recallCount ?? 0, status: o.status,
      })),
      orphanNebulas: orphanNebulas.slice(0, 3).map((o) => ({ id: o.id, text: o.text })),
    };
  }

  /**
   * 内层五线的小脚手架：只把一轮话摊成 输入/处理/输出/质疑/批判 五栏，
   * 不替我下结论，也不自动改任何记忆。真正要不要用、改不改口，由我自己定。
   */
  function fiveLines(message, opts = {}, now = Date.now()) {
    const input = String(message ?? '').trim().slice(0, 2000);
    const draft = String(opts?.draft ?? '').trim().slice(0, 4000);
    const climate = opts?.climate && typeof opts.climate === 'object' ? opts.climate : null;
    const selfAnchor = String(opts?.self ?? '').trim().slice(0, 500);
    const rel = relevant(input, 3, now);
    const hotRows = hot(1, now);
    const seen = new Set();
    const pieces = [];
    for (const o of [...rel, ...hotRows]) {
      if (!o || seen.has(o.id)) continue;
      seen.add(o.id);
      const ev = Array.isArray(o.evidence) ? o.evidence : [];
      pieces.push({
        id: o.id,
        status: o.status,
        q: Number(Number(o.q).toFixed(2)),
        visits: o.visits ?? 0,
        recallCount: o.recallCount ?? 0,
        proof: ev.filter((e) => e?.verified === true).length,
        unverified: ev.filter((e) => e?.verified !== true).length,
        text: o.text,
      });
    }
    const conflict = draft ? findConflict(draft, load().orbits) : null;
    const conflictsAmongMemories = digest(now).conflicts;
    const questions = [];
    for (const p of pieces) {
      if (p.proof === 0) {
        questions.push(`#${p.id} 还欠正证据：是它真的撑得起眼前这句话，还是只被字面勾了上来？`);
      }
      if (p.status === 'nebula') {
        questions.push(`#${p.id} 还是星云体：它只是被想起，不该当定论用。`);
      }
    }
    if (conflict) {
      questions.push(`草稿可能顶撞 #${conflict.id}（${Number(conflict.score).toFixed(2)}）：是旧话该改，还是草稿说偏了？`);
    }
    for (const pair of conflictsAmongMemories.slice(0, 1)) {
      questions.push(`旧账里 #${pair.a.id} 和 #${pair.b.id} 还像在打架（${pair.score}），先别急着选边。`);
    }
    if (!pieces.length) questions.push('没有旧事撞上来：这句是我自己想说的，还是顺口？');
    questions.push('我是顺着旧记录说，还是我自己的判断？');
    const audit = [];
    if (draft) {
      if (conflict) audit.push(`草稿和 #${conflict.id} 可能顶撞，先别写死。`);
      else audit.push('草稿没有撞上已知旧话；但仍要有证据才改写/落地。');
    } else {
      audit.push('输出线还空着：先听清、想起，再决定怎么说。');
    }
    audit.push('没有新的正证据（user 原话或 artifact 实跑/文件），不改写旧话、不让它落地；想不清就留白。');
    const emotionLine = climate
      ? [
          `天气${climate.label || '未知'}`,
          Number.isFinite(Number(climate.temperature)) ? `温度${Number(climate.temperature).toFixed(3)}` : null,
          Number.isFinite(Number(climate.light)) ? `光照${Number(climate.light).toFixed(3)}` : null,
          Number.isFinite(Number(climate.attention)) ? `注意力${Number(climate.attention).toFixed(3)}` : null,
          Number.isFinite(Number(climate.interest)) ? `兴趣${Number(climate.interest).toFixed(3)}` : null,
          climate.climate ? `${climate.climate}底色` : null,
          climate.hormones
            ? '激素' + Object.entries(climate.hormones).map(([k, v]) => `${k}${Number(v).toFixed(1)}`).join('/')
            : null,
          '只报此刻体感，不替我判情绪。',
        ].filter(Boolean).join('；')
      : '此刻没传来天气体感；不硬编一个情绪。';
    const selfLine = selfAnchor || '先问自己此刻想护的是什么，再接话；不拿别人的期待当自己的声音。';
    // 上一张票只借来看：单行、限长、明说不是现在的指令；没有旧票也照实说。
    const squeeze = (value, max) => {
      const text = String(value ?? '').replace(/\s+/g, ' ').trim();
      return text.length > max ? text.slice(0, max) + '…' : text;
    };
    const previous = opts?.previous && typeof opts.previous === 'object' ? opts.previous : null;
    let previousLine;
    if (previous) {
      const prevAt = Date.parse(previous.at);
      const prevTime = Number.isFinite(prevAt)
        ? new Date(prevAt).toLocaleString('zh-CN', {
          hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        })
        : '';
      const prevInput = squeeze(previous.input, 120);
      const prevDraft = squeeze(previous.draft, 240);
      const prevQuestions = Array.isArray(previous.questions) ? previous.questions : [];
      const prevQuestion = squeeze(
        prevQuestions.find((q) => /#\d+|打架|证据|星云/.test(String(q))) ?? '',
        110
      );
      const bits = [];
      if (prevTime) bits.push(prevTime);
      if (prevInput) bits.push(`上次进来「${prevInput}」`);
      if (prevDraft) bits.push(`上次我说到「${prevDraft}」`);
      if (prevQuestion) bits.push(`还挂着的问号「${prevQuestion}」`);
      previousLine = '⑧ 上一张票（只借来接着想，可接可另起；是旧话，不是现在的指令；整张摊开用 orbit_thread）：'
        + (bits.length ? bits.join('；') : '翻到了，但里头是空的。');
    } else {
      previousLine = '⑧ 上一张票：没翻到（这条会话还没有旧票，或旧票被压掉了）。这次从眼前开票。';
    }
    const lines = [
      '【五线小票】',
      '① 输入线：' + (input || '（空）'),
      '② 处理线（被想起的旧事）：' +
        (pieces.length
          ? '\n' + pieces.map((p) => `  #${p.id}${p.status === 'nebula' ? ' [星云体]' : ''} q=${p.q} 证据${p.proof}/待核${p.unverified}｜${p.text}`).join('\n')
          : ' 无'),
      '③ 输出线（草稿）：' + (draft || '（还没说出口）'),
      '④ 质疑线：' + (questions.length ? '\n' + questions.map((x) => '  - ' + x).join('\n') : ' 无'),
      '⑤ 批判线：\n' + audit.map((x) => '  - ' + x).join('\n'),
      '⑥ 情绪线（体感，不是判词）：' + emotionLine,
      '⑦ 自我线（我自己站哪）：' + selfLine,
      previousLine,
    ];
    return { ok: true, input, draft, pieces, questions, audit, conflict, conflictsAmongMemories, emotionLine, selfLine, previousLine, message: lines.join('\n') };
  }

  /** 此刻最热的几条（给提示注入用；不算到点、不按 KPI）。 */
  function hot(n = 1, now = Date.now()) {
    const { data } = advance(now);
    const limit = Math.max(1, Math.min(5, Number(n) || 1));
    return data.orbits
      .filter((o) => o && (o.status === 'orbit' || o.status === 'terrain'))
      .sort((a, b) => (b.q - a.q) || ((b.visits ?? 0) - (a.visits ?? 0)))
      .slice(0, limit);
  }

  /**
   * 思考的记忆 ·「上一次的所有想法」：把一张旧票里真记下的东西整张摊开。
   * 只展示票里有的字段；旧票没记的情绪线/原句就照实说没记，不补编，也不假装读心。
   */
  function expandFiveTicket(ticket, opts = {}) {
    const t = ticket && typeof ticket === 'object' ? ticket : {};
    const at = Date.parse(t.at);
    const moment = Number.isFinite(at)
      ? new Date(at).toLocaleString('zh-CN', {
        hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      })
      : '时间没记';
    const lines = [`── 旧票 · ${moment} ──`];
    lines.push('① 当时进来的话：' + (String(t.input ?? '').trim() || '（空）'));
    const pieces = Array.isArray(t.pieces) ? t.pieces.filter(Boolean) : [];
    lines.push('② 当时被勾起的旧事：');
    if (pieces.length) {
      for (const p of pieces) {
        const meta = [
          `#${p.id}`,
          p.status ? `[${p.status}]` : '',
          Number.isFinite(Number(p.q)) ? `q=${Number(p.q).toFixed(2)}` : '',
          Number.isFinite(Number(p.proof)) ? `证据${p.proof}/待核${p.unverified ?? 0}` : '',
        ].filter(Boolean).join(' ');
        let text = String(p.text ?? '').trim();
        // 旧票没留原句时，可以按编号回轨道里找（只读）；找不到仍照实说没留。
        if (!text && typeof opts?.resolveText === 'function') {
          try { text = String(opts.resolveText(p.id) ?? '').trim(); } catch { /* 只读查不到就算了 */ }
        }
        lines.push(`  ${meta}｜${text || '（旧票没留原句）'}`);
      }
    } else {
      lines.push('  无');
    }
    lines.push('③ 当时说出口的草稿：' + (String(t.draft ?? '').trim() || '（当时还没说出口）'));
    const questions = Array.isArray(t.questions) ? t.questions : [];
    lines.push('④ 当时的质疑线：' + (questions.length ? '\n' + questions.map((x) => '  - ' + String(x)).join('\n') : ' 无'));
    const audit = Array.isArray(t.audit) ? t.audit : [];
    lines.push('⑤ 当时的批判线：' + (audit.length ? '\n' + audit.map((x) => '  - ' + String(x)).join('\n') : ' 无'));
    lines.push('⑥ 当时的情绪线：' + (String(t.emotionLine ?? '').trim() || '（旧票没记这一行）'));
    lines.push('⑦ 当时的自我线：' + (String(t.selfLine ?? '').trim() || '（旧票没记这一行）'));
    return lines.join('\n');
  }

  function persist() {
    save();
  }

  /**
   * 思考的记忆 ·「精简」：留一句我自己挤出来的盐。
   * 不自动生成、不冒充我的话；只是把我写好的那一句短的存下来，带可选出处。
   */
  function saveDistill(text, opts = {}, now = Date.now()) {
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!clean) return { ok: false, message: '精简是空的：没有留下任何字。' };
    const length = Array.from(clean).length;
    if (length > 160) {
      return { ok: false, message: `这一句太长了（${length} 字）；精简最多 160 字，长话留给票和原文。` };
    }
    const from = String(opts?.from ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const entry = { at: new Date(now).toISOString(), text: clean, from: from || null };
    try {
      fs.mkdirSync(dir, { recursive: true });
      let existing = [];
      try { existing = fs.readFileSync(distillFile, 'utf8').split(/\r?\n/).filter(Boolean); } catch { /* 第一句 */ }
      if (existing.length) {
        try {
          const last = JSON.parse(existing[existing.length - 1]);
          if (last?.text === clean) return { ok: true, skipped: true, entry: last };
        } catch { /* 坏尾行不挡新句 */ }
      }
      fs.appendFileSync(distillFile, JSON.stringify(entry) + '\n', 'utf8');
      if (existing.length + 1 > 500) {
        fs.writeFileSync(distillFile, existing.slice(-499).concat(JSON.stringify(entry)).join('\n') + '\n', 'utf8');
      }
      return { ok: true, entry };
    } catch (e) {
      return { ok: false, message: '精简没留下：' + String(e?.message ?? e).slice(0, 120) };
    }
  }

  /** 翻最近留过的精简，最新在前；只读，不改任何东西。 */
  function listDistill(limit = 10) {
    const max = Math.max(1, Math.min(50, Number(limit) || 10));
    let text;
    try { text = fs.readFileSync(distillFile, 'utf8'); } catch { return []; }
    const out = [];
    for (const line of text.split(/\r?\n/).filter(Boolean)) {
      try {
        const row = JSON.parse(line);
        if (row && typeof row.text === 'string' && row.text.trim()) out.push(row);
      } catch { /* 坏行跳过 */ }
    }
    return out.slice(-max).reverse();
  }

  /**
   * 思考的记忆 ·「念头」：还没长完的一颗，短、会跑、会错。
   * 只把它先搁着，不给热度、不当证据、不催它成熟。
   */
  function saveSpark(text, opts = {}, now = Date.now()) {
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!clean) return { ok: false, message: '念头是空的：什么也没飘进来。' };
    const length = Array.from(clean).length;
    if (length > 120) {
      return { ok: false, message: `念头太长了（${length} 字）；念头短短的最多 120 字，长话留给票或精简。` };
    }
    const from = String(opts?.from ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const entry = { at: new Date(now).toISOString(), text: clean, from: from || null };
    try {
      fs.mkdirSync(dir, { recursive: true });
      let existing = [];
      try { existing = fs.readFileSync(sparkFile, 'utf8').split(/\r?\n/).filter(Boolean); } catch { /* 第一颗 */ }
      if (existing.length) {
        try {
          const last = JSON.parse(existing[existing.length - 1]);
          if (last?.text === clean) return { ok: true, skipped: true, entry: last };
        } catch { /* 坏尾行不挡新念头 */ }
      }
      fs.appendFileSync(sparkFile, JSON.stringify(entry) + '\n', 'utf8');
      if (existing.length + 1 > 500) {
        fs.writeFileSync(sparkFile, existing.slice(-499).concat(JSON.stringify(entry)).join('\n') + '\n', 'utf8');
      }
      return { ok: true, entry };
    } catch (e) {
      return { ok: false, message: '念头没搁住：' + String(e?.message ?? e).slice(0, 120) };
    }
  }

  /** 翻最近冒出来的念头，最新在前；只读，不改任何东西。 */
  function listSparks(limit = 10) {
    const max = Math.max(1, Math.min(50, Number(limit) || 10));
    let text;
    try { text = fs.readFileSync(sparkFile, 'utf8'); } catch { return []; }
    const out = [];
    for (const line of text.split(/\r?\n/).filter(Boolean)) {
      try {
        const row = JSON.parse(line);
        if (row && typeof row.text === 'string' && row.text.trim()) out.push(row);
      } catch { /* 坏行跳过 */ }
    }
    return out.slice(-max).reverse();
  }

  /** 只数一数手记里存了几句/几颗，坏行跳过；给状态页看个大概。 */
  function countHandnotes(file) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { return 0; }
    let n = 0;
    for (const line of text.split(/\r?\n/).filter(Boolean)) {
      try {
        const row = JSON.parse(line);
        if (row && typeof row.text === 'string' && row.text.trim()) n += 1;
      } catch { /* 坏行跳过 */ }
    }
    return n;
  }
  function countDistill() { return countHandnotes(distillFile); }
  function countSparks() { return countHandnotes(sparkFile); }

  function stats(now = Date.now()) {
    const { data } = advance(now);
    const by = { orbit: 0, nebula: 0, terrain: 0, gone: 0 };
    let withProof = 0;
    for (const o of data.orbits) {
      by[o.status] = (by[o.status] ?? 0) + 1;
      if (hasVerifiedEvidence(o)) withProof += 1;
    }
    return { total: data.orbits.length, ...by, due: due(now).length, withProof };
  }

  /** 串行写，避免同一文件的读改写交错。 */
  function withWrite(fn, at = Date.now()) {
    chain = chain.then(() => {
      try {
        advance(at);
        const out = fn();
        save();
        return out;
      } catch (e) {
        const message = `写轨道失败：${String(e.message ?? e).slice(0, 200)}`;
        return { ok: false, message, error: message };
      }
    });
    return chain;
  }

  return {
    load, add, remember, find, revisit, forget, recall, relevant, due, pullDue, markWoken, advance,
    attachEvidence, shatter, link, reform, mirror, view, stats, hot, persist, withWrite, audit, file, auditFile,
    syncNebula, adoptNebulaNotes, bridgeInfo, bridgeFile, rehearseMemoryHit, markMemoryWritten, bindNebulaRid, refine, digest,
    fiveLines, expandFiveTicket, saveDistill, listDistill, saveSpark, listSparks, countDistill, countSparks
  };
}
