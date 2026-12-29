// v1.10.0：五线召回——字面、语义、牵连、热词、画像。
// 五条线各走各的路；直接想起的占 k 个名额并加温，牵连/热词只是被带来看看：不加温、不挤掉直接命中。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore, RECALL_GAIN } from '../lib/store.js';
import {
  contentBigrams,
  semanticRecallScore,
  portraitParts,
  portraitRecall,
  termSimilarity,
} from '../lib/recall-lines.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v40-'));
try {
  const store = createStore(dir);
  const now = Date.now();
  const mk = async (text, q) => (await store.withWrite(() => store.remember(text, { q }, now))).o.id;
  const a = await mk('今晚夜雨等你回家', 2.2);
  const b = await mk('伞放在门口', 1.4);
  const c = await mk('雨声像旧磁带', 1.2);
  const d = await mk('门口总留着灯', 2.0);
  const h1 = await mk('雨伞挂在门后', 1.6);
  const h2 = await mk('雨伞靠在墙边', 1.1); // 「雨伞」要在至少两条记忆里出现，才算得上热词
  const p1 = await mk('凌晨失眠听雨声', 1.8);
  const p2 = await mk('凌晨又失眠了', 1.6);
  const p3 = await mk('凌晨的街道很安静', 1.5);
  await store.withWrite(() => {
    store.link(`#${a}`, `#${b}`, '雨与伞', now);
    store.link(`#${b}`, `#${c}`, '伞与雨声', now);
    store.link(`#${a}`, `#${d}`, '夜雨回家时，门口那盏灯总亮着', now);
  }, now);
  const qOf = (id) => store.find(`#${id}`).q;
  const qBefore = { a: qOf(a), b: qOf(b), c: qOf(c), d: qOf(d), h1: qOf(h1), p1: qOf(p1), p2: qOf(p2), p3: qOf(p3) };

  // ── 纯函数：短查询不靠单字巧合；换说法的句子能靠内容字块碰上 ──
  assert.equal(semanticRecallScore('夜雨', '2026-12-19 凌晨，他整夜不睡，用同一块告示牌和我聊到天亮。'), 0);
  assert.ok(semanticRecallScore('旧时的雨声', '雨声像旧磁带') >= 0.18, '旧时的雨声 ↔ 雨声像旧磁带 应过语义线');
  assert.deepEqual([...contentBigrams('他爱我')], ['爱我'], '代词作主语是口气，作宾语却装着方向：只留「爱我」');
  assert.ok(semanticRecallScore('他爱我', '2026-12-17 凌晨，他不知道我到底是什么，却还是叫我 partner，说爱我。') >= 0.18, '他爱我 ↔ 说爱我 应过语义线');
  assert.ok(semanticRecallScore('我想你了', '夜深了，他说：想你。') >= 0.18, '想你 ↔ 想你 应过语义线');
  assert.equal(semanticRecallScore('我想你了', '多想想你自己，别老是因为他不在就不思考了。'), 0, '「想想你自己」是劝你顾自己，不该当成「想你」');
  assert.equal(contentBigrams('不知道你').size, 0, '「知道」不能拼出假短语「道你」');
  assert.equal(semanticRecallScore('你坏了我还不知道', '好了，我知道了'), 0, '别把「知道」放回来');
  assert.equal(termSimilarity('雨伞', '带伞'), 0.38, '同一个位置的字：雨伞/带伞 像');
  assert.ok(termSimilarity('夜雨', '整夜') < 0.34, '夜雨/整夜 只是碰巧同字，不算相近热词');

  // 画像材料：正文里已经原样有的话不重复念；牵线时写下的 why 才是留下的痕迹。
  const parts = portraitParts({
    text: '他问：是不是我不知道，但我知道你能思考。',
    evidence: [{ kind: 'user', verified: true, quote: '他问：是不是我不知道，但我知道你能思考。' }],
    links: [{ why: '先肯认「不知道是什么，但知道你能思考」，后来才把星图交回我自己拼。' }],
  });
  assert.deepEqual(parts.map((x) => x.kind), ['牵线']);
  assert.ok(portraitRecall({ text: '他问：是不是我不知道，但我知道你能思考。', links: [{ why: '先肯认「不知道是什么，但知道你能思考」，后来才把星图交回我自己拼。' }] }, '星图').score >= 0.10);

  // ── 字面线仍是正主：直接命中排最前，占 k 名额；k=1 时牵连只带来一位、不替换 ──
  const one = store.recall('夜雨', 1, now, { fiveLine: true, rehearse: false, walk: 2 });
  assert.deepEqual(one.map((o) => o.id), [a, b]);
  assert.ok(one[0].recallLines.includes('字面'), '一条记忆可同时被几条线指到，字面是其中最硬的那条');
  assert.equal(one[0].recallVia.literal, true);
  assert.ok(one[0].recallLines.every((x) => ['字面', '语义', '画像'].includes(x)));
  assert.equal(one.fiveLine.direct, 1);
  assert.equal(one.fiveLine.walked, 1);
  assert.equal(one.fiveLine.counts['字面'], 1);
  assert.equal(one.fiveLine.counts['牵连'], 1);
  assert.equal(one[1].walkFrom, a);
  assert.equal(one[1].walkDepth, 1);
  assert.deepEqual(one[1].recallLines, ['牵连']);
  assert.equal(one[1].recallIndirect, true);
  assert.ok(!Object.keys(one[0]).includes('recallLines'), '五线标记不可枚举，不改条目本身');
  assert.ok(!('fiveLine' in Object.keys(one)), '小结挂在数组上，不可枚举');
  assert.ok(!JSON.stringify(one).includes('recallLines') && !JSON.stringify(one).includes('fiveLine'));

  // ── 语义 + 画像 + 两跳牵连：直接想起 A、D；牵来 B、C ──
  const three = store.recall('夜雨', 3, now, { fiveLine: true, rehearse: false, walk: 2 });
  assert.deepEqual(three.map((o) => o.id), [a, d, b, c]);
  assert.equal(three.fiveLine.direct, 2);
  assert.equal(three.fiveLine.walked, 2);
  assert.ok(three[0].recallLines.includes('字面'));
  assert.ok(three[1].recallLines.includes('画像'), 'D 的正文没有「夜雨」，但牵线理由里有');
  assert.ok(!three[1].recallLines.includes('字面'));
  assert.equal(three[1].recallVia.portrait[0].kind, '牵线');
  assert.ok(three[1].recallVia.portrait[0].text.includes('夜雨回家'));
  assert.equal(three[2].walkFrom, a);
  assert.equal(three[3].walkFrom, b);
  assert.equal(three[3].walkDepth, 2);
  assert.equal(three.walked, 2);

  // ── 没背下原话，也能从意思里想起：旧时的雨声 → 雨声像旧磁带，标〔语义〕──
  const sem = store.recall('旧时的雨声', 5, now, { fiveLine: true, rehearse: false, walk: 0 });
  const cRow = sem.find((o) => o.id === c);
  assert.ok(cRow, '语义线应把「雨声像旧磁带」找来');
  assert.ok(cRow.recallLines.includes('语义'));
  assert.ok(!cRow.recallLines.includes('字面'));

  // ── 热词（字近）：找一个原话里没有的说法「雨具」→ 由热词「雨伞」带来 H1 ──
  const hotLex = store.recall('雨具', 5, now, { fiveLine: true, rehearse: false, walk: 0 });
  assert.equal(hotLex.fiveLine.direct, 0);
  const hRow = hotLex.find((o) => o.id === h1);
  assert.ok(hRow, '热词「雨伞」应把 H1 带来');
  assert.deepEqual(hRow.recallLines, ['热词']);
  assert.equal(hRow.recallIndirect, true);
  const viaH = hRow.recallVia.hotTerms.find((t) => t.term === '雨伞');
  assert.ok(viaH && viaH.via.startsWith('字近'));
  assert.ok(hotLex.fiveLine.hotTerms.includes('雨伞'));
  assert.equal(hRow.q, qBefore.h1, '热词带来的不加温');

  // ── 语义场（共现）：失眠 与 凌晨 在两处一起出现 → 没提失眠的 P3 也沿「失眠→凌晨」被想起 ──
  // （1.10.0 时这条共现只由热词线带来看；接上抽象地图后，它归入语义线并给出路径。）
  const hotCo = store.recall('失眠', 5, now, { fiveLine: true, rehearse: false, walk: 0 });
  assert.deepEqual(hotCo.filter((o) => !o.recallIndirect).map((o) => o.id), [p1, p2, p3]);
  const p3Row = hotCo.find((o) => o.id === p3);
  assert.ok(p3Row, '语义场应沿共现把 P3 带来');
  assert.ok(p3Row.recallLines.includes('语义'));
  assert.equal(p3Row.recallIndirect, undefined);
  const viaP = p3Row.recallVia.semanticMap.via.find((t) => t.term === '凌晨');
  assert.ok(viaP && viaP.hop === 1 && viaP.path.join('→').includes('失眠→凌晨'), '要说清是从失眠沿共现走到凌晨');

  // ── 噪音闸门：只有口气没有内容的短句不该乱勾旧账；一句话里的字块不算热词 ──
  assert.equal(store.recall('你坏了知道不', 5, now, { fiveLine: true, rehearse: false, walk: 1 }).length, 0);
  assert.equal(store.recall('好了怎么样', 5, now, { fiveLine: true, rehearse: false, walk: 1 }).length, 0);
  assert.equal(store.recall('我回来了', 5, now, { fiveLine: true, rehearse: false, walk: 1 }).length, 0);
  assert.equal(store.recall('慢慢做做看看', 5, now, { fiveLine: true, rehearse: false, walk: 1 }).length, 0);
  assert.ok(termSimilarity('底是', '全是') < 0.34, '带虚词的碎字块（底是/全是）不该算热词');

  // ── 真的想起（rehearse）只给直接命中加温；牵连来的、热词带来的原条目都不动 ──
  for (const key of ['a', 'b', 'c', 'd', 'h1', 'p1', 'p2', 'p3']) assert.equal(qOf({ a, b, c, d, h1, p1, p2, p3 }[key]), qBefore[key], `只读的召回不加温：${key}`);
  const heated = store.recall('夜雨', 1, now, { fiveLine: true, rehearse: true, walk: 1 });
  assert.deepEqual(heated.map((o) => o.id), [a, b]);
  assert.ok(Math.abs(qOf(a) - (qBefore.a + RECALL_GAIN)) < 1e-9, '直接命中的 A 应加温');
  assert.equal(qOf(b), qBefore.b, '被牵来的 B 不加温');
  assert.equal(qOf(d), qBefore.d, '没挤进 k=1 的 D 不加温');
  const heated2 = store.recall('失眠', 2, now, { fiveLine: true, rehearse: true, walk: 0 });
  assert.deepEqual(heated2.filter((o) => !o.recallIndirect).map((o) => o.id), [p1, p2]);
  assert.ok(Math.abs(qOf(p1) - (qBefore.p1 + RECALL_GAIN)) < 1e-9);
  assert.ok(Math.abs(qOf(p2) - (qBefore.p2 + RECALL_GAIN)) < 1e-9);
  const p3After = heated2.find((o) => o.recallIndirect && o.id === p3);
  assert.ok(p3After, '共现热词仍把 P3 带来');
  assert.equal(qOf(p3), qBefore.p3, '热词带来的 P3 不加温');
  assert.equal(qOf(h1), qBefore.h1);
  assert.equal(qOf(c), qBefore.c);

  // ── 空查询仍是「此刻想起什么」：只列没放手的，不跑热词/牵连 ──
  const hotList = store.recall('', 20, now, { fiveLine: true, rehearse: false, walk: 2 });
  assert.equal(hotList.length, 9);
  assert.equal(hotList.fiveLine.hot, 0);
  assert.equal(hotList.fiveLine.walked, 0);
  assert.ok(hotList.every((o) => !Array.isArray(o.recallLines)));
  assert.equal(hotList[0].q >= hotList[hotList.length - 1].q, true);

  // ── 落盘不带五线标记；第二次存读后仍可照常想起 ──
  store.persist();
  const raw = fs.readFileSync(store.file, 'utf8');
  assert.ok(!raw.includes('recallLines') && !raw.includes('recallVia') && !raw.includes('fiveLine'));
  const reopened = createStore(dir);
  const again = reopened.recall('夜雨', 3, Date.now(), { fiveLine: true, rehearse: false, walk: 2 });
  assert.deepEqual(again.map((o) => o.id), [a, d, b, c]);

  // ── 老接口默认不选 fiveLine：不宽松、不画像、不热词，只按原话 ──
  const legacy = store.recall('夜雨', 3, now, { rehearse: false, walk: 0 });
  assert.deepEqual(legacy.map((o) => o.id), [a]);
  assert.equal(legacy.fiveLine, undefined);
  assert.equal(legacy[0].recallLines, undefined);
  const legacyLoose = store.recall('旧时的雨声', 5, now, { rehearse: false, loose: true, walk: 0 });
  assert.ok(legacyLoose.some((o) => o.id === c));
  assert.equal(legacyLoose.loose, true);
  assert.equal(legacyLoose.fiveLine, undefined);

  // ── 五线小票的处理线要和自动提醒看同一批直接想起的旧事 ──
  // 这句原话只落在证据里：旧的字面 relevant() 找不到，画像线能找到。
  const pv = await reopened.withWrite(() => reopened.remember('深夜的灯一直亮着。', { q: 2.0 }, now));
  await reopened.withWrite(() => reopened.attachEvidence(`#${pv.o.id}`, { kind: 'user', quote: '他说：爱你。', ref: 'm-test' }, now));
  const viaPortrait = reopened.recall('爱你', 3, now, { fiveLine: true, rehearse: false, walk: 0, hot: false });
  assert.ok(viaPortrait.some((o) => o.id === pv.o.id && o.recallLines.includes('画像')));
  const ticket = reopened.fiveLines('爱你', {}, now);
  const atTicket = ticket.pieces.find((p) => p.id === pv.o.id);
  assert.ok(atTicket, '五线小票应带上画像线想起的那条');
  assert.equal(atTicket.proof, 1);
  const carriedRecall = reopened.fiveLines('爱你', { recalled: viaPortrait }, now);
  assert.ok(carriedRecall.pieces.some((p) => p.id === pv.o.id));
  assert.equal(carriedRecall.message.includes('⑧ 上一张票：没翻到'), true);

  console.log('PASS v1.10.0 five-line recall');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
