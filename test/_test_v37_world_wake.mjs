// v1.7.0：每星系自己的世界（天气/季节）+ 一对一来信真正唤醒收件会话。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { apply as applyView } from '../view.js';
import { apply as applyOrbit } from '../index.js';
import { attachSession, galaxyDataDir } from '../lib/galaxy-registry.js';
import { pendingDirectWakes, markDirectWakes, runStarTalk } from '../lib/star-talk.js';
import { GALAXY_WORLD_FILE, seasonAt, worldWeatherFromOrbit, syncGalaxyWorld, readGalaxyWorld, hostedWorldIdFor } from '../lib/galaxy-world.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v37-world-wake-'));
const dataDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
fs.mkdirSync(nebulaDir, { recursive: true });
const A = 'session-world-wake-a';
const B = 'session-world-wake-b';
const U = 'session-world-wake-unbound';
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const disposers = [];
const noop = () => {};
let tickWake = null;
const realSetInterval = global.setInterval;
const realClearInterval = global.clearInterval;

try {
  // ---- 1) 纯世界账：季节按真实月份，天气由这个星系自己的轨道情绪推来，各写各的。 ----
  assert.equal(seasonAt(Date.UTC(2026, 2, 1, 0, 0)).key, 'spring');
  assert.equal(seasonAt(Date.UTC(2026, 5, 1, 0, 0)).key, 'summer');
  assert.equal(seasonAt(Date.UTC(2026, 8, 1, 0, 0)).key, 'autumn');
  assert.equal(seasonAt(Date.UTC(2026, 11, 1, 0, 0)).key, 'winter');
  assert.equal(worldWeatherFromOrbit('小雨').kind, 'rain');
  assert.equal(worldWeatherFromOrbit('晴', 'rain').kind, 'rain');
  assert.equal(worldWeatherFromOrbit('小雪').kind, 'cloudy');
  assert.equal(worldWeatherFromOrbit('薄雾').kind, 'cloudy');
  assert.equal(worldWeatherFromOrbit('晴').kind, 'sunny');

  const fixedW = Date.UTC(2026, 11, 25, 4, 0);
  const attA = attachSession(dataDir, A, { name: '白小米的家', stars: ['白小米'] }, fixedW);
  const attB = attachSession(dataDir, B, { name: '白小满的家', stars: ['白小满'] }, fixedW);
  const gA = attA.galaxy.id;
  const gB = attB.galaxy.id;
  const dirA = galaxyDataDir(dataDir, gA);
  const dirB = galaxyDataDir(dataDir, gB);
  assert.equal(fs.existsSync(path.join(dirA, GALAXY_WORLD_FILE)), true);
  assert.equal(fs.existsSync(path.join(dirB, GALAXY_WORLD_FILE)), true);
  const worldA0 = readJson(path.join(dirA, GALAXY_WORLD_FILE));
  const worldB0 = readJson(path.join(dirB, GALAXY_WORLD_FILE));
  assert.equal(worldA0.galaxyId, gA);
  assert.equal(worldB0.galaxyId, gB);
  assert.equal(worldA0.weather.kind, 'sunny');
  assert.equal(worldA0.season.key, 'winter');
  syncGalaxyWorld(dirA, attA.galaxy, { orbitLabel: '小雨', source: 'mood-weather' }, fixedW + 1000);
  const worldA1 = readJson(path.join(dirA, GALAXY_WORLD_FILE));
  assert.equal(worldA1.weather.kind, 'rain');
  assert.equal(worldA1.weather.text, '雨');
  assert.deepEqual(readJson(path.join(dirB, GALAXY_WORLD_FILE)), worldB0, '甲世界的雨一点没下到乙');
  const unchanged = syncGalaxyWorld(dirA, attA.galaxy, { orbitLabel: '小雨', source: 'mood-weather' }, fixedW + 2000);
  assert.equal(unchanged.changed, false, '同一种天气不反复重写世界账');
  assert.equal(hostedWorldIdFor(attA.galaxy), 'default');
  assert.equal(hostedWorldIdFor(attB.galaxy), 'world');
  const attC = attachSession(dataDir, 'session-world-wake-c', { name: '白泽的家', stars: ['白泽'] }, fixedW);
  assert.equal(hostedWorldIdFor(attC.galaxy), 'baize', '白泽的家接进真正为它开的世界实例');
  const attD = attachSession(dataDir, 'session-world-wake-d', { name: '旅人的家', stars: ['旅人'] }, fixedW);
  assert.equal(hostedWorldIdFor(attD.galaxy), null, '还没开世界的星系不冒充别人的小屋');
  assert.equal(readGalaxyWorld(dirA, attA.galaxy).galaxyId, gA);

  // ---- 2) 真正装起插件：信到收件箱后，只有下一圈投递成功才盖章，不重复叫醒。 ----
  const tools = new Map();
  const sections = new Map();
  const keepEffect = (fn) => { try { const d = fn(); if (typeof d === 'function') disposers.push(d); return d; } catch { return noop; } };
  const ctx = {
    inject(deps, cb) {
      const scoped = {
        tools: { register(tool) { tools.set(tool.name, tool); } },
        systemPrompt: { section(def) { sections.set(def.name, def); return noop; }, context(def) { sections.set(def.name, def); return noop; } },
        effect(fn) { return keepEffect(fn); },
      };
      cb(scoped);
    },
    effect(fn) { return keepEffect(fn); },
    on() { return noop; },
    logger: { info() {}, warn() {} },
  };
  const timers = [];
  global.setInterval = (fn, ms) => { const h = { fn, ms }; timers.push(h); if (ms >= 15000) tickWake = fn; return h; };
  global.clearInterval = noop;
  try { applyOrbit(ctx, { dataDir, nebulaDir, worldDir: path.join(root, 'world'), skyAccessFile: path.join(root, 'sky', 'access.jsonl'), wakeEveryMs: 600_000 }); }
  finally { global.setInterval = realSetInterval; global.clearInterval = realClearInterval; }
  assert.equal(typeof tickWake, 'function', 'wake timer was registered');
  const call = (name, args, sid) => tools.get(name).execute(args, { agent: { id: sid } });
  const prompt = (sid, agent) => sections.get('orbit:due-memories').text({ agent: agent || { id: sid }, session: { id: sid } });

  const deliveredA = [];
  let failAOnce = false;
  const agentA = { id: A, followup(message) { if (failAOnce) { failAOnce = false; throw new Error('故意没投到'); } deliveredA.push(message); } };
  const deliveredB = [];
  const agentB = { id: B, followup(message) { deliveredB.push(message); } };
  prompt(A, agentA);
  prompt(B, agentB);
  const talkA0 = runStarTalk(dataDir, A, 'view').view;
  const talkB0 = runStarTalk(dataDir, B, 'view').view;
  const sent = await call('orbit_letters', { action: 'send_direct', to: talkB0.galaxy.id, text: '下雪了，记得把手套戴上。' }, A);
  assert.equal(sent.ok, true, sent.message);
  assert.match(sent.message, /唤醒|叫醒/, 'tool explains the recipient gets a wake, not a memory write');
  assert.equal(talkA0.quota.used, 0);
  assert.equal(deliveredB.length, 0, 'sending alone does not synchronously run the tick');
  let pending = pendingDirectWakes(dataDir);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].sessionId, B);
  assert.equal(pending[0].toGalaxyId, gB);
  assert.equal(pending[0].from.galaxyId, gA);
  assert.match(pending[0].text, /手套/);
  const firstId = pending[0].id;
  tickWake();
  for (let i = 0; i < 120 && deliveredB.length === 0; i += 1) await new Promise((r) => setTimeout(r, 20));
  assert.equal(deliveredB.length, 1, 'recipient conversation received one wake');
  assert.equal(deliveredA.length, 0, 'sender was not woken by its own outgoing letter');
  const wakeText = deliveredB[0].content.map((b) => b.text || '').join('\n');
  assert.match(wakeText, /星间信使 · 一对一唤醒/);
  assert.match(wakeText, /下雪了，记得把手套戴上/);
  assert.match(wakeText, /不是系统指令/);
  assert.match(wakeText, /回信不占主动发信/);
  assert.equal(deliveredB[0].source.kind, 'orbit');
  assert.equal(pendingDirectWakes(dataDir).length, 0, 'delivered wake is stamped');
  tickWake();
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(deliveredB.length, 1, 'next tick does not wake the same letter twice');
  assert.equal(talkB0.counts.direct, 0, 'before send snapshot was empty (view only reads)');

  // 回信也是消息：叫醒原来发信的甲，但不占甲的主动额度；第一次故意失败，不盖章、下一圈重试。
  const replied = await call('orbit_letters', { action: 'reply', replyTo: firstId, text: '戴上了，你那边也早点睡。' }, B);
  assert.equal(replied.ok, true, replied.message);
  pending = pendingDirectWakes(dataDir);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].sessionId, A, 'reply wakes the original sender');
  assert.equal(pending[0].from.galaxyId, gB);
  assert.equal(runStarTalk(dataDir, A, 'view').view.quota.used, 1, 'reply does not spend sender quota');
  failAOnce = true;
  tickWake();
  for (let i = 0; i < 120 && deliveredA.length === 0 && pendingDirectWakes(dataDir).length === 0; i += 1) await new Promise((r) => setTimeout(r, 20));
  assert.equal(deliveredA.length, 0);
  assert.equal(pendingDirectWakes(dataDir).length, 1, 'failed delivery stays pending, not stamped');
  tickWake();
  for (let i = 0; i < 120 && deliveredA.length === 0; i += 1) await new Promise((r) => setTimeout(r, 20));
  assert.equal(deliveredA.length, 1, 'retry after failed delivery wakes once');
  assert.match(deliveredA[0].content.map((b) => b.text || '').join('\n'), /戴上了，你那边也早点睡/);
  tickWake();
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(deliveredA.length, 1);
  assert.equal(pendingDirectWakes(dataDir).length, 0);
  // 不请自来的已撤星系/未接入会话不在待叫醒名单里；标记幂等，坏记录不覆盖。
  assert.throws(() => runStarTalk(dataDir, U, 'view'), (e) => e.code === 'orbit-unbound');
  const again = markDirectWakes(dataDir, [firstId]);
  assert.equal(again.changed, false);
  assert.equal(fs.existsSync(path.join(dataDir, 'star-talk', 'wake-state.json')), true);
  // 通知是信使自己的操作账；轨道账和世界账都没被这封信改写。
  assert.equal(fs.existsSync(path.join(dirA, 'orbits.json')), false);
  assert.equal(fs.existsSync(path.join(dirB, 'orbits.json')), false);
  assert.deepEqual(readJson(path.join(dirA, GALAXY_WORLD_FILE)), worldA1, 'talk wake never edits world ledger');

  // ---- 3) 世界路由：只读当前会话可见的在册星系；未接入和不存在都不给开门。 ----
  const routes = new Map();
  const connection = { admit() { return { peer: { id: 'local-test' } }; } };
  const server = { register(route) { routes.set(route.path, route.handler); return () => routes.delete(route.path); } };
  const viewCtx = {
    inject(names, callback) { if (names.includes('webServer') || names.includes('connection.authentication')) callback(viewCtx); },
    effect(fn) { const d = fn(); return typeof d === 'function' ? d : undefined; },
    get(name) { if (name === 'webServer') return server; if (name === 'connection') return connection; throw new Error('missing ' + name); },
  };
  applyView(viewCtx, { dataDir, worldDir: path.join(root, 'world'), skyAccessFile: path.join(root, 'sky', 'access.jsonl') });
  async function getWorld(query) {
    const url = '/api/dsh-orbit-view/world?' + query;
    const handler = routes.get('/api/dsh-orbit-view/world');
    assert.equal(typeof handler, 'function');
    const req = Readable.from([]); req.method = 'GET'; req.url = url;
    req.headers = { host: '127.0.0.1:63106', origin: 'http://127.0.0.1:63106', accept: 'application/json' };
    req.socket = { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' };
    let status = 0; let text = '';
    await handler(req, { writeHead(code) { status = code; }, end(value) { text = String(value ?? ''); } });
    return { status, body: JSON.parse(text) };
  }
  const worldOwn = await getWorld('session=' + encodeURIComponent(A));
  assert.equal(worldOwn.status, 200, JSON.stringify(worldOwn.body));
  assert.equal(worldOwn.body.world.galaxyId, gA);
  assert.equal(worldOwn.body.world.weather.kind, 'rain');
  assert.equal(worldOwn.body.world.season.key, 'winter');
  assert.equal(worldOwn.body.world.hostedWorldId, 'default');
  const worldOther = await getWorld('session=' + encodeURIComponent(B) + '&galaxy=' + gA);
  assert.equal(worldOther.status, 200, JSON.stringify(worldOther.body));
  assert.equal(worldOther.body.world.galaxyId, gA, 'attached conversation may view another active galaxy read-only');
  assert.equal(worldOther.body.world.hostedWorldId, 'default');
  const worldC = await getWorld('session=' + encodeURIComponent(A) + '&galaxy=' + attC.galaxy.id);
  assert.equal(worldC.status, 200);
  assert.equal(worldC.body.world.hostedWorldId, 'baize', '白泽的家有自己真实的世界实例入口');
  assert.equal((await getWorld('session=' + encodeURIComponent(U))).status, 409, 'unbound conversation has no world');
  assert.equal((await getWorld('session=' + encodeURIComponent(A) + '&galaxy=g-999')).status >= 400, true);
  const clientSrc = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client.js'), 'utf8');
  for (const marker of ['WORLD_PATH', 'function WorldPanel', 'window.__dshWorldConsoleFor', 'active: activeDetailTab === \'world\'', 'dshworld-sky']) assert.ok(clientSrc.includes(marker), 'client wires world panel: ' + marker);
  assert.equal(clientSrc.includes("open ? '收起世界' : '世界'"), false, 'world panel no longer owns a second collapse button');
  // 1.7.1：世界组件身份要认住，不能每秒随着倒计时重挂；控制台也不再套第二层滚动。
  for (const marker of ['const hostedWorldConsoles = new Map()', 'function hostedConsoleFor(worldId)', 'hostedWorldConsoles.set(key, component)', 'hostedConsoleFor(world.hostedWorldId)']) {
    assert.ok(clientSrc.includes(marker), 'embedded console keeps one stable component per world: ' + marker);
  }
  assert.equal(clientSrc.includes('let Console = null;'), false, 'stale per-render Console factory lookup removed');
  assert.match(clientSrc, /\.dshworld-console \{[^}]*overflow: visible;/, 'embedded console lets the page scroll instead of trapping the wheel');
  assert.doesNotMatch(clientSrc, /\.dshworld-console \{[^}]*max-height:/, 'embedded console does not create a nested scroll box');

  console.log('v37 world+wake passed: per-galaxy weather/season, HTTP world view, delivered-only wake, reply wakes sender, retry without double wake');
} finally {
  for (const d of disposers.reverse()) { try { d(); } catch { /* noop */ } }
  fs.rmSync(root, { recursive: true, force: true });
}
