// v0.12.0：把 Nebula 自己判出的「新取代旧」接成轨道的第二双眼睛（临时目录，不碰真数据）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v12-'));
const orbitDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
fs.mkdirSync(orbitDir, { recursive: true });
fs.mkdirSync(nebulaDir, { recursive: true });
const store = createStore(orbitDir);
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();

try {
  const old1 = store.remember('旧说法：每天必须五点起床。', { q: 2 }, now - 5000).o;
  const old2 = store.remember('我其实更喜欢在晚上写东西，不赶早。', { q: 2 }, now - 4000).o;
  const b = store.bindNebulaRid(old1.id, 7, 'test binding', now - 3000);
  assert.equal(b.ok, true);

  fs.writeFileSync(path.join(nebulaDir, 'notes.jsonl'), [
    { id: 7, at: iso(now - 5000), text: old1.text },
    { id: 8, at: iso(now - 2000), text: '现在改成：每天自然醒，不再五点起。' },
    { id: 9, at: iso(now - 4000), text: old2.text },
    { id: 10, at: iso(now - 1000), text: '我其实更喜欢在早上写东西，不熬夜。' },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  fs.writeFileSync(path.join(nebulaDir, 'conflicts.jsonl'), [
    { at: iso(now - 1000), new: 8, old: 7, cos: 0.91, why: '被 #8 取代（余弦 0.91）' },
    { at: iso(now - 500), new: 10, old: 9, cos: 0.88, why: '被 #10 取代（余弦 0.88）' },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  fs.writeFileSync(path.join(nebulaDir, 'seen.jsonl'), '', 'utf8');

  const r1 = await store.syncNebula(nebulaDir, now);
  assert.equal(r1.ok, true, JSON.stringify(r1));
  assert.equal(r1.shattered, 2, JSON.stringify(r1));
  assert.equal(store.find(old1.id).status, 'nebula', 'bound old orbit should shatter');
  assert.equal(store.find(old2.id).status, 'nebula', 'text-matched old orbit should shatter');
  assert.ok(store.find(old1.id).nebulaWhy.includes('Nebula 判 #8 取代 #7'), store.find(old1.id).nebulaWhy);
  assert.equal(store.find(old1.id).dueAt, null);
  const audit = fs.readFileSync(store.auditFile, 'utf8');
  assert.ok(audit.includes('nebula-conflict'), 'missing nebula-conflict audit');

  const r2 = await store.syncNebula(nebulaDir, now + 1000);
  assert.equal(r2.ok, true);
  assert.equal(r2.shattered, 0, 'same conflict should not shatter twice');

  // v0.19 起 notes 会自动并进轨道，所以「没对上的冲突」用一条不存在的旧编号来试。
  fs.appendFileSync(path.join(nebulaDir, 'conflicts.jsonl'), JSON.stringify({ at: iso(now + 500), new: 12, old: 99, cos: 0.9, why: '被 #12 取代' }) + '\n', 'utf8');
  const r3 = await store.syncNebula(nebulaDir, now + 2000);
  assert.equal(r3.ok, true);
  assert.equal(r3.unmatchedConflicts, 1);
  assert.equal(r3.shattered, 0);
  const bi = store.bridgeInfo();
  assert.equal(bi.shatteredTotal, 2);
  console.log('OK', JSON.stringify({ shattered: r1.shattered, secondRun: r2.shattered, unmatched: r3.unmatchedConflicts }));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
