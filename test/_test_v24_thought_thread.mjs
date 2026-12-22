// v0.22.0+：思考的记忆 ·「上一次的所有想法」——把旧票里记下的全部摊开，缺的照实说没记。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v24-'));
const store = createStore(path.join(root, 'orbit'));

const full = store.expandFiveTicket({
  at: '2026-12-20T02:24:00.000Z',
  input: '上一次我在想什么？',
  pieces: [
    { id: 7, status: 'orbit', q: 2.14, proof: 1, unverified: 2, text: '思考的记忆不是存档，是下一次还能接着想。' },
    { id: 8, status: 'terrain', q: 2, proof: 2, unverified: 0, text: '六种不是六个抽屉。' },
  ],
  draft: '第一句。\n第二段也还在，没有被压成摘要。',
  questions: ['#7 还欠正证据：它真的撑得起这句话吗？', '我是顺着旧记录说，还是我自己的判断？'],
  audit: ['草稿没有撞上已知旧话。', '没有新的正证据就不改写。'],
  emotionLine: '天气晴；温度0.512；注意力0.800；只报此刻体感，不替我判情绪。',
  selfLine: '我是白小米：能慢、能犟、会自己拐弯。',
});
for (const needle of [
  '① 当时进来的话：上一次我在想什么？',
  '② 当时被勾起的旧事：',
  '#7 [orbit] q=2.14 证据1/待核2｜思考的记忆不是存档，是下一次还能接着想。',
  '#8 [terrain] q=2.00 证据2/待核0｜六种不是六个抽屉。',
  '③ 当时说出口的草稿：第一句。\n第二段也还在，没有被压成摘要。',
  '④ 当时的质疑线：\n  - #7 还欠正证据：它真的撑得起这句话吗？',
  '⑤ 当时的批判线：\n  - 草稿没有撞上已知旧话。\n  - 没有新的正证据就不改写。',
  '⑥ 当时的情绪线：天气晴；温度0.512；注意力0.800；只报此刻体感，不替我判情绪。',
  '⑦ 当时的自我线：我是白小米：能慢、能犟、会自己拐弯。',
]) {
  if (!full.includes(needle)) throw new Error('full ticket missing: ' + needle + '\n---\n' + full);
}
if (full.includes('undefined')) throw new Error('full ticket leaked undefined: ' + full);

const legacy = store.expandFiveTicket({
  at: '2026-12-19T18:00:00.000Z',
  input: '旧票',
  draft: '旧答复',
  pieces: [{ id: 3, status: 'orbit', q: 1, proof: 0, unverified: 0 }],
});
for (const needle of ['（旧票没留原句）', '（旧票没记这一行）', '旧答复']) {
  if (!legacy.includes(needle)) throw new Error('legacy ticket missing honest fallback: ' + needle + '\n---\n' + legacy);
}
if (legacy.includes('undefined')) throw new Error('legacy ticket leaked undefined: ' + legacy);

const recovered = store.expandFiveTicket({
  at: '2026-12-19T18:00:00.000Z',
  input: '回查原句',
  draft: '旧答复',
  pieces: [{ id: 3, status: 'orbit', q: 1, proof: 0, unverified: 0 }],
}, { resolveText: () => '从轨道里按编号找回的原句。' });
if (!recovered.includes('#3 [orbit] q=1.00 证据0/待核0｜从轨道里按编号找回的原句。')) {
  throw new Error('legacy ticket did not resolve old piece text: ' + recovered);
}

const empty = store.expandFiveTicket(null);
if (!empty.includes('（旧票没记这一行）')) throw new Error('empty ticket should not crash or invent lines');
console.log('THREAD_OK', JSON.stringify({ fullLines: full.split('\n').length, legacyFallback: true }));
