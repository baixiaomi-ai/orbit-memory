// 五线召回里的四条「找法」：字面之外，还能从意思、留下的痕迹、相近的热词里想起。
// 牵连线（links）仍由 store 里原来的 walk 负责。这里全是纯函数，不读写账本、不加温。
//
// 五条线各管什么：
//   字面 —— 原话里就有这几个字。
//   语义 —— 没背下原话，但内容字块和字序碰上了。
//   牵连 —— 顺着已经牵过的线走到老邻居（store.recall 里的 walk）。
//   热词 —— 这句里的词和别处常一起出现的热词相近，由热词把那条记忆带来。
//   画像 —— 他留下的原话/实据、我自己写下的牵线理由和改写理由，像不像他此刻在问的。
//
// 牵连与热词只是「来看看」，不算直接命中、不加温，也不能把直接命中挤掉；
// 画像像到够了（原始正证据、牵线/改写理由里的词句对得上）也算直接想起，可以加温。

import { normalizeText, bigrams, similarity } from './evidence.js';
import { extractTerms, cleanForMap } from './abstract-map.js';

export const FIVE_RETRIEVAL_LINES = Object.freeze(['字面', '语义', '牵连', '热词', '画像']);
export const SEMANTIC_DIRECT_MIN = 0.18;
export const PORTRAIT_DIRECT_MIN = 0.10;
export const HOT_RELATION_MIN = 0.34;
// 画像里的话是「留下的痕迹」，不是正文原话：同一个相似度，分量要比字面/正文语义轻一档。
export const PORTRAIT_SCALE = 0.7;

// 只用来判断「哪些字有内容」：代词、语气词、介词、常见虚词不单独当线索。
const STOP_CHARS = new Set([...'的了着过吗呢吧啊呀嘛哦嗯哈啦咯哇哟很就都也还不没在有和与或及而但却又再把被让给对向从到为以于之其这那哪我你他她它您咱各每某哪些个一二三几两上下里中时来去说想问看听要会能可该应什怎么为种样自是自己得地才刚再挺蛮']);

// 代词作主语时是口气（「他爱」「我说」），作宾语时却装着方向（「爱我」「想你」「陪着你」）。
// 只认「能带对象的动词 + 宾语代词」：不能凡是内容字都放行——「知道」不能拼出「道你」。
const OBJECT_PRONOUNS = new Set([...'我你他她它您咱']);
const OBJECT_VERBS = new Set([...'爱想陪等找看听问说抱亲牵疼护守帮信懂怪恨念怨骗害教养喂夸骂背忘']);

// 常见搭配，算字块时跳过；不是意义的终审，只是别让它们冒充热词。
const BIGRAM_STOP = new Set([
  '今晚', '今夜', '明天', '昨天', '今天', '现在', '以后', '以前', '时候',
  '什么', '怎么', '为什么', '可以', '可能', '一个', '这个', '那个', '这些', '那些', '哪种',
  '我们', '你们', '他们', '自己', '因为', '所以', '但是', '如果', '然后', '已经',
  '还是', '只是', '不是', '没有', '不会', '不能', '不要', '知道', '不知', '觉得', '应该',
  '需要', '真的', '其实', '当然', '虽然', '有点', '一点', '一些', '一样', '这样', '那样',
  '这里', '那里', '起来', '出来', '回来', '过来', '下去', '上去', '一起', '一下', '东西',
  '好了', '好吧', '行吧', '行吗', '对啊', '对吧', '是的', '就是', '还有', '慢慢',
]);

const CJK = /\p{Script=Han}/u;

export function isContentChar(c) {
  return !STOP_CHARS.has(c) && !/\s/.test(c);
}

