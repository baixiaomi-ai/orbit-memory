// v1.6.0：星间信使 HTTP 路由——公开/朋友圈/一对一、只动 star-talk，不改任何星系记忆账。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { apply as applyView } from '../view.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v34-talk-'));
const dataDir = path.join(root, 'orbit');
const routes = new Map();
const connection = { admit() { return { peer: { id: 'local-test' } }; } };
const server = {
  register(route) { routes.set(route.path, route.handler); return () => routes.delete(route.path); },
};
function makeContext() {
  return {
    inject(names, callback) {
      if (names.includes('webServer') || names.includes('connection.authentication')) callback(makeContext());
    },
    effect(setup) { const dispose = setup(); return typeof dispose === 'function' ? dispose : undefined; },
    get(name) {
      if (name === 'webServer') return server;
      if (name === 'connection') return connection;
      throw new Error('missing service ' + name);
    },
  };
}
applyView(makeContext(), { dataDir, worldDir: path.join(root, 'world'), skyAccessFile: path.join(root, 'sky', 'access.jsonl') });

const BASE = '/api/dsh-orbit-view/';
async function call(route, { method = 'GET', body, rawBody } = {}) {
  const target = BASE + route;
  const handler = routes.get(target.split('?')[0]);
  assert.equal(typeof handler, 'function', 'route is registered: ' + route);
  const payload = rawBody !== undefined ? rawBody : (body === undefined ? undefined : JSON.stringify(body));
  const req = Readable.from(payload === undefined ? [] : [Buffer.from(payload)]);
  req.method = method;
  req.url = target;
  req.headers = {
    host: '127.0.0.1:63106', origin: 'http://127.0.0.1:63106', accept: 'application/json',
    ...(payload === undefined ? {} : { 'content-type': 'application/json' }),
  };
  req.socket = { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' };
  let status = 0;
  let text = '';
  const res = { writeHead(code) { status = code; }, end(value) { text = String(value ?? ''); } };
  await handler(req, res);
  return { status, body: JSON.parse(text) };
}

try {
  const A = 'session-talk-view-a';
  const B = 'session-talk-view-b';
  const C = 'session-talk-view-c';
  const D = 'session-talk-view-d';
  const letters = (sid) => 'letters?session=' + encodeURIComponent(sid);
  const post = (body) => call('letters', { method: 'POST', body });

  assert.equal(typeof routes.get(BASE + 'letters'), 'function');
  assert.equal((await call('letters')).status, 400);
  const oldMode = await call(letters(A));
  assert.equal(oldMode.status, 409);
  assert.equal(oldMode.body.code, 'universe-required');
  const attach = (sid, name, star) => call('access', { method: 'POST', body: { action: 'attach', sessionId: sid, name, stars: [star] } });
  const createdA = await attach(A, '蓝鲸的公开星系', '蓝鲸');
  const createdB = await attach(B, '赤狐的朋友圈星系', '赤狐');
  assert.equal(createdA.status, 200);
  assert.equal(createdB.status, 200);
  const gA = createdA.body.galaxy.id;
  const gB = createdB.body.galaxy.id;

  const denied = await call(letters(C));
  assert.equal(denied.status, 409);
  assert.equal(denied.body.code, 'orbit-unbound');
  const deniedPost = await post({ action: 'post_public', sessionId: C, text: '借名的公开话' });
  assert.equal(deniedPost.status, 409);
  assert.equal(deniedPost.body.code, 'orbit-unbound');

  const opened = await call(letters(A));
  assert.equal(opened.status, 200, JSON.stringify(opened.body));
  assert.equal(opened.body.ok, true);
  assert.equal(opened.body.galaxy.id, gA);
  assert.deepEqual(opened.body.targets.map((g) => g.id), [gB]);
  assert.deepEqual(opened.body.counts, { public: 0, circle: 0, direct: 0, threads: 0 });
  assert.equal(opened.body.quota.limit, 6);
  assert.equal(opened.body.pendingReplies, 0);
  assert.equal(fs.existsSync(path.join(dataDir, 'star-talk', 'space.json')), false, 'GET never writes talk ledger');

  // 设置一份轨道账哨兵：整段星间往来都不能动它。
  const ledgerA = path.join(dataDir, 'galaxies', gA, 'orbits.json');
  const ledgerB = path.join(dataDir, 'galaxies', gB, 'orbits.json');
  const sentinelA = Buffer.from('{"sentinel":"A","note":"不受星间信使影响"}');
  const sentinelB = Buffer.from('{"sentinel":"B","note":"不受星间信使影响"}');
  fs.mkdirSync(path.dirname(ledgerA), { recursive: true });
  fs.mkdirSync(path.dirname(ledgerB), { recursive: true });
  fs.writeFileSync(ledgerA, sentinelA);
  fs.writeFileSync(ledgerB, sentinelB);

  const empty = await post({ action: 'post_public', sessionId: A, text: ' \n ' });
  assert.equal(empty.status, 400);
  assert.equal(empty.body.code, 'text-required');
  assert.equal((await post({ action: 'steal', sessionId: A })).body.code, 'unknown-action');
  const malformed = await call('letters', { method: 'POST', rawBody: '{broken' });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.body.code, 'invalid-json');
  assert.equal((await call(letters(A), { method: 'PUT' })).status, 405);
  assert.equal(fs.existsSync(path.join(dataDir, 'star-talk', 'space.json')), false, 'invalid requests write nothing');

  // 公开信息：所有在册可见。
  const public1 = await post({ action: 'post_public', sessionId: A, text: '公开：月亮今晚很亮。' });
  assert.equal(public1.status, 200, JSON.stringify(public1.body));
  assert.equal(public1.body.action, 'post_public');
  assert.equal(public1.body.view.publicFeed[0].text, '公开：月亮今晚很亮。');
  assert.equal(public1.body.view.publicFeed[0].from.id, undefined);
  assert.equal(public1.body.view.publicFeed[0].from.galaxyId, gA);
  assert.equal(public1.body.registry, undefined, 'registry internals not returned');
  const openedB = await call(letters(B));
  assert.equal(openedB.body.counts.public, 1);
  assert.equal(openedB.body.publicFeed[0].from.name, '蓝鲸的公开星系');

  // 朋友圈：名单只由自己设；只对名单里的在册星系显示。
  const circle = await post({ action: 'set_circle', sessionId: A, targets: [gB] });
  assert.equal(circle.status, 200);
  assert.deepEqual(circle.body.circle, [gB]);
  assert.deepEqual(circle.body.view.circles.mine, [{ id: gB, name: '赤狐的朋友圈星系' }]);
  const cp = await post({ action: 'post_circle', sessionId: A, text: '朋友圈：只给赤狐看。' });
  assert.equal(cp.status, 200);
  assert.equal(cp.body.action, 'post_circle');
  assert.equal((await call(letters(B))).body.circles.feed[0].text, '朋友圈：只给赤狐看。');
  const createdD = await attach(D, '雪兔的旁观星系', '雪兔');
  const gD = createdD.body.galaxy.id;
  assert.equal((await call(letters(D))).body.counts.public, 1, 'new active D sees public');
  assert.equal((await call(letters(D))).body.counts.circle, 0, 'D does not see A circle');
  const changed = await post({ action: 'set_circle', sessionId: A, targets: [gD] });
  assert.equal(changed.status, 200);
  assert.equal((await call(letters(B))).body.counts.circle, 0, 'removed B loses visibility');
  assert.equal((await call(letters(D))).body.counts.circle, 1, 'newly listed D can see');
  const notMine = await post({ action: 'set_circle', sessionId: D, targets: ['不存在'] });
  assert.equal(notMine.status, 404);
  assert.equal(notMine.body.code, 'target-not-found');

  // 一对一：直接到账，只有双方看得到，收方可以回复且不占额度。
  const sent = await post({ action: 'send_direct', sessionId: A, to: gB, text: '私信：你那边下雪了吗？' });
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  assert.equal(sent.body.action, 'send_direct');
  assert.equal(sent.body.message.replyTo, null);
  assert.equal(sent.body.quota.used, 1);
  assert.equal(sent.body.view.counts.direct, 1);
  assert.equal(sent.body.view.pendingReplies, 0);
  const id1 = sent.body.message.id;
  const vb = (await call(letters(B))).body;
  assert.equal(vb.pendingReplies, 1);
  assert.equal(vb.direct.threads[0].id, gA);
  assert.equal(vb.direct.threads[0].messages[0].text, '私信：你那边下雪了吗？');
  assert.equal(vb.direct.threads[0].messages[0].canReply, true);
  assert.equal((await call(letters(D))).body.counts.direct, 0, 'third galaxy sees nothing');
  const reply = await post({ action: 'reply', sessionId: B, replyTo: id1, text: '回了：下了一点。' });
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  assert.equal(reply.body.action, 'reply');
  assert.equal(reply.body.message.replyTo, id1);
  assert.equal(reply.body.quota.used, 0);
  assert.equal(reply.body.view.pendingReplies, 0);
  assert.equal(reply.body.view.direct.threads.find((t) => t.id === gA).messages.find((m) => m.id === id1).repliedBy, reply.body.message.id);
  assert.equal((await call(letters(D))).body.counts.direct, 0, 'third never sees reply');
  const dup = await post({ action: 'reply', sessionId: B, replyTo: id1, text: '再回一次。' });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'already-replied');
  const wrongReply = await post({ action: 'reply', sessionId: D, replyTo: id1, text: '偷回。' });
  assert.equal(wrongReply.status, 403);
  assert.equal(wrongReply.body.code, 'not-recipient');

  // 主动发信第 7 条限流 429，回信不占额度；滚动一小时有界。
  const quotaIds = [];
  for (let i = 2; i <= 6; i += 1) {
    const r = await post({ action: 'send_direct', sessionId: A, to: gD, text: '第 ' + i + ' 条主动信。' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    quotaIds.push(r.body.message.id);
    assert.equal(r.body.quota.used, i);
  }
  const over = await post({ action: 'send_direct', sessionId: A, to: gB, text: '第七条主动信，应该被拦。' });
  assert.equal(over.status, 429);
  assert.equal(over.body.code, 'rate-limited');
  assert.match(over.body.message, /6 条.*1 小时|1 小时.*6 条/);
  assert.equal((await call(letters(A))).body.quota.remaining, 0);
  // A 的主动额度已满，仍能回 B 之前寄来的私信；回信不占那六条。
  const va2 = (await call(letters(A))).body;
  const lastFromB = va2.direct.threads.find((t) => t.id === gB).messages.filter((m) => m.canReply).at(-1);
  assert.ok(lastFromB);
  const reply2 = await post({ action: 'reply', sessionId: A, replyTo: lastFromB.id, text: '满额也能回信，不占主动额度。' });
  assert.equal(reply2.status, 200, JSON.stringify(reply2.body));
  assert.equal(reply2.body.quota.used, 6);
  assert.equal(reply2.body.quota.remaining, 0);

  // 哨兵未变：整个星间信使只动自己的一本账。
  assert.deepEqual(fs.readFileSync(ledgerA), sentinelA);
  assert.deepEqual(fs.readFileSync(ledgerB), sentinelB);
  assert.equal(fs.existsSync(path.join(dataDir, 'weather-state.json')), false);
  assert.equal(fs.existsSync(path.join(dataDir, 'letters')), false);
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'star-talk', 'space.json'), 'utf8'));
  assert.equal(saved.version, 1);
  assert.equal(saved.posts.length, 2);
  assert.equal(saved.messages.length, 8);
  assert.deepEqual(saved.circles[gA], [gD]);

  console.log('v34 star talk view passed: HTTP three layers, visibility, reply exemption, 429 quota, ledger isolation');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
