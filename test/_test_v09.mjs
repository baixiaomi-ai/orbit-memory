// v0.9.0：每轮按话找轨道（只读，不加温）的测试。临时目录，不碰真数据。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v09-'));
const store = createStore(path.join(root, 'orbit'));
const now = Date.now();
store.remember('海与局部洋流与风、地形、星球水分，用特征值抵消膨胀。', {}, now - 1000);
store.remember('记得喝水，别一直熬到很晚。', {}, now - 500);
const before = store.find(1).q;
const hit = store.relevant('你之前说海和四季、地形是怎么影响表层处理的？', 2, now);
if (!hit.length || hit[0].id !== 1) throw new Error('relevant did not find #1: ' + JSON.stringify(hit.map(o => o.id)));
if (store.find(1).q > before + 1e-9) throw new Error('relevant must not heat');
const none = store.relevant('今天晚饭吃什么', 2, now);
if (none.length) throw new Error('unrelated query should stay empty: ' + JSON.stringify(none.map(o => o.id)));
console.log('OK', JSON.stringify({ matched: hit.map(o => o.id), qUnchanged: before }));
