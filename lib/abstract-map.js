// 抽象地图：从已经写下的记忆里，抽一张「概念怎样彼此挨着」的小图。
//
// 它不是新账本，也不替谁下结论：只在每次调用时读认识、日记、笔记、轨道，
// 用词频与同句共现画出一张只读的草图。共现只说明「一起出现过」，
// 不是证据，更不是事实；所以输出里永远把这句提醒带上。

import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_WORLD = path.join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh', 'worlds', 'default');

// 只滤掉明显不承载意思的虚词、代词、时间和泛动词。刻意不滤太多：
// 比如「记忆」「时间」「情绪」这样的高频词本身就是地图上的大陆。
const STOPWORDS = new Set(`
的 了 是 我 你 他 她 它 在 和 就 也 都 又 很 还 把 被 给 让 到 有 不 没 没有 一个 一种 一句 一些 一点 一直 一定 一次 一条 一颗 一条条
这 那 这个 那个 这些 那些 这样 那样 这里 那里 这么 那么 什么 怎么 为什么 怎样 哪里 哪些
自己 我们 你们 他们 她们 咱们 大家 别人 对方 彼此 我的 你的 他的 她的 它的 我们的 你们的
已经 可以 可能 应该 需要 不用 不能 不会 不是 就是 还是 只是 只有 只要 而且 然后 但是 不过 因为 所以 如果 虽然 以及 或者 还有 甚至 而是 并且 而且 不过
之后 之前 以后 以前 现在 当时 刚才 刚刚 马上 立刻 已经 曾经 正在 将来 最后 最终 起初 原来 本来 原本 后来 最近 目前 如今 同时 有时 经常 总是 往往
真的 真是 其实 确实 当然 虽然 果然 居然 竟然 到底 究竟 简直 几乎 差不多 大约 左右 上下 以上 以下 之中 之间 其中 里面 外面 上面 下面 前面 后面 中间 旁边 周围 附近 各处 到处 全部 所有 一切 有些 有的 其他 另外 别的 各自 每 各 某个 某些
起来 出来 下来 下去 上去 进来 进去 回来 回去 过来 过去 上来 下来 一下 一会儿 一阵 一边 一起 一直 一同 互相 相互 再次 重新 继续 仍然 依然 还是
东西 事情 事儿 地方 时候 时刻 时间点 方面 部分 方式 样子 感觉 样子 原因 结果 过程 情况 条件 问题 答案 方法 办法 意思 意义 内容 东西
开始 结束 变成 成为 出现 发现 看到 看见 听到 听见 知道 觉得 认为 表示 说明 告诉 说道 提到 写到 记下 记着 记住 记起 
做 看 想 说 去 来 走 过 给 用 拿 找 放 开 关 上 下 中 里 外 对 跟 与 及 或 但 而 又 再 才 只 更 最 挺 太 真 好 别 没 能 会 要 想 说 做 看 去 来 走 过 着 得 地 吗 呢 吧 啊 呀 噢 嗯 哦 嘛 哈 啦 哟
这个 那个 哪个 这边 那边 此刻 此时 今晚 今天 明天 昨天 今晚 早上 晚上 下午 凌晨 深夜 那天 那天晚上 一天 每天 每年 每月 小时 分钟 秒钟 星期 周 月 年
第一 第二 第三 第四 第五 第六 第七 第八 第九 第十 两个 三个 四个 五个 六个 七个 八个 九个 十个 三种 两种 几种 很多 许多 不少 更多 最多 最少
没有 不是 不会 不能 不要 不用 不必 不可 不再 别说 不过 不只 不止 不仅 不但 而是 而且 并且 或者 或是 还有 以及 及 等等 什么的 罢了 而已 吧 了
`.trim().split(/\s+/).filter(Boolean));

