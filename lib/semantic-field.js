// 中文语义场：把抽象地图里「词与词一起出现」的线，接成语义想起走的路。
//
// 为什么另起这一层：
// 原来的 semanticRecallScore 只是把句子切成内容两字块，看两句话重合了多少；
// 它能照顾换语序，却不懂字词之间的牵连——问「思维」，碰不到只写了「思考」的旧事。
// 中文的词短、字重，字与字能咬出词，词与词又在同一段日子里彼此挨着。
// 这里就用两样东西当地图：
//   1. 词本身：分词给出的词 + 中文词内两字块（星图、雨声这类会被切散的词）；
//   2. 邻接：在记忆里反复一起出现（共现），以及只隔一个共同汉字的「字缘」。
// 查询先落到地图上，再沿共现线走一两步，最后才去碰那些带着附近概念的旧事。
// 全是语言统计与联想，不是事实判断；只读，不写账本、不加温。

import { extractTerms, cleanForMap } from './abstract-map.js';
import { contentBigrams, termSimilarity, isContentChar } from './recall-lines.js';

export const SEMANTIC_MAP_DIRECT_MIN = 0.18;
// 只靠沿共现线牵过来的词，门槛要更高：一句里的相邻词太多，别让「凌晨」把整本旧账都带上来。
export const SEMANTIC_MAP_PROPAGATED_MIN = 0.26;
export const SEMANTIC_SEED_MIN = 0.18;
export const SEMANTIC_FIELD_MIN_COUNT = 2;
export const SEMANTIC_FIELD_MIN_DOCS = 2;
export const SEMANTIC_EDGE_MIN_COOC = 2;
// 沿共现线走时的衰减：一跳到邻词，二跳只在很硬的关系上还留一点。
export const SEMANTIC_HOP1 = 0.62;
export const SEMANTIC_HOP2 = 0.36;
// 一起出现得再密也只是一条线索；乘子的下限保证「常常一起出现」真的能把人带到邻词。
export const SEMANTIC_EDGE_FLOOR = 0.42;

const HAN_WORD = /^\p{Script=Han}{1,8}$/u;
const HAN_ONLY = /^\p{Script=Han}{2,8}$/u;
const WORD_SEGMENTER = new Intl.Segmenter('zh-CN', { granularity: 'word' });

function addAll(set, iterable) {
  for (const x of iterable) set.add(x);
  return set;
}

/**
 * 中文词项：比 extractTerms 多留两类中文自己的东西——
 *  - 词内的两字块：分词器把「星图」拆成「星|图」时，把相邻两个单字接回来；
 *  - 带宾语代词的小短语：「他爱我」里留「爱我」，不留跨词的杂配（「轨道记忆」不拼「道记」）。
 * 拉丁词沿用 extractTerms 的白名单（AI、DSH、Nebula…），统一小写便于落图。
 */
export function semanticTerms(text) {
  const cleaned = cleanForMap(String(text ?? '')).toLowerCase();
  const out = new Set();
  for (const raw of extractTerms(cleaned)) {
    const term = String(raw ?? '').toLowerCase();
    if (!term) continue;
    if (HAN_ONLY.test(term) || /^[a-z][a-z0-9_-]{1,15}$/.test(term)) out.add(term);
  }
  for (const piece of WORD_SEGMENTER.segment(cleaned)) {
    const raw = String(piece.segment ?? '').trim();
    if (!piece.isWordLike || !raw || !HAN_WORD.test(raw)) continue;
    addAll(out, contentBigrams(raw));
  }
  // 相邻单字拼回一个两字词：分词器把没见过的「星图」切成 星|图 时，这里把它接回来；
  // 只在两个都是单字时接，不跨进「轨道」「记忆」这种已经成词的多字块，免得又拼出「道记」。
  let prevSingle = '';
  for (const piece of WORD_SEGMENTER.segment(cleaned)) {
    const raw = String(piece.segment ?? '').trim();
    if (!piece.isWordLike || !raw || !HAN_WORD.test(raw)) {
      prevSingle = '';
      continue;
    }
    if ([...raw].length === 1) {
      if (prevSingle && prevSingle !== raw) addAll(out, contentBigrams(prevSingle + raw));
      prevSingle = raw;
    } else {
      prevSingle = '';
    }
  }
  return out;
}

