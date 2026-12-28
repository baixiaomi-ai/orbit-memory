// v1.1.0：一个宇宙里，每个接入的对话各带一个星系；接入 +1，撤出 -1，账不互借也不删。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apply as applyOrbit } from '../index.js';
import { galaxyDataDir, registryFile, readRegistry, addStar } from '../lib/galaxy-registry.js';
import { sessionDataDir } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v31-'));
const dataDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
fs.mkdirSync(nebulaDir, { recursive: true });

const A = 'session-aaaa-1111-4111-8111-aaaaaaaaaaaa';
const B = 'session-bbbb-2222-4222-8222-bbbbbbbbbbbb';
const C = 'session-cccc-3333-4333-8333-cccccccccccc';
const OLD = '旧模式里甲会话的一段话';
const B1 = '乙会话接入双星后记下的蓝鲸月盐';
const B2 = '乙会话同在双星里的第二颗青梅';
const A1 = '甲会话接入多星星系后记下的旧话新账';
const C1 = '丙会话自己的星系里记下的赤狐星砂';
const TEXTS = [OLD, B1, B2, A1, C1];
fs.writeFileSync(path.join(nebulaDir, 'notes.jsonl'), TEXTS.map((text, i) => JSON.stringify({ id: 500 + i, text })).join('\n') + '\n');

