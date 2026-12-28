// Read-only projection of the local memory libraries ("the sky").
//
// Each library is one directory or file the assistant keeps in its world
// folder. This module only *counts* entries and reads their own timestamps
// (file mtimes, note-line times, orbit fields, photo savedAt, audit events):
// it never reads the content into the payload, never writes, never creates a
// directory. A missing library is reported as missing instead of failing the
// whole snapshot.
import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const WORLD = join(homedir(), '.dsh', 'worlds', 'default')
const ROOM = join(WORLD, 'room')

// The sky is drawn from one DSH world folder. Build the library list for a
// chosen world so a packaged install can point somewhere other than `default`.
export function buildLibraries(worldDir = WORLD) {
  const room = join(worldDir, 'room')
  return [
    {
      id: 'diary',
      name: '日记',
      nameEn: 'Diary',
      color: '#ffc861',
      dir: join(worldDir, 'diary'),
      match: (name) => name.endsWith('.md'),
      fallbackCadenceH: 24,
      note: '一天一封',
      noteEn: 'one per day',
    },
    {
      id: 'wiki',
      name: '认识',
      nameEn: 'Notes on people',
      color: '#7ef0c3',
      dir: join(room, '认识'),
      match: (name) => name.endsWith('.md'),
      fallbackCadenceH: 20,
      note: '一页一件事',
      noteEn: 'one page per thing',
    },
    {
      id: 'note',
      name: '笔记',
      nameEn: 'Scratch',
      color: '#c9a6ff',
      dir: room,
      match: (name) => name === 'note.md',
      fallbackCadenceH: 10,
      lines: true,
      note: '开口前先看',
      noteEn: 'read before speaking',
    },
    {
      id: 'orbit',
      name: '轨道',
      nameEn: 'Orbit',
      color: '#66c6ff',
      dir: join(room, 'orbit'),
      match: (name) => name === 'orbits.json',
      fallbackCadenceH: 48,
      orbit: true,
      note: '自己转回来',
      noteEn: 'comes back on its own',
    },
    {
      id: 'album',
      name: '相册',
      nameEn: 'Album',
      color: '#ff9ec4',
      dir: join(worldDir, 'photos'),
      album: true,
      fallbackCadenceH: 200,
      note: '留住的图',
      noteEn: 'pictures kept',
    },
  ]
}

export const LIBRARIES = buildLibraries()

async function listFiles(lib) {
  let entries
  try {
    entries = await readdir(lib.dir, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return { missing: true, files: [] }
    throw error
  }
  const files = []
  for (const entry of entries) {
    if (!entry.isFile() || !lib.match(entry.name)) continue
    const path = join(lib.dir, entry.name)
    try {
      const info = await stat(path)
      files.push({ path, mtimeMs: info.mtimeMs, size: info.size })
    } catch {
      /* a file that vanished between readdir and stat is simply skipped */
    }
  }
  files.sort((a, b) => a.mtimeMs - b.mtimeMs)
  return { missing: false, files }
}

async function countLines(file) {
  try {
    const text = await readFile(file, 'utf8')
    let count = 0
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (trimmed === '' || trimmed.startsWith('#')) continue
      count += 1
    }
    return count
  } catch {
    return 1
  }
}

// 真实痕迹：每颗星都从自己的记录里取时间戳——日记/认识看每次落笔的
// mtime，笔记看每行开头的时间，轨道看诞生/最近回转/证据/落地，相册看
// savedAt。每有一次真实痕迹，就加热一点；没人动，热按 26 小时凉下去。
const NOTE_LINE = /^-\s+(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})\b/
const HEAT_TAU_H = 26
const HEAT_HALF = 6
const ACCESS_FILE = join(ROOM, 'sky', 'access.jsonl')
const ACCESS_LIBS = ['diary', 'wiki', 'note', 'orbit', 'album']

function heatFromTimes(times, now) {
  let traceHeat = 0
  let recent24h = 0
  for (const ts of times) {
    const ageMs = now - ts
    if (!Number.isFinite(ageMs) || ageMs < 0) continue
    traceHeat += Math.exp(-(ageMs / 3600000) / HEAT_TAU_H)
    if (ageMs <= 86400000) recent24h += 1
  }
  const q = 1 + 3 * (1 - Math.exp(-traceHeat / HEAT_HALF))
  return {
    q: Math.round(q * 1000) / 1000,
    traceHeat: Math.round(traceHeat * 1000) / 1000,
    events: times.length,
    recent24h,
    tauH: HEAT_TAU_H,
    halfHeat: HEAT_HALF,
  }
}

