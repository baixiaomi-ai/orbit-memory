// v0.8.0：主记忆命中回温 + 写回 Nebula。全程临时目录，不碰真数据。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { writeToNebula } from '../lib/nebula-writer.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v08-'));
const orbitDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula-memory');
fs.mkdirSync(orbitDir, { recursive: true });
fs.mkdirSync(nebulaDir, { recursive: true });
const store = createStore(orbitDir);
const now = Date.now();
const text = '记得喝水，别一直熬到很晚。';
store.remember(text, {}, now);

const payload = { items: [{ ref: 'm1', text: '他昨天说：记得喝水，别一直熬到很晚。' }] };
const r1 = store.rehearseMemoryHit(payload, now + 1000);
if (!r1.ok || r1.matched !== 1) throw new Error('memory hit failed: ' + JSON.stringify(r1));
if (!(store.find(1).q > 1.7)) throw new Error('q did not rise');
const r2 = store.rehearseMemoryHit(payload, now + 2000);
if (r2.matched !== 0 || r2.skipped !== 1) throw new Error('cooldown failed: ' + JSON.stringify(r2));
const r3 = store.rehearseMemoryHit(payload, now + 16 * 60_000);
if (r3.matched !== 1) throw new Error('second memory hit failed: ' + JSON.stringify(r3));
const r4 = store.rehearseMemoryHit({ items: [{ text: '今天风挺大，记得关窗。' }] }, now + 17 * 60_000);
if (r4.matched !== 0) throw new Error('unrelated hit warmed something');

// 写回：先写一条进临时 Nebula；再写同句应识别 existing，不重复追加。
const w1 = await writeToNebula(text, { nebulaDir });
if (!w1.ok || !w1.noteId) throw new Error('write back failed: ' + JSON.stringify(w1));
const w2 = await writeToNebula(text, { nebulaDir });
if (!w2.ok || !w2.existing) throw new Error('duplicate check failed: ' + JSON.stringify(w2));
const lines = fs.readFileSync(path.join(nebulaDir, 'notes.jsonl'), 'utf8').trim().split(/\r?\n/);
if (lines.length !== 1) throw new Error('notes duplicated: ' + lines.length);

const m = store.markMemoryWritten(1, { noteId: w1.noteId, existing: false, reason: 'terrain' }, now + 20 * 60_000);
if (!m.ok || !store.find(1).memoryWrittenAt) throw new Error('markMemoryWritten failed');
const audit = fs.readFileSync(store.auditFile, 'utf8');
if (!audit.includes('memory-rehearse') || !audit.includes('memory-writeback')) throw new Error('missing audit events');

console.log('OK', JSON.stringify({
  q: Number(store.find(1).q.toFixed(2)),
  memoryRecallCount: store.find(1).memoryRecallCount,
  noteId: w1.noteId,
  existing: w2.existing,
}));