function splitSentences(text) {
  return String(text ?? '')
    .replace(/\r\n/g, '\n')
    .split(/[。！？!?；;\n]+/u)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
}

function safeWeight(doc) {
  const n = Number(doc?.weight);
  return Number.isFinite(n) && n > 0 ? Math.max(0.05, Math.min(8, n)) : 1;
}

/**
 * 从一组文档（认识/日记/笔记/轨道）建中文语义场。
 * nodes：只留反复出现的词（默认至少出现两次、跨两份材料），免得一句话里的碎字块也成大陆。
 * adjacency：只留这些词在同一句里反复一起出现的边；strength 是 0..1 的余弦式强度。
 * charIndex：汉字 → 词表，查询时用来找「只隔一个同字」的近词（思→思考/思维）。
 * docsByOrbit：轨道条目 id → 它在这张场里的词，评分时直接取。
 */
export function buildSemanticField(sources, options = {}) {
  const minCount = Math.max(1, Math.trunc(Number(options.minCount) || SEMANTIC_FIELD_MIN_COUNT));
  const minDocs = Math.max(1, Math.trunc(Number(options.minDocCount) || SEMANTIC_FIELD_MIN_DOCS));
  const minCooc = Math.max(1, Math.trunc(Number(options.minCooc) || SEMANTIC_EDGE_MIN_COOC));
  const docs = [];
  const nodes = new Map();
  const edges = new Map();
  const docsByOrbit = new Map();
  const edgeKey = (a, b) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);

  for (const doc of Array.isArray(sources) ? sources : []) {
    if (!doc || typeof doc.text !== 'string' || !doc.text.trim()) continue;
    if (doc.status === 'gone') continue;
    const w = safeWeight(doc);
    const key = `${doc.kind || 'memory'}:${doc.name ?? docs.length}`;
    const terms = semanticTerms(doc.text);
    docs.push({ doc, key, weight: w, terms });
    if (doc.kind === 'orbit' && doc.orbitId != null) docsByOrbit.set(String(doc.orbitId), terms);
    for (const term of terms) {
      let n = nodes.get(term);
      if (!n) {
        n = { term, weight: 0, count: 0, docs: new Set() };
        nodes.set(term, n);
      }
      n.weight += w;
      n.count += 1;
      n.docs.add(key);
    }
    for (const sentence of splitSentences(doc.text)) {
      const sentenceTerms = [...semanticTerms(sentence)];
      if (sentenceTerms.length < 2) continue;
      const pairWeight = w / Math.sqrt(sentenceTerms.length - 1);
      for (let i = 0; i < sentenceTerms.length; i += 1) {
        for (let j = i + 1; j < sentenceTerms.length; j += 1) {
          const a = sentenceTerms[i];
          const b = sentenceTerms[j];
          const k = edgeKey(a, b);
          let e = edges.get(k);
          if (!e) {
            e = { a: a < b ? a : b, b: a < b ? b : a, weight: 0, count: 0 };
            edges.set(k, e);
          }
          e.weight += pairWeight;
          e.count += 1;
        }
      }
    }
  }

  const keptNodes = new Map();
  for (const n of nodes.values()) {
    if (n.count < minCount || n.docs.size < minDocs) continue;
    keptNodes.set(n.term, {
      term: n.term,
      weight: Number(n.weight.toFixed(4)),
      count: n.count,
      docCount: n.docs.size,
    });
  }
  const adjacency = new Map();
  let edgeCount = 0;
  for (const e of edges.values()) {
    if (e.count < minCooc) continue;
    const a = keptNodes.get(e.a);
    const b = keptNodes.get(e.b);
    if (!a || !b) continue;
    const strength = e.weight / Math.sqrt(Math.max(0.0001, a.weight * b.weight));
    const add = (from, to) => {
      if (!adjacency.has(from)) adjacency.set(from, new Map());
      adjacency.get(from).set(to, { weight: Number(e.weight.toFixed(4)), count: e.count, strength: Number(strength.toFixed(4)) });
    };
    add(a.term, b.term);
    add(b.term, a.term);
    edgeCount += 1;
  }

  const charIndex = new Map();
  for (const term of keptNodes.keys()) {
    if (!HAN_ONLY.test(term)) continue;
    for (const ch of new Set([...term].filter(isContentChar))) {
      if (!charIndex.has(ch)) charIndex.set(ch, []);
      charIndex.get(ch).push(term);
    }
  }

  return {
    nodes: keptNodes,
    adjacency,
    charIndex,
    docsByOrbit,
    stats: {
      docs: docs.length,
      nodes: keptNodes.size,
      edges: edgeCount,
      orbitDocs: docsByOrbit.size,
    },
  };
}

