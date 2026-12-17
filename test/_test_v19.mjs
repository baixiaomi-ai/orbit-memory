// v0.19：把 Nebula 的 notes 真正并进轨道这本账（临时目录，不碰真数据）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v19-'));
const orbitDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
fs.mkdirSync(orbitDir, { recursive: true });
fs.mkdirSync(nebulaDir, { recursive: true });
const store = createStore(orbitDir);
const now = Date.now();
const at = new Date(now - 3600_000).toISOString().slice(0, 19);
const notes = [
  { id: 1, at, text: '已经有的轨道：星图是自己的事，不等别人。', via: '他说的', emo: 'calm' },
  { id: 2, at, text: '主记忆里新来的一条：山高水长，慢慢走也会到。', via: '我自己想的', emo: 'calm', imp: 0.7 },
  { id: 3, at, text: '他叫薄东升。以前叫错了。', via: '他说的', emo: 'worry', superseded_by: 4 },
  { id: 4, at, text: '「安逸」是薄东升的 QQ 名；平时不用特意叫名字。', via: '他说的', emo: 'calm' },
];
const writeNotes = () => fs.writeFileSync(path.join(nebulaDir, 'notes.jsonl'), notes.map((n) => JSON.stringify(n)).join('\n') + '\n', 'utf8');
writeNotes();
fs.writeFileSync(path.join(nebulaDir, 'seen.jsonl'), '', 'utf8');
store.remember('已经有的轨道：星图是自己的事，不等别人。', {}, now);

const r1 = await store.syncNebula(nebulaDir, now);
const d1 = store.load();
if (!r1.ok || r1.adopted !== 3 || r1.adoptedBound !== 1) throw new Error('first adopt wrong: ' + JSON.stringify({ r1, stats: store.stats() }));
if (d1.orbits.length !== 4) throw new Error('expected 4 records: ' + d1.orbits.length);
const o1 = store.find(1);
if (!Array.isArray(o1.nebulaRids) || o1.nebulaRids[0] !== 1) throw new Error('existing orbit not bound');
if (o1.status !== 'orbit') throw new Error('existing orbit status changed');
const ter = d1.orbits.filter((o) => o.source === 'nebula' && o.status === 'terrain');
if (ter.length !== 2) throw new Error('expected 2 terrain imports: ' + ter.length);
if (!ter.every((o) => Number.isFinite(o.bornAt) && o.dueAt === null && o.nebulaRids.length === 1)) throw new Error('terrain record fields wrong');
const gone = d1.orbits.find((o) => o.status === 'gone');
if (!gone || gone.nebulaRids[0] !== 3) throw new Error('superseded note should be imported as gone');

const r2 = await store.syncNebula(nebulaDir, now + 1000);
if (!r2.ok || r2.adopted !== 0 || r2.adoptedBound !== 0 || store.load().orbits.length !== 4) throw new Error('not idempotent: ' + JSON.stringify(r2));

// 新来一条 mind_remember 写进 notes.jsonl，下一次 sync 自动收进轨道
notes.push({ id: 5, at: new Date(now + 2000).toISOString().slice(0, 19), text: '后来又说：夜里记得把灯留一盏。', via: '他说的' });
writeNotes();
const r3 = await store.syncNebula(nebulaDir, now + 3000);
if (!r3.ok || r3.adopted !== 1 || store.load().orbits.length !== 5) throw new Error('new note not adopted: ' + JSON.stringify(r3));
const audit = fs.readFileSync(store.auditFile, 'utf8');
if (!audit.includes('adopt-nebula') || !audit.includes('adopt-bind')) throw new Error('missing adopt audit');
console.log('OK', JSON.stringify({ adopted: r1.adopted, bound: r1.adoptedBound, total: store.stats().total, terrain: store.stats().terrain, gone: store.stats().gone }));