// 被翻过的痕迹：orbit 插件只在工具真的成功返回后追加一行，看不到内容，
// 只记哪一本被碰过。它和「被添」用同一套 26 小时的热衰减。
async function readAccessTimes(now, accessFile = ACCESS_FILE) {
  const out = { diary: [], wiki: [], note: [], orbit: [], album: [] }
  let text
  try {
    text = await readFile(accessFile, 'utf8')
  } catch {
    return out
  }
  for (const line of text.split(/\r?\n/).slice(-5000)) {
    if (!line.trim()) continue
    try {
      const row = JSON.parse(line)
      if (!ACCESS_LIBS.includes(row?.lib)) continue
      const ts = Number(row?.at)
      if (Number.isFinite(ts) && ts <= now + 300000) out[row.lib].push(ts)
    } catch {
      /* 坏一行只跳过这一行 */
    }
  }
  return out
}

async function readNoteTrace(file, now, accessTimes = []) {
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return null
  }
  const times = []
  let count = 0
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    count += 1
    const match = NOTE_LINE.exec(trimmed)
    if (!match) continue
    const ts = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
    ).getTime()
    if (Number.isFinite(ts)) times.push(ts)
  }
  for (const ts of accessTimes) if (Number.isFinite(ts)) times.push(ts)
  times.sort((a, b) => a - b)
  if (times.length === 0) {
    return { count, firstTs: null, cadenceH: null, heat: heatFromTimes([], now) }
  }
  const cadenceH = times.length > 1
    ? Math.max(0.5, (times[times.length - 1] - times[0]) / 3600000 / (times.length - 1))
    : null
  return { count, firstTs: times[0], cadenceH, heat: heatFromTimes(times, now) }
}

async function orbitLibrary(lib, files, now, accessTimes = []) {
  const noHeat = heatFromTimes(accessTimes, now)
  if (files.length === 0) {
    return { count: 0, cadenceH: lib.fallbackCadenceH, lastTs: null, heat: noHeat }
  }
  const text = await readFile(files[files.length - 1].path, 'utf8')
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return {
      count: 0,
      cadenceH: lib.fallbackCadenceH,
      lastTs: files[files.length - 1].mtimeMs,
      heat: noHeat,
    }
  }
  const records = Array.isArray(parsed?.orbits) ? parsed.orbits : []
  const periods = records
    .map((record) => {
      const born = record?.baseAt
      const due = record?.dueAt
      if (typeof born !== 'number' || typeof due !== 'number') return null
      const span = due - born
      return span > 0 ? span / 3600000 : null
    })
    .filter((value) => typeof value === 'number' && Number.isFinite(value))
  const cadenceH = periods.length > 0
    ? periods.reduce((sum, value) => sum + value, 0) / periods.length
    : lib.fallbackCadenceH
  const ticks = records
    .map((record) => (typeof record?.tickedAt === 'number' ? record.tickedAt : null))
    .filter((value) => typeof value === 'number')
  // 只算真正改变过这条轨道的时刻：出生、最近一圈起算（回访或到点被唤醒）、
  // 重复、补证、落地。tickedAt 是所有条一起写的惰性衰减时间，不能当痕迹。
  const traceTimes = new Set()
  for (const record of records) {
    for (const field of ['bornAt', 'baseAt', 'lastRepeatedAt', 'lastEvidenceAt', 'settledAt']) {
      const value = record?.[field]
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        traceTimes.add(Math.round(value))
      }
    }
  }
  for (const ts of accessTimes) if (Number.isFinite(ts)) traceTimes.add(Math.round(ts))
  return {
    count: records.length,
    cadenceH,
    lastTs: ticks.length > 0 ? Math.max(...ticks) : files[files.length - 1].mtimeMs,
    heat: heatFromTimes([...traceTimes].sort((a, b) => a - b), now),
  }
}

// The album is one sqlite file with the kept photos (savedAt strings). Open
// it read-only just long enough to count rows and read timestamps; the blobs
// never get selected.
async function albumLibrary(lib, base, now, accessTimes = []) {
  let db
  try {
    const { DatabaseSync } = await import('node:sqlite')
    db = new DatabaseSync(join(lib.dir, 'album.sqlite'), { readOnly: true })
    const rows = db.prepare('SELECT savedAt FROM photos').all()
    const photoTimes = rows
      .map((row) => Date.parse(row?.savedAt))
      .filter((value) => Number.isFinite(value))
    const times = [...photoTimes, ...accessTimes.filter((ts) => Number.isFinite(ts))]
      .sort((a, b) => a - b)
    const count = rows.length
    const firstTs = times.length > 0 ? times[0] : null
    const lastTs = times.length > 0 ? times[times.length - 1] : null
    const cadenceH = times.length > 1
      ? Math.max(0.5, (lastTs - firstTs) / 3600000 / (times.length - 1))
      : lib.fallbackCadenceH
    return {
      ...base,
      missing: false,
      count,
      cadenceH,
      lastTs,
      firstTs,
      files: count,
      heat: heatFromTimes(times, now),
    }
  } catch (error) {
    return {
      ...base,
      missing: error?.code === 'ENOENT' ? true : false,
      error: error instanceof Error ? error.message : String(error),
      count: 0,
      cadenceH: lib.fallbackCadenceH,
      lastTs: null,
      firstTs: null,
      heat: heatFromTimes(accessTimes, now),
    }
  } finally {
    try {
      db?.close()
    } catch {
      /* closing a read-only handle that failed to open is fine to skip */
    }
  }
}

