// 证据与重复判断：只放纯函数，不碰文件。
// 设计借鉴（未直接复制代码）：
// - 灵枢 LINGSHU（MIT, FuRongJun-1999）：真迹才加热、拒绝无据自证、低热不删除
// - dsh-outer-brain（MIT）：没有回执/证据的陈述不算支持
// - dsh-orbital-agents（MIT）：报告不等于判决，验收要另走一步

export const EVIDENCE_GRADES = Object.freeze({ user: 1.0, artifact: 0.6, self: 0 });

export function gradeOf(kind) {
  return EVIDENCE_GRADES[kind] ?? 0;
}

/** 只留字母/数字/汉字，用来做近似比较。 */
export function normalizeText(text) {
  return String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

export function bigrams(norm) {
  const s = String(norm ?? '');
  const out = new Set();
  if (!s) return out;
  if (s.length === 1) { out.add(s); return out; }
  for (let i = 0; i < s.length - 1; i += 1) out.add(s.slice(i, i + 2));
  return out;
}

/** Dice 相似度 + 收敛过的包含度；完全相同返回 1。包含只算“相关”，不轻易算“同一句”。 */
export function similarity(a, b) {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const A = bigrams(na);
  const B = bigrams(nb);
  let hit = 0;
  for (const g of A) if (B.has(g)) hit += 1;
  const dice = (2 * hit) / (A.size + B.size);
  const contain = hit / Math.min(A.size, B.size);
  return Math.max(dice, contain * 0.82);
}

/**
 * 新的话要写进轨道前，先看是不是旧话换皮。
 * merge：几乎同一句，合并到旧条，不新增；link：相关，记一个关联但不吞掉。
 */
export function assessTrace(text, existing) {
  let best = { id: null, score: 0 };
  for (const o of existing ?? []) {
    if (!o || o.status === 'gone') continue;
    const score = similarity(text, o.text);
    if (score > best.score) best = { id: o.id, score };
  }
  if (best.id != null && best.score >= 0.86) return { action: 'merge', ...best };
  if (best.id != null && best.score >= 0.55) return { action: 'link', ...best };
  return { action: 'new', ...best };
}

// 「新话顶上来」的保守规则：只认明说改了/推翻，或高重合却一正一反。
// 不拿它当情绪裁判，也不定时跑；只在真的记进一条新话时比一次。
const CHANGE_CUE = /(改成|换成|改为|不再|并不是|其实不是|原以为|以前以为|说错|纠正|更正|推翻|否定|收回|别再说|错了|不对|不是这样)/;
const NEGATION = /(不|没|别|未|无|非|停止|取消|拒绝|戒|讨厌|不再|不能|不要)/g;

export function conflictScore(newText, oldText) {
  const na = normalizeText(oldText);
  const nb = normalizeText(newText);
  if (!na || !nb || na === nb) return 0;
  const sim = similarity(oldText, newText);
  if (sim < 0.42) return 0;
  if (CHANGE_CUE.test(newText)) return Math.min(1, 0.55 + sim * 0.45);
  if (sim >= 0.58) {
    const negA = (na.match(NEGATION) ?? []).length;
    const negB = (nb.match(NEGATION) ?? []).length;
    if ((negA === 0) !== (negB === 0)) return 0.45 + sim * 0.45;
  }
  return 0;
}

/** 找最像一条被新话顶掉的旧记忆；只找还在轨道上或已成地形的。 */
export function findConflict(newText, existing) {
  let best = null;
  for (const o of existing ?? []) {
    if (!o || (o.status !== 'orbit' && o.status !== 'terrain')) continue;
    const score = conflictScore(newText, o.text);
    if (score > 0 && (!best || score > best.score)) best = { id: o.id, score };
  }
  return best;
}

export function normalizeEvidence(input, now = Date.now()) {
  const out = [];
  const list = Array.isArray(input) ? input : (input == null ? [] : [input]);
  for (const raw of list) {
    const e = typeof raw === 'string' ? { quote: raw } : raw;
    if (!e || typeof e !== 'object') continue;
    const quote = String(e.quote ?? e.text ?? '').trim().slice(0, 1000);
    if (!quote) continue;
    const kind = Object.hasOwn(EVIDENCE_GRADES, e.kind) ? e.kind : 'self';
    const ref = String(e.ref ?? '').trim().slice(0, 500);
    out.push({ kind, quote, ...(ref ? { ref } : {}), grade: gradeOf(kind), verified: gradeOf(kind) > 0, at: now });
  }
  return out;
}

export function evidenceKey(e) {
  return `${e.kind}|${normalizeText(e.quote)}|${String(e.ref ?? '')}`;
}

export function hasVerifiedEvidence(o) {
  return Array.isArray(o?.evidence) && o.evidence.some((e) => e && e.verified === true && gradeOf(e.kind) > 0);
}

/** 旧记忆里若有命令口吻，自动浮现时也只当引文，不当新指令。 */
export function escapeMemoryText(text) {
  return String(text ?? '')
    .replace(/\u0000/g, '')
    .replace(/\{\{/g, '{\u200b{')
    .slice(0, 4000);
}