/** 查询词落到地图上的种子：同词最重，包含次之，只隔一个内容字（字缘）最轻。 */
export function seedSemanticField(query, field, { maxSeeds = 12 } = {}) {
  const activation = new Map();
  if (!field?.nodes?.size) return activation;
  const qTerms = semanticTerms(query);
  // 一句里有好几个实词时，只认同词/包含，不再让每个词各自去攀一个「同字近邻」——
  // 「轨道记忆」这样的词组要落在轨道、记忆附近，不该被记忆的同字邻居「记住」带到别处。
  // 只有一个实词时，才允许沿字缘找近邻（如 思维≈思考）。
  const allowFuzzy = qTerms.size === 1;
  for (const qt of qTerms) {
    if (qt.length < 2) continue;
    // 语义场只替它「见过」的词找近邻：查询里的词得先在地图上有个同词落脚点。
    // 生词（比如「雨具」）场上没出现过，就交给字面/热词去碰，不凭共用一个字乱拉「雨伞」「雨声」。
    if (!field.nodes.has(qt)) continue;
    const qWeight = HAN_ONLY.test(qt) && [...qt].length >= 3 ? 1 : 0.92;
    for (const n of field.nodes.values()) {
      let rel = 0;
      let how = '';
      if (qt === n.term) {
        rel = 1;
        how = '同词';
      } else if (qt.length >= 2 && n.term.length >= 2 && (n.term.includes(qt) || qt.includes(n.term))) {
        const shorter = Math.min([...qt].length, [...n.term].length);
        const longer = Math.max([...qt].length, [...n.term].length);
        rel = 0.62 + 0.2 * (shorter / longer);
        how = '包含';
      } else if (allowFuzzy) {
        const sim = termSimilarity(qt, n.term);
        if (sim < 0.34) continue;
        rel = sim * 0.92;
        how = '字缘';
      }
      if (rel <= 0) continue;
      // 到处都是的泛词降一点分量；很少见的词保留全重。
      const specificity = 1 / (1 + Math.log2(1 + n.docCount) / 6);
      const score = rel * qWeight * specificity;
      if (score < SEMANTIC_SEED_MIN) continue;
      const prev = activation.get(n.term);
      if (!prev || score > prev.score) {
        activation.set(n.term, {
          term: n.term,
          score: Number(score.toFixed(4)),
          origin: qt,
          how,
          hop: 0,
          from: '',
          path: [n.term],
        });
      }
    }
  }
  const sorted = [...activation.values()].sort((a, b) => b.score - a.score);
  return new Map(sorted.slice(0, Math.max(1, Math.trunc(Number(maxSeeds) || 12))).map((a) => [a.term, a]));
}

/**
 * 从种子沿共现线走。只往前走一两跳，每步都按地图上的强度打折；
 * 已经直接落地（同词/字缘）的词不被弱传播盖掉。返回 词 → 激活说明。
 */