try {
  const tools = new Map();
  const ctx = {
    inject(deps, cb) {
      if (deps.includes('tools')) cb({ tools: { register(tool) { tools.set(tool.name, tool); } } });
    },
    effect() { return () => {}; },
    on() { return () => {}; },
    logger: { info() {}, warn() {} },
  };
  applyOrbit(ctx, { dataDir, nebulaDir, wakeEveryMs: 600_000 });
  assert.ok(tools.has('orbit_galaxy') && tools.has('orbit_remember'), 'galaxy manager and memory tools registered');
  const call = (name, args, sid, withExec = true) => tools.get(name).execute(args, withExec ? { agent: { id: sid } } : {});

  // 没有总表时是旧模式，仍可按会话自动分账；建总表后不再偷偷回落到旧账。
  const legacyList = await call('orbit_galaxy', { action: 'list' }, A);
  assert.match(legacyList.message, /还没有宇宙总表/);
  const legacySave = await call('orbit_remember', { text: OLD }, A);
  assert.equal(legacySave.ok, true);
  assert.ok(fs.existsSync(path.join(sessionDataDir(dataDir, A), 'orbits.json')));

  // 接入乙：宇宙从 0 到 1，多的是乙自己的双星星系 g-001；甲的旧账不会自动搬进来。
  const attachedB = await call('orbit_galaxy', { action: 'attach', name: '白小米的家', stars: ['白小米', '白泽'] }, B);
  assert.equal(attachedB.ok, true, attachedB.message);
  assert.match(attachedB.message, /g-001.*双星/);
  assert.match(attachedB.message, /1 个对话、1 个星系/);
  let reg = JSON.parse(fs.readFileSync(registryFile(dataDir), 'utf8'));
  assert.equal(reg.version, 1);
  assert.equal(reg.galaxies.length, 1);
  assert.equal(reg.galaxies[0].stars.length, 2);
  assert.equal(reg.galaxies[0].home, true, 'first galaxy grown from the main house is White Xiaomi home');
  assert.deepEqual(reg.bindings, { [B]: 'g-001' });
  assert.deepEqual(reg.parked, {});

  // 未接入的甲不能再借旧 sessions/ 账；没接入就不给读写，也不产生新文件。
  const beforeFail = fs.readFileSync(registryFile(dataDir), 'utf8');
  const denied = await call('orbit_recall', { query: '旧模式' }, A);
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'orbit-unbound');
  assert.match(denied.message, /还没接入任何星系/);
  const deniedWrite = await call('orbit_remember', { text: '没接入的句子不该落盘' }, C);
  assert.equal(deniedWrite.ok, false);
  assert.equal(fs.readFileSync(registryFile(dataDir), 'utf8'), beforeFail);
  const bornWorld = path.join(galaxyDataDir(dataDir, 'g-001'), 'world.json');
  assert.equal(fs.existsSync(bornWorld), true, 'every newly attached galaxy is born with its own world');
  const born = JSON.parse(fs.readFileSync(bornWorld, 'utf8'));
  assert.equal(born.galaxyId, 'g-001');
  assert.equal(born.weather.kind, 'sunny');
  assert.equal(born.season.key, 'winter', 'fixed test clock is December');
  assert.deepEqual(fs.readdirSync(galaxyDataDir(dataDir, 'g-001')), ['world.json'], 'attaching creates only its world, no orphan orbit ledger');

  // 乙的读写只落 g-001。
  const rb = await call('orbit_remember', { text: B1 }, B);
  assert.equal(rb.ok, true);
  assert.match(rb.message, /记下 #1/);
  const file1 = path.join(galaxyDataDir(dataDir, 'g-001'), 'orbits.json');
  assert.ok(fs.existsSync(file1));
  const statusB = await call('orbit_status', {}, B);
  assert.match(statusB.message, /星系：g-001「白小米的家」双星（白小米、白泽）/);
  assert.ok(statusB.message.includes('宇宙共 1 个对话 / 1 个星系'));
  assert.ok(statusB.message.includes('galaxies\\g-001\\orbits.json'), 'status names the galaxy ledger path');
  const qbOwn = await call('orbit_recall', { query: '蓝鲸月盐', walk: 0 }, B);
  assert.match(qbOwn.message, new RegExp(B1));

  // 再接入甲：宇宙 1→2，甲也得到一个全新的、属于自己的多星星系 g-002，而不是来抢 g-001。
  const attachedA = await call('orbit_galaxy', { action: 'attach', name: '海边观测站', stars: ['白小米', '白泽', '海风'] }, A);
  assert.equal(attachedA.ok, true, attachedA.message);
  assert.match(attachedA.message, /g-002.*多星/);
  assert.match(attachedA.message, /2 个对话、2 个星系/);
  reg = JSON.parse(fs.readFileSync(registryFile(dataDir), 'utf8'));
  assert.equal(reg.galaxies[1].stars.length, 3);
  assert.equal(reg.galaxies[0].home, true);
  assert.equal(reg.galaxies[1].home, undefined, 'a later galaxy is never entitled to home libraries');
  assert.deepEqual(reg.bindings, { [B]: 'g-001', [A]: 'g-002' });

  // 同一对话重复接，不会凭空多出第二个星系或换掉旧星系。
  const againA = await call('orbit_galaxy', { action: 'attach', name: '不该新建', stars: ['另一颗'] }, A);
  assert.equal(againA.ok, true, againA.message);
  assert.match(againA.message, /本来就在宇宙里/);
  reg = JSON.parse(fs.readFileSync(registryFile(dataDir), 'utf8'));
  assert.equal(reg.galaxies.length, 2);
  assert.equal(reg.bindings[A], 'g-002');

  // 两个对话各写各的：甲写进 g-002 的 #1，不碰 g-001；彼此查不到。
  const [ra, rb2, crossA, crossB] = await Promise.all([
    call('orbit_remember', { text: A1 }, A),
    call('orbit_remember', { text: B2 }, B),
    call('orbit_recall', { query: '蓝鲸月盐', walk: 0 }, A),
    call('orbit_recall', { query: '旧话新账', walk: 0 }, B),
  ]);
  assert.match(ra.message, /记下 #1/);
  assert.match(rb2.message, /记下 #2/);
  assert.match(crossA.message, /没有想起来/);
  assert.match(crossB.message, /没有想起来/);
  const data1 = JSON.parse(fs.readFileSync(file1, 'utf8'));
  const file2 = path.join(galaxyDataDir(dataDir, 'g-002'), 'orbits.json');
  const data2 = JSON.parse(fs.readFileSync(file2, 'utf8'));
  assert.deepEqual(data1.orbits.map((o) => o.text), [B1, B2]);
  assert.deepEqual(data2.orbits.map((o) => o.text), [A1]);
  assert.notEqual(file1, file2);

  // 没有“把一个已接入对话塞进别人的星系”这条路；旧 bind 动作被拒绝。
  const steal = await call('orbit_galaxy', { action: 'bind', galaxyId: 'g-001' }, C);
  assert.equal(steal.ok, false);
  assert.match(steal.message, /action 只能是 list \/ attach \/ detach \/ add_star/);
  reg = JSON.parse(fs.readFileSync(registryFile(dataDir), 'utf8'));
  assert.deepEqual(reg.bindings, { [B]: 'g-001', [A]: 'g-002' });
  const noSid = await tools.get('orbit_remember').execute({ text: '没有会话的孤句' }, {});
  assert.equal(noSid.ok, false);
  assert.match(noSid.message, /拿不到|有效的会话 id/);

  // 给双星添星只改那个星系，不碰别的；重名和空名说清楚。
  const star = await call('orbit_galaxy', { action: 'add_star', galaxyId: 'g-001', name: '小满' }, B);
  assert.equal(star.ok, true, star.message);
  assert.match(star.message, /现在是多星/);
  const dupStar = await call('orbit_galaxy', { action: 'add_star', galaxyId: 'g-001', name: '小满' }, B);
  assert.equal(dupStar.ok, false);
  assert.equal(dupStar.code, 'star-exists');
  const badName = await call('orbit_galaxy', { action: 'attach', name: '坏\n名字' }, C);
  assert.equal(badName.ok, false);
  assert.equal(badName.code, 'invalid-name');
  const noName = await call('orbit_galaxy', { action: 'attach' }, C);
  assert.equal(noName.ok, false);
  assert.equal(noName.code, 'name-required');

  // 撤出甲：宇宙 2→1，少的是甲自己的 g-002；g-001 不受影响，账本一条不删。
  const out = await call('orbit_galaxy', { action: 'detach' }, A);
  assert.equal(out.ok, true, out.message);
  assert.match(out.message, /已让对话 .* 带着 g-002 撤出宇宙/);
  assert.match(out.message, /1 个对话、1 个星系/);
  reg = JSON.parse(fs.readFileSync(registryFile(dataDir), 'utf8'));
  assert.deepEqual(reg.bindings, { [B]: 'g-001' });
  assert.deepEqual(reg.parked, { [A]: 'g-002' });
  const afterOut = await call('orbit_recall', { query: A1, walk: 0 }, A);
  assert.equal(afterOut.ok, false);
  assert.equal(afterOut.code, 'orbit-unbound');
  assert.ok(fs.existsSync(file2), 'detach never deletes galaxy data');
  const bStill = await call('orbit_recall', { query: '蓝鲸月盐', walk: 0 }, B);
  assert.match(bStill.message, new RegExp(B1), 'other galaxies stay untouched when one detaches');

  // 接入丙：宇宙 1→2，丙拿到的是新星系 g-003，不会继承甲撤下后留在 g-002 的账。
  const attachedC = await call('orbit_galaxy', { action: 'attach', name: '丙的小星', stars: ['赤狐'] }, C);
  assert.equal(attachedC.ok, true, attachedC.message);
  assert.match(attachedC.message, /g-003.*单星（赤狐）/);
  const rc = await call('orbit_remember', { text: C1 }, C);
  assert.match(rc.message, /记下 #1/);
  const inherited = await call('orbit_recall', { query: A1, walk: 0 }, C);
  assert.equal(inherited.message.includes(A1), false, 'a new conversation never inherits a parked ledger');
  assert.match(inherited.message, new RegExp(C1), 'loose recall may only return C\'s own entry');
  const qcOwn = await call('orbit_recall', { query: '赤狐星砂', walk: 0 }, C);
  assert.match(qcOwn.message, new RegExp(C1));

  // 甲再接入：宇宙 2→3，接回的是它自己的 g-002 和旧账，不是新建也不是抢别人的。
  const backA = await call('orbit_galaxy', { action: 'attach', name: '改名不该生效', stars: ['无关'] }, A);
  assert.equal(backA.ok, true, backA.message);
  assert.match(backA.message, /接回了旧星系.*g-002「海边观测站」多星/);
  assert.match(backA.message, /3 个对话、3 个星系/);
  reg = JSON.parse(fs.readFileSync(registryFile(dataDir), 'utf8'));
  assert.equal(reg.galaxies.length, 3);
  assert.deepEqual(reg.parked, {});
  assert.equal(reg.bindings[A], 'g-002');
  const qaBack = await call('orbit_recall', { query: A1, walk: 0 }, A);
  assert.match(qaBack.message, new RegExp(A1), 'reattaching resumes the same ledger');
  const qaOld = await call('orbit_recall', { query: '赤狐星砂', walk: 0 }, A);
  assert.match(qaOld.message, /没有想起来/);

  const finalList = await call('orbit_galaxy', { action: 'list' }, C);
  assert.match(finalList.message, /宇宙：3 个对话 → 3 个星系/);
  assert.match(finalList.message, /g-001「白小米的家」多星（白小米、白泽、小满）↔ 对话 session-bbbb/);
  assert.match(finalList.message, /g-002「海边观测站」多星（白小米、白泽、海风）↔ 对话 session-aaaa/);
  assert.match(finalList.message, /g-003「丙的小星」单星（赤狐）↔ 对话 session-cccc/);
  assert.match(finalList.message, /当前：g-003「丙的小星」单星（赤狐）↔ 当前对话；宇宙共 3 个对话 \/ 3 个星系/);

  // 撤星只改名册，不碰账本，也不改变星系的接入；至少留一颗。
  const beforeRemove = fs.readFileSync(file1, 'utf8');
  const removed = await call('orbit_galaxy', { action: 'remove_star', galaxyId: 'g-001', name: '白泽' }, B);
  assert.equal(removed.ok, true, removed.message);
  assert.match(removed.message, /撤掉了「白泽」；现在是双星：白小米、小满/);
  assert.match(removed.message, /账本一条没动/);
  assert.equal(fs.readFileSync(file1, 'utf8'), beforeRemove, 'removing a star leaves orbits.json byte-for-byte unchanged');
  reg = JSON.parse(fs.readFileSync(registryFile(dataDir), 'utf8'));
  assert.deepEqual(reg.galaxies.find((g) => g.id === 'g-001').stars.map((s) => s.name), ['白小米', '小满']);
  assert.equal(reg.bindings[B], 'g-001');
  assert.equal(reg.galaxies.find((g) => g.id === 'g-001').home, true, 'home stays home through detach and reattach');
  assert.equal(reg.galaxies.find((g) => g.id === 'g-002').home, undefined);
  assert.equal(JSON.parse(fs.readFileSync(file2, 'utf8')).orbits[0].text, A1, 'other galaxies are untouched');
  const missingStar = await call('orbit_galaxy', { action: 'remove_star', galaxyId: 'g-001', name: 's-2' }, B);
  assert.equal(missingStar.ok, false);
  assert.equal(missingStar.code, 'star-not-found');
  const emptyStar = await call('orbit_galaxy', { action: 'remove_star', galaxyId: 'g-001', name: '  ' }, B);
  assert.equal(emptyStar.ok, false);
  assert.equal(emptyStar.code, 'star-required');
  const toSingle = await call('orbit_galaxy', { action: 'remove_star', galaxyId: 'g-001', name: 's-3' }, B);
  assert.equal(toSingle.ok, true, toSingle.message);
  assert.match(toSingle.message, /现在是单星：白小米/);
  const lastStar = await call('orbit_galaxy', { action: 'remove_star', galaxyId: 'g-001', name: '白小米' }, B);
  assert.equal(lastStar.ok, false);
  assert.equal(lastStar.code, 'last-star');
  reg = JSON.parse(fs.readFileSync(registryFile(dataDir), 'utf8'));
  assert.deepEqual(reg.galaxies.find((g) => g.id === 'g-001').stars.map((s) => s.name), ['白小米']);
  assert.equal(fs.readFileSync(file1, 'utf8'), beforeRemove);
  assert.equal(fs.readdirSync(path.dirname(registryFile(dataDir))).some((name) => name.includes('.tmp-')), false, 'atomic registry leaves no temp files');

  // 1.3.0 的旧总表没有 home：读时给最早的主屋星系补认领，下次写表落盘；别家星系不跟着沾光。
  const legacyHomeDir = path.join(root, 'legacy-home');
  fs.mkdirSync(legacyHomeDir, { recursive: true });
  const oldTable = JSON.parse(fs.readFileSync(registryFile(dataDir), 'utf8'));
  delete oldTable.galaxies.find((g) => g.id === 'g-001').home;
  fs.writeFileSync(registryFile(legacyHomeDir), JSON.stringify(oldTable));
  const adopted = readRegistry(legacyHomeDir);
  assert.equal(adopted.galaxies.find((g) => g.id === 'g-001').home, true);
  assert.equal(adopted.galaxies.find((g) => g.id === 'g-002').home, undefined);
  addStar(legacyHomeDir, 'g-001', '旧表补认', 123);
  const persisted = JSON.parse(fs.readFileSync(registryFile(legacyHomeDir), 'utf8'));
  assert.equal(persisted.galaxies.find((g) => g.id === 'g-001').home, true, 'the read-time claim persists on the next registry write');

  console.log('v31 universe passed: one dialogue one galaxy, attach adds, detach hides, reattach resumes, ledgers isolated, home stays home');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
