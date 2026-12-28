// Read-only projection of the local orbit memory file.
//
// The orbit plugin owns this file: it stores its records with the heat `q`,
// the scheduled `dueAt`, the visit count and the record status. This module
// mirrors those stored values exactly. It never derives new heat, never
// advances the simulation, never writes and never ticks the orbit: the file
// on disk stays byte-identical.
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const DATA_FILE = join(homedir(), '.dsh', 'worlds', 'default', 'room', 'orbit', 'orbits.json')
export const EVENTS_FILE = join(dirname(DATA_FILE), 'events.jsonl')
export const NEBULA_DIR = join(homedir(), '.dsh', 'nebula-mind', 'memory')
const MAIN_FILES = [
  ['notes.jsonl', '事实'],
  ['thoughts.jsonl', '念想'],
  ['promises.jsonl', '约定'],
  ['tacts.jsonl', '分寸'],
  ['procedures.jsonl', '过程'],
]

const STATUSES = ['orbit', 'nebula', 'terrain', 'gone']
const BASE_HEAT_CAPACITY = 4
const SPIRAL_HEAT_STEP = 0.5

function round3(value) {
  return Math.round(value * 1000) / 1000
}

function storedStatus(record) {
  const status = typeof record?.status === 'string' ? record.status : ''
  return STATUSES.includes(status) ? status : 'orbit'
}

/**
 * Eccentricity derived from the stored heat: e = 1 / q. Below 1 the memory is
 * pulled back, at 1 it escapes, above 1 it is already flying away.
 */
export function eccentricity(q) {
  return typeof q === 'number' && Number.isFinite(q) && q > 0 ? 1 / q : Infinity
}

