// v0.22.2：直接命中后，可顺着牵过的线走一两跳，牵来没被字面命中的老邻居。
// 只读、不算命中、不加热；已经放手的不跟去，已经命中的不重复。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore, RECALL_GAIN } from '../lib/store.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v27-'));
try {
  const store = createStore(dir);
  const now = Date.now();
  const mk = async (text, q) => (await store.withWrite(() => store.remember(text, { q }, now))).o.id;
  const a = await mk('今晚夜雨等你回家', 1.8);
  const b = await mk('伞放在门口', 1.4);
  const c = await mk('雨声像旧磁带', 1.2);
  const e = await mk('今晚夜雨 记得带伞', 1.6);
  const g = await mk('已经飞走的老邻居', 1.3);
  await store.withWrite(() => {
    store.link(`#${a}`, `#${b}`, '雨与伞', now);
    store.link(`#${b}`, `#${c}`, '伞与雨声', now);
    store.link(`#${a}`, `#${g}`, '旧邻居', now);
    store.link(`#${a}`, `#${e}`, '同一场夜雨', now);
    store.forget(`#${g}`, now);
  }, now);

  // 默认不主动走线，原来的严格命中一个不多一个不少。
  const plain = store.recall('今晚 夜雨', 5, now, { rehearse: false });
  assert.deepEqual(plain.map((o) => o.id), [a, e]);
  assert.equal(plain.walked, undefined);

  // 走一跳：只牵来 B；gone 的 G 不跟，已直接命中的 E 不重复。
  const one = store.recall('今晚 夜雨', 5, now, { rehearse: false, walk: 1 });
  assert.deepEqual(one.map((o) => o.id), [a, e, b]);
  assert.equal(one.walked, 1);
  assert.equal(one[2].walkFrom, a);
  assert.equal(one[2].walkDepth, 1);
  assert.equal(one[2].walkWhy, '雨与伞');
  assert.equal(one[0].walkFrom, undefined);

  // 走两跳：再接上 C，来处记的是 B。
  const two = store.recall('今晚 夜雨', 5, now, { rehearse: false, walk: 2 });
  assert.deepEqual(two.map((o) => o.id), [a, e, b, c]);
  assert.equal(two.walked, 2);
  assert.equal(two[3].walkFrom, b);
  assert.equal(two[3].walkDepth, 2);
  assert.equal(two[3].walkWhy, '伞与雨声');

  // walk=0 或负数就不走；k 小时补来的邻居也不超过 1。
  assert.deepEqual(store.recall('今晚 夜雨', 5, now, { rehearse: false, walk: 0 }).map((o) => o.id), [a, e]);
  assert.deepEqual(store.recall('今晚 夜雨', 5, now, { rehearse: false, walk: -1 }).map((o) => o.id), [a, e]);
  const small = store.recall('今晚 夜雨', 1, now, { rehearse: false, walk: 2 });
  assert.equal(small.length, 2);
  assert.equal(small[0].id, a);
  assert.equal(small[1].id, b);

  // 宽松找回也能当起点，但牵来的邻居不带 loose 的“这是宽松命中”意思。
  const loose = store.recall('今晚下雨 等你回来', 5, now, { rehearse: false, loose: true, walk: 1 });
  assert.deepEqual(loose.map((o) => o.id), [a, b, e]);
  assert.equal(loose.loose, true);
  assert.equal(loose[1].walkFrom, a);

  // 没有词、没有直接命中时，不走线，也不凭空拉人。
  assert.equal(store.recall('', 5, now, { rehearse: false, walk: 2 }).walked, undefined);
  assert.deepEqual(store.recall('完全不存在', 5, now, { rehearse: false, loose: true, walk: 2 }), []);

  // rehearse 只暖直接命中的 A/E；顺着线牵来的 B/C 只读，不偷偷加温。
  const beforeB = store.recall('今晚 夜雨', 5, now, { rehearse: false, walk: 2 })[2].q;
  const warmed = store.recall('今晚 夜雨', 5, now + 1000, { rehearse: true, walk: 2 });
  assert.equal(warmed.length, 4);
  assert.ok(warmed[0].q > 1.8 + RECALL_GAIN * 0.5, '直接命中的 A 应加温');
  assert.ok(warmed[2].q <= beforeB + 1e-9, '牵来的 B 不加温');
  assert.equal(warmed[2].lastRecalledAt, undefined);
  assert.equal(warmed[3].lastRecalledAt, undefined);

  console.log('orbit v27 link walk: ok');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
