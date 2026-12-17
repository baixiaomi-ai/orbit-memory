// v0.5.0：Nebula seen.jsonl -> 轨道 rehearse 桥的测试（临时目录，不碰真数据）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v05-'));
const orbitDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
fs.mkdirSync(orbitDir, { recursive: true });
fs.mkdirSync(nebulaDir, { recursive: true });
const store = createStore(orbitDir);
const text = '旧想法换成：忘掉不是丢，是让它飞远；需要时自己会回来。';
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
fs.writeFileSync(path.join(nebulaDir, 'notes.jsonl'), JSON.stringify({ id: 7, at: iso(now - 1000), text }) + '\n', 'utf8');
fs.writeFileSync(path.join(nebulaDir, 'seen.jsonl'), JSON.stringify({ rid: 7, at: iso(now - 500) }) + '\n', 'utf8');
store.remember(text, {}, now - 1000);

const r1 = await store.syncNebula(nebulaDir, now);
const o1 = store.find(1);
if (!r1.ok || r1.processed !== 1 || r1.matched !== 1) throw new Error('first sync failed: ' + JSON.stringify(r1));
if (o1.recallCount !== 1 || o1.nebulaRecallCount !== 1) throw new Error('rehearse count wrong');
if (!(o1.q > 1.7)) throw new Error('q did not rise: ' + o1.q);

const r2 = await store.syncNebula(nebulaDir, now + 1000);
if (r2.processed !== 0 || r2.matched !== 0) throw new Error('not idempotent: ' + JSON.stringify(r2));

// 同一条 15 分钟内再来一次：应被冷却挡住
fs.appendFileSync(path.join(nebulaDir, 'seen.jsonl'), JSON.stringify({ rid: 7, at: iso(now + 2000) }) + '\n', 'utf8');
const r3 = await store.syncNebula(nebulaDir, now + 60_000);
if (!r3.ok || r3.processed !== 1 || r3.matched !== 0 || r3.skipped !== 1) throw new Error('cooldown failed: ' + JSON.stringify(r3));

// 过 15 分钟后再被想起：可再加一次
fs.appendFileSync(path.join(nebulaDir, 'seen.jsonl'), JSON.stringify({ rid: 7, at: iso(now + 16 * 60_000) }) + '\n', 'utf8');
const r4 = await store.syncNebula(nebulaDir, now + 16 * 60_000);
if (!r4.ok || r4.matched !== 1) throw new Error('second rehearse failed: ' + JSON.stringify(r4));
if (store.find(1).nebulaRecallCount !== 2) throw new Error('nebulaRecallCount wrong');
const audit = fs.readFileSync(store.auditFile, 'utf8');
if (!audit.includes('bridge-rehearse')) throw new Error('missing bridge audit');
const state = JSON.parse(fs.readFileSync(store.bridgeFile, 'utf8'));
if (state.matchedTotal !== 2) throw new Error('state matchedTotal wrong');

console.log('OK', JSON.stringify({ q: Number(store.find(1).q.toFixed(2)), recallCount: store.find(1).recallCount, nebulaRecallCount: store.find(1).nebulaRecallCount, processedTotal: state.processedTotal, matchedTotal: state.matchedTotal }));