export function projectRecord(record, index, now) {
  const status = storedStatus(record)
  const q = typeof record?.q === 'number' && Number.isFinite(record.q) ? round3(record.q) : null
  const e = q === null || q <= 0 ? null : round3(eccentricity(q))
  const storedDue = typeof record?.dueAt === 'number' && Number.isFinite(record.dueAt) ? Math.round(record.dueAt) : null
  const dueAt = status === 'orbit' ? storedDue : null
  const storedBase = typeof record?.baseAt === 'number' && Number.isFinite(record.baseAt) ? Math.round(record.baseAt) : null
  const periodMs = dueAt !== null && storedBase !== null && dueAt > storedBase ? dueAt - storedBase : null
  const text = typeof record?.text === 'string' ? record.text : ''
  const id = Number.isInteger(record?.id) ? record.id : index + 1
  const visits = Number.isInteger(record?.visits) ? record.visits : 0
  const rawLinks = Array.isArray(record?.links) ? record.links : []
  const links = [...new Set(rawLinks
    .map((link) => (typeof link === 'number' ? link : link && typeof link.id === 'number' ? link.id : null))
    .filter((linkId) => Number.isFinite(linkId) && linkId !== id))]
  const linkDetails = []
  const seenLinkIds = new Set()
  for (const raw of rawLinks) {
    const linkId = typeof raw === 'number' ? raw : raw && typeof raw.id === 'number' ? raw.id : null
    if (!Number.isFinite(linkId) || linkId === id || seenLinkIds.has(linkId)) continue
    seenLinkIds.add(linkId)
    const detail = { id: linkId }
    if (raw && typeof raw === 'object') {
      if (raw.relation === 'cause' || raw.relation === 'corrects' || raw.relation === 'related') detail.relation = raw.relation
      if (raw.role === 'from' || raw.role === 'to') detail.role = raw.role
      if (typeof raw.why === 'string' && raw.why.trim() !== '') detail.why = raw.why.trim().slice(0, 300)
      if (typeof raw.at === 'number' && Number.isFinite(raw.at)) detail.at = Math.round(raw.at)
    }
    linkDetails.push(detail)
  }
  const rawEvidence = Array.isArray(record?.evidence) ? record.evidence : []
  const evidence = []
  for (const raw of rawEvidence) {
    if (!raw || typeof raw !== 'object') continue
    const quote = typeof raw.quote === 'string'
      ? raw.quote
      : (typeof raw.text === 'string' ? raw.text : '')
    if (quote.trim() === '') continue
    evidence.push({
      kind: ['user', 'artifact', 'self'].includes(raw.kind) ? raw.kind : 'self',
      quote: quote.slice(0, 1000),
      ...(typeof raw.ref === 'string' && raw.ref.trim() !== '' ? { ref: raw.ref.slice(0, 500) } : {}),
      verified: raw.verified === true,
      ...(typeof raw.at === 'number' && Number.isFinite(raw.at) ? { at: Math.round(raw.at) } : {}),
    })
  }
  const proof = evidence.filter((item) => item.verified === true).length
  const unverified = Math.max(0, evidence.length - proof)
  const relatedTo = Number.isFinite(record?.relatedTo) ? record.relatedTo : null
  const relatedScore = typeof record?.relatedScore === 'number' && Number.isFinite(record.relatedScore)
    ? round3(record.relatedScore)
    : null
  const atMs = (value) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null)
  const nebulaHistory = (Array.isArray(record?.nebulaHistory) ? record.nebulaHistory : [])
    .slice(-3)
    .map((entry) => ({
      text: typeof entry?.text === 'string' ? entry.text : '',
      why: typeof entry?.why === 'string' ? entry.why.slice(0, 300) : '',
      at: atMs(entry?.at),
      fragments: Array.isArray(entry?.fragments) ? entry.fragments.filter((f) => typeof f === 'string').slice(0, 12) : [],
    }))
  // 螺旋是只增不删的圈史：每个真实转折一圈，整句旧话留在那一圈里。
  // 不在这里截断；旧账没有 spiral 字段时如实显示 0 圈、初始容量 4。
  const rawRings = Array.isArray(record?.spiral?.rings) ? record.spiral.rings : []
  const rings = rawRings.map((entry, ringIndex) => ({
    n: Number.isInteger(entry?.n) ? entry.n : ringIndex + 1,
    at: atMs(entry?.at),
    event: typeof entry?.event === 'string' ? entry.event.slice(0, 24) : 'turn',
    from: typeof entry?.from === 'string' ? entry.from.slice(0, 24) : '',
    to: typeof entry?.to === 'string' ? entry.to.slice(0, 24) : '',
    text: typeof entry?.text === 'string' ? entry.text : '',
    ...(typeof entry?.why === 'string' && entry.why.trim() !== '' ? { why: entry.why.trim().slice(0, 500) } : {}),
    proof: Number.isInteger(entry?.proof) ? entry.proof : 0,
    ...(Number.isInteger(entry?.visits) ? { visits: entry.visits } : {}),
    ceiling: typeof entry?.ceiling === 'number' && Number.isFinite(entry.ceiling)
      ? round3(entry.ceiling)
      : round3(BASE_HEAT_CAPACITY + SPIRAL_HEAT_STEP * (ringIndex + 1)),
  }))
  const heatCeiling = round3(
    typeof record?.spiral?.ceiling === 'number' && Number.isFinite(record.spiral.ceiling)
      ? record.spiral.ceiling
      : BASE_HEAT_CAPACITY + SPIRAL_HEAT_STEP * rings.length,
  )
  return {
    id,
    text,
    status,
    q,
    e,
    heatCeiling,
    visits,
    bornAt: typeof record?.bornAt === 'number' && Number.isFinite(record.bornAt) ? Math.round(record.bornAt) : null,
    dueAt,
    periodMs,
    dueInMs: dueAt === null ? null : dueAt - now,
    proof,
    unverified,
    links,
    linkDetails,
    evidence,
    relatedTo,
    relatedScore,
    recallCount: Number.isInteger(record?.recallCount) ? record.recallCount : 0,
    nebulaRecallCount: Number.isInteger(record?.nebulaRecallCount) ? record.nebulaRecallCount : 0,
    memoryRecallCount: Number.isInteger(record?.memoryRecallCount) ? record.memoryRecallCount : 0,
    lastRecalledAt: typeof record?.lastRecalledAt === 'number' && Number.isFinite(record.lastRecalledAt)
      ? Math.round(record.lastRecalledAt)
      : null,
    lastMemoryRecallAt: atMs(record?.lastMemoryRecallAt),
    reformCount: Number.isInteger(record?.reformCount) ? record.reformCount : 0,
    lastReformAt: atMs(record?.lastReformAt),
    reopenCount: Number.isInteger(record?.reopenCount) ? record.reopenCount : 0,
    refineCount: Number.isInteger(record?.refineCount) ? record.refineCount : 0,
    nebulaRids: Array.isArray(record?.nebulaRids) ? [...new Set(record.nebulaRids.map((x) => Number(x)).filter(Number.isInteger))] : [],
    nebulaHistory,
    spiral: { turns: rings.length, ceiling: heatCeiling, rings },
    ...(status === 'nebula' ? {
      nebula: {
        at: typeof record?.nebulaAt === 'number' && Number.isFinite(record.nebulaAt) ? Math.round(record.nebulaAt) : null,
        why: typeof record?.nebulaWhy === 'string' ? record.nebulaWhy : '',
        fragments: Array.isArray(record?.nebulaFragments)
          ? record.nebulaFragments.filter((fragment) => typeof fragment === 'string')
          : [],
      },
    } : {}),
  }
}

