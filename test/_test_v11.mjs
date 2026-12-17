// v0.11.0：Nebula 想起流水靠「明确编号」对上轨道；写回主记忆时自动记下编号。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v11-'));
const orbitDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
fs.mkdirSync(orbitDir, { recursive: true });
fs.mkdirSync(nebulaDir, { recursive: true });
const store = createStore(orbitDir);
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();

const first = store.remember('真正被主记忆想起的那条想法', {}, now - 10_000);
const firstId = first.o.id;

// 故意让 Nebula 的句子和轨道原话字面不像，只能靠 bind 的编号对上。
fs.writeFileSync(path.join(nebulaDir, 'notes.jsonl'), [
  JSON.stringify({ id: 17, at: iso(now - 9000), text: '完全不同的表达，但其实就是那一条' }),
  JSON.stringify({ id: 31, at: iso(now - 1000), text: '写回以后换了一种说法也无妨' }),
].join('\n') + '\n', 'utf8');
fs.writeFileSync(path.join(nebulaDir, 'seen.jsonl'), JSON.stringify({ rid: 17, at: iso(now - 500) }) + '\n', 'utf8');

const bound = await store.withWrite(() => store.bindNebulaRid(firstId, 17, '手动对应', now - 600), now - 600);
if (!bound.ok) throw new Error('bind failed: ' + JSON.stringify(bound));
const boundAgain = await store.withWrite(() => store.bindNebulaRid(firstId, '17', '重复', now - 500), now - 500);
if (!boundAgain.ok || !boundAgain.message.includes('早就绑着')) throw new Error('duplicate bind not idempotent');
const qBefore = store.find(firstId).q;

const r1 = await store.syncNebula(nebulaDir, now);
if (!r1.ok || r1.processed !== 1 || r1.matched !== 1) throw new Error('explicit bind did not match: ' + JSON.stringify(r1));
const d1 = r1.details && r1.details[0];
if (!d1 || d1.explicit !== true || d1.id !== firstId) throw new Error('match was not explicit: ' + JSON.stringify(d1));
const qAfter = store.find(firstId).q;
if (Math.abs((qAfter - qBefore) - 0.12) > 1e-4) throw new Error(`q rise wrong: ${qBefore} -> ${qAfter}`);
if (store.find(firstId).nebulaRecallCount !== 1) throw new Error('nebulaRecallCount wrong');

const r2 = await store.syncNebula(nebulaDir, now + 1000);
if (r2.processed !== 0) throw new Error('seen event replayed: ' + JSON.stringify(r2));

// 写回主记忆成功时，自动把 noteId 记进 nebulaRids；下一次被想起直接按编号对上。
const second = store.remember('另一条之后会写回主记忆的想法', {}, now - 900);
const secondId = second.o.id;
await store.withWrite(() => store.markMemoryWritten(secondId, { noteId: 31, existing: false, reason: 'reform' }, now - 800), now - 800);
const secondSaved = store.find(secondId);
if (!Array.isArray(secondSaved.nebulaRids) || !secondSaved.nebulaRids.includes(31)) {
  throw new Error('writeback did not auto-bind noteId: ' + JSON.stringify(secondSaved.nebulaRids));
}
fs.appendFileSync(path.join(nebulaDir, 'seen.jsonl'), JSON.stringify({ rid: 31, at: iso(now + 1500) }) + '\n', 'utf8');
const r3 = await store.syncNebula(nebulaDir, now + 2000);
if (!r3.ok || r3.matched !== 1 || r3.details[0]?.id !== secondId || r3.details[0]?.explicit !== true) {
  throw new Error('auto-bound note did not match: ' + JSON.stringify(r3));
}

const audit = fs.readFileSync(store.auditFile, 'utf8');
if (!audit.includes('bind-nebula') || !audit.includes('bridge-rehearse')) throw new Error('missing audit');
const state = JSON.parse(fs.readFileSync(store.bridgeFile, 'utf8'));
if (state.matchedTotal !== 2) throw new Error('bridge matchedTotal wrong: ' + state.matchedTotal);
console.log('OK', JSON.stringify({
  firstQ: Number(qAfter.toFixed(2)),
  autoBound: secondSaved.nebulaRids,
  matchedTotal: state.matchedTotal,
  explicit: r3.details[0].explicit,
}));
