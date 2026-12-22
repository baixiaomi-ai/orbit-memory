// v0.22.0+：思考的记忆 ·「精简」——只存我自己写下的一句短话，带出处，不自动生成。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v25-'));
const orbitDir = path.join(root, 'orbit');
const store = createStore(orbitDir);
const t0 = Date.parse('2026-12-20T02:30:00.000Z');

const empty = store.saveDistill('  \n ', {}, t0);
if (empty.ok !== false || !empty.message.includes('空的')) throw new Error('empty distill should be rejected');

const tooLong = store.saveDistill('长'.repeat(161), {}, t0);
if (tooLong.ok !== false || !tooLong.message.includes('161')) throw new Error('overlong distill should be rejected: ' + JSON.stringify(tooLong));

const first = store.saveDistill('  六种不是六个抽屉，\n是同一条思绪的六种距离。 ', { from: '手稿 IMG20261218230616 + 12-20 日记' }, t0);
if (!first.ok || first.entry.text !== '六种不是六个抽屉， 是同一条思绪的六种距离。') throw new Error('distill whitespace/trim wrong: ' + JSON.stringify(first));
if (first.entry.from !== '手稿 IMG20261218230616 + 12-20 日记') throw new Error('from wrong');
const file = path.join(orbitDir, 'distill.jsonl');
if (fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).length !== 1) throw new Error('should write one jsonl line');

const dup = store.saveDistill('六种不是六个抽屉， 是同一条思绪的六种距离。', { from: '别处' }, t0 + 1000);
if (!dup.ok || !dup.skipped) throw new Error('same latest distill should be skipped: ' + JSON.stringify(dup));
if (fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).length !== 1) throw new Error('dup should not append');

const second = store.saveDistill('思考的记忆不是把话存档，是下一次还能接着想。', {}, t0 + 2000);
if (!second.ok || second.entry.from !== null) throw new Error('second distill wrong');
const listed = store.listDistill(10);
if (listed.length !== 2 || listed[0].text !== second.entry.text || listed[1].text !== first.entry.text) {
  throw new Error('list order wrong: ' + JSON.stringify(listed));
}
if (store.listDistill(1).length !== 1) throw new Error('list limit not respected');
if (store.countDistill() !== 2) throw new Error('countDistill wrong: ' + store.countDistill());
if (fs.existsSync(path.join(orbitDir, 'orbits.json'))) throw new Error('distill should not create or mutate orbit memory data');
console.log('DISTILL_OK', JSON.stringify({ count: listed.length, dupSkipped: true }));