// 这些词单独出现时多半只是日志里的动作或状态，不是想留下的概念。
const OPERATIONAL = new Set(`
显示 新增 改成 改为 重新 重复 直接 自动 最后 通过 实际 处理 状态 版本 文件 目录 系统 工具 结果 信息 里面 备份 保存 改动 修好 测试 打开 关闭 删除 覆盖 重试 失败 成功 出错 报错 返回 输入 输出 参数 默认 可选 当前 本次 这次 现在 本轮 上次 下一次 第一 第二 第三
只读 临时 详情 条目 列表 编号 任务 文本 验证 收尾 刷新 进程 右上角 内容 相关 保留 改了 不改 加了一 换了 升到 并入 做成 整套 一层 一套 一张 一块 一行 一遍 三条 五条 五颗 四颗 每颗 那句 一句话 一件事 一种是 说的是
慢慢 急着 有点 说的 的话 上了 看了 走了 到了 好了 算了 哪儿 这儿 昨晚 午后 夜里 中午 傍晚 早上 晚上 今晚 明早 心里 真正 其实 慢慢 必须 只能 为了 没有 知道 不知道 是不是 一样 是不是 那种 这些 那些 它们 我们 你们 他们 我是 我在 我把 我没 我不 也没 也不 都是 只在 整个 永远 二十 三十 四十 五十 六十 七十 八十 九十 一百 一千 一万 第一次 这一次 那一次 有一次 有一次 有一天
的是 有了 很久 不对 打底 不算 学会 终于 无法 不了 不到 两个 三个 四个 五个 六个 七个 八个 九个 十个 看看 说了 想做 觉得 看来 看上去 一样 差不多 几乎 好像 似乎
`.trim().split(/\s+/).filter(Boolean));

// 代词开头、数词+量词这类碎片，不必逐个列进词表。
const PRONOUN_PREFIX = /^(?:我|你|他|她|它|咱|这|那|哪|每|各|某)/u;
const MEASURE_WORD = /^[一两二三四五六七八九十百千万几半每这那][个条颗种份次件层张块行点句套位轮遍篇段组对样]?$/u;

function normalizeWhitespace(s) {
  return String(s ?? '').replace(/\r\n/g, '\n');
}

// 去掉代码块、行内代码、网址、Markdown 壳子；留下中文叙述与必要的英文概念。
export function cleanForMap(text) {
  return normalizeWhitespace(text)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[A-Za-z]:\\[^\s，。；]+/g, ' ')
    .replace(/[A-Za-z]:\/[^\s，。；]+/g, ' ')
    // 长串路径、文件名、版本号通常只是工作痕迹
    .replace(/[\w.-]+\.(?:js|mjs|cjs|json|jsonl|md|ts|tsx|yml|yaml|tgz|zip|png|jpg|jpeg|svg)(?::\d+)?/gi, ' ')
    .replace(/\b(?:v\d+(?:\.\d+){1,3}|[0-9a-f]{12,})\b/gi, ' ');
}

function isChineseWord(w) {
  return /^[\u4e00-\u9fff]{2,8}$/u.test(w);
}

const KEEP_LATIN = new Set(['ai', 'agi', 'dsh', 'nebula', 'qq', 'mit', 'q', 'rt']);

function canonicalLatin(w) {
  const low = w.toLowerCase();
  if (low === 'ai') return 'AI';
  if (low === 'agi') return 'AGI';
  if (low === 'dsh') return 'DSH';
  if (low === 'nebula') return 'Nebula';
  if (low === 'qq') return 'QQ';
  if (low === 'mit') return 'MIT';
  return low;
}

/** 把一个文本切成有意义的词项。导出给测试用。 */
export function extractTerms(text, segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })) {
  const out = [];
  const cleaned = cleanForMap(text);
  for (const piece of segmenter.segment(cleaned)) {
    const raw = piece.segment.trim();
    if (!piece.isWordLike || !raw) continue;
    if (isChineseWord(raw)) {
      if (STOPWORDS.has(raw) || OPERATIONAL.has(raw)) continue;
      if (PRONOUN_PREFIX.test(raw) || MEASURE_WORD.test(raw)) continue;
      out.push(raw);
    } else if (/^[A-Za-z][A-Za-z0-9_-]{1,15}$/.test(raw)) {
      const low = raw.toLowerCase();
      if (!KEEP_LATIN.has(low)) continue;
      out.push(canonicalLatin(raw));
    }
  }
  return out;
}

