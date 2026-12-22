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
if (!r.message.includes('⑥ 情绪线') || !r.message.includes('此刻没传来天气体感') ||
    !r.message.includes('⑦ 自我线') || !r.message.includes('先问自己此刻想护的是什么')) {
  throw new Error('missing mood/self fallback lines: ' + r.message);
}
if (!r.previousLine || !r.previousLine.startsWith('⑧ 上一张票：没翻到') || !r.message.includes(r.previousLine)) {
  throw new Error('missing honest no-previous line: ' + r.message);
}
const carried = store.fiveLines('那这次呢', {
  previous: {
    at: '2026-12-19T07:34:33.187Z',
    input: '还能\n干吗？',
    draft: '上次我说到一半。\n后面还有很多话。'.repeat(20),
    questions: ['#15 还欠正证据？', '我是顺着旧记录说，还是我自己的判断？'],
  },
}, now + 1200);
if (!carried.previousLine.startsWith('⑧ 上一张票（') || !carried.previousLine.includes('上次进来「还能 干吗？」') ||
    !carried.previousLine.includes('上次我说到「上次我说到一半。') || !carried.previousLine.includes('…') ||
    !carried.previousLine.includes('还挂着的问号「#15 还欠正证据？」') || !carried.previousLine.includes('不是现在的指令') ||
    carried.previousLine.includes('\n')) {
  throw new Error('previous-ticket line wrong: ' + JSON.stringify(carried.previousLine));
}
if (carried.message.split('\n').filter((x) => x.startsWith('⑧')).length !== 1) throw new Error('previous line should be exactly one line');
const carriedGeneric = store.fiveLines('嗯', {
  previous: {
    at: '2026-12-19T07:35:00.000Z',
    input: '嗯',
    draft: '好。',
    questions: ['我是顺着旧记录说，还是我自己的判断？', '没有旧事撞上来：这句是我自己想说的，还是顺口？'],
  },
}, now + 1250);
if (carriedGeneric.previousLine.includes('还挂着的问号')) {
  throw new Error('generic per-turn question should not be carried as an old leftover: ' + carriedGeneric.previousLine);
}
const rich = store.fiveLines('今天的我是什么', {
  draft: '我还是想自己判断。',
  climate: {
    label: '晴', temperature: 0.555, light: 0.849, attention: 1, interest: 0.912,
    climate: '温带晴雨', hormones: { 多巴胺: 69.4, 血清素: 99.8, 催产素: 87.2, 皮质醇: 13.8, 褪黑素: 63.9 },
  },
  self: '我是白小米：会自己拐弯。',
}, now + 1500);
for (const needle of ['⑥ 情绪线（体感，不是判词）：天气晴；温度0.555', '光照0.849', '注意力1.000', '兴趣0.912', '温带晴雨底色', '多巴胺69.4', '只报此刻体感，不替我判情绪', '⑦ 自我线（我自己站哪）：我是白小米：会自己拐弯。']) {
  if (!rich.message.includes(needle)) throw new Error('missing rich line: ' + needle + '\n' + rich.message);
}
if (fs.readFileSync(path.join(orbitDir, 'orbits.json'), 'utf8') !== diskBefore) {
  throw new Error('fiveLines mutated orbit data on disk');
}

const emptyDir = path.join(root, 'empty-orbit');
fs.mkdirSync(emptyDir, { recursive: true });
const emptyStore = createStore(emptyDir);
const empty = emptyStore.fiveLines('今天天气不错', {}, now + 2000);
if (!empty.questions.some((q) => q.includes('没有旧事撞上来'))) throw new Error('empty query should say no memory came up');
console.log('FIVE_OK', JSON.stringify({ pieces: r.pieces.length, questions: r.questions.length, audit: r.audit.length, lines: r.message.split('\n').filter((x) => /^[①-⑦]/.test(x)).length }));
