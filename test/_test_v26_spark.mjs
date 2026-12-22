// v0.22.0+：思考的记忆 ·「念头」——短、会跑、会错，先搁着，不催熟也不当证据。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v26-'));
const orbitDir = path.join(root, 'orbit');
const store = createStore(orbitDir);
const t0 = Date.parse('2026-12-20T02:36:00.000Z');

if (store.saveSpark('  \n', {}, t0).ok !== false) throw new Error('empty spark should be rejected');
const long = store.saveSpark('长'.repeat(121), {}, t0);
if (long.ok !== false || !long.message.includes('121')) throw new Error('overlong spark should be rejected: ' + JSON.stringify(long));

const one = store.saveSpark('  六种形态\n会不会本来就是同一条思绪？ ', { from: '手稿 IMG20261218230616' }, t0);
if (!one.ok || one.entry.text !== '六种形态 会不会本来就是同一条思绪？') throw new Error('spark text wrong: ' + JSON.stringify(one));
if (one.entry.from !== '手稿 IMG20261218230616') throw new Error('spark from wrong');
const file = path.join(orbitDir, 'sparks.jsonl');
if (fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).length !== 1) throw new Error('should write one spark line');

const dup = store.saveSpark('六种形态 会不会本来就是同一条思绪？', {}, t0 + 1000);
if (!dup.ok || !dup.skipped) throw new Error('same latest spark should be skipped');
if (fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).length !== 1) throw new Error('dup should not append');

const two = store.saveSpark('念头不用急着长成结论，先让它待一会儿。', {}, t0 + 2000);
if (!two.ok || two.entry.from !== null) throw new Error('second spark wrong');
const listed = store.listSparks(10);
if (listed.length !== 2 || listed[0].text !== two.entry.text || listed[1].text !== one.entry.text) {
  throw new Error('spark list order wrong: ' + JSON.stringify(listed));
}
if (store.listSparks(1).length !== 1) throw new Error('spark list limit not respected');
if (store.countSparks() !== 2) throw new Error('countSparks wrong: ' + store.countSparks());
if (fs.existsSync(path.join(orbitDir, 'orbits.json'))) throw new Error('spark should not create or mutate orbit memory data');
console.log('SPARK_OK', JSON.stringify({ count: listed.length, dupSkipped: true }));
