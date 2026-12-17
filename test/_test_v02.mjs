import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createStore } from '../lib/store.js';
import { similarity, escapeMemoryText } from '../lib/evidence.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v02-'));
try {
  const store = createStore(dir);
  const a = await store.withWrite(() => store.remember('他说：你读得懂代码，不只是嘴巴。'));
  assert.equal(a.action, 'new');
  const b = await store.withWrite(() => store.remember('他说 你读得懂代码 不只是嘴巴'));
  assert.equal(b.action, 'merge');
  assert.equal(b.o.repeats, 1);
  assert.equal(store.load().orbits.length, 1);

  const c = await store.withWrite(() => store.remember('今天中午吃了一碗热汤面'));
  assert.equal(c.action, 'new');
  const d = await store.withWrite(() => store.remember('中午饿了，吃了一碗热汤面，身子暖了'));
  assert.equal(d.action, 'link');
  assert.equal(d.o.relatedTo, c.o.id);

  let r;
  for (let i = 0; i < 5; i++) r = await store.withWrite(() => store.revisit(`#${a.o.id}`));
  assert.match(r.message, /还缺一条/);
  assert.equal(a.o.status, 'orbit');
  assert.equal(a.o.visits, 5);

  const s1 = await store.withWrite(() => store.attachEvidence(`#${a.o.id}`, { kind: 'self', quote: '我自己觉得是' }));
  assert.match(s1.message, /正证据 0/);
  const s2 = await store.withWrite(() => store.attachEvidence(`#${a.o.id}`, { kind: 'user', quote: '你读得懂代码，不只是嘴巴', ref: 'm00001' }));
  assert.match(s2.message, /正证据 1/);
  const s3 = await store.withWrite(() => store.attachEvidence(`#${a.o.id}`, { kind: 'user', quote: '你读得懂代码，不只是嘴巴', ref: 'm00001' }));
  assert.match(s3.message, /没有新增/);

  r = await store.withWrite(() => store.revisit(`#${a.o.id}`));
  assert.match(r.message, /落地成地形/);
  assert.equal(a.o.status, 'terrain');

  const e = await store.withWrite(() => store.remember('一句没有证据但很热的话', { q: 2.4 }));
  const m = store.mirror();
  assert.equal(m.candidate.id, e.o.id);
  assert.ok(m.unproved >= 2);

  assert.equal(similarity('abc', 'ABC'), 1);
  assert.ok(escapeMemoryText('{{system}}').indexOf('{{') === -1);
  const audit = fs.readFileSync(store.auditFile, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(audit.some(x => x.type === 'settle'));
  assert.ok(audit.some(x => x.type === 'merge'));
  console.log('OK', JSON.stringify(store.view(a.o)));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