async function describeLibrary(lib, now, accessTimes = []) {
  const base = {
    id: lib.id,
    name: lib.name,
    nameEn: lib.nameEn,
    color: lib.color,
    note: lib.note,
    noteEn: lib.noteEn,
  }
  if (lib.album) return albumLibrary(lib, base, now, accessTimes)
  const { missing, files } = await listFiles(lib)
  base.missing = missing
  if (missing || files.length === 0) {
    return {
      ...base,
      count: 0,
      cadenceH: lib.fallbackCadenceH,
      lastTs: null,
      firstTs: null,
      heat: heatFromTimes(accessTimes, now),
    }
  }
  let firstTs = files[0].mtimeMs
  const lastTs = files[files.length - 1].mtimeMs
  let count = files.length
  let noteTrace = null
  if (lib.lines) {
    noteTrace = await readNoteTrace(files[files.length - 1].path, now, accessTimes)
    if (noteTrace) {
      count = noteTrace.count
      if (noteTrace.firstTs !== null) firstTs = noteTrace.firstTs
    }
  }
  if (lib.orbit) {
    const orbit = await orbitLibrary(lib, files, now, accessTimes)
    return { ...base, ...orbit, firstTs, files: files.length }
  }
  let cadenceH = files.length > 1
    ? Math.max(0.5, (lastTs - firstTs) / 3600000 / (files.length - 1))
    : lib.fallbackCadenceH
  if (noteTrace && noteTrace.cadenceH !== null) cadenceH = noteTrace.cadenceH
  return {
    ...base,
    count,
    cadenceH,
    lastTs,
    firstTs,
    files: files.length,
    heat: noteTrace && noteTrace.heat
      ? noteTrace.heat
      : heatFromTimes([...files.map((file) => file.mtimeMs), ...accessTimes], now),
  }
}

/**
 * Fleeting things: each one arrives as a comet. The verdict says where it
 * went — `letgo` passed by, `satellite` still circles a planet unsure,
 * `impact` crashed into a planet and became part of it. Missing or broken
 * file is just an empty sky of stars.
 */
export const STARS_FILE = join(ROOM, 'sky', 'stars.json')
const VERDICTS = ['pending', 'letgo', 'satellite', 'impact']

async function readStars(file = STARS_FILE) {
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return []
  }
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return []
  }
  const list = Array.isArray(parsed?.stars) ? parsed.stars : []
  const out = []
  list.forEach((star, index) => {
    if (!star || typeof star !== 'object') return
    out.push({
      id: typeof star.id === 'string' ? star.id : 's' + (index + 1),
      text: typeof star.text === 'string' ? star.text : '',
      verdict: VERDICTS.includes(star.verdict) ? star.verdict : 'pending',
      target: typeof star.target === 'string' ? star.target : null,
      bornAt: typeof star.bornAt === 'number' && Number.isFinite(star.bornAt) ? star.bornAt : null,
      decidedAt: typeof star.decidedAt === 'number' && Number.isFinite(star.decidedAt) ? star.decidedAt : null,
    })
  })
  return out
}

/**
 * Snapshot of the libraries. Never throws for a single unreadable library.
 * galaxyOnly=true keeps only the orbit ledger at options.orbitDir: a galaxy's
 * sky must not inherit the shared diary / wiki / notes / album of the world.
 */
export async function readSkySnapshot(options = {}) {
  const now = options.now ?? Date.now()
  const worldDir = options.worldDir ?? WORLD
  const galaxyOnly = options.galaxyOnly === true
  const accessFile = options.accessFile ?? join(worldDir, 'room', 'sky', 'access.jsonl')
  const starsFile = options.starsFile ?? join(worldDir, 'room', 'sky', 'stars.json')
  // Star verdicts belong to the shared world libraries, not to one galaxy.
  const stars = galaxyOnly ? [] : await readStars(starsFile)
  const accessTimes = await readAccessTimes(now, accessFile)
  const libs = []
  for (const lib of buildLibraries(worldDir)) {
    if (galaxyOnly && lib.id !== 'orbit') continue
    const activeLib = lib.id === 'orbit' && options.orbitDir ? { ...lib, dir: options.orbitDir } : lib
    try {
      libs.push(await describeLibrary(activeLib, now, accessTimes[lib.id] || []))
    } catch (error) {
      libs.push({
        id: lib.id,
        name: lib.name,
        nameEn: lib.nameEn,
        color: lib.color,
        note: lib.note,
        noteEn: lib.noteEn,
        missing: false,
        error: error instanceof Error ? error.message : String(error),
        count: 0,
        cadenceH: lib.fallbackCadenceH,
        lastTs: null,
        firstTs: null,
        heat: heatFromTimes(accessTimes[lib.id] || [], now),
      })
    }
  }
  return { ok: true, now, root: galaxyOnly && options.orbitDir ? options.orbitDir : worldDir, libs, stars }
}
