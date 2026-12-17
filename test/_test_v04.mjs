import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createStore } from '../lib/store.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v04-'));
try {
  const store = createStore(dir);
  const t0 = Date.now() + 60_000;

  const made = await store.withWrite(() => store.remember(
    '旧想法：只要记住就不会丢。今天又拿出来看了一眼。',
    { q: 2, evidence: [{ kind: 'user', quote: '旧的凭据', ref: 'old' }] },
    t0,
  ));
  const id = made.o.id;
  const other = await store.withWrite(() => store.remember(
    '新观察：忘掉也是一种保存。',
    { q: 2 },
    t0 + 1,
  ));
  const otherId = other.o.id;
  assert.notEqual(id, otherId);

  const broke = await store.withWrite(() => store.shatter(`#${id}`, '被新观察顶住了', t0 + 1000));
  assert.equal(broke.ok, true);
  assert.equal(made.o.status, 'nebula');
  assert.equal(made.o.dueAt, null);
  assert.ok(made.o.nebulaFragments.length >= 2, 'shattered text should split into fragments');
  assert.equal(store.due(t0 + 1000).some((x) => x.id === id), false, 'nebula is not on a wake timer');
  assert.equal(store.view(made.o).status, 'nebula');

  const revisit = await store.withWrite(() => store.revisit(`#${id}`, t0 + 1500));
  assert.equal(revisit.ok, false, 'nebula cannot be revisited like an orbit');

  const linked = await store.withWrite(() => store.link(`#${id}`, `#${otherId}`, '互相顶着', t0 + 2000));
  assert.equal(linked.ok, true);
  assert.deepEqual(made.o.links.map((x) => x.id), [otherId]);
  assert.deepEqual(other.o.links.map((x) => x.id), [id]);
  assert.deepEqual(store.view(made.o).links, [otherId]);
  const linkedAgain = await store.withWrite(() => store.link(`#${id}`, `#${otherId}`, '', t0 + 2100));
  assert.match(linkedAgain.message, /已经牵着/);

  const blocked = await store.withWrite(() => store.reform(`#${id}`, { text: '只靠自己说想通了' }, t0 + 3000));
  assert.equal(blocked.ok, false, 'old proof cannot revive a nebula after it shattered');
  assert.equal(made.o.status, 'nebula');

  const selfOnly = await store.withWrite(() => store.reform(`#${id}`, {
    text: '自己说想通了',
    evidence: [{ kind: 'self', quote: '我觉得我想通了' }],
  }, t0 + 3500));
  assert.equal(selfOnly.ok, false, 'self talk is not positive proof');

  const reformed = await store.withWrite(() => store.reform(`#${id}`, {
    text: '旧想法换成：忘掉不是丢，是让它飞远；需要时自己会回来。',
    evidence: [{ kind: 'artifact', quote: '单测跑通', ref: '_test_v04.mjs' }],
  }, t0 + 4000));
  assert.equal(reformed.ok, true);
  assert.equal(made.o.status, 'terrain');
  assert.equal(made.o.reformCount, 1);
  assert.equal(made.o.nebulaHistory.length, 1);
  assert.match(made.o.nebulaHistory[0].text, /旧想法/);
  assert.match(made.o.nebulaHistory[0].why, /新观察/);
  assert.equal(made.o.dueAt, null);
  assert.equal(store.view(made.o).status, 'terrain');

  assert.equal(store.stats(t0 + 4000).nebula, 0);
  assert.equal(store.stats(t0 + 4000).terrain, 1);
  const audit = fs.readFileSync(store.auditFile, 'utf8').trim().split('\n').map(JSON.parse);
  for (const type of ['shatter', 'link', 'reform-blocked', 'reform']) {
    assert.ok(audit.some((x) => x.type === type), `missing audit ${type}`);
  }
  console.log('OK', JSON.stringify(store.view(made.o)));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
