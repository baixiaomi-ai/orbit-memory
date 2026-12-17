// v0.10.0：自动想起时热度真正参与排序（只读，不加温）。临时目录，不碰真数据。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v10-'));
const store = createStore(path.join(root, 'orbit'));
const now = Date.now();

// 冷的那条原相关度更高（约 0.528），热的那条约 0.410；
// 不加权的排序会选冷的；加热权重后热的应排前面。
const cold = store.remember('海和四季、地形、表层处理。', { q: 1.05 }, now - 1000);
const hot = store.remember('海和四季地形', { q: 4 }, now - 1000);
if (cold.action === 'merge' || hot.action === 'merge') throw new Error('test setup merged records');
const qColdBefore = store.find(cold.o.id).q;
const qHotBefore = store.find(hot.o.id).q;
const query = '还记得海和地形与风怎么影响表层吗';
const rows = store.relevant(query, 2, now);
if (rows.length < 2) throw new Error('relevant returned too few: ' + JSON.stringify(rows.map((o) => o.id)));
if (rows[0].id !== hot.o.id) throw new Error('heat did not rank hot #' + hot.o.id + ' first: ' + JSON.stringify(rows.map((o) => ({ id: o.id, q: o.q }))));
if (store.find(cold.o.id).q > qColdBefore + 1e-9 || store.find(hot.o.id).q > qHotBefore + 1e-9) {
  throw new Error('relevant must stay read-only (heat must not rise)');
}

// 热不能把完全不相关的硬推上来
store.remember('今天晚饭吃什么比较好呢', { q: 4 }, now - 500);
const unrelated = store.relevant('海和地形与风怎么影响表层', 5, now).map((o) => o.id);
if (unrelated.includes(3)) throw new Error('unrelated hot item leaked: ' + JSON.stringify(unrelated));
console.log('OK', JSON.stringify({ order: rows.map((o) => o.id), hotQ: qHotBefore, coldQ: qColdBefore }));