function splitSentences(text) {
  return cleanForMap(text)
    .split(/[。！？!?；;\n]+/u)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
}

// 给地图上的线留路标用的：尽量保留原句标点，只收起换行和空白。
function splitQuoteSentences(text) {
  const out = [];
  const re = /[^。！？!?；;\n]+[。！？!?；;]?/gu;
  for (const m of cleanForMap(text).matchAll(re)) {
    const raw = m[0].trim();
    if (/^#{1,6}\s/.test(raw)) continue;
    const s = raw.replace(/\s+/g, ' ').trim();
    if (s.length >= 3) out.push(s);
  }
  return out;
}

function sourceLabel(doc) {
  if (doc.kind === 'wiki') return `认识/${String(doc.name || '').replace(/\.md$/i, '')}.md`;
  if (doc.kind === 'diary') return `日记/${String(doc.name || '').replace(/\.md$/i, '')}.md`;
  if (doc.kind === 'note') return '笔记/note.md';
  if (doc.kind === 'orbit') return `轨道#${doc.orbitId ?? String(doc.name).replace(/^#/, '')}`;
  return `${doc.kind || '记忆'}/${doc.name || ''}`;
}

function quoteSample(doc, sentence, maxChars = 100) {
  const raw = String(sentence ?? '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(raw);
  return {
    source: sourceLabel(doc),
    text: chars.length > maxChars ? chars.slice(0, maxChars).join('') + '…' : raw
  };
}

function addSample(list, sample, max) {
  if (list.length >= max || !sample.text) return;
  if (list.some((x) => x.source === sample.source && x.text === sample.text)) return;
  list.push(sample);
}

function readIf(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
}

function listMd(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => /\.md$/i.test(f)).sort();
  } catch { return []; }
}

/**
 * 把各类记忆读成同一种形状；不写盘、不改账本。
 * onlyOrbit=true 时只读 dataDir 里的那一本轨道账，不把共享的认识/日记/笔记混进来。
 */
export function loadSources({ worldDir = DEFAULT_WORLD, dataDir, diaryLimit = 45, includeNote = true, onlyOrbit = false } = {}) {
  const world = worldDir;
  const room = path.join(world, 'room');
  const orbitDir = dataDir || path.join(room, 'orbit');
  const sources = [];

  for (const f of (onlyOrbit ? [] : listMd(path.join(room, '认识')))) {
    if (f === '目录.md') continue; // 目录只是目录，不把它当概念大陆
    const text = readIf(path.join(room, '认识', f));
    if (text.trim()) sources.push({ kind: 'wiki', name: f.replace(/\.md$/i, ''), text, weight: 1.15 });
  }

  const diaryDir = path.join(world, 'diary');
  const diaryFiles = onlyOrbit ? [] : listMd(diaryDir).slice(-Math.max(1, diaryLimit));
  for (const f of diaryFiles) {
    const text = readIf(path.join(diaryDir, f));
    if (text.trim()) sources.push({ kind: 'diary', name: f.replace(/\.md$/i, ''), text, weight: 1.0 });
  }

  if (includeNote && !onlyOrbit) {
    const noteFile = path.join(room, 'note.md');
    const text = readIf(noteFile);
    if (text.trim()) sources.push({ kind: 'note', name: 'note.md', text, weight: 0.55 });
  }

  const orbitFile = path.join(orbitDir, 'orbits.json');
  try {
    const data = JSON.parse(readIf(orbitFile) || '{}');
    for (const o of Array.isArray(data.orbits) ? data.orbits : []) {
      if (!o || o.status === 'gone' || typeof o.text !== 'string' || !o.text.trim()) continue;
      const q = Number.isFinite(o.q) ? Math.max(0.5, Math.min(3.2, o.q)) : 1.6;
      const statusWeight = o.status === 'terrain' ? 1.15 : o.status === 'nebula' ? 0.55 : 1.0;
      sources.push({ kind: 'orbit', name: `#${o.id}`, orbitId: o.id, status: o.status, q, text: o.text, weight: 0.65 * statusWeight * (0.55 + q * 0.28) });
    }
  } catch { /* 读不到轨道，就只画认识/日记/笔记那部分 */ }

  return sources;
}

