// v0.25.0：螺旋生长。落地不是终点，新正证据把人托回轨道；每个真实转折留一圈、不删旧版，
// 热度容量随圈数上长，没有固定终点。全程临时目录，不碰真账。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createStore, MAX_HEAT, SPIRAL_HEAT_STEP, heatCeiling, spiralRings } from '../lib/store.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v30-'));
try {
  const store = createStore(dir);
  const t0 = Date.now() + 60_000;
  const text = '落地不是终点，是下一圈的起点。';
  const made = await store.withWrite(() => store.remember(text, {
    q: 2,
    evidence: [{ kind: 'user', quote: '第一圈的原话', ref: 'u1' }],
  }, t0));
  const o = made.o;
  const id = `#${o.id}`;
  const proof = (quote, kind = 'user') => [{ kind, quote, ...(kind === 'artifact' ? { ref: 'run.log' } : {}) }];
  const dump = () => JSON.parse(fs.readFileSync(store.file, 'utf8'));

  assert.equal(spiralRings(o).length, 0);
  assert.equal(heatCeiling(o), MAX_HEAT, 'fresh memory starts at the old capacity');
  assert.equal(store.view(o).heatCeiling, MAX_HEAT);
  assert.equal(store.view(o).spiral.turns, 0);

  // 第一圈：满 5 次且有正证据，落成地形，同时记下第 1 圈。
  for (let i = 1; i <= 5; i += 1) {
    const r = await store.withWrite(() => store.revisit(id, t0 + i * 1000));
    assert.equal(r.ok, true);
  }
  assert.equal(o.status, 'terrain');
  assert.equal(o.visits, 5);
  let rings = spiralRings(o);
  assert.equal(rings.length, 1);
  assert.deepEqual({ n: rings[0].n, event: rings[0].event, from: rings[0].from, to: rings[0].to }, { n: 1, event: 'settle', from: 'orbit', to: 'terrain' });
  assert.equal(rings[0].text, text);
  assert.equal(rings[0].proof, 1);
  assert.equal(heatCeiling(o), MAX_HEAT + SPIRAL_HEAT_STEP);
  assert.equal(store.view(o).spiral.ceiling, rings[0].ceiling);
  assert.ok(o.q <= MAX_HEAT, 'settling itself used the old ceiling');
  assert.equal(spiralRings(dump().orbits.find((x) => x.id === o.id)).length, 1, 'ring persisted');

  // 落地后来了新的正证据：自动重新入轨，成为第 2 圈，旧圈仍在。
  const t1 = t0 + 20_000;
  let r = await store.withWrite(() => store.attachEvidence(id, proof('落地后新长出的原话'), t1));
  assert.equal(r.ok, true);
  assert.match(r.message, /托回轨道/);
  assert.equal(o.status, 'orbit');
  assert.equal(o.visits, 0, 'a reopened orbit needs new visits before settling again');
  assert.equal(o.reopenCount, 1);
  rings = spiralRings(o);
  assert.equal(rings.length, 2);
  assert.deepEqual({ event: rings[1].event, from: rings[1].from, to: rings[1].to }, { event: 'reopen', from: 'terrain', to: 'orbit' });
  assert.equal(rings[1].proof, 2);
  assert.equal(heatCeiling(o), MAX_HEAT + 2 * SPIRAL_HEAT_STEP);
  assert.ok(o.q > MAX_HEAT, 'a spiral memory can hold more heat than the old fixed ceiling');
  assert.ok(o.dueAt > t1);

  // 重复证据不自卷；自述也不算正证据。
  r = await store.withWrite(() => store.attachEvidence(id, proof('落地后新长出的原话'), t1 + 100));
  assert.match(r.message, /没有新增证据/);
  assert.equal(spiralRings(o).length, 2);
  assert.equal(o.status, 'orbit');
  const selfOnly = await store.withWrite(() => store.attachEvidence(id, proof('只是我自己觉得', 'self'), t1 + 200));
  assert.equal(selfOnly.ok, true);
  assert.equal(spiralRings(o).length, 2, 'self talk never turns a new ring');

  // 新容量真的可用：加多条正证据，q 能超过旧封顶 4，但不会超过这一圈的新容量。
  for (let i = 1; i <= 12; i += 1) {
    r = await store.withWrite(() => store.attachEvidence(id, proof(`第 ${i} 条新观察`), t1 + 300 + i));
    assert.equal(r.ok, true);
  }
  assert.ok(o.q > MAX_HEAT + 0.5, `heat should grow past old ceiling: ${o.q}`);
  assert.ok(o.q <= heatCeiling(o) + 1e-9, `heat respects new ceiling: ${o.q} <= ${heatCeiling(o)}`);
  assert.equal(o.q, MAX_HEAT + 2 * SPIRAL_HEAT_STEP, 'new ceiling is actually reachable');

  // 第二圈落地 → 只补自述/重复证据不重开 → 新 artifact 再托回，成为第 4 圈。
  for (let i = 1; i <= 5; i += 1) await store.withWrite(() => store.revisit(id, t1 + 10_000 + i * 1000));
  assert.equal(o.status, 'terrain');
  assert.deepEqual(spiralRings(o).map((x) => x.event), ['settle', 'reopen', 'settle']);
  r = await store.withWrite(() => store.attachEvidence(id, proof('我自己说已经懂了', 'self'), t1 + 20_000));
  assert.equal(o.status, 'terrain', 'self evidence cannot lift terrain');
  r = await store.withWrite(() => store.attachEvidence(id, proof('落地后新长出的原话'), t1 + 20_100));
  assert.equal(o.status, 'terrain', 'duplicate old proof cannot lift terrain');
  assert.equal(spiralRings(o).length, 3);
  r = await store.withWrite(() => store.attachEvidence(id, [{ kind: 'artifact', quote: '新测试跑通', ref: '_test_v30_spiral.mjs' }], t1 + 20_200));
  assert.equal(o.status, 'orbit');
  rings = spiralRings(o);
  assert.deepEqual(rings.map((x) => x.event), ['settle', 'reopen', 'settle', 'reopen']);
  assert.equal(rings[3].proof, 15, 'every ring keeps the proof count of that moment');
  assert.equal(heatCeiling(o), MAX_HEAT + 4 * SPIRAL_HEAT_STEP);

  // 第三圈落地后带新证据改写：一次 refine 从地形卷回轨道，只加一道新圈；旧说法仍在旧圈和 refineHistory。
  for (let i = 1; i <= 5; i += 1) await store.withWrite(() => store.revisit(id, t1 + 30_000 + i * 1000));
  assert.equal(o.status, 'terrain');
  const beforeRefine = o.text;
  r = await store.withWrite(() => store.refine(id, {
    text: '落地不是终点，是下一圈带着旧话继续长。',
    why: '把终点改成继续长',
    evidence: proof('改写时的新原话'),
  }, t1 + 40_000));
  assert.equal(r.ok, true);
  assert.equal(o.status, 'orbit');
  assert.equal(o.visits, 0, 'refine from terrain reopens it like any other fresh proof');
  rings = spiralRings(o);
  assert.equal(rings.length, 6);
  assert.deepEqual({ event: rings[5].event, from: rings[5].from, to: rings[5].to }, { event: 'refine', from: 'terrain', to: 'orbit' });
  assert.equal(rings[5].text, '落地不是终点，是下一圈带着旧话继续长。');
  assert.equal(rings[4].text, beforeRefine, 'older ring keeps the old wording verbatim');
  assert.equal(o.refineHistory.length, 1);
  assert.equal(heatCeiling(o), MAX_HEAT + 6 * SPIRAL_HEAT_STEP);

  // 改写旧账不再截断：超过 10 次也每一版都在；每改一次就是新的一圈。
  await store.withWrite(() => store.recall('', 50, t1 + 41_000, { rehearse: true }));
  for (let i = 1; i <= 12; i += 1) {
    r = await store.withWrite(() => store.refine(id, {
      text: `螺旋版本 ${i}：旧话不删，只往前改写。`,
      why: `第 ${i} 次改写`,
      evidence: proof(`改写证据 ${i}`),
    }, t1 + 42_000 + i));
    assert.equal(r.ok, true);
  }
  assert.equal(o.refineHistory.length, 13, 'refine history is append-only, not cut at ten');
  assert.equal(o.refineHistory[0].before, beforeRefine);
  assert.equal(o.refineHistory[0].after, o.refineHistory[1]?.before);
  rings = spiralRings(o);
  assert.equal(rings.length, 18);
  assert.equal(rings.at(-1).event, 'refine');
  assert.equal(rings.at(-1).ceiling, MAX_HEAT + 18 * SPIRAL_HEAT_STEP);
  assert.equal(rings[5].text, '落地不是终点，是下一圈带着旧话继续长。', 'later refines never overwrite an old ring');
  assert.equal(spiralRings(dump().orbits.find((x) => x.id === o.id)).length, 18);
  assert.equal(store.stats(t1 + 43_000).rings, 18);
  assert.equal(store.stats(t1 + 43_000).reopened, 1);

  // 碎掉也是转圈：星云体带走旧话；旧证据不能重组，碎后的新正证据把它凝成地形，圈号继续往上。
  const t2 = t1 + 50_000;
  r = await store.withWrite(() => store.shatter(id, '新观察发现旧句把终点说死了', t2));
  assert.equal(r.ok, true);
  rings = spiralRings(o);
  assert.equal(rings.length, 19);
  assert.deepEqual({ event: rings.at(-1).event, from: rings.at(-1).from, to: rings.at(-1).to }, { event: 'shatter', from: 'orbit', to: 'nebula' });
  assert.match(rings.at(-1).why, /终点/);
  const afterShatter = o.text;
  r = await store.withWrite(() => store.reform(id, { text: '旧证据不该叫醒它' }, t2 + 100));
  assert.equal(r.ok, false);
  assert.equal(spiralRings(o).length, 19, 'blocked reform makes no ring');
  r = await store.withWrite(() => store.reform(id, {
    text: '带着碎后的新证据重新长出来：终点只是一处暂时停笔。',
    evidence: proof('碎后新长出的实跑结果', 'artifact'),
  }, t2 + 200));
  assert.equal(r.ok, true);
  assert.equal(o.status, 'terrain');
  rings = spiralRings(o);
  assert.equal(rings.length, 20);
  assert.deepEqual({ event: rings.at(-1).event, from: rings.at(-1).from, to: rings.at(-1).to }, { event: 'reform', from: 'nebula', to: 'terrain' });
  assert.equal(rings.at(-2).text, afterShatter, 'shatter ring keeps the wording from before reform');
  assert.equal(rings.at(-1).text, o.text);
  assert.equal(heatCeiling(o), MAX_HEAT + 20 * SPIRAL_HEAT_STEP);
  assert.equal(o.nebulaHistory.length, 1);
  assert.equal(o.reformCount, 1);

  // 同一句话再次被记起并捎来新正证据，也自动从地形托回轨道。
  const made2 = await store.withWrite(() => store.remember('同一句话也会再长一圈。', {
    q: 2, evidence: proof('第二条原证', 'artifact'),
  }, t2 + 1000));
  const o2 = made2.o;
  for (let i = 1; i <= 5; i += 1) await store.withWrite(() => store.revisit(`#${o2.id}`, t2 + 2000 + i * 1000));
  assert.equal(o2.status, 'terrain');
  const merged = await store.withWrite(() => store.remember('同一句话也会再长一圈。', {
    evidence: proof('同一句话又收到一条新原话'),
  }, t2 + 8000));
  assert.equal(merged.action, 'merge');
  assert.equal(o2.status, 'orbit');
  assert.deepEqual(spiralRings(o2).map((x) => x.event), ['settle', 'reopen']);
  assert.equal(o2.reopenCount, 1);

  // 读取旧账：没有 spiral 字段也能看、能热、能碎；第一次真实转折时才补上圈。
  const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v30-legacy-'));
  try {
    const legacy = createStore(legacyDir);
    const old = legacy.add('旧账没有螺旋字段，也仍然活着。', 2.5, t0);
    delete old.spiral;
    assert.equal(heatCeiling(old), MAX_HEAT);
    assert.deepEqual(legacy.view(old).spiral, { turns: 0, ceiling: MAX_HEAT, rings: [] });
    const b = legacy.shatter(`#${old.id}`, '旧话被新事顶住', t0 + 10);
    assert.equal(b.ok, true);
    assert.equal(spiralRings(old).length, 1);
    assert.equal(legacy.view(old).spiral.rings.length, 1);
  } finally {
    fs.rmSync(legacyDir, { recursive: true, force: true });
  }

  console.log('OK', JSON.stringify({ rings: spiralRings(o).length, ceiling: heatCeiling(o), q: Number(o.q.toFixed(3)) }));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
