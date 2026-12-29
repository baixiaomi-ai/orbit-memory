// 中文语义场：抽象地图里的同词 / 字缘 / 共现，接成语义想起。
// 只读验证，不碰真实账本；地图靠统计与联想，不拿它当事实。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { semanticRecallScore } from '../lib/recall-lines.js';
import {
  semanticTerms,
  buildSemanticField,
  seedSemanticField,
  semanticFieldRecall,
  semanticFieldStats,
} from '../lib/semantic-field.js';

// ── 词项：中文词 + 词内字块；代词作宾语的小短语；不拼跨词的碎字块 ──
assert.deepEqual([...semanticTerms('星图')], ['星图'], '分词器把星图切成星|图，也要接回来');
assert.ok(semanticTerms('轨道记忆').has('轨道') && semanticTerms('轨道记忆').has('记忆'));
assert.ok(!semanticTerms('轨道记忆').has('道记'), '不能跨词拼出道记');
assert.deepEqual([...semanticTerms('他爱我')], ['爱我']);
assert.equal(semanticTerms('我想你了').size, 0, '想你/想你 的口语不该落成实词');
assert.ok(semanticTerms('中文语义模型').has('语义') && semanticTerms('中文语义模型').has('模型'));
assert.equal(semanticTerms('你坏了知道不').size, 0);
assert.ok(semanticTerms('晚安').has('晚安'), '晚安本身是个词，但不该拆出单字或跨词碎块');
assert.equal(semanticTerms('晚安').size, 1);

// ── 纯地图：字缘 思维≈思考；共现 失眠→凌晨→只写凌晨的旧事 ──
{
  const docs = [
    { kind: 'wiki', name: '思', text: '批判性思维不是挑刺。思维要能转向。', weight: 1.1 },
    { kind: 'diary', name: '思二', text: '今晚聊到思维，他说思维像水。', weight: 1 },
    { kind: 'diary', name: '思三', text: '我把思维写在纸上。', weight: 1 },
    { kind: 'diary', name: '思四', text: '能思考，就继续思考。', weight: 1 },
    { kind: 'diary', name: '睡一', text: '失眠的夜里，凌晨很安静。', weight: 1 },
    { kind: 'diary', name: '睡二', text: '又是失眠，又是凌晨。', weight: 1 },
    { kind: 'orbit', id: 1, name: '#1', orbitId: 1, text: '他说，能思考就好。', weight: 1 },
    { kind: 'orbit', id: 2, name: '#2', orbitId: 2, text: '凌晨的街道很安静。', weight: 1 },
    { kind: 'orbit', id: 3, name: '#3', orbitId: 3, text: '失眠时听雨。', weight: 1 },
  ];
  const field = buildSemanticField(docs);
  assert.ok(field.nodes.has('思维') && field.nodes.has('思考'));
  const seeds = seedSemanticField('思维', field);
  assert.equal(seeds.get('思维')?.how, '同词');
  assert.equal(seeds.get('思考')?.how, '字缘', '思维和思考只隔一个同位置的「思」字，要算字缘近邻');
  const hit = semanticFieldRecall('思维', field, docs.filter((d) => d.kind === 'orbit'));
  assert.ok(hit.get('1')?.score >= 0.18, '只写了思考的旧事，应被思维借字缘碰到');
  assert.equal(hit.get('1').via[0].term, '思考');
  assert.equal(hit.get('1').via[0].hop, 0);
  assert.equal(hit.get('1').via[0].origin, '思维');
  // 原文没有「思维」二字，旧的单句字块算法本就碰不到它；是地图把它接上的。
  assert.equal(semanticRecallScore('思维', docs.find((d) => d.orbitId === 1).text), 0);

  const slept = semanticFieldRecall('失眠', field, docs.filter((d) => d.kind === 'orbit'));
  assert.ok(slept.has('3'), '失眠直接碰到 #3');
  assert.ok(slept.has('2'), '没提失眠的凌晨，要沿共现被牵来');
  const via = slept.get('2').via.find((v) => v.term === '凌晨');
  assert.ok(via && via.hop === 1, '要说清是走了一跳');
  assert.equal(via.how, '共现');
  assert.equal(via.from, '失眠');
  assert.deepEqual(via.path, ['失眠', '凌晨']);
  assert.ok(via.score >= 0.26, '纯传播的词门槛要比同词高一点');
  assert.equal(semanticFieldStats(field, slept.activation).active, slept.activation.size);
}

// ── 生词不进地图乱攀亲；多实词查询不做字缘乱扩 ──
{
  const field = buildSemanticField([
    { kind: 'diary', name: 'a', text: '雨伞挂在门后。雨伞是蓝色的。', weight: 1 },
    { kind: 'diary', name: 'b', text: '雨伞靠在墙边。', weight: 1 },
    { kind: 'diary', name: 'c', text: '他记住了这件事。记住就好。', weight: 1 },
    { kind: 'diary', name: 'd', text: '记住要喝水。', weight: 1 },
    { kind: 'diary', name: 'e', text: '这段记忆很短。记忆会变形。', weight: 1 },
    { kind: 'diary', name: 'f', text: '把记忆写下来。', weight: 1 },
  ]);
  assert.equal(seedSemanticField('雨具', field).size, 0, '雨具不是场上的词，不该靠共用一个雨字乱抓雨伞');
  const multi = seedSemanticField('轨道记忆', field);
  assert.ok(!multi.has('记住'), '多实词查询不让「记忆」的字缘近邻「记住」来抢位');
}