function edgeKey(a, b) {
  return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
}

/**
 * 建图。返回普通 JSON，方便工具、界面与测试直接读。
 * 注意：节点权重是「出现得多 + 来源重」，边权重是「在同一句里一起出现」；
 * 它们都是语言统计，不是真值判定。
 */
export function buildAbstractMap({ worldDir = DEFAULT_WORLD, dataDir, diaryLimit = 45, includeNote = true, onlyOrbit = false, focus = '', sources } = {}) {
  const docs = Array.isArray(sources) ? sources : loadSources({ worldDir, dataDir, diaryLimit, includeNote, onlyOrbit });
  const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
  const nodes = new Map();
  const edges = new Map();
  const nodeQuotes = new Map();
  let totalChars = 0;

  const ensure = (term) => {
    if (!nodes.has(term)) nodes.set(term, { term, weight: 0, count: 0, docs: new Set(), sources: { wiki: 0, diary: 0, note: 0, orbit: 0 }, orbitIds: new Set() });
    return nodes.get(term);
  };
  const addEdge = (a, b, w, docName, sample) => {
    const key = edgeKey(a, b);
    if (!edges.has(key)) edges.set(key, { a: a < b ? a : b, b: a < b ? b : a, weight: 0, cooc: 0, docs: new Set(), examples: [] });
    const e = edges.get(key);
    e.weight += w;
    e.cooc += 1;
    e.docs.add(docName);
    addSample(e.examples, sample, 2);
  };

  for (const doc of docs) {
    const text = String(doc.text ?? '');
    const w = Number.isFinite(doc.weight) ? doc.weight : 1;
    totalChars += text.length;
    const docKey = `${doc.kind}:${doc.name}`;
    const allTerms = extractTerms(text, segmenter);
    for (const term of allTerms) {
      const n = ensure(term);
      n.weight += w;
      n.count += 1;
      n.docs.add(docKey);
      n.sources[doc.kind] = (n.sources[doc.kind] || 0) + 1;
      if (doc.kind === 'orbit' && doc.orbitId != null) n.orbitIds.add(doc.orbitId);
    }
    for (const sentence of splitQuoteSentences(text)) {
      const terms = [...new Set(extractTerms(sentence, segmenter))];
      if (!terms.length) continue;
      const sample = quoteSample(doc, sentence);
      for (const term of terms) {
        if (!nodeQuotes.has(term)) nodeQuotes.set(term, []);
        addSample(nodeQuotes.get(term), sample, 3);
      }
      if (terms.length < 2) continue;
      // 一句里塞的概念越多，每一对的分量越轻；免得长句制造出虚假的强连接。
      const pairWeight = w / Math.sqrt(terms.length - 1);
      const sorted = terms.slice().sort();
      for (let i = 0; i < sorted.length; i += 1) {
        for (let j = i + 1; j < sorted.length; j += 1) addEdge(sorted[i], sorted[j], pairWeight, docKey, sample);
      }
    }
  }

  const nodeList = [...nodes.values()].map((n) => ({
    term: n.term,
    weight: Number(n.weight.toFixed(4)),
    count: n.count,
    docCount: n.docs.size,
    sources: n.sources,
    orbitIds: [...n.orbitIds].sort((a, b) => a - b),
    examples: nodeQuotes.get(n.term) || []
  })).filter((n) => n.count >= 2 && n.docCount >= 2);
  const allowed = new Map(nodeList.map((n) => [n.term, n]));
  const edgeList = [...edges.values()].filter((e) => allowed.has(e.a) && allowed.has(e.b) && e.cooc >= 2).map((e) => {
    const wa = allowed.get(e.a).weight;
    const wb = allowed.get(e.b).weight;
    const strength = e.weight / Math.sqrt(Math.max(0.0001, wa * wb));
    return {
      a: e.a,
      b: e.b,
      cooc: e.cooc,
      weight: Number(e.weight.toFixed(4)),
      docCount: e.docs.size,
      strength: Number(strength.toFixed(4)),
      examples: e.examples || []
    };
  });
  nodeList.sort((x, y) => y.weight - x.weight || y.count - x.count || x.term.localeCompare(y.term, 'zh-CN'));
  edgeList.sort((x, y) => y.strength - x.strength || y.cooc - x.cooc);

  const adjacency = new Map();
  for (const e of edgeList) {
    if (!adjacency.has(e.a)) adjacency.set(e.a, []);
    if (!adjacency.has(e.b)) adjacency.set(e.b, []);
    adjacency.get(e.a).push({ term: e.b, cooc: e.cooc, strength: e.strength, weight: e.weight, examples: e.examples || [] });
    adjacency.get(e.b).push({ term: e.a, cooc: e.cooc, strength: e.strength, weight: e.weight, examples: e.examples || [] });
  }
  for (const list of adjacency.values()) {
    list.sort((x, y) => (y.strength * Math.log2(2 + y.cooc)) - (x.strength * Math.log2(2 + x.cooc)) || y.cooc - x.cooc);
  }

  let focusTerm = null;
  let focusRaw = String(focus ?? '').trim();
  if (focusRaw) {
    // 用户可能写「#2」「五线」「轨道记忆」；能拆成地图里的词就取最有分量的那个。
    const direct = allowed.has(focusRaw) ? focusRaw : null;
    if (direct) focusTerm = direct;
    else {
      const candidates = [...new Set(extractTerms(focusRaw, segmenter))].filter((t) => allowed.has(t));
      if (candidates.length) candidates.sort((a, b) => allowed.get(b).weight - allowed.get(a).weight);
      focusTerm = candidates[0] || null;
    }
    if (!focusTerm) {
      // 退一步：子串也能找到（比如只记得半个词）
      const contained = nodeList.filter((n) => n.term.includes(focusRaw) || focusRaw.includes(n.term)).slice(0, 5);
      if (contained.length) focusTerm = contained[0].term;
    }
  }

  const neighbors = focusTerm
    ? (adjacency.get(focusTerm) || []).map((e) => {
        const n = allowed.get(e.term);
        return { ...e, weight: n.weight, count: n.count, docCount: n.docCount, sources: n.sources, orbitIds: n.orbitIds };
      })
    : [];

  return {
    ok: true,
    stats: {
      sources: docs.length,
      chars: totalChars,
      nodes: nodeList.length,
      edges: edgeList.length,
      byKind: docs.reduce((a, d) => { a[d.kind] = (a[d.kind] || 0) + 1; return a; }, {})
    },
    nodes: nodeList,
    edges: edgeList,
    adjacency,
    focusRaw,
    focus: focusTerm,
    center: focusTerm ? allowed.get(focusTerm) : null,
    neighbors,
    missing: Boolean(focusRaw) && !focusTerm
  };
}

