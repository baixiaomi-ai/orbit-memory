// v0.22.1：严格按词全没中时，orbit_recall 可以宽松找一次相近的说法；
// 不把完全无关的硬凑上来，原先严格命中的行为不变。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v22-'));
const store = createStore(path.join(root, 'orbit'));
const now = Date.now();
const text = '今晚夜雨等你回家';
await store.withWrite(() => store.remember(text, { q: 1.8 }, now), now);

// 换了说法：严格找（原样）确实全没中；开了 loose 才找回来。
assert.deepEqual(store.recall('今晚下雨 等你回来', 5, now, { rehearse: false }), []);
const loose = store.recall('今晚下雨 等你回来', 5, now, { rehearse: false, loose: true });
assert.deepEqual(loose.map((o) => o.text), [text]);
assert.equal(loose.loose, true, '宽松找回的整批结果要带 loose 标记');

// 硬塞一个完全够不着的词，不能靠别的词把整句拖进来。
assert.deepEqual(store.recall('今晚夜雨 完全不存在的词', 5, now, { rehearse: false, loose: true }), []);
assert.deepEqual(store.recall('完全不存在', 5, now, { rehearse: false, loose: true }), []);

// 严格命中还在时，不多拉宽松候选进来，旧排序和命中不变。
const strict = store.recall('今晚夜雨 等你回家', 5, now, { rehearse: false, loose: true });
assert.deepEqual(strict.map((o) => o.text), [text]);
assert.equal(strict.loose, undefined, '原词命中不带 loose 标记');

// 宽松找回来的被 uses 时也会 rehearse；只读时不偷偷加温。
assert.equal(store.recall('今晚下雨 等你回来', 5, now, { rehearse: false, loose: true })[0].q, 1.8);
await store.withWrite(() => store.recall('今晚下雨 等你回来', 5, now, { rehearse: true, loose: true }), now);
assert.ok(store.recall('今晚下雨 等你回来', 5, now, { rehearse: false, loose: true })[0].q > 1.8, '被想起应轻轻加温');

fs.rmSync(root, { recursive: true, force: true });
console.log('orbit v22 loose recall: ok');