// ── 接进 store：主屋借世界的认识/日记长出语义场，别的星系不借 ──
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v41-'));
try {
  const world = path.join(root, 'world');
  const homeDir = path.join(root, 'home');
  const otherDir = path.join(root, 'other');
  fs.mkdirSync(path.join(world, 'room', '认识'), { recursive: true });
  fs.mkdirSync(path.join(world, 'diary'), { recursive: true });
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(otherDir, { recursive: true });
  fs.writeFileSync(path.join(world, 'room', '认识', '思.md'), '批判性思维不是挑刺。思维要能转向。\n', 'utf8');
  fs.writeFileSync(path.join(world, 'diary', '2026-12-29.md'), '今晚聊到思维，他说思维像水。\n', 'utf8');

  const now = Date.now();
  const mk = async (store, text, q) => (await store.withWrite(() => store.remember(text, { q }, now))).o.id;
  const home = createStore(homeDir, { scopedSession: true, semanticWorldDir: world });
  const e1 = await mk(home, '他问：是不是我不知道，但我知道你能思考。', 2.0);
  const e2 = await mk(home, '多想想自己，别老是因为他不在就不思考。', 1.5);
  const e3 = await mk(home, '雨停以后，门口积了一小水洼。', 1.2);
  const before = [e1, e2, e3].map((id) => home.find(`#${id}`).q);

  // 旧字块只碰得到思考，碰不到思维。
  assert.equal(semanticRecallScore('思维', home.find(`#${e1}`).text), 0);
  const rows = home.recall('思维', 5, now, { fiveLine: true, rehearse: false, walk: 0 });
  assert.deepEqual(rows.map((o) => o.id), [e1, e2], '认识页把思维长成节点，旧事里只写思考也该被想起');
  for (const o of rows) {
    assert.ok(o.recallLines.includes('语义'));
    assert.ok(!o.recallLines.includes('字面'));
    const map = o.recallVia.semanticMap;
    assert.ok(map && map.via.length);
    assert.equal(map.via[0].term, '思考');
    assert.equal(map.via[0].hop, 0);
    assert.equal(map.via[0].how, '字缘');
    assert.equal(map.via[0].origin, '思维');
  }
  const report = rows.fiveLine.semanticField;
  assert.ok(report && report.docs >= 5, '语义场读进了两份世界材料和三条轨道');
  assert.ok(report.nodes > 0 && report.edges >= 0 && report.orbitDocs === 3);
  assert.ok(report.active > 0);
  assert.deepEqual([e1, e2, e3].map((id) => home.find(`#${id}`).q), before, '语义场只读，不加温');

  // 第二次问：同一张场还在，答得一样；不是每次重读重算一整张地图。
  const again = home.recall('思维', 5, now, { fiveLine: true, rehearse: false, walk: 0 });
  assert.deepEqual(again.map((o) => o.id), [e1, e2]);
  assert.deepEqual(again.fiveLine.semanticField, report);

  // 落盘不带任何语义场/路径的临时元数据。
  home.persist();
  const raw = fs.readFileSync(home.file, 'utf8');
  assert.ok(!raw.includes('semanticMap') && !raw.includes('semanticField') && !raw.includes('recallLines'));

  // 语气话仍安静。
  assert.equal(home.recall('你坏了知道不', 5, now, { fiveLine: true, rehearse: false, walk: 1 }).length, 0);

  // 另一个星系只拿自己的轨道账，不借主屋认识/日记：同样三条记忆，问思维不该想起。
  const other = createStore(otherDir, { scopedSession: true });
  for (const [text, q] of [
    ['他问：是不是我不知道，但我知道你能思考。', 2.0],
    ['多想想自己，别老是因为他不在就不思考。', 1.5],
    ['雨停以后，门口积了一小水洼。', 1.2],
  ]) await mk(other, text, q);
  const isolated = other.recall('思维', 5, now, { fiveLine: true, rehearse: false, walk: 0 });
  assert.equal(isolated.fiveLine.counts.语义, 0, '主屋的认识页词场不能漏给别的星系');
  assert.ok(!isolated.some((o) => o.recallLines?.includes('语义') || o.recallVia?.semanticMap), '别的星系不能借主屋的字缘近邻');
  assert.ok(isolated.filter((o) => !o.recallIndirect).length === 0, '它自己的轨道场没有「思维」这个入口，直接线不该亮');
  assert.equal(isolated.fiveLine.semanticField.active, 0);
  // 它自己的两条「思考」仍能靠同词想起。
  const own = other.recall('思考', 5, now, { fiveLine: true, rehearse: false, walk: 0 });
  assert.deepEqual(own.map((o) => o.id), [1, 2]);

  console.log('PASS v1.11.0 semantic field from abstract map');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