/** 中文内容两字块：只在连续汉字里切，不跨标点、不跨英文，免得拼出假词。 */
export function contentBigrams(text) {
  const cleaned = cleanForMap(String(text ?? '')).toLowerCase();
  const runs = cleaned.match(/\p{Script=Han}+/gu) ?? [];
  const out = new Set();
  for (const run of runs) {
    const chars = [...run];
    for (let i = 0; i + 1 < chars.length; i += 1) {
      const a = chars[i];
      const b = chars[i + 1];
      const reflexive = chars[i + 2] === '自' || (chars[i + 2] === '们' && chars[i + 3] === '自');
      const takesObject = OBJECT_PRONOUNS.has(b) && OBJECT_VERBS.has(a) && !reflexive; // 「想想你自己」里的「想你」不是你
      if (STOP_CHARS.has(a) && !takesObject) continue;
      if (STOP_CHARS.has(b) && !takesObject) continue;
      const gram = a + b;
      if (a === b) continue; // 「慢慢」「看看」「做做」这类叠字多是口气，不拿去冒充内容字块或热词
      if (!BIGRAM_STOP.has(gram)) out.add(gram);
    }
    // 「陪着你」「想着你」中间隔一个「着」：三字一起留，别把「着」单独当线索。
    for (let i = 0; i + 2 < chars.length; i += 1) {
      const a = chars[i];
      if (chars[i + 1] === '着' && OBJECT_VERBS.has(a) && OBJECT_PRONOUNS.has(chars[i + 2])) out.add(a + '着' + chars[i + 2]);
    }
  }
  return out;
}

/** 一条记忆可被热词线看见的词：分词器给的词 + 中文内容两字块（补「星图」这类被切散的词）。 */
export function termsOfText(text) {
  const out = new Set();
  for (const t of extractTerms(String(text ?? ''))) {
    const term = String(t ?? '').toLowerCase();
    if (term.length < 2 || BIGRAM_STOP.has(term)) continue;
    if ([...term].length === 2 && term[0] === term[1]) continue;
    if ([...term].some((c) => STOP_CHARS.has(c))) continue;
    out.add(term);
  }
  for (const g of contentBigrams(text)) out.add(g);
  return out;
}

/**
 * 语义线：不看单个字的巧合，先看内容字块（去掉口头字后）像不像；
 * 再接上原来的整句 Dice/包含度，以及一点点单字重合，照顾短句和换了说法的原话。
 */
export function semanticRecallScore(query, text) {
  const nq = normalizeText(query);
  const nt = normalizeText(text);
  if (nq.length < 2 || nt.length < 2) return 0;
  // 从原句里取「内容两字块」，不把虚词抠掉后硬把两边拼一起（「坏知道」不是词）。
  const A = contentBigrams(query);
  const B = contentBigrams(text);
  if (!A.size || !B.size) return 0;
  let score = 0;
  let hit = 0;
  for (const g of A) if (B.has(g)) hit += 1;
  const minGrams = Math.max(1, Math.min(A.size, B.size));
  if (hit > 0) {
    const dice = (2 * hit) / Math.max(1, A.size + B.size);
    score = Math.max(score, dice, (hit / minGrams) * 0.82);
  }
  // 只有真的参加过一个内容字块的字才算单字线索；「知道」里的「知/道」不能各自去别的句子里碰运气。
  const qChars = [...new Set([...A].flatMap((g) => [...g]).filter((c) => CJK.test(c) && isContentChar(c)))];
  const tChars = new Set([...B].flatMap((g) => [...g]));
  let hitChars = 0;
  for (const c of qChars) if (tChars.has(c)) hitChars += 1;
  // 只剩一两个内容字时不靠单字硬凑（「夜雨」不该被「整夜不睡」勾走）；至少三个内容字才启用。
  if (hitChars > 0 && qChars.length >= 3) {
    const fuzzy = (hit + hitChars * 0.35) / minGrams;
    score = Math.max(score, Math.min(1, fuzzy * 0.9));
  }
  return Math.max(0, Math.min(1, score));
}

/**
 * 画像线的材料：除了原话本身，这条记忆还留下过什么？
 * evidence 里的 user/artifact 原话、牵线时我认下的 why、螺旋圈里的 why、改写时写的 why。
 * 已经原样写在正文里的不重复算（不然只是把原话再念一遍）。
 */
export function portraitParts(o) {
  const parts = [];
  const seen = new Set();
  const base = normalizeText(o?.text);
  const add = (kind, raw, weight) => {
    const text = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (text.length < 4) return;
    const norm = normalizeText(text);
    if (!norm || norm.length < 2) return;
    if (base && base.includes(norm)) return;
    const key = `${kind}:${norm}`;
    if (seen.has(key)) return;
    seen.add(key);
    parts.push({ kind, text: text.slice(0, 400), norm, weight });
  };
  for (const e of Array.isArray(o?.evidence) ? o.evidence : []) {
    if (!e || typeof e.quote !== 'string') continue;
    let weight = 0.58;
    if (e.kind === 'user') weight = e.verified === true ? 1.0 : 0.78;
    else if (e.kind === 'artifact') weight = e.verified === true ? 0.86 : 0.68;
    else if (e.verified === true) weight = 0.62;
    add('证据', e.quote, weight);
  }
  for (const l of Array.isArray(o?.links) ? o.links : []) {
    if (l && typeof l === 'object' && l.why) add('牵线', l.why, 0.78);
  }
  for (const r of Array.isArray(o?.spiral?.rings) ? o.spiral.rings : []) {
    if (r && r.why) add('螺旋', r.why, 0.62);
  }
  for (const h of Array.isArray(o?.refineHistory) ? o.refineHistory : []) {
    if (h && h.why) add('改写', h.why, 0.55);
  }
  return parts;
}