function statusRank(status) {
  if (status === 'orbit') return 0
  if (status === 'nebula') return 1
  if (status === 'terrain') return 2
  return 3
}

// Nearest return first: orbit records with a due time ascending, records
// without a due time after them, then landed records, then escaped ones.
function compareItems(a, b) {
  const rankDelta = statusRank(a.status) - statusRank(b.status)
  if (rankDelta !== 0) return rankDelta
  if (a.status === 'orbit') {
    if (a.dueAt === null && b.dueAt === null) return a.id - b.id
    if (a.dueAt === null) return 1
    if (b.dueAt === null) return -1
    if (a.dueAt !== b.dueAt) return a.dueAt - b.dueAt
  }
  return a.id - b.id
}

export function projectFile(parsed, now) {
  const records = Array.isArray(parsed?.orbits) ? parsed.orbits : []
  const items = records
    .map((record, index) => projectRecord(record, index, now))
    .sort(compareItems)
  const counts = { total: items.length, orbit: 0, terrain: 0, nebula: 0, gone: 0 }
  for (const item of items) {
    if (Object.hasOwn(counts, item.status) && item.status !== 'total') counts[item.status] += 1
  }
  return {
    items,
    counts,
    seq: Number.isInteger(parsed?.seq) ? parsed.seq : null,
  }
}

/** 只读最近一小段 events.jsonl，供「想起流水」在详情里摊开看。 */
async function readRecentEvents(file) {
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return []
  }
  const out = []
  for (const line of text.split(/\r?\n/).slice(-200)) {
    if (!line.trim()) continue
    let raw
    try { raw = JSON.parse(line) } catch { continue }
    if (!raw || typeof raw !== 'object') continue
    const at = typeof raw.at === 'number' ? raw.at : Date.parse(raw.at)
    if (!Number.isFinite(at)) continue
    const event = { at: Math.round(at), type: typeof raw.type === 'string' ? raw.type.slice(0, 40) : 'event' }
    for (const key of ['id', 'otherId', 'rid', 'noteId']) {
      if (Number.isInteger(raw[key])) event[key] = raw[key]
    }
    if (typeof raw.why === 'string' && raw.why.trim() !== '') event.why = raw.why.trim().slice(0, 240)
    for (const key of ['q', 'score', 'gain']) {
      if (typeof raw[key] === 'number' && Number.isFinite(raw[key])) event[key] = round3(raw[key])
    }
    for (const key of ['visits', 'added', 'verifiedAdded', 'proof']) {
      if (Number.isInteger(raw[key])) event[key] = raw[key]
    }
    out.push(event)
  }
  return out.slice(-40)
}

/**
 * Nebula 主记忆的星：只读 notes/thoughts/promises/tacts/procedures 五本账。
 * 给轨道星图当一层「主记忆星尘」；不写 Nebula，也不把它的数据混进 orbits.json。
 */
