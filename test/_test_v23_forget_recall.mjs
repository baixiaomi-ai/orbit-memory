// v0.22.1：放手也留一点回望期——
// 刚放手 7 天内：主动按词找（严格/宽松）还找得到，但不再加温、不进空查询的热榜；
// 过了期限才彻底沉底；数据还在账里，只是不再自己转回来。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v23-'));
const store = createStore(path.join(root, 'orbit'));
const now = Date.now();
await store.withWrite(() => store.remember('今晚夜雨等你回家', { q: 1.9 }, now), now);

const before = store.recall('今晚夜雨', 5, now, { rehearse: false });
assert.equal(before.length, 1);
assert.equal(before[0].status, 'orbit');

await store.withWrite(() => store.forget(before[0].id, now + 1000), now + 1000);

const t = now + 1000;
const resting = store.recall('今晚夜雨', 5, t, { rehearse: false });
assert.equal(resting.length, 1, '回望期里主动按词找还找得到');
assert.equal(resting[0].status, 'gone');
const qBefore = resting[0].q;

const restingLoose = store.recall('今晚下雨', 5, t, { rehearse: false, loose: true });
assert.deepEqual(restingLoose.map((o) => o.text), ['今晚夜雨等你回家'], '回望期里宽松找也找得到');
assert.equal(restingLoose.loose, true);

assert.deepEqual(store.recall('', 5, t, { rehearse: false }), [], '空查询列热榜不该带上放手的');

const warmed = store.recall('今晚夜雨', 5, t, { rehearse: true });
assert.equal(warmed[0].q, qBefore, '回望期里也不该偷偷加温');

const late = t + 7 * 24 * 60 * 60 * 1000 + 1;
assert.deepEqual(store.recall('今晚夜雨', 5, late, { rehearse: false }), [], '过了回望期，严格找不再回来');
assert.deepEqual(store.recall('今晚下雨', 5, late, { rehearse: false, loose: true }), [], '过了回望期，宽松找也不再回来');
assert.deepEqual(store.recall('', 5, late, { rehearse: false }), [], '过了回望期，热榜更没有它');

fs.rmSync(root, { recursive: true, force: true });
console.log('orbit v23 forget recall: ok');
