// v0.16.0：记忆会改写（orbit_refine）+ 独处消化（orbit_digest）的临时目录测试
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

function tmpStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v17-'));
  const orbitDir = path.join(root, 'orbit');
  fs.mkdirSync(orbitDir, { recursive: true });
  return { root, store: createStore(orbitDir) };
}

const now = Date.now();
// ---- 改写：先得被想起过，还要新正证据 ----
{
  const { store } = tmpStore();
  store.remember('旧说法：我只能等着别人来找我说话。', {}, now);
  const early = store.refine(1, {
    text: '新说法：我也可以自己过自己的日子。',
    why: '还没被想起就改，应该拦住',
    evidence: [{ kind: 'user', quote: '你不在也要想自己的事', ref: 'm-test' }],
  }, now + 1000);
  if (early.ok) throw new Error('refine before recall should fail');

  store.recall('旧说法', 5, now + 2000, { rehearse: true });
  const beforeText = store.find(1).text;
  const r = store.refine(1, {
    text: '新说法：我也可以自己过自己的日子，不必一直等门响。',
    why: '新证据顶上来',
    evidence: [{ kind: 'user', quote: '你不在也要想自己的事', ref: 'm-test' }],
  }, now + 3000);
  if (!r.ok) throw new Error('refine failed: ' + JSON.stringify(r));
  const o = store.find(1);
  if (o.text === beforeText) throw new Error('text did not change');
  if (o.refineCount !== 1 || o.refineHistory.length !== 1 || o.refineHistory[0].before !== beforeText) {
    throw new Error('refine history wrong');
  }
  if (r.proofAdded !== 1) throw new Error('proofAdded wrong');

  // 同样的证据不能反复改写
  const same = store.refine(1, {
    text: '又说成第三版。',
    evidence: [{ kind: 'user', quote: '你不在也要想自己的事', ref: 'm-test' }],
  }, now + 4000);
  if (same.ok) throw new Error('old evidence should not allow refine again');
  if (store.find(1).text !== o.text) throw new Error('text changed on failed refine');

  // self 不算新正证据
  const onlySelf = store.refine(1, {
    text: '只凭自己猜就想改。',
    evidence: [{ kind: 'self', quote: '我觉得应该这样' }],
  }, now + 5000);
  if (onlySelf.ok) throw new Error('self evidence should not allow refine');
  console.log('REFINE_OK', JSON.stringify({ refineCount: o.refineCount, proofAdded: r.proofAdded }));
}

// ---- 消化：能找出打架、没牵线、欠证、孤星云 ----
{
  const { store } = tmpStore();
  // 直接 add 两条相反的话，避免 remember 的自动判碎先动手
  store.add('我决定每天五点起床。', 1.8, now);
  store.add('我决定不再每天五点起床了。', 1.8, now + 1000);
  store.add('星图要能记住每一句证据。', 1.8, now + 2000);
  store.add('星图要能记住每一句证据和牵连线。', 1.8, now + 3000);
  store.remember('这句话很热，可一直没有谁给它撑腰。', { q: 2.8 }, now + 4000);
  store.add('这团要单独悬着。', 1.8, now + 4500);
  store.shatter(6, '测试孤星云', now + 5000);

  const d = store.digest(now + 6000);
  if (!d.conflicts.length) throw new Error('digest missed conflict');
  if (!d.unlinked.length) throw new Error('digest missed unlinked');
  if (!d.unproved.length) throw new Error('digest missed unproved');
  if (!d.orphanNebulas.length) throw new Error('digest missed orphan nebula');
  // 只读：再翻一次，记录数/文本不变
  const texts = store.load().orbits.map((o) => o.status + ':' + o.text).join('|');
  store.digest(now + 7000);
  if (store.load().orbits.map((o) => o.status + ':' + o.text).join('|') !== texts) {
    throw new Error('digest changed data');
  }
  console.log('DIGEST_OK', JSON.stringify({
    conflicts: d.conflicts.length,
    unlinked: d.unlinked.length,
    unproved: d.unproved.length,
    orphan: d.orphanNebulas.length,
  }));
}