/** 画像线：这段话像不像他留下的语气/实据/我写下的理由。返回最像的一两处，不冒充分数就是事实。 */
export function portraitRecall(o, query) {
  const parts = portraitParts(o);
  if (!parts.length) return { score: 0, via: [] };
  const hits = [];
  for (const p of parts) {
    const s = semanticRecallScore(query, p.text) * p.weight * PORTRAIT_SCALE;
    if (s >= PORTRAIT_DIRECT_MIN) hits.push({ ...p, score: s });
  }
  hits.sort((a, b) => b.score - a.score);
  if (!hits.length) return { score: 0, via: [] };
  return {
    score: hits[0].score,
    via: hits.slice(0, 2).map((x) => ({ kind: x.kind, text: x.text.slice(0, 100), score: Number(x.score.toFixed(3)) })),
  };
}

/**
 * 热词池：只收还没放手的记忆。热 = 这条记忆自己的 q；越热的话，它带的词也越算热。
 * 同时记下「哪两个词曾在同一条记忆里一起出现」，给换了说法的查询搭桥。
 */
export function buildHotwordPool(entries) {
  const docs = new Map();
  const stats = new Map();
  for (const o of Array.isArray(entries) ? entries : []) {
    if (!o || o.status === 'gone') continue;
    const terms = termsOfText(o.text);
    if (!terms.size) continue;
    const weight = Math.max(0.25, Number(o.q) || 1.6);
    docs.set(o.id, { terms, weight });
    for (const t of terms) {
      let st = stats.get(t);
      if (!st) {
        st = { term: t, weight: 0, docCount: 0 };
        stats.set(t, st);
      }
      st.weight += weight;
      st.docCount += 1;
    }
  }
  const adjacency = new Map();
  const addAdj = (a, b, w) => {
    let m = adjacency.get(a);
    if (!m) {
      m = new Map();
      adjacency.set(a, m);
    }
    const edge = m.get(b) || { weight: 0, count: 0 };
    edge.weight += w;
    edge.count += 1;
    m.set(b, edge);
  };
  for (const doc of docs.values()) {
    const arr = [...doc.terms];
    for (let i = 0; i < arr.length; i += 1) {
      for (let j = i + 1; j < arr.length; j += 1) {
        addAdj(arr[i], arr[j], doc.weight);
        addAdj(arr[j], arr[i], doc.weight);
      }
    }
  }
  let maxWeight = 1;
  for (const st of stats.values()) if (st.weight > maxWeight) maxWeight = st.weight;
  return { docs, stats, adjacency, maxWeight };
}

/** 两个词面有多近：相同 = 1；包含 = .72；共享的字/字块越多越近，但纯字面近似最多 .5。 */
export function termSimilarity(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  if (a.includes(b) || b.includes(a)) return 0.72;
  // 虚词不算「词面相近」的桥：底是/全是、图是/这是 都只是共用了一个「是」。
  const ac = [...new Set([...a].filter(isContentChar))];
  const bc = new Set([...b].filter(isContentChar));
  let common = 0;
  for (const c of ac) if (bc.has(c)) common += 1;
  if (!common) return 0;
  const ba = bigrams(a);
  const bb = bigrams(b);
  let shared = 0;
  for (const g of ba) if (bb.has(g)) shared += 1;
  if (shared) return Math.min(0.72, 0.45 + (shared / Math.max(1, Math.min(ba.size, bb.size))) * 0.25);
  // 两字词只重一个字时，看是不是落在同一个位置：「雨伞/带伞」「星图/星空」像，「夜雨/整夜」只是碰巧同字。
  if (a.length === 2 && b.length === 2) {
    const samePos = [...a].filter((c, i) => c === [...b][i]).length;
    if (samePos === 1) return 0.38;
  }
  const dice = (2 * common) / (ac.length + bc.size);
  return Math.min(0.5, dice * 0.6);
}

