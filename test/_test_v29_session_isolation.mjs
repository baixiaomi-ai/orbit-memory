// v0.24.0：每个会话一本轨道账。工具路由、并发作用域、空会话 id 都不能串账。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apply as applyOrbit } from '../index.js';
import { encodeSessionKey, sessionDataDir } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v29-'));
const dataDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
fs.mkdirSync(nebulaDir, { recursive: true });

const A = 'session-aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
const B = 'session-bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
const A1 = '蓝鲸月盐只留在甲会话的轨道上';
const B1 = '赤狐星砂只留在乙会话的轨道上';
const A2 = '甲会话第二颗青梅味的念头';
const B2 = '乙会话第二颗松脂味的念头';
const notes = [[101, A1], [202, B1], [303, A2], [404, B2]];
fs.writeFileSync(path.join(nebulaDir, 'notes.jsonl'), notes.map(([id, text]) => JSON.stringify({ id, text })).join('\n') + '\n');

try {
  const tools = new Map();
  const ctx = {
    inject(deps, cb) {
      if (deps.includes('tools')) cb({ tools: { register(tool) { tools.set(tool.name, tool); } } });
    },
    // 这个测试只走工具注册这条线，不需要真的监听器和定时器。
    effect() { return () => {}; },
    on() { return () => {}; },
    logger: { info() {}, warn() {} },
  };
  applyOrbit(ctx, { dataDir, nebulaDir, wakeEveryMs: 600_000 });
  assert.ok(tools.has('orbit_remember') && tools.has('orbit_recall'), 'tools registered');

  const call = (name, args, sid) => tools.get(name).execute(args, { agent: { id: sid } });

  // 并发写：两个会话同时产出 #1，各自都从 1 起，不合并、不串目录。
  const [ra, rb] = await Promise.all([
    call('orbit_remember', { text: A1 }, A),
    call('orbit_remember', { text: B1 }, B),
  ]);
  assert.equal(ra.ok, true);
  assert.equal(rb.ok, true);
  assert.match(ra.message, /记下 #1/);
  assert.match(rb.message, /记下 #1/);
  const fileA = path.join(sessionDataDir(dataDir, A), 'orbits.json');
  const fileB = path.join(sessionDataDir(dataDir, B), 'orbits.json');
  assert.ok(fs.existsSync(fileA) && fs.existsSync(fileB), 'separate ledgers');
  assert.notEqual(fileA, fileB);
  assert.equal(fs.existsSync(path.join(dataDir, 'orbits.json')), false, 'root legacy file is not the live ledger');

  // 读也只读自己：甲查得到蓝鲸，查不到乙的赤狐；乙反过来。
  const [qa, qb, crossA, crossB] = await Promise.all([
    call('orbit_recall', { query: '蓝鲸月盐', walk: 0 }, A),
    call('orbit_recall', { query: '赤狐星砂', walk: 0 }, B),
    call('orbit_recall', { query: '赤狐星砂', walk: 0 }, A),
    call('orbit_recall', { query: '蓝鲸月盐', walk: 0 }, B),
  ]);
  assert.match(qa.message, new RegExp(A1));
  assert.doesNotMatch(qa.message, new RegExp(B1));
  assert.match(qb.message, new RegExp(B1));
  assert.doesNotMatch(qb.message, new RegExp(A1));
  assert.match(crossA.message, /没有想起来/);
  assert.match(crossB.message, /没有想起来/);

  // 再并发各写一条，仍落在各自的 #2；乙重复自己的旧句只并进乙的 #1。
  const [ra2, rb2, rbDup] = await Promise.all([
    call('orbit_remember', { text: A2 }, A),
    call('orbit_remember', { text: B2 }, B),
    call('orbit_remember', { text: B1 }, B),
  ]);
  assert.match(ra2.message, /记下 #2/);
  assert.match(rb2.message, new RegExp('记下 #' + (rbDup.message.includes('记下 #2') ? '3' : '2')));
  assert.match(rbDup.message, /并进去了|记下/);
  const dataA = JSON.parse(fs.readFileSync(fileA, 'utf8'));
  const dataB = JSON.parse(fs.readFileSync(fileB, 'utf8'));
  assert.deepEqual(dataA.orbits.map((o) => o.text), [A1, A2]);
  assert.equal(dataA.orbits.every((o) => o.id <= 2), true);
  assert.equal(dataB.orbits.some((o) => o.text === A1 || o.text === A2), false);
  assert.ok(dataB.orbits.some((o) => o.text === B1));
  assert.ok(dataB.orbits.some((o) => o.text === B2));
  assert.equal(new Set(dataB.orbits.map((o) => o.text)).size, dataB.orbits.length, 'B duplicate merged');

  // 状态里的数据路径也是本会话的。
  const st = await call('orbit_status', {}, A);
  assert.match(st.message, new RegExp(encodeSessionKey(A)));
  assert.doesNotMatch(st.message, new RegExp(encodeSessionKey(B)));

  // 没有会话 id 就拒绝：不落根账，也不落任何一个已有会话。
  const beforeA = fs.readFileSync(fileA, 'utf8');
  const beforeB = fs.readFileSync(fileB, 'utf8');
  const orphan = await tools.get('orbit_remember').execute({ text: '没有会话的孤句' }, {});
  assert.equal(orphan.ok, false);
  assert.match(orphan.message, /拿不到会话 id/);
  const sessionsDir = path.join(dataDir, 'sessions');
  assert.deepEqual(fs.readdirSync(sessionsDir).sort(), [encodeSessionKey(A), encodeSessionKey(B)].sort());
  assert.equal(fs.readFileSync(fileA, 'utf8'), beforeA);
  assert.equal(fs.readFileSync(fileB, 'utf8'), beforeB);

  // 含路径字符的会话 id 也只是 sessions/ 下的一层安全目录名。
  const odd = sessionDataDir(dataDir, '../../别处/with space');
  assert.equal(path.dirname(odd), sessionsDir);
  assert.match(path.basename(odd), /^[A-Za-z0-9_-]+$/);
  assert.equal(encodeSessionKey('../../别处/with space').includes('..'), false);

  console.log('v29 session isolation passed: concurrent tools, recall, status, no-session rejection');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
