// v1.1.0：只读视图的宇宙接入接口——接入对话 +1 个星系，撤出 -1，未接入严格隔离。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { apply as applyView } from '../view.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v32-'));
const dataDir = path.join(root, 'orbit');
const routes = new Map();
const disposers = [];
const connection = { admit() { return { peer: { id: 'local-test' } }; } };
const server = {
  register(route) {
    routes.set(route.path, route.handler);
    return () => routes.delete(route.path);
  },
};
function makeContext() {
  return {
    inject(names, callback) {
      if (names.includes('webServer') || names.includes('connection.authentication')) callback(makeContext());
    },
    effect(setup) {
      const dispose = setup();
      if (typeof dispose === 'function') disposers.push(dispose);
    },
    get(name) {
      if (name === 'webServer') return server;
      if (name === 'connection') return connection;
      throw new Error('missing service ' + name);
    },
  };
}
applyView(makeContext(), {
  dataDir,
  worldDir: path.join(root, 'world'),
  skyAccessFile: path.join(root, 'sky', 'access.jsonl'),
});

const BASE = '/api/dsh-orbit-view/';
const worldDir = path.join(root, 'world');
fs.mkdirSync(path.join(worldDir, 'diary'), { recursive: true });
fs.mkdirSync(path.join(worldDir, 'room', '认识'), { recursive: true });
fs.writeFileSync(path.join(worldDir, 'diary', '2026-12-24.md'), '全屋共享的日记：潮汐与灯塔。');
fs.writeFileSync(path.join(worldDir, 'room', '认识', '共享页.md'), '全屋共享的认识：潮汐与灯塔。');
fs.writeFileSync(path.join(worldDir, 'room', 'note.md'), '全屋共享的笔记：潮汐与灯塔。');
const orbitFile = (dir) => path.join(dataDir, 'galaxies', dir, 'orbits.json');
const writeLedger = (dir, texts) => {
  const file = orbitFile(dir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({
    version: 1,
    seq: texts.length,
    orbits: texts.map((text, index) => ({
      id: index + 1, text, status: 'orbit', q: 1.6,
      bornAt: 1798120000000 + index, baseAt: 1798120000000 + index,
      dueAt: 1798123600000 + index, tickedAt: 1798123600000 + index,
    })),
    events: [],
  }));
};
async function call(route, { method = 'GET', body, rawBody } = {}) {
  const target = BASE + route;
  const handler = routes.get(target.split('?')[0]);
  assert.equal(typeof handler, 'function', 'route is registered: ' + route);
  const payload = rawBody !== undefined ? rawBody : (body === undefined ? undefined : JSON.stringify(body));
  const req = Readable.from(payload === undefined ? [] : [Buffer.from(payload)]);
  req.method = method;
  req.url = target;
  req.headers = {
    host: '127.0.0.1:63106',
    origin: 'http://127.0.0.1:63106',
    accept: 'application/json',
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
  const A = 'session-galaxy-a';
  const B = 'session-galaxy-b';
  const C = 'session-galaxy-c';
  const before = await call('access');
  assert.equal(before.status, 200);
  assert.equal(before.body.ok, true);
  assert.equal(before.body.enabled, false);
  assert.deepEqual(before.body.bindings, {});
  assert.deepEqual(before.body.universe, { conversations: 0, galaxies: 0 });

  // 还没建宇宙总表时，旧版按会话账仍能读（迁移前的兼容底座）。
  const legacy = await call('orbits?session=' + encodeURIComponent(A));
  assert.equal(legacy.status, 200);
  assert.equal(legacy.body.ok, true);
  assert.equal(legacy.body.legacy, true);
  assert.equal(legacy.body.bound, true);
  assert.equal(legacy.body.items.length, 0);
  assert.equal(legacy.body.mainStars.length, 0);
  const legacySky = await call('sky?session=' + encodeURIComponent(A));
  assert.equal(legacySky.status, 200);
  assert.deepEqual(legacySky.body.libs.map((lib) => lib.id), ['diary', 'wiki', 'note', 'orbit', 'album'],
    'old per-session mode keeps its original world libraries');
  const legacyMap = await call('map?session=' + encodeURIComponent(A));
  assert.equal(legacyMap.status, 200);
  assert.equal(legacyMap.body.stats.byKind.diary, 1);
  assert.equal(legacyMap.body.stats.byKind.wiki, 1);
  assert.equal(legacyMap.body.stats.byKind.note, 1);
  const legacyPick = await call('orbits?session=' + encodeURIComponent(A) + '&galaxy=g-001');
  assert.equal(legacyPick.status, 409);
  assert.equal(legacyPick.body.code, 'galaxy-not-available');
  const noSession = await call('orbits');
  assert.equal(noSession.status, 400);
  assert.equal(noSession.body.code, 'session-required');

  // ＋ 会话接入：接入甲 → 宇宙 0→1，多出甲自己的双星星系 g-001。
  const created = await call('access', {
    method: 'POST',
    body: { action: 'attach', sessionId: A, name: '蓝鲸与赤狐', stars: ['白小米', '白泽'] },
  });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  assert.equal(created.body.ok, true);
  assert.equal(created.body.galaxy.mode, 'binary');
  assert.equal(created.body.galaxy.id, 'g-001');
  assert.equal(created.body.galaxy.home, true, 'the first galaxy grown from the main house keeps claiming its libraries');
  assert.deepEqual(created.body.galaxy.stars.map((star) => star.name), ['白小米', '白泽']);
  assert.equal(created.body.restored, false);
  assert.equal(created.body.access.bindings[A], 'g-001');
  assert.deepEqual(created.body.access.universe, { conversations: 1, galaxies: 1 });

  const aView = await call('orbits?session=' + encodeURIComponent(A));
  assert.equal(aView.status, 200);
  assert.equal(aView.body.ok, true);
  assert.equal(aView.body.unbound, false);
  assert.equal(aView.body.bound, true);
  assert.equal(aView.body.legacy, false);
  assert.equal(aView.body.galaxy.name, '蓝鲸与赤狐');
  assert.equal(aView.body.galaxyId, 'g-001');
  assert.equal(aView.body.galaxy.home, true);
  assert.equal(aView.body.access.enabled, true);
  assert.deepEqual(aView.body.access.universe, { conversations: 1, galaxies: 1 });
  assert.ok(aView.body.file.includes(path.join('galaxies', 'g-001')));
  assert.equal(aView.body.missing, true, 'a brand new galaxy has an empty ledger, not another galaxy ledger');

  // 有了总表以后，乙没接入就是严格 unbound：不借甲的账，也不读 sky/map。
  const bBefore = await call('orbits?session=' + encodeURIComponent(B));
  assert.equal(bBefore.body.unbound, true);
  assert.equal(bBefore.body.items.length, 0);
  const blockedSky = await call('sky?session=' + encodeURIComponent(B));
  assert.equal(blockedSky.status, 409);
  assert.equal(blockedSky.body.code, 'session-unbound');
  const blockedMap = await call('map?session=' + encodeURIComponent(B));
  assert.equal(blockedMap.status, 409);
  assert.equal(blockedMap.body.code, 'session-unbound');

  // 旧 bind 动作不能再把一个对话塞进别人的星系，已接入的 A 也不能再要第二个。
  const occupied = await call('access', {
    method: 'POST',
    body: { action: 'bind', sessionId: B, galaxyId: 'g-001' },
  });
  assert.equal(occupied.status, 400);
  assert.equal(occupied.body.ok, false);
  assert.equal(occupied.body.code, 'unknown-action');
  const againA = await call('access', {
    method: 'POST',
    body: { action: 'attach', sessionId: A, name: '不该多出来', stars: ['一颗'] },
  });
  assert.equal(againA.status, 200);
  assert.equal(againA.body.changed, false);
  assert.equal(againA.body.galaxy.id, 'g-001');
  assert.deepEqual(againA.body.access.universe, { conversations: 1, galaxies: 1 });

  // 接入乙 → 宇宙 1→2，乙带来的是自己的新单星星系 g-002；两个对话各看各的账。
  const attachedB = await call('access', {
    method: 'POST',
    body: { action: 'attach', sessionId: B, name: '乙的独星', stars: ['小星'] },
  });
  assert.equal(attachedB.status, 200, JSON.stringify(attachedB.body));
  assert.equal(attachedB.body.galaxy.mode, 'single');
  assert.equal(attachedB.body.galaxy.id, 'g-002');
  assert.equal(attachedB.body.galaxy.home, undefined, 'only the home galaxy owns the world libraries');
  assert.deepEqual(attachedB.body.access.universe, { conversations: 2, galaxies: 2 });
  assert.equal(attachedB.body.access.bindings[A], 'g-001');
  assert.equal(attachedB.body.access.bindings[B], 'g-002');
  assert.deepEqual(attachedB.body.access.galaxies.map((g) => g.id).sort(), ['g-001', 'g-002']);
  const bView = await call('orbits?session=' + encodeURIComponent(B));
  assert.equal(bView.status, 200);
  assert.equal(bView.body.bound, true);
  assert.equal(bView.body.galaxy.name, '乙的独星');
  assert.equal(bView.body.galaxyId, 'g-002');
  assert.ok(bView.body.file.includes(path.join('galaxies', 'g-002')));
  assert.notEqual(aView.body.file, bView.body.file);
  writeLedger('g-001', ['甲星系独有的蓝鲸在唱歌。', '甲星系独有的蓝鲸遇见月亮。']);
  writeLedger('g-002', ['乙星系独有的赤狐在散步。', '乙星系独有的赤狐遇见星星。']);
  const aSkyOwn = await call('sky?session=' + encodeURIComponent(A));
  assert.equal(aSkyOwn.status, 200, JSON.stringify(aSkyOwn.body));
  assert.deepEqual(aSkyOwn.body.libs.map((lib) => lib.id), ['diary', 'wiki', 'note', 'orbit', 'album'],
    'the home galaxy reads its own orbit ledger and still keeps White Xiaomi home libraries');
  assert.equal(aSkyOwn.body.libs.find((lib) => lib.id === 'orbit').count, 2, 'home orbit count comes from g-001 itself');
  assert.equal(aSkyOwn.body.root, worldDir, 'home libraries belong to the main world, not another galaxy directory');
  const bSkyOwn = await call('sky?session=' + encodeURIComponent(B));
  assert.deepEqual(bSkyOwn.body.libs.map((lib) => lib.id), ['orbit']);
  assert.equal(bSkyOwn.body.libs[0].count, 2);
  const aMapOwn = await call('map?session=' + encodeURIComponent(A));
  assert.equal(aMapOwn.status, 200, JSON.stringify(aMapOwn.body));
  assert.deepEqual(aMapOwn.body.stats.byKind, { diary: 1, wiki: 1, note: 1, orbit: 2 });
  assert.equal(aMapOwn.body.stats.sources, 5, 'home map combines four own libraries and its own orbit ledger');
  assert.match(JSON.stringify(aMapOwn.body.nodes), /潮汐|灯塔/, 'home map includes White Xiaomi shared home libraries');
  assert.match(JSON.stringify(aMapOwn.body.nodes), /蓝鲸/);
  assert.doesNotMatch(JSON.stringify(aMapOwn.body.nodes), /赤狐/, 'home never borrows another galaxy orbit ledger');
  // 页面从总览点自己的卡片时会显式带 galaxy=g-001；详情路径也要认得主屋。
  const aExplicitSky = await call('sky?session=' + encodeURIComponent(A) + '&galaxy=g-001');
  assert.deepEqual(aExplicitSky.body.libs.map((lib) => lib.id), ['diary', 'wiki', 'note', 'orbit', 'album'],
    'explicitly opening the home galaxy keeps the same libraries as the default path');
  assert.equal(aExplicitSky.body.libs.find((lib) => lib.id === 'orbit').count, 2);
  assert.equal(aExplicitSky.body.root, worldDir);
  const aExplicitMap = await call('map?session=' + encodeURIComponent(A) + '&galaxy=g-001');
  assert.deepEqual(aExplicitMap.body.stats.byKind, { diary: 1, wiki: 1, note: 1, orbit: 2 });
  assert.match(JSON.stringify(aExplicitMap.body.nodes), /潮汐|灯塔/);
  assert.match(JSON.stringify(aExplicitMap.body.nodes), /蓝鲸/);
  assert.doesNotMatch(JSON.stringify(aExplicitMap.body.nodes), /赤狐/);
  // 归属跟着被打开的星系走：客星系对话点开白小米的家，不是拿请求方自己的库来顶。
  const bSeesHomeSky = await call('sky?session=' + encodeURIComponent(B) + '&galaxy=g-001');
  assert.deepEqual(bSeesHomeSky.body.libs.map((lib) => lib.id), ['diary', 'wiki', 'note', 'orbit', 'album']);
  assert.equal(bSeesHomeSky.body.libs.find((lib) => lib.id === 'orbit').count, 2);
  assert.equal(bSeesHomeSky.body.root, worldDir);
  const aSeesGuestSky = await call('sky?session=' + encodeURIComponent(A) + '&galaxy=g-002');
  assert.deepEqual(aSeesGuestSky.body.libs.map((lib) => lib.id), ['orbit']);
  assert.equal(aSeesGuestSky.body.libs[0].count, 2);
  const bMapOwn = await call('map?session=' + encodeURIComponent(B));
  assert.deepEqual(bMapOwn.body.stats.byKind, { orbit: 2 });
  assert.match(JSON.stringify(bMapOwn.body.nodes), /赤狐/);
  assert.doesNotMatch(JSON.stringify(bMapOwn.body.nodes), /蓝鲸|潮汐/);

  // 1.2.0 宇宙总览：已接入的甲可以只读打开 B 的星系，但默认请求仍是甲自己的账；
  // 返回的归属、文件路径和三张只读视图都必须跟着所选星系走。
  const bFromA = await call('orbits?session=' + encodeURIComponent(A) + '&galaxy=g-002');
  assert.equal(bFromA.status, 200, JSON.stringify(bFromA.body));
  assert.equal(bFromA.body.galaxyId, 'g-002');
  assert.equal(bFromA.body.galaxy.name, '乙的独星');
  assert.equal(bFromA.body.ownerSessionId, B);
  assert.equal(bFromA.body.sessionId, A, 'requester stays A while the ledger belongs to B');
  assert.equal(bFromA.body.file, bView.body.file);
  assert.ok(bFromA.body.file.includes(path.join('galaxies', 'g-002')));
  assert.equal(bFromA.body.missing, false);
  assert.equal(bFromA.body.items.length, 2);
  const aDefault = await call('orbits?session=' + encodeURIComponent(A));
  assert.equal(aDefault.body.galaxyId, 'g-001');
  assert.equal(aDefault.body.ownerSessionId, A);
  const bSkyFromA = await call('sky?session=' + encodeURIComponent(A) + '&galaxy=g-002');
  assert.equal(bSkyFromA.status, 200, JSON.stringify(bSkyFromA.body));
  assert.deepEqual(bSkyFromA.body.libs.map((lib) => lib.id), ['orbit']);
  assert.equal(bSkyFromA.body.libs[0].count, 2, 'viewing B from A reads B own ledger, not A or shared world');
  assert.equal(bSkyFromA.body.root, path.join(dataDir, 'galaxies', 'g-002'));
  const bMapFromA = await call('map?session=' + encodeURIComponent(A) + '&galaxy=g-002');
  assert.equal(bMapFromA.status, 200, JSON.stringify(bMapFromA.body));
  assert.deepEqual(bMapFromA.body.stats.byKind, { orbit: 2 });
  assert.match(JSON.stringify(bMapFromA.body.nodes), /赤狐/);
  assert.doesNotMatch(JSON.stringify(bMapFromA.body.nodes), /蓝鲸|潮汐/);
  const ghost = await call('orbits?session=' + encodeURIComponent(A) + '&galaxy=g-999');
  assert.equal(ghost.status, 404);
  assert.equal(ghost.body.code, 'galaxy-not-found');
  const unboundPeek = await call('orbits?session=' + encodeURIComponent('session-not-attached') + '&galaxy=g-001');
  assert.equal(unboundPeek.status, 409);
  assert.equal(unboundPeek.body.code, 'session-unbound');

  // 撤出甲：宇宙里少掉甲的 g-001（2→1）。账本和目录仍留着，但 access 的可见星系里不再有 g-001。
  const ledgerDir = path.join(dataDir, 'galaxies', 'g-001');
  fs.mkdirSync(ledgerDir, { recursive: true });
  fs.writeFileSync(path.join(ledgerDir, 'marker.txt'), 'kept');
  const left = await call('access', { method: 'POST', body: { action: 'detach', sessionId: A } });
  assert.equal(left.status, 200, JSON.stringify(left.body));
  assert.equal(left.body.changed, true);
  assert.equal(left.body.access.bindings[A], undefined);
  assert.equal(left.body.access.bindings[B], 'g-002');
  assert.deepEqual(left.body.access.galaxies.map((g) => g.id), ['g-002']);
  assert.deepEqual(left.body.access.universe, { conversations: 1, galaxies: 1 });
  assert.ok(fs.existsSync(path.join(ledgerDir, 'marker.txt')), 'detach keeps the galaxy ledger');
  const aAfter = await call('orbits?session=' + encodeURIComponent(A));
  assert.equal(aAfter.body.unbound, true);
  assert.equal(aAfter.body.items.length, 0);
  const aSky = await call('sky?session=' + encodeURIComponent(A));
  assert.equal(aSky.status, 409);
  const unboundSkyPeek = await call('sky?session=' + encodeURIComponent(A) + '&galaxy=g-002');
  assert.equal(unboundSkyPeek.status, 409);
  assert.equal(unboundSkyPeek.body.code, 'session-unbound');
  const parkedPeek = await call('orbits?session=' + encodeURIComponent(B) + '&galaxy=g-001');
  assert.equal(parkedPeek.status, 404);
  assert.equal(parkedPeek.body.code, 'galaxy-not-found');

  // 接入丙不会拿走甲留下的账：丙有自己的新 g-003，宇宙 1→2。
  const attachedC = await call('access', {
    method: 'POST',
    body: { action: 'attach', sessionId: C, name: '丙的小星', stars: ['赤狐'] },
  });
  assert.equal(attachedC.status, 200, JSON.stringify(attachedC.body));
  assert.equal(attachedC.body.galaxy.id, 'g-003');
  assert.equal(attachedC.body.galaxy.home, undefined);
  assert.deepEqual(attachedC.body.access.universe, { conversations: 2, galaxies: 2 });
  const cView = await call('orbits?session=' + encodeURIComponent(C));
  assert.equal(cView.body.galaxyId, 'g-003');
  const cSky = await call('sky?session=' + encodeURIComponent(C));
  assert.equal(cSky.status, 200, JSON.stringify(cSky.body));
  assert.deepEqual(cSky.body.libs.map((lib) => lib.id), ['orbit']);
  assert.equal(cSky.body.libs[0].count, 0, 'a new conversation starts with an empty galaxy, not A/B or shared data');
  assert.deepEqual(cSky.body.stars, []);
  const cMap = await call('map?session=' + encodeURIComponent(C));
  assert.equal(cMap.status, 200, JSON.stringify(cMap.body));
  assert.equal(cMap.body.stats.sources, 0);
  assert.equal(cMap.body.stats.nodes, 0);

  // 甲再接入：宇宙 2→3，接回原来的 g-001，用同一本账；不需要重新起名。
  const backA = await call('access', { method: 'POST', body: { action: 'attach', sessionId: A } });
  assert.equal(backA.status, 200, JSON.stringify(backA.body));
  assert.equal(backA.body.changed, true);
  assert.equal(backA.body.restored, true);
  assert.equal(backA.body.galaxy.id, 'g-001');
  assert.equal(backA.body.galaxy.home, true, 'detaching and reattaching never loses home ownership');
  assert.deepEqual(backA.body.galaxy.stars.map((star) => star.name), ['白小米', '白泽']);
  assert.deepEqual(backA.body.access.universe, { conversations: 3, galaxies: 3 });
  assert.deepEqual(backA.body.access.galaxies.map((g) => g.id).sort(), ['g-001', 'g-002', 'g-003']);
  const aBack = await call('orbits?session=' + encodeURIComponent(A));
  assert.equal(aBack.body.galaxyId, 'g-001');
  assert.equal(aBack.body.file, aView.body.file, 'reattach reads the very same ledger');

  // 页面接口也能从名册撤掉一颗星；同一本账和同一个接入都留着，不能把星系撤空。
  const removedStar = await call('access', {
    method: 'POST',
    body: { action: 'remove_star', galaxyId: 'g-001', star: '白泽' },
  });
  assert.equal(removedStar.status, 200, JSON.stringify(removedStar.body));
  assert.equal(removedStar.body.ok, true);
  assert.equal(removedStar.body.removed.name, '白泽');
  assert.equal(removedStar.body.galaxy.mode, 'single');
  assert.deepEqual(removedStar.body.galaxy.stars.map((star) => star.name), ['白小米']);
  assert.equal(removedStar.body.access.bindings[A], 'g-001');
  const aRemoved = await call('orbits?session=' + encodeURIComponent(A));
  assert.equal(aRemoved.body.file, aView.body.file);
  assert.deepEqual(aRemoved.body.galaxy.stars.map((star) => star.name), ['白小米']);
  const lastStar = await call('access', {
    method: 'POST',
    body: { action: 'remove_star', galaxyId: 'g-001', name: '白小米' },
  });
  assert.equal(lastStar.status, 400);
  assert.equal(lastStar.body.code, 'last-star');
  const stillThere = await call('orbits?session=' + encodeURIComponent(A));
  assert.deepEqual(stillThere.body.galaxy.stars.map((star) => star.name), ['白小米']);

  // 非法动作、空名、坏 JSON 都明确拒绝。
  const unknown = await call('access', { method: 'POST', body: { action: 'delete-everything' } });
  assert.equal(unknown.status, 400);
  assert.equal(unknown.body.code, 'unknown-action');
  const NEW = 'session-galaxy-new';
  const badName = await call('access', { method: 'POST', body: { action: 'attach', sessionId: NEW, name: '', stars: ['一'] } });
  assert.equal(badName.status, 400);
  assert.equal(badName.body.ok, false);
  assert.equal(badName.body.code, 'name-required');
  const badJson = await call('access', { method: 'POST', rawBody: '{broken' });
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.code, 'invalid-json');

  // 页面：宇宙条、接入/撤出入口、三套数据请求仍带 session，未接入时不画旧图。
  const client = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  assert.match(client, /ACCESS_PATH = 'api\/dsh-orbit-view\/access'/);
  assert.match(client, /＋ 会话接入/);
  assert.match(client, /action: 'attach', sessionId: target/);
  assert.match(client, /action: 'detach', sessionId: sid/);
  assert.match(client, /接入一个对话 → 宇宙多一个星系/);
  assert.match(client, /一个宇宙里，每个接入的对话各有一个星系/);
  assert.doesNotMatch(client, /LegacyGalaxyAccessPanel/);
  assert.doesNotMatch(client, /action: 'unbind'/);
  assert.match(client, /selectSessionChoices/);
  assert.match(client, /if \(!id\.startsWith\('session-'\)\) return null/);
  assert.match(client, /if \(unbound\)/);
  assert.match(client, /key: 'galaxy:' \+ sessionId/);
  assert.match(client, /boundLedger/);
  // 1.1.2: rows start folded; only the summary shows session, preview and countdown
  assert.match(client, /function OrbitItem\(\{ item, now, sessionLabel \}\)/);
  assert.match(client, /const \[open, setOpen\] = useState\(false\)/);
  assert.match(client, /'aria-expanded': open/);
  assert.match(client, /role: 'button'/);
  assert.match(client, /'会话 · ' \+ label/);
  assert.match(client, /className: 'dshorb-preview'/);
  assert.match(client, /const details = open \? h\('div'/);
  assert.match(client, /h\(OrbitItem, \{ key: item\.id, item, now, sessionLabel \}\)/);
  assert.doesNotMatch(client, /function OrbitItem[^\n]*evidenceOpen/);
  assert.doesNotMatch(client, /const \[evidenceOpen, setEvidenceOpen\]/);
  // 1.2.0: default to the universe overview; open one active galaxy on click.
  assert.match(client, /function UniverseOverview\(/);
  assert.match(client, /'宇宙里的星系'/);
  assert.match(client, /onOpen\(galaxy\.id\)/);
  assert.match(client, /点击查看详情/);
  assert.match(client, /const \[selectedGalaxyId, setSelectedGalaxyId\] = useState\(null\)/);
  assert.match(client, /const ledgerTarget = legacySelected/);
  assert.match(client, /const universeMode = accessEnabled && ledgerTarget === ''/);
  assert.match(client, /params\.set\('galaxy', galaxyId\)/);
  assert.match(client, /ownerSessionId/);
  assert.match(client, /只读查看/);
  assert.match(client, /白小米的家认领主屋里的日记、认识、笔记、相册和自己的轨道/);
  assert.match(client, /别的星系只照自己的轨道账，不借她的库/);
  assert.match(client, /这个星系还没有自己的记忆/);
  console.log('v32 universe view passed: attach/detach API, +1/-1 galaxies, reattach same ledger, strict unbound, read-only galaxy detail API, universe-default client wiring');
} finally {
  for (const dispose of disposers.reverse()) {
    try { dispose(); } catch { /* noop */ }
  }
  fs.rmSync(root, { recursive: true, force: true });
}
