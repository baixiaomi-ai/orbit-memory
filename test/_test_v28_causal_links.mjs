// v0.23.0：牵连之外，记下谁把谁往前推（cause）与后话纠正旧话（corrects）。
// 线有方向，故事仍是自己认下的理由，不冒充正证据；旧的无类型牵连照常能走。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v28-'));
try {
  const store = createStore(dir);
  const now = Date.now();
  const vw = (id) => store.view(store.find(`#${id}`));
  const mk = async (text, q = 1.5) => (await store.withWrite(() => store.remember(text, { q }, now))).o.id;
  const rain = await mk('琥珀灯塔亮起');
  const umbrella = await mk('潮汐信标回响');
  const correction = await mk('银杏邮局开门');
  const oldline = await mk('纸船停在岸边');

  const cause = await store.withWrite(() => store.link(`#${rain}`, `#${umbrella}`, '灯塔亮起才看见潮汐信标', now, 'cause'));
  assert.equal(cause.ok, true);
  assert.match(cause.message, /因果/);
  assert.match(cause.message, /灯塔亮起才看见潮汐信标/);

  const ra = vw(rain);
  const rb = vw(umbrella);
  assert.deepEqual(ra.links, [umbrella]);
  assert.deepEqual(rb.links, [rain]);
  assert.equal(ra.linkDetails[0].relation, 'cause');
  assert.equal(ra.linkDetails[0].role, 'from');
  assert.equal(ra.linkDetails[0].why, '灯塔亮起才看见潮汐信标');
  assert.equal(rb.linkDetails[0].relation, 'cause');
  assert.equal(rb.linkDetails[0].role, 'to');
  assert.equal(ra.linkDetails[0].at, now);

  const wrong = await store.withWrite(() => store.link(`#${rain}`, `#${correction}`, '', now, 'cause'));
  assert.equal(wrong.ok, false);
  assert.match(wrong.message, /因果线要写 why/);
  const wrong2 = await store.withWrite(() => store.link(`#${rain}`, `#${correction}`, '', now, 'corrects'));
  assert.equal(wrong2.ok, false);
  assert.match(wrong2.message, /纠正线要写 why/);
  const unknown = await store.withWrite(() => store.link(`#${rain}`, `#${correction}`, '随便', now, 'because'));
  assert.equal(unknown.ok, false);
  assert.match(unknown.message, /不认识的线类型/);
  const self = await store.withWrite(() => store.link(`#${rain}`, `#${rain}`, '自己', now, 'cause'));
  assert.equal(self.ok, false);
  assert.equal(vw(rain).links.length, 1, '失败不留下半条线');

  const fix = await store.withWrite(() => store.link(`#${correction}`, `#${rain}`, '后来说清不是灯塔照亮的', now + 1, 'corrects'));
  assert.equal(fix.ok, true);
  assert.match(fix.message, /纠正/);
  const rc = vw(correction);
  assert.equal(rc.linkDetails[0].relation, 'corrects');
  assert.equal(rc.linkDetails[0].role, 'from');
  const ra2 = vw(rain);
  assert.equal(ra2.linkDetails.find((x) => x.id === correction).role, 'to');
  assert.equal(ra2.links.length, 2);

  // 旧写法（不传 relation）仍然是双向牵连，不带方向。
  const legacy = await store.withWrite(() => store.link(`#${rain}`, `#${oldline}`, '旧理由', now));
  assert.equal(legacy.ok, true);
  const old = vw(oldline);
  assert.equal(old.linkDetails[0].relation, undefined);
  assert.equal(old.linkDetails[0].role, undefined);
  assert.equal(old.linkDetails[0].why, '旧理由');
  assert.ok(old.links.includes(rain));

  // 走线仍两边都走；原因是当时写下的 why。
  const walked = store.recall('琥珀 灯塔', 5, now, { rehearse: false, walk: 1 });
  assert.equal(walked[0].id, rain);
  assert.ok(walked.some((o) => o.id === umbrella && o.walkFrom === rain && o.walkWhy === '灯塔亮起才看见潮汐信标'));
  assert.ok(walked.some((o) => o.id === oldline && o.walkFrom === rain && o.walkWhy === '旧理由'));

  // 因果/纠正不是正证据：落地规则不受影响。
  const v = vw(correction);
  assert.equal(v.status, 'orbit');
  assert.equal(v.proof, 0);
  assert.ok(Array.isArray(store.find(`#${correction}`).evidence) && store.find(`#${correction}`).evidence.length === 0);

  // 线还得过落盘。
  const again = createStore(dir);
  assert.equal(again.view(again.find(`#${rain}`)).linkDetails.find((x) => x.id === umbrella).relation, 'cause');
  assert.equal(again.view(again.find(`#${rain}`)).linkDetails.find((x) => x.id === umbrella).role, 'from');

  console.log('orbit v28 causal links: ok');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