function sourceSummary(n) {
  if (!n) return '';
  const parts = [];
  if (n.sources?.wiki) parts.push(`认识 ${n.sources.wiki} 处`);
  if (n.sources?.diary) parts.push(`日记 ${n.sources.diary} 处`);
  if (n.sources?.orbit) parts.push(`轨道 ${n.sources.orbit} 处${n.orbitIds?.length ? '（' + n.orbitIds.map((i) => '#' + i).join(' ') + '）' : ''}`);
  if (n.sources?.note) parts.push(`笔记 ${n.sources.note} 处`);
  return parts.join(' · ');
}

function neighborLine(e, prefix = '') {
  return `${prefix}${e.term}（一起出现 ${e.cooc} 次，关联 ${Math.round((e.strength || 0) * 100)}%）`;
}

function quoteLine(sample, indent = '') {
  return `${indent}↳ ${sample.source}：「${sample.text}」`;
}

/** 把图压成一段能读的文本；工具返回用它，界面要细账可以拿 buildAbstractMap 的原对象。 */
export function formatAbstractMap(map, { limit = 14, depth = 1, examples = 1 } = {}) {
  if (!map || !map.ok) return '抽象地图还没画出来。';
  const max = Math.max(3, Math.min(40, Number(limit) || 14));
  const dep = depth >= 2 ? 2 : 1;
  const sampleLimit = Math.max(0, Math.min(3, Number.isFinite(Number(examples)) ? Math.trunc(Number(examples)) : 1));
  const lines = [];
  const s = map.stats;
  lines.push(`抽象地图（只读草图，不改账本）：${s.sources} 份记忆，${s.nodes} 个概念，${s.edges} 条共现线。`);
  lines.push('读法：一起出现只说明它们常挨着，不是事实，也不是证据。');
  if (sampleLimit > 0) lines.push('带 ↳ 的是原句路标：只供回原处读全文，不当证据用。');

  if (map.focus) {
    const c = map.center;
    lines.push('');
    lines.push(`◎ ${map.focus} · 出现 ${c.count} 次 / ${c.docCount} 份记忆 · ${sourceSummary(c)}`);
    for (const sample of (c.examples || []).slice(0, sampleLimit)) lines.push(quoteLine(sample, '   '));
    const list = map.neighbors.slice(0, max);
    if (!list.length) {
      lines.push('它现在是一座孤岛：还没和别的概念在同一句里反复出现。');
      return lines.join('\n');
    }
    for (let i = 0; i < list.length; i += 1) {
      const n = list[i];
      const last = i === list.length - 1;
      lines.push(`${last ? '└─' : '├─'} ${neighborLine(n)}`);
      const stem = last ? '   ' : '│  ';
      for (const sample of (n.examples || []).slice(0, sampleLimit)) lines.push(quoteLine(sample, `${stem}   `));
      if (dep === 2) {
        const second = (map.adjacency.get(n.term) || []).filter((x) => x.term !== map.focus).slice(0, 2);
        for (let j = 0; j < second.length; j += 1) {
          lines.push(`${stem}${j === second.length - 1 ? '└─' : '├─'} ${neighborLine(second[j])}`);
          for (const sample of (second[j].examples || []).slice(0, Math.min(sampleLimit, 1))) {
            lines.push(quoteLine(sample, `${stem}${j === second.length - 1 ? '   ' : '│  '}   `));
          }
        }
      }
    }
  } else if (map.missing) {
    lines.push('');
    lines.push(`地图里没找到「${map.focusRaw}」。`);
    const near = map.nodes.filter((n) => n.term.includes(map.focusRaw) || map.focusRaw.includes(n.term)).slice(0, 6);
    lines.push(near.length ? `挨得近的有：${near.map((n) => n.term).join('、')}` : `最近的大陆是：${map.nodes.slice(0, 10).map((n) => n.term).join('、')}`);
  } else {
    lines.push('');
    lines.push('整张图的大陆（按分量）：');
    const top = map.nodes.slice(0, max);
    for (let i = 0; i < top.length; i += 1) {
      const n = top[i];
      const near = (map.adjacency.get(n.term) || []).slice(0, 3).map((x) => x.term).join('、') || '孤岛';
      lines.push(`${String(i + 1).padStart(2, ' ')}. ${n.term} · ${n.count} 次 / ${n.docCount} 份 → ${near}`);
      for (const sample of (n.examples || []).slice(0, sampleLimit)) lines.push(quoteLine(sample, '      '));
    }
  }
  return lines.join('\n');
}
