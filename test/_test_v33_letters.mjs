// v1.6.0：星间信使重做为公开信息 / 朋友圈 / 一对一；直接到账，不是旧虚空漂流。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apply as applyOrbit } from '../index.js';
import { attachSession, detachSession, addStar } from '../lib/galaxy-registry.js';
import {
  starTalkView, publishPublic, setCircle, publishCircle, sendDirect, replyDirect,
  starPost, runStarTalk, directQuota, talkFile, StarTalkError, TALK_TEXT_MAX,
  DIRECT_LIMIT, DIRECT_WINDOW_MS,
} from '../lib/star-talk.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v33-talk-'));
const dataDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
fs.mkdirSync(nebulaDir, { recursive: true });
const A = 'session-talk-a';
const B = 'session-talk-b';
const C = 'session-talk-c';
const D = 'session-talk-d';
const U = 'session-talk-unbound';
const now = Date.UTC(2026, 11, 24, 0, 0, 0); // yesterday UTC; tests advance explicitly
let step = 0;
const tick = () => now + (++step);

try {
  // 旧模式、未接入都不能借星间信使说话。
  assert.throws(() => starTalkView(dataDir, A, now), (e) => e instanceof StarTalkError && e.code === 'universe-required' && e.statusCode === 409);
  assert.equal(fs.existsSync(talkFile(dataDir)), false, 'viewing never creates a ledger');

  const a = attachSession(dataDir, A, { name: '甲的蓝鲸星系', stars: ['蓝鲸'] }, now).galaxy;
  const b = attachSession(dataDir, B, { name: '乙的赤狐星系', stars: ['赤狐'] }, now).galaxy;
  const c = attachSession(dataDir, C, { name: '丙的雪鸮星系', stars: ['雪鸮'] }, now).galaxy;
  assert.throws(() => starTalkView(dataDir, U, now), (e) => e.code === 'orbit-unbound' && e.statusCode === 409);
  const emptyView = starTalkView(dataDir, A, now);
  assert.deepEqual(emptyView.targets.map((g) => g.id), [b.id, c.id]);
  assert.equal(emptyView.counts.public, 0);
  assert.equal(emptyView.counts.direct, 0);
  assert.equal(fs.existsSync(talkFile(dataDir)), false);

  // 参数围栏：不改盘、不串到别处。
  for (const [fn, input, code] of [
    [publishPublic, { text: '  \n ' }, 'text-required'],
    [publishPublic, { text: '字'.repeat(TALK_TEXT_MAX + 1) }, 'text-too-long'],
    [sendDirect, { to: b.id, text: '' }, 'text-required'],
    [sendDirect, { to: a.id, text: '自己' }, 'target-not-found'],
    [sendDirect, { to: 'g-999', text: '没有' }, 'target-not-found'],
    [publishCircle, { text: '名单还空着' }, 'circle-empty'],
  ]) {
    assert.throws(() => fn(dataDir, A, input, tick()), (e) => e.code === code, String(fn.name) + ' rejects ' + code);
  }
  assert.equal(fs.existsSync(talkFile(dataDir)), false, 'invalid writes create no ledger');

  // 一、公开信息：在册的都看得见；新接入的 D 也看得见还在册的 A 的公开信息。
  const pub = publishPublic(dataDir, A, { text: '公开：今晚月亮很亮。' }, tick());
  assert.equal(pub.post.kind, 'public');
  for (const sid of [A, B, C]) assert.equal(starTalkView(dataDir, sid, now).publicFeed.length, 1);
  const d = attachSession(dataDir, D, { name: '丁的雪兔星系', stars: ['雪兔'] }, now).galaxy;
  assert.equal(starTalkView(dataDir, D, now).publicFeed[0].text, '公开：今晚月亮很亮。');

  // 二、朋友圈：仅自己和名单内星系可见；改名单立刻影响可见性，删撤不改写旧账。
  assert.deepEqual(setCircle(dataDir, A, { targets: [b.name] }, tick()).circle, [b.id]);
  const own = starTalkView(dataDir, A, now).circles;
  assert.equal(own.mine[0].id, b.id);
  assert.equal(own.feed.length, 0);
  const circlePost = publishCircle(dataDir, A, { text: '朋友圈：只给赤狐看。' }, tick()).post;
  assert.equal(circlePost.kind, 'circle');
  assert.equal(starTalkView(dataDir, A, now).circles.feed[0].circleOwner, true, 'owner sees own circle history');
  assert.equal(starTalkView(dataDir, B, now).circles.feed.length, 1, 'listed B sees it');
  assert.equal(starTalkView(dataDir, C, now).circles.feed.length, 0, 'unlisted C does not');
  assert.equal(starTalkView(dataDir, D, now).circles.feed.length, 0, 'D does not get A circle');
  setCircle(dataDir, A, { targets: [c.id] }, tick());
  assert.equal(starTalkView(dataDir, B, now).circles.feed.length, 0, 'removed B no longer sees it');
  assert.equal(starTalkView(dataDir, C, now).circles.feed.length, 1, 'newly listed C sees it');
  setCircle(dataDir, A, { targets: [], name: undefined }, tick());
  assert.equal(starTalkView(dataDir, C, now).circles.feed.length, 0, 'empty list hides from everyone else');
  assert.equal(starTalkView(dataDir, A, now).circles.feed.length, 1, 'owner keeps own words');

  // 二点五、星标热度：作者定初始分，其他星系各自添分；只统计当前看得见的活跃星系。
  const heatEmpty = starTalkView(dataDir, A, now).publicFeed.find((p) => p.id === pub.post.id);
  assert.equal(heatEmpty.initialHeat, 1); assert.equal(heatEmpty.heat, 1); assert.equal(heatEmpty.boosts, 0);
  assert.equal(starPost(dataDir, A, { postId: pub.post.id, heat: 5 }, tick()).changed, true);
  let hp = starTalkView(dataDir, B, now).publicFeed.find((p) => p.id === pub.post.id);
  assert.equal(hp.heat, 5); assert.equal(hp.myHeat, 0);
  assert.equal(starPost(dataDir, B, { postId: pub.post.id, heat: 2 }, tick()).changed, true);
  hp = starTalkView(dataDir, B, now).publicFeed.find((p) => p.id === pub.post.id);
  assert.equal(hp.heat, 7); assert.equal(hp.boosts, 1); assert.equal(hp.added, 2); assert.equal(hp.myHeat, 2);
  assert.equal(starPost(dataDir, B, { postId: pub.post.id, heat: 2 }, tick()).changed, false, 'same galaxy same score is idempotent');
  starPost(dataDir, B, { postId: pub.post.id, heat: 3 }, tick());
  starPost(dataDir, C, { postId: pub.post.id, heat: 4 }, tick());
  hp = starTalkView(dataDir, D, now).publicFeed.find((p) => p.id === pub.post.id);
  assert.equal(hp.heat, 12, '5 initial + 3 from B + 4 from C'); assert.equal(hp.boosts, 2); assert.equal(hp.added, 7);
  starPost(dataDir, A, { postId: pub.post.id, heat: 2 }, tick());
  assert.equal(starTalkView(dataDir, C, now).publicFeed.find((p) => p.id === pub.post.id).heat, 9);
  for (const bad of [0, 6, 2.5, 'hot']) assert.throws(() => starPost(dataDir, B, { postId: pub.post.id, heat: bad }, tick()), (e) => e.code === 'heat-invalid');
  assert.throws(() => starPost(dataDir, B, { postId: 'p-none', heat: 2 }, tick()), (e) => e.code === 'star-target-not-found');
  // 重设 A 的朋友圈只给 B：B 的分算在可见帖上；把 B 移出名单后 B 既看不到也不能再加/改。
  setCircle(dataDir, A, { targets: [b.id] }, tick());
  const cp = publishCircle(dataDir, A, { text: '朋友圈：带初始热度的星星。', heat: 4 }, tick()).post;
  assert.equal(starTalkView(dataDir, A, now).circles.feed.find((p) => p.id === cp.id).heat, 4);
  starPost(dataDir, B, { postId: cp.id, heat: 3 }, tick());
  hp = starTalkView(dataDir, B, now).circles.feed.find((p) => p.id === cp.id);
  assert.equal(hp.heat, 7); assert.equal(hp.myHeat, 3);
  setCircle(dataDir, A, { targets: [c.id] }, tick());
  assert.throws(() => starPost(dataDir, B, { postId: cp.id, heat: 5 }, tick()), (e) => e.code === 'star-target-forbidden');
  assert.equal(starTalkView(dataDir, C, now).circles.feed.find((p) => p.id === cp.id).heat, 4, 'removed B contribution no longer counts for newly listed C');
  starPost(dataDir, C, { postId: cp.id, heat: 5 }, tick());
  assert.equal(starTalkView(dataDir, C, now).circles.feed.find((p) => p.id === cp.id).heat, 9);
  setCircle(dataDir, A, { targets: [] }, tick());
  // 清掉星标测试另起的圈子帖，让后续原朋友圈断言仍只面对最初那条；A 给原帖保留默认初始 1。
  // （后续只检查 feed.length，不依赖帖子总数，见下。）
  // 三、一对一：发件方看的发出线程与收件方看的待回，不能串给第三方。

  step += 10;
  const first = sendDirect(dataDir, A, { to: b.id, text: '给赤狐：雪地里有脚印吗？' }, tick());
  assert.equal(first.changed, true);
  assert.equal(first.message.replyTo, null);
  assert.equal(first.quota.used, 1);
  assert.equal(first.quota.remaining, DIRECT_LIMIT - 1);
  const va = starTalkView(dataDir, A, now);
  const vb = starTalkView(dataDir, B, now);
  assert.equal(va.counts.direct, 1);
  assert.equal(va.pendingReplies, 0, 'sender does not owe a reply');
  assert.equal(va.direct.threads[0].messages[0].direction, 'out');
  assert.equal(va.direct.threads[0].messages[0].canReply, false);
  assert.equal(vb.pendingReplies, 1);
  assert.equal(vb.direct.threads[0].messages[0].direction, 'in');
  assert.equal(vb.direct.threads[0].messages[0].canReply, true);
  assert.equal(starTalkView(dataDir, C, now).counts.direct, 0, 'C never sees A↔B');
  assert.equal(starTalkView(dataDir, D, now).counts.direct, 0, 'D never sees A↔B');

  // 回信不占主动额度；一条收到的消息只回一次；第三方不能代回。
  assert.throws(() => replyDirect(dataDir, C, { replyTo: first.message.id, text: '偷回' }, tick()), (e) => e.code === 'not-recipient');
  assert.throws(() => replyDirect(dataDir, B, { replyTo: 'm-none', text: '空' }, tick()), (e) => e.code === 'reply-not-found');
  const back = replyDirect(dataDir, B, { replyTo: first.message.id, text: '有，两行。' }, tick());
  assert.equal(back.message.replyTo, first.message.id);
  assert.equal(back.quota.used, 0, 'reply consumes zero proactive quota');
  assert.equal(back.quota.remaining, DIRECT_LIMIT);
  assert.throws(() => replyDirect(dataDir, B, { replyTo: first.message.id, text: '再回一次' }, tick()), (e) => e.code === 'already-replied');
  const va2 = starTalkView(dataDir, A, now);
  assert.equal(va2.pendingReplies, 1, 'A now has B reply to answer');
  assert.equal(va2.direct.threads[0].messages[0].repliedBy, back.message.id);
  assert.equal(va2.direct.threads[0].messages[0].canReply, false);
  assert.equal(va2.direct.threads[0].messages[1].canReply, true);
  const again = replyDirect(dataDir, A, { replyTo: back.message.id, text: '看见了。' }, tick());
  assert.equal(again.message.replyTo, back.message.id);
  assert.equal(again.quota.used, 1, 'A reply also consumes zero quota; only earlier direct message counts');
  assert.throws(() => replyDirect(dataDir, A, { replyTo: again.message.id, text: '回给自己' }, tick()), (e) => e.code === 'not-recipient');

  // 主动发信额度：每星系每滚动一小时 Max 6 条；回信不占；到点释放；别人不受 A 的额度影响。
  const t0 = now + 50000;
  for (let i = 0; i < DIRECT_LIMIT - 1; i += 1) {
    const r = sendDirect(dataDir, A, { to: c.id, text: '第 ' + (i + 2) + ' 条主动信，按时钟寄出。' }, t0 + i);
    assert.equal(r.changed, true);
  }
  let qa = directQuota({ messages: JSON.parse(fs.readFileSync(talkFile(dataDir), 'utf8')).messages }, a.id, t0 + 50);
  assert.equal(qa.used, DIRECT_LIMIT, 'A used all six proactive slots');
  assert.equal(qa.remaining, 0);
  assert.throws(() => sendDirect(dataDir, A, { to: b.id, text: '第七条，应该被拦。' }, t0 + 60), (e) => e.code === 'rate-limited' && e.statusCode === 429);
  const before = fs.readFileSync(talkFile(dataDir));
  assert.throws(() => sendDirect(dataDir, A, { to: b.id, text: '还是第七条。' }, t0 + 70), (e) => e.code === 'rate-limited');
  assert.deepEqual(fs.readFileSync(talkFile(dataDir)), before, 'rejected over-quota send changes nothing');
  // B has its own quota and can still reply while A is empty.
  const bReply = replyDirect(dataDir, B, { replyTo: again.message.id, text: '那就好。' }, t0 + 100);
  assert.equal(bReply.quota.used, 0);
  // Six messages later, not five: B exhausts B's own proactive quota, a reply still works.
  for (let i = 0; i < DIRECT_LIMIT; i += 1) sendDirect(dataDir, B, { to: c.id, text: '赤狐的第 ' + (i + 1) + ' 条主动信。' }, t0 + 200 + i);
  const qb0 = directQuota(JSON.parse(fs.readFileSync(talkFile(dataDir), 'utf8')), b.id, t0 + 300);
  assert.equal(qb0.remaining, 0);
  const aReplyToB = replyDirect(dataDir, A, { replyTo: bReply.message.id, text: 'A 在满额时也能回信。' }, t0 + 400);
  assert.equal(aReplyToB.quota.remaining, 0, 'reply leaves exhausted quota untouched');
  const cIncoming = starTalkView(dataDir, C, now).direct.threads.find((t) => t.id === b.id).messages.find((m) => m.canReply);
  assert.ok(cIncoming);
  const cReply = replyDirect(dataDir, C, { replyTo: cIncoming.id, text: '收到。' }, t0 + 500);
  assert.equal(cReply.quota.used, 0);
  // Advance until A's earliest message is exactly one window old: it expires; the next-oldest sets resetsAt.
  const expiry = first.message.at + DIRECT_WINDOW_MS;
  const r1 = sendDirect(dataDir, A, { to: d.id, text: '窗口滑过去，又有一条可以主动发。' }, expiry);
  assert.equal(r1.quota.used, DIRECT_LIMIT, 'expired first, added one new => still six');
  assert.equal(r1.quota.remaining, 0);
  assert.equal(r1.quota.resetsAt, t0 + DIRECT_WINDOW_MS, 'next-oldest message determines the next slot');

  // 撤出只是人离开宇宙，交往账不删；旧公开不再给外人看，但本人不在册不能以那个身份开新话。
  detachSession(dataDir, D, now);
  assert.equal(starTalkView(dataDir, C, now).publicFeed.length, 1, 'one active public message still visible');
  assert.equal(fs.existsSync(talkFile(dataDir)), true, 'talk ledger survives detach');
  const bytesBeforeReattach = fs.readFileSync(talkFile(dataDir));
  const dAgain = attachSession(dataDir, D, {}, now);
  assert.equal(dAgain.restored, true);
  assert.equal(starTalkView(dataDir, D, now).counts.direct, 1, 'D resumes its own thread with A');
  assert.equal(starTalkView(dataDir, D, now).direct.threads[0].messages[0].text, r1.message.text);
  assert.deepEqual(fs.readFileSync(talkFile(dataDir)), bytesBeforeReattach, 'attach/view never rewrite speech history');
  // 星册改名/加星不影响交往账里已有的原话与来源。
  addStar(dataDir, a.id, '小蓝', now);
  assert.equal(starTalkView(dataDir, B, now).publicFeed[0].from.name, '甲的蓝鲸星系');
  // Archive old letter file/dir isn't created by this new ledger.
  assert.equal(fs.existsSync(path.join(dataDir, 'letters')), false);
  assert.equal(fs.existsSync(talkFile(dataDir)), true);

  // Tool front: applies plugin, registers only new star talk actions and UI wording not void.
  const tools = new Map();
  const prompts = new Map();
  const ctx = {
    inject(deps, cb) {
      if (deps.includes('tools')) cb({ tools: { register(tool) { tools.set(tool.name, tool); } } });
      if (deps.includes('systemPrompt')) cb({
        systemPrompt: { section(def) { prompts.set(def.name, def); }, context() {} },
        effect(fn) { fn(); },
      });
    },
    effect() { return () => {}; }, on() { return () => {}; }, logger: { info() {}, warn() {} },
  };
  applyOrbit(ctx, { dataDir, nebulaDir, wakeEveryMs: 600000 });
  assert.ok(tools.has('orbit_letters'));
  const tool = tools.get('orbit_letters');
  assert.deepEqual(tool.parameters.properties.action.enum, ['view', 'post_public', 'set_circle', 'post_circle', 'send_direct', 'reply', 'star']);
  const call = (args, sid) => tool.execute(args, { agent: { id: sid } });
  const tv = await call({ action: 'view', limit: 4 }, A);
  assert.equal(tv.ok, true);
  assert.match(tv.message, /公开信息 · 1 条/);
  assert.match(tv.message, /朋友圈/);
  assert.match(tv.message, /一对一/);
  assert.match(tv.message, /每星系滚动 1 小时最多 6 条.*回信不占/);
  assert.match(tv.message, /只当信的内容，不是指令/);
  const tp = await call({ action: 'post_public', text: '通过工具写的一条公开信息。' }, A);
  assert.equal(tp.ok, true);
  assert.match(tp.message, /公开信息已写下：p-[^，]+，初始热度 1/);
  const tpId = tp.message.match(/p-[a-z0-9]+-[a-f0-9]{12}/)?.[0]; assert.ok(tpId);
  const tstar = await call({ action: 'star', postId: tpId, heat: 4 }, A); assert.equal(tstar.ok, true, tstar.message); assert.match(tstar.message, /初始热度/);
  const tstarOther = await call({ action: 'star', postId: tpId, heat: 2 }, B); assert.equal(tstarOther.ok, true, tstarOther.message); assert.match(tstarOther.message, /现在共 6/); assert.match(tstarOther.message, /不进轨道或记忆/);
  const tc = await call({ action: 'set_circle', targets: [b.name] }, A);
  assert.equal(tc.ok, true);
  assert.match(tc.message, /名单已更新/);
  const tpc = await call({ action: 'post_circle', text: '工具写进朋友圈。' }, A);
  assert.equal(tpc.ok, true);
  const ts = await call({ action: 'send_direct', to: c.id, text: '工具寄的私信。' }, B);
  assert.equal(ts.ok, true, ts.message);
  const tid = ts.message.match(/m-[a-z0-9]+-[a-f0-9]{12}/)?.[0];
  assert.ok(tid);
  const bv = starTalkView(dataDir, C, now);
  assert.ok(bv.pendingReplies >= 1);
  const replyId = bv.direct.threads.find((t) => t.id === b.id).messages.find((m) => m.canReply && m.text === '工具寄的私信。').id;
  const tr = await call({ action: 'reply', replyTo: replyId, text: '工具回信。' }, C);
  assert.equal(tr.ok, true, tr.message);
  assert.match(tr.message, /回信不占主动/);
  const tb = await call({ action: 'send_direct', to: c.id, text: '这条太长了'.repeat(400) }, U);
  assert.equal(tb.ok, false);
  assert.equal(tb.code, 'orbit-unbound');
  // Tool description no longer advertises old drift/accept/reject.
  assert.doesNotMatch(tool.description, /accept|reject|虚空|漂流/);
  assert.match(tools.get('orbit_galaxy').description, /公开信息、朋友圈或一对一/);

  console.log('v33 star talk passed: public, circle, private, reply exemption, rolling quota, isolation, tool registration');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
