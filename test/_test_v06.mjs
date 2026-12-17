// v0.6.0：自动对顶碎星云 + 热值参与回想排序/热榜（临时目录，不碰真数据）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createStore } from '../lib/store.js';
import { conflictScore } from '../lib/evidence.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v06-'));
try {
  const store = createStore(dir);
  const t0 = Date.now() + 60_000;

  // 明说推翻：旧话自动碎成星云体，两条互相牵着
  const old = await store.withWrite(() => store.remember(
    '他说喜欢早上喝咖啡，每天一杯。',
    { q: 2, evidence: [{ kind: 'user', quote: '他爱喝咖啡', ref: 'msg-1' }] },
    t0,
  ));
  const unrelated = await store.withWrite(() => store.remember(
    '今天楼下有只橘猫，蹲在车顶晒太阳。',
    { q: 2 },
    t0 + 1,
  ));
  assert.equal(unrelated.action, 'new');
  assert.equal(old.o.status, 'orbit', 'unrelated new memory must not shatter old');

  const flip = await store.withWrite(() => store.remember(
    '他说不再喜欢早上喝咖啡了，现在改喝豆浆。',
    { q: 2 },
    t0 + 2,
  ));
  assert.equal(flip.action, 'shatter', 'explicit change should auto-shatter');
  assert.equal(old.o.status, 'nebula');
  assert.equal(old.o.dueAt, null);
  assert.equal(flip.o.status, 'orbit');
  assert.deepEqual(old.o.links.map((x) => x.id), [flip.o.id]);
  assert.deepEqual(flip.o.links.map((x) => x.id), [old.o.id]);
  assert.ok(old.o.nebulaWhy.includes('自动'));
  const audit = fs.readFileSync(store.auditFile, 'utf8');
  assert.ok(audit.includes('auto-shatter'));
  assert.ok(conflictScore('他说不再喜欢早上喝咖啡了，现在改喝豆浆。', '他说喜欢早上喝咖啡，每天一杯。') > 0);
  assert.equal(conflictScore('今晚吃面。', '他说喜欢早上喝咖啡，每天一杯。'), 0);

  // 热值参与想起排序：两个都命中「星图」，热的那条排前面
  const cold = store.add('星图是夜里的地图', 1.2, t0 + 10);
  const hot = store.add('星图是夜里的地图，也要慢慢走', 3.6, t0 + 11);
  store.persist();
  const rows = store.recall('星图', 5, t0 + 12);
  assert.equal(rows[0].id, hot.id, 'hotter memory should come first');
  assert.ok(rows.some((x) => x.id === cold.id));
  assert.equal(store.hot(1, t0 + 12)[0].id, hot.id, 'hot() should return hottest live memory');
  assert.equal(store.hot(3, t0 + 12).some((x) => x.id === old.o.id), false, 'nebula is not hot-ranked');
  console.log('OK', JSON.stringify({
    autoShattered: old.o.id,
    newId: flip.o.id,
    linked: old.o.links.map((x) => x.id),
    recallTop: rows[0].id,
    hotTop: store.hot(1, t0 + 12)[0].id,
  }));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