/**
 * 这句里能引出哪些「相近的热词」：
 *  - 一是词面相近（只隔一笔、少一个字），
 *  - 二是共现（查询词在别处常和它一起出现），
 * 再乘一点热度权重。完全等于查询本身词的跳过——那是字面线的事。
 * 只认在至少两条记忆里出现过的词：一句话里碰巧挨着的字块（「头做」「图是」）不是热词。
 */
export function similarHotTerms(query, pool, { limit = 8 } = {}) {
  if (!pool || !pool.stats?.size) return [];
  const qText = String(query ?? '');
  const qWeights = new Map();
  for (const t of extractTerms(qText)) {
    const term = String(t ?? '').toLowerCase();
    if (term.length < 2 || BIGRAM_STOP.has(term)) continue;
    if ([...term].some((c) => STOP_CHARS.has(c))) continue;
    if ([...term].length === 2 && term[0] === term[1]) continue;
    qWeights.set(term, 1);
  }
  for (const g of contentBigrams(qText)) {
    if (!qWeights.has(g)) qWeights.set(g, 0.72);
  }
  if (!qWeights.size) return [];
  const scored = [];
  for (const st of pool.stats.values()) {
    if (st.term.length < 2 || qWeights.has(st.term)) continue;
    if (st.docCount < 2) continue;
    let lexical = 0;
    let viaLex = '';
    for (const [qt, qw] of qWeights) {
      const s = termSimilarity(qt, st.term) * qw;
      if (s > lexical) {
        lexical = s;
        viaLex = qt;
      }
    }
    let cooc = 0;
    let viaCo = '';
    for (const qt of qWeights.keys()) {
      const m = pool.adjacency.get(qt);
      if (!m) continue;
      const edge = m.get(st.term);
      // 「常一起出现」至少要一起出现在两条记忆里；一句里的相邻字块不算共现热度。
      if (!edge || edge.count < 2) continue;
      const w = edge.weight;
      const qs = pool.stats.get(qt);
      if (!qs) continue;
      const cos = w / Math.sqrt(Math.max(1e-9, qs.weight * st.weight));
      if (cos > cooc) {
        cooc = cos;
        viaCo = qt;
      }
    }
    const related = Math.max(lexical, cooc * 0.78);
    if (related < HOT_RELATION_MIN) continue;
    const heatNorm = Math.log1p(st.weight) / Math.log1p(Math.max(2, pool.maxWeight));
    const score = related * (0.62 + 0.38 * heatNorm);
    scored.push({
      term: st.term,
      score,
      related,
      heat: st.weight,
      docCount: st.docCount,
      via: lexical >= cooc * 0.78 ? `字近·${viaLex}` : `共现·${viaCo}`,
    });
  }
  scored.sort((a, b) => (b.score - a.score) || (b.heat - a.heat) || a.term.localeCompare(b.term));
  return scored.slice(0, Math.max(0, Math.trunc(Number(limit) || 0)));
}

/** 用相近热词把记忆带来看一眼：返回未放手的原条目，按最热的相关词排。 */
export function hotwordRecall(query, entries, pool, { limit = 2, excludeIds = new Set(), maxTerms = 8 } = {}) {
  const terms = similarHotTerms(query, pool, { limit: maxTerms });
  if (!terms.length) return [];
  const byTerm = new Map(terms.map((t, i) => [t.term, { ...t, rank: i }]));
  const found = [];
  for (const o of Array.isArray(entries) ? entries : []) {
    if (!o || o.status === 'gone' || excludeIds.has(o.id)) continue;
    const doc = pool.docs.get(o.id);
    if (!doc) continue;
    const matched = [];
    for (const t of doc.terms) {
      const spec = byTerm.get(t);
      if (spec) matched.push(spec);
    }
    if (!matched.length) continue;
    matched.sort((a, b) => b.score - a.score);
    const rest = matched.slice(1).reduce((s, x) => s + x.score, 0);
    const score = matched[0].score + Math.min(0.25, rest * 0.08);
    found.push({ entry: o, score, terms: matched.slice(0, 3) });
  }
  found.sort((a, b) => (b.score - a.score) || ((Number(b.entry.q) || 0) - (Number(a.entry.q) || 0)) || String(a.entry.id).localeCompare(String(b.entry.id)));
  return found.slice(0, Math.max(0, Math.min(20, Math.trunc(Number(limit) || 0))));
}
