// v0.14.0：orbit_remember 自动镜像到 Nebula + 绑定 rid。全程临时目录，不碰真数据。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { mirrorOrbitMemory } from '../lib/nebula-writer.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v14-'));
const orbitDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula-memory');
fs.mkdirSync(orbitDir, { recursive: true });
fs.mkdirSync(nebulaDir, { recursive: true });
const store = createStore(orbitDir);
const now = Date.now();
const text = '自动镜像测试：午后阳光落在窗台上。';
const r = await store.withWrite(() => store.remember(text, {}, now));
if (!r?.o?.id) throw new Error('remember failed: ' + JSON.stringify(r));
const w1 = await mirrorOrbitMemory(store, r.o.id, r.o.text, { nebulaDir });
if (!w1.ok || !w1.noteId) throw new Error('mirror failed: ' + JSON.stringify(w1));
const o = store.find(r.o.id);
if (!Array.isArray(o.nebulaRids) || !o.nebulaRids.includes(w1.noteId)) throw new Error('rid not bound');
const w2 = await mirrorOrbitMemory(store, r.o.id, r.o.text, { nebulaDir });
if (!w2.ok || !w2.existing) throw new Error('duplicate mirror should hit existing: ' + JSON.stringify(w2));
const lines = fs.readFileSync(path.join(nebulaDir, 'notes.jsonl'), 'utf8').trim().split(/\r?\n/);
if (lines.length !== 1) throw new Error('notes duplicated: ' + lines.length);
const audit = fs.readFileSync(store.auditFile, 'utf8');
if (!audit.includes('bind-nebula')) throw new Error('missing bind audit');
console.log('OK', JSON.stringify({ noteId: w1.noteId, bound: o.nebulaRids, existing: w2.existing, lines: lines.length }));
