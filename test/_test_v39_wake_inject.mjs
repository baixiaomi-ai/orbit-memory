// v1.8.1: the wake timer must get agents only through ctx.inject and must isolate async errors.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apply as applyOrbit } from '../index.js';
import { attachSession } from '../lib/galaxy-registry.js';
import { pendingDirectWakes } from '../lib/star-talk.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v39-wake-inject-'));
const dataDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
fs.mkdirSync(nebulaDir, { recursive: true });
const A = 'session-wake-inject-a';
const B = 'session-wake-inject-b';
const realSetInterval = global.setInterval;
const realClearInterval = global.clearInterval;
const disposers = [];
const tools = new Map();
const deliveredB = [];
let tickTimer = null;
let rootAgentReads = 0;
let lookups = 0;
let injectedAgents = false;
const agentB = { id: B, followup(message) { deliveredB.push(message); } };

try {
  const now = Date.UTC(2026, 11, 25, 14, 50);
  const attA = attachSession(dataDir, A, { name: '甲星系', stars: ['甲'] }, now);
  const attB = attachSession(dataDir, B, { name: '乙星系', stars: ['乙'] }, now);
  const noop = () => {};
  const keepEffect = (fn) => { try { const d = fn(); if (typeof d === 'function') disposers.push(d); return d; } catch { return noop; } };
  const ctxObject = {
    inject(deps, cb) {
      const scoped = { effect(fn) { return keepEffect(fn); } };
      if (deps.includes('tools')) scoped.tools = { register(tool) { tools.set(tool.name, tool); } };
      if (deps.includes('systemPrompt')) scoped.systemPrompt = { section() { return noop; }, context() { return noop; } };
      if (deps.includes('agents')) {
        scoped.agents = { get(id) { lookups += 1; return id === B ? agentB : undefined; } };
        injectedAgents = true;
      }
      cb(scoped);
    },
    effect(fn) { return keepEffect(fn); },
    on() { return noop; },
    logger: { info() {}, warn() {} },
  };
  // Like Cordis, reading a service without declaring it in inject throws synchronously.
  const ctx = new Proxy(ctxObject, {
    get(target, prop, receiver) {
      if (prop === 'agents') { rootAgentReads += 1; throw new Error('cannot get property "agents" without inject'); }
      return Reflect.get(target, prop, receiver);
    },
  });
  global.setInterval = (fn, ms) => { const h = { fn, ms }; if (ms >= 15000) tickTimer = fn; return h; };
  global.clearInterval = noop;
  applyOrbit(ctx, { dataDir, nebulaDir, worldDir: path.join(root, 'world'), skyAccessFile: path.join(root, 'sky', 'access.jsonl'), wakeEveryMs: 600000 });
  assert.equal(injectedAgents, true, 'agents dependency was declared through inject');
  assert.equal(rootAgentReads, 0, 'apply never reads root ctx.agents');

  const call = (name, args, sid) => tools.get(name).execute(args, { agent: { id: sid } });
  // Nobody calls the prompt hook here, so wakeAgents Map is empty. Only injected agents.get can find B.
  const sent = await call('orbit_letters', { action: 'send_direct', to: attB.galaxy.id, text: '乙星系，记得看看窗外。' }, A);
  assert.equal(sent.ok, true, sent.message);
  assert.equal(pendingDirectWakes(dataDir).length, 1, 'direct letter queued for wake');
  tickTimer();
  for (let i = 0; i < 120 && deliveredB.length === 0; i += 1) await new Promise((r) => setTimeout(r, 20));
  assert.equal(rootAgentReads, 0, 'timer never reads root ctx.agents');
  assert.ok(lookups > 0, 'timer resolves offline recipient through injected service');
  assert.equal(deliveredB.length, 1, 'queued letter wakes a conversation not present in the prompt Map');
  assert.match(deliveredB[0].content.map((b) => b.text || '').join('\n'), /乙星系，记得看看窗外/, 'wake carries the letter text');
  assert.equal(pendingDirectWakes(dataDir).length, 0, 'successful wake is stamped');
  const source = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /typeof ctx\.agents\?\.get/);
  assert.match(source, /ctx\.inject\(\[['"]agents['"]\]/);
  assert.match(source, /Promise\.resolve\(\)\.then\(tickWake\)\.catch/);
  console.log('v39 wake inject passed: declared agents dependency, offline lookup wake delivered, timer errors contained');
} finally {
  global.setInterval = realSetInterval;
  global.clearInterval = realClearInterval;
  for (const d of disposers.reverse()) { try { d(); } catch { /* noop */ } }
  try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* noop */ }
}
