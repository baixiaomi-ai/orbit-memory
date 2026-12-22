// v0.22.0：天气只轻推「相关 / 热度」的重心；不改命中条件、不改内容、不凭空加温。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v21-'));
const store = createStore(path.join(root, 'orbit'));
const now = Date.now();
const clearText = '今晚夜雨等你回家';       // 与查询最相关，热度低
const warmText = '今晚夜雨里等你回家';     // 相关稍弱，但更热
const query = '今晚夜雨 等你回家';         // 两个词都出现在两条里，才会同时命中

const first = await store.withWrite(() => store.remember(clearText, { q: 1.3 }, now), now);
const second = await store.withWrite(() => store.remember(warmText, { q: 2.2 }, now), now);
assert.equal(first.action, 'new');
assert.equal(second.action, 'link', '两条相近但应各自保留，不能合并成一条');

const texts = (options = {}) => store.recall(query, 5, now, { rehearse: false, ...options }).map((o) => o.text);

// 不传天气、传了空值、或正好是默认体感时，旧排序原样保留。
assert.deepEqual(texts(), [clearText, warmText]);
assert.deepEqual(texts({ climate: null }), [clearText, warmText]);
assert.deepEqual(texts({ climate: { attention: 0.65, interest: 0.5 } }), [clearText, warmText]);
assert.deepEqual(texts({ climate: { attention: 'not-a-number', interest: NaN } }), [clearText, warmText]);

// 很困散、提不起劲：给已经热乎的熟悉记忆一点机会，可以翻过略高的相关度。
const low = texts({ climate: { attention: 0, interest: 0 } });
assert.deepEqual(low, [warmText, clearText], '低注意力/低兴趣时应更依恋热，但只调排序');

// 很专注、很好奇：更认「像不像」，不让热压过更像的那条。
const high = texts({ climate: { attention: 1, interest: 1 } });
assert.deepEqual(high, [clearText, warmText]);
assert.deepEqual(texts({ climate: { attention: 9, interest: 9 } }), high, '越界天气应按上限夹住');
assert.deepEqual(texts({ climate: { attention: -9, interest: -9 } }), low, '越界天气应按下限夹住');

// 天气不扩大命中范围：没有命中的词仍是空。
assert.deepEqual(
  store.recall('今晚夜雨 完全不存在的词', 5, now, { rehearse: false, climate: { attention: 0, interest: 0 } }),
  [],
);
// 没有查询词时只看热度，天气不插手。
assert.deepEqual(
  store.recall('', 5, now, { rehearse: false, climate: { attention: 1, interest: 1 } }).map((o) => o.text),
  [warmText, clearText],
);
// 只读排序，不偷偷 rehearse。
for (const row of store.recall(query, 5, now, { rehearse: false, climate: { attention: 0, interest: 0 } })) {
  if (row.text === clearText) assert.equal(row.q, 1.3);
  if (row.text === warmText) assert.equal(row.q, 2.2);
}

fs.rmSync(root, { recursive: true, force: true });
console.log('orbit v21 weather recall: ok');