async function readMainStars(dir, now) {
  const stars = []
  let failed = 0
  for (const [fileName, kind] of MAIN_FILES) {
    let text
    try {
      text = await readFile(join(dir, fileName), 'utf8')
    } catch (error) {
      if (error?.code !== 'ENOENT') failed += 1
      continue
    }
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      let raw
      try { raw = JSON.parse(trimmed) } catch { continue }
      if (!raw || typeof raw !== 'object' || typeof raw.text !== 'string' || raw.text.trim() === '') continue
      const id = Number.isInteger(raw.id) ? raw.id : (Number.isFinite(Number(raw.id)) ? Number(raw.id) : null)
      if (id === null) continue
      const at = typeof raw.at === 'number' ? raw.at : Date.parse(raw.at)
      const status = raw.valid_to ? 'gone' : raw.superseded_by ? 'superseded' : raw.sunken_at ? 'sunken' : 'live'
      stars.push({
        uid: `${fileName}:${id}`,
        id,
        kind,
        text: raw.text.trim().slice(0, 1600),
        at: Number.isFinite(at) ? Math.round(at) : null,
        emo: typeof raw.emo === 'string' ? raw.emo.slice(0, 24) : '',
        imp: Number.isFinite(Number(raw.imp)) ? round3(Number(raw.imp)) : null,
        e: Number.isFinite(Number(raw.e)) ? round3(Number(raw.e)) : null,
        w: Number.isFinite(Number(raw.w)) ? round3(Number(raw.w)) : null,
        pinned: raw.pinned === true,
        supersededBy: Number.isInteger(raw.superseded_by) ? raw.superseded_by : null,
        via: typeof raw.via === 'string' ? raw.via.slice(0, 40) : '',
        depth: Number.isInteger(raw.depth) ? raw.depth : null,
        status,
      })
      if (stars.length >= 240) break
    }
  }
  stars.sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || a.uid.localeCompare(b.uid))
  return { stars, failed }
}

/**
 * Read the orbit file and return the projection. Missing files are a normal
 * empty view; unreadable or malformed files return `ok: false` instead of
 * throwing, so the caller can render the reason.
 */
export async function readOrbitSnapshot(options = {}) {
  const file = options.file ?? DATA_FILE
  const eventsFile = options.eventsFile ?? join(dirname(file), 'events.jsonl')
  const now = options.now ?? Date.now()
  const empty = {
    ok: true,
    missing: true,
    file,
    now,
    items: [],
    counts: { total: 0, orbit: 0, terrain: 0, nebula: 0, gone: 0 },
    seq: null,
    events: [],
    mainStars: [],
    mainError: null,
  }

  let text
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return empty
    return { ok: false, code: 'read-failed', message: error instanceof Error ? error.message : String(error), file, now }
  }

  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    return { ok: false, code: 'invalid-data', message: error instanceof Error ? error.message : String(error), file, now }
  }

  const events = await readRecentEvents(eventsFile)
  // 会话账本只显示本会话的轨道。全局 Nebula 里还没绑定的笔记不知道属于
  // 哪个会话，不能拿来当成这个会话的“主星”露出去。
  if (options.scopedSession === true) {
    return { ok: true, missing: false, file, now, ...projectFile(parsed, now), events, mainStars: [], mainError: null, scopedSession: true }
  }
  const main = await readMainStars(options.nebulaDir ?? NEBULA_DIR, now)
  // 已经收进轨道账本的 Nebula 笔记（按 rid 绑定）不再作为另一颗主星重复出现：
  // 两本账合成一本后，同一个念头只在一个地方亮。
  const absorbed = new Set()
  for (const record of (Array.isArray(parsed?.orbits) ? parsed.orbits : [])) {
    for (const rid of (Array.isArray(record?.nebulaRids) ? record.nebulaRids : [])) {
      if (Number.isInteger(Number(rid))) absorbed.add(Number(rid))
    }
  }
  const unboundStars = main.stars.filter((star) =>
    !(String(star.uid || '').startsWith('notes.jsonl:') && absorbed.has(Number(star.id))))
  return { ok: true, missing: false, file, now, ...projectFile(parsed, now), events, mainStars: unboundStars, mainError: main.failed ? '有主记忆账本读不出来' : null }
}