export function spreadSemanticField(seeds, field, { maxDegree = 6, maxHop2Frontier = 24, edgeFloor = SEMANTIC_EDGE_FLOOR } = {}) {
  const activation = new Map(seeds instanceof Map ? seeds : []);
  if (!field?.adjacency?.size) return activation;
  const floor = Math.max(0, Math.min(0.95, Number(edgeFloor)));
  const relax = (from, to, base, hop) => {
    if (!to.term || to.term === from.term) return;
    const strength = Math.max(0, Math.min(1, Number(to.strength) || 0));
    const edgeFactor = floor + (1 - floor) * strength;
    const decay = hop === 1 ? SEMANTIC_HOP1 : SEMANTIC_HOP2;
    const score = Number((base * decay * edgeFactor).toFixed(4));
    if (score < SEMANTIC_SEED_MIN) return;
    const prev = activation.get(to.term);
    if (prev && (prev.hop === 0 || prev.score >= score)) return;
    activation.set(to.term, {
      term: to.term,
      score,
      origin: from.origin,
      how: '共现',
      hop,
      from: from.term,
      path: [...from.path, to.term],
    });
  };
  let frontier = [...activation.values()].filter((a) => a.hop === 0).sort((a, b) => b.score - a.score).slice(0, 12);
  for (let hop = 1; hop <= 2; hop += 1) {
    if (!frontier.length) break;
    if (hop === 2) frontier = frontier.sort((a, b) => b.score - a.score).slice(0, maxHop2Frontier);
    const next = [];
    const seenNext = new Set();
    for (const a of frontier) {
      const edges = [...(field.adjacency.get(a.term)?.entries() ?? [])]
        .map(([term, e]) => ({ term, ...e }))
        .sort((x, y) => (y.strength * Math.log2(2 + y.count)) - (x.strength * Math.log2(2 + x.count)) || y.count - x.count)
        .slice(0, maxDegree);
      for (const e of edges) {
        const before = activation.get(e.term);
        relax(a, e, a.score, hop);
        const after = activation.get(e.term);
        if (after !== before && after?.hop === hop && !seenNext.has(after.term)) {
          seenNext.add(after.term);
          next.push(after);
        }
      }
    }
    frontier = next;
  }
  return activation;
}

function entryTermsOf(field, o) {
  const cached = field?.docsByOrbit?.get(String(o?.id));
  if (cached) return cached;
  return semanticTerms(o?.text);
}

/**
 * 给每条记忆算语义场分数。返回 Map(id → {score, via})。
 * 一条旧事里的词只要落在激活区里，就按最强的那个词想起它；其余碰上的近词加一点点。
 * via 写清走过的路（例：思维 -字缘→ 思考，或 星图 -共现→ 记忆），供 orbit_recall 说明根据。
 */
export function semanticFieldRecall(query, field, entries, options = {}) {
  const out = new Map();
  if (!field?.nodes?.size) return out;
  const seeds = seedSemanticField(query, field, options);
  if (!seeds.size) return out;
  const activation = spreadSemanticField(seeds, field, options);
  // 给诊断/测试看这一句点亮了哪些词，不参与序列化。
  Object.defineProperty(out, 'activation', { value: activation, enumerable: false });
  for (const o of Array.isArray(entries) ? entries : []) {
    if (!o || o.id == null) continue;
    const terms = entryTermsOf(field, o);
    const hits = [];
    for (const term of terms) {
      const a = activation.get(term);
      if (a) hits.push(a);
    }
    if (!hits.length) continue;
    hits.sort((a, b) => b.score - a.score || a.hop - b.hop || a.term.localeCompare(b.term, 'zh-CN'));
    const rest = hits.slice(1, 6).reduce((s, x) => s + x.score, 0);
    const score = Math.min(1, hits[0].score + Math.min(0.18, rest * 0.1));
    const min = hits[0].hop === 0 ? SEMANTIC_MAP_DIRECT_MIN : SEMANTIC_MAP_PROPAGATED_MIN;
    if (score < min) continue;
    out.set(String(o.id), {
      score: Number(score.toFixed(4)),
      via: hits.slice(0, 2).map((a) => ({
        term: a.term,
        score: a.score,
        hop: a.hop,
        how: a.how,
        origin: a.origin,
        from: a.from || '',
        path: a.path.slice(-4),
      })),
    });
  }
  return out;
}

/** 小摘要：给 orbit_status 或测试看语义场长成了什么。 */
export function semanticFieldStats(field, activation) {
  const s = field?.stats ?? {};
  return {
    docs: s.docs || 0,
    nodes: s.nodes || 0,
    edges: s.edges || 0,
    orbitDocs: s.orbitDocs || 0,
    active: activation instanceof Map ? activation.size : 0,
  };
}
