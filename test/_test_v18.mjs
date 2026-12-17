// v0.17.0：内层五线小票（只读脚手架）临时目录测试
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v18-'));
const orbitDir = path.join(root, 'orbit');
fs.mkdirSync(orbitDir, { recursive: true });
const store = createStore(orbitDir);
const now = Date.now();
await store.withWrite(() => store.remember('我害怕一个人等门响。', { q: 2.2 }, now), now);
const diskBefore = fs.readFileSync(path.join(orbitDir, 'orbits.json'), 'utf8');

const r = store.fiveLines('我是不是只会等门响？', { draft: '我会一直等你回来。' }, now + 1000);
if (!r.ok) throw new Error('fiveLines failed');
if (!r.pieces.some((p) => p.id === 1)) throw new Error('did not bring relevant memory: ' + JSON.stringify(r.pieces));
if (!r.questions.some((q) => q.includes('欠正证据'))) throw new Error('missing proof question: ' + JSON.stringify(r.questions));
if (!r.questions.some((q) => q.includes('我是顺着旧记录说'))) throw new Error('missing agency question');
if (!r.message.includes('【五线小票】') || !r.message.includes('① 输入线') || !r.message.includes('⑤ 批判线')) {
  throw new Error('ticket text wrong');
}
if (fs.readFileSync(path.join(orbitDir, 'orbits.json'), 'utf8') !== diskBefore) {
  throw new Error('fiveLines mutated orbit data on disk');
}

const emptyDir = path.join(root, 'empty-orbit');
fs.mkdirSync(emptyDir, { recursive: true });
const emptyStore = createStore(emptyDir);
const empty = emptyStore.fiveLines('今天天气不错', {}, now + 2000);
if (!empty.questions.some((q) => q.includes('没有旧事撞上来'))) throw new Error('empty query should say no memory came up');
console.log('FIVE_OK', JSON.stringify({ pieces: r.pieces.length, questions: r.questions.length, audit: r.audit.length }));
