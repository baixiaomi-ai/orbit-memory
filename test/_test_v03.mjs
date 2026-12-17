import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createStore, RECALL_GAIN } from '../lib/store.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v03-'));
try {
  const store = createStore(dir);
  const made = await store.withWrite(() => store.remember('被想起时会热一点的一句话', { q: 2 }));
  const id = made.o.id;

  let rows = await store.withWrite(() => store.recall('热一点 一句话', 5, Date.now(), { rehearse: true }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, id);
  assert.equal(rows[0].recallCount, 1);
  const q1 = rows[0].q;
  assert.ok(q1 >= 2 + RECALL_GAIN - 0.02, `q should rise: ${q1}`);

  rows = await store.withWrite(() => store.recall('热一点 一句话', 5, Date.now(), { rehearse: true }));
  assert.equal(rows[0].recallCount, 1, 'same memory is not reheated again within 15 minutes');
  assert.ok(rows[0].q <= q1 + 0.001);

  const future = Date.now() + 16 * 60 * 1000;
  rows = store.recall('热一点 一句话', 5, future, { rehearse: true });
  store.persist();
  assert.equal(rows[0].recallCount, 2, 'after cooldown a real recall reheats again');
  assert.ok(rows[0].q > q1, `second recall should add heat: ${rows[0].q} vs ${q1}`);

  const hot = await store.withWrite(() => store.remember('已经滚烫的一句', { q: 3.99 }));
  rows = await store.withWrite(() => store.recall('滚烫', 5, Date.now(), { rehearse: true }));
  assert.ok(rows[0].q <= 4, 'heat is capped at 4');
  assert.ok(hot.o.q <= 4);

  rows = await store.withWrite(() => store.recall('完全不存在', 5, Date.now(), { rehearse: true }));
  assert.equal(rows.length, 0);
  const audit = fs.readFileSync(store.auditFile, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(audit.some((x) => x.type === 'rehearse'));
  console.log('OK', JSON.stringify({ id, q1: Number(q1.toFixed(3)), recallCount: store.find(id).recallCount }));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
