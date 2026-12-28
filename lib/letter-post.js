// 星间信使：写给另一个仍在宇宙里的星系。
//
// 信寄出后只躺在 letters/records 的虚空里，目标星系不自动看见、不自动
// 写入任何记忆。只有目标星系自己收下时，才在它自己的 galaxies/<id>/letters
// 里落一份带来源的收件副本；拒收只改信封上的决定，不写收件账。
// 轨道账本 orbits.json 一个字也不动，信也不会自动变成轨道记忆。
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { resolveSessionGalaxy, galaxyAccessSnapshot } from './galaxy-registry.js'

export const LETTERS_DIRNAME = 'letters'
export const MAX_LETTER_TEXT_LENGTH = 2000
export const MAX_LETTER_LIST = 200

export class LetterError extends Error {
  constructor(code, message, statusCode = 400) {
    super(message)
    this.name = 'LetterError'
    this.code = code
    this.statusCode = statusCode
  }
}

export function lettersRoot(baseDir) {
  return path.join(baseDir, LETTERS_DIRNAME)
}

function recordsDir(baseDir) {
  return path.join(lettersRoot(baseDir), 'records')
}

function recordFile(baseDir, id) {
  return path.join(recordsDir(baseDir), id + '.json')
}

export function inboxDir(baseDir, galaxyId) {
  return path.join(baseDir, 'galaxies', galaxyId, LETTERS_DIRNAME, 'inbox')
}

function normalizeText(raw) {
  if (typeof raw !== 'string') throw new LetterError('text-required', '信里得写点什么，没寄出。')
  const text = raw.replace(/\r\n?/g, '\n').trim()
  if (!text) throw new LetterError('text-required', '信里得写点什么，没寄出。')
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) {
    throw new LetterError('text-invalid', '信里有不能保存的控制字符，没寄出。')
  }
  if (Array.from(text).length > MAX_LETTER_TEXT_LENGTH) {
    throw new LetterError('text-too-long', `信太长了，最多 ${MAX_LETTER_TEXT_LENGTH} 字，没寄出。`)
  }
  return text
}

function normalizeLetterId(raw) {
  const id = typeof raw === 'string' ? raw.trim() : ''
  if (!/^l-[a-z0-9]+-[a-z0-9]{8,32}$/.test(id)) {
    throw new LetterError('invalid-letter-id', '这不是一封信的编号。')
  }
  return id
}

function requireGalaxy(baseDir, rawSid) {
  let binding
  try {
    binding = resolveSessionGalaxy(baseDir, rawSid)
  } catch (error) {
    if (error?.code === 'invalid-session') {
      throw new LetterError('invalid-session', '拿不到有效的会话 id，没动信箱。')
    }
    throw error
  }
  if (!binding.accessible) {
    throw new LetterError('session-unbound', '这个对话还没接入星系，不能以任何星系的名义寄信或收信。', 409)
  }
  if (binding.legacy || !binding.galaxyId || !binding.galaxy) {
    throw new LetterError('universe-required', '星间信使要等宇宙总表建好；先在轨道页接入这个对话。', 409)
  }
  return binding
}

function publicGalaxyRef(galaxy) {
  return { galaxyId: galaxy.id, name: galaxy.name }
}

function resolveTarget(baseDir, source, rawTarget) {
  const wanted = typeof rawTarget === 'string' ? rawTarget.trim() : ''
  if (!wanted) throw new LetterError('target-required', '要写给哪个星系？填星系编号或名字。')
  const access = galaxyAccessSnapshot(baseDir)
  let found = access.galaxies.find((galaxy) => galaxy.id === wanted)
  if (!found) {
    const byName = access.galaxies.filter((galaxy) => galaxy.name === wanted)
    if (byName.length > 1) {
      throw new LetterError('target-ambiguous', '有几个星系同名，请填星系编号，比如 g-003。')
    }
    found = byName[0]
  }
  if (!found) throw new LetterError('target-not-found', `宇宙里现在没有「${wanted}」这个在册星系。`, 404)
  if (found.id === source.galaxyId) {
    throw new LetterError('same-galaxy', '这封信要寄给另一个星系；不能寄给自己。')
  }
  return found
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${randomUUID().replaceAll('-', '').slice(0, 8)}.tmp`
  try {
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8')
    fs.renameSync(tmp, file)
  } catch (error) {
    try { fs.unlinkSync(tmp) } catch { /* 临时文件没留下就算了 */ }
    throw error
  }
}

function validRef(value) {
  return Boolean(value && typeof value === 'object'
    && typeof value.galaxyId === 'string' && value.galaxyId
    && typeof value.name === 'string' && value.name)
}

function validateRecord(value, expectedId = '') {
  if (!value || typeof value !== 'object' || value.version !== 1
    || typeof value.id !== 'string' || !/^l-[a-z0-9]+-[a-z0-9]{8,32}$/.test(value.id)
    || (expectedId && value.id !== expectedId)
    || !validRef(value.from) || !validRef(value.to)
    || typeof value.text !== 'string' || !value.text
    || !Number.isFinite(value.sentAt)
    || !['drifting', 'accepted', 'rejected'].includes(value.status)) {
    throw new LetterError('letter-record-invalid', '信箱里有一封信的记录读不清，没有继续动它。', 500)
  }
  return value
}

function readRecordFile(file, expectedId = '') {
  let raw
  try {
    raw = fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
  let value
  try { value = JSON.parse(raw) } catch {
    throw new LetterError('letter-record-invalid', '信箱里有一封信的记录读不清，没有继续动它。', 500)
  }
  return validateRecord(value, expectedId)
}

function readRecords(baseDir) {
  let names
  try {
    names = fs.readdirSync(recordsDir(baseDir))
  } catch (error) {
    if (error?.code === 'ENOENT') return []
    throw error
  }
  return names.filter((name) => /^l-[a-z0-9]+-[a-z0-9]{8,32}\.json$/.test(name)).map((name) => {
    const id = name.slice(0, -5)
    return readRecordFile(recordFile(baseDir, id), id)
  })
}

function newestFirst(a, b) {
  return (Number(b.sentAt) || 0) - (Number(a.sentAt) || 0) || String(b.id).localeCompare(String(a.id))
}

function clampLimit(raw, fallback = MAX_LETTER_LIST) {
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.max(1, Math.min(MAX_LETTER_LIST, Math.floor(n)))
}

function withLetterLock(baseDir, id, fn) {
  const locks = path.join(lettersRoot(baseDir), 'locks')
  fs.mkdirSync(locks, { recursive: true })
  const lock = path.join(locks, id)
  try {
    fs.mkdirSync(lock)
  } catch (error) {
    if (error?.code === 'EEXIST') {
      throw new LetterError('letter-busy', '这封信正在被处理，稍等一下再试。', 409)
    }
    throw error
  }
  try {
    return fn()
  } finally {
    try { fs.rmdirSync(lock) } catch { /* 锁已经不在就算了 */ }
  }
}

export function sendLetter(baseDir, rawSid, input = {}, now = Date.now()) {
  const source = requireGalaxy(baseDir, rawSid)
  const target = resolveTarget(baseDir, source, input.to ?? input.galaxyId)
  const text = normalizeText(input.text)
  const dir = recordsDir(baseDir)
  fs.mkdirSync(dir, { recursive: true })
  let id = ''
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const nonce = randomUUID().replaceAll('-', '').slice(0, 12)
    id = `l-${Math.max(0, Math.floor(now)).toString(36)}-${nonce}`
    if (!fs.existsSync(recordFile(baseDir, id))) break
    id = ''
  }
  if (!id) throw new LetterError('letter-id-failed', '这封信没拿到编号，没寄出。', 500)
  const letter = {
    version: 1,
    id,
    from: publicGalaxyRef(source.galaxy),
    to: publicGalaxyRef(target),
    text,
    sentAt: now,
    status: 'drifting',
  }
  writeJsonAtomic(recordFile(baseDir, id), letter)
  return { changed: true, letter, from: letter.from, to: letter.to }
}

export function listDrifting(baseDir, rawSid, options = {}) {
  const binding = requireGalaxy(baseDir, rawSid)
  const limit = clampLimit(options.limit)
  const letters = readRecords(baseDir)
    .filter((letter) => letter.status === 'drifting' && letter.to.galaxyId === binding.galaxyId)
    .sort(newestFirst)
    .slice(0, limit)
  return { galaxy: publicGalaxyRef(binding.galaxy), letters }
}

export function listOutbox(baseDir, rawSid, options = {}) {
  const binding = requireGalaxy(baseDir, rawSid)
  const limit = clampLimit(options.limit)
  const letters = readRecords(baseDir)
    .filter((letter) => letter.from.galaxyId === binding.galaxyId)
    .sort(newestFirst)
    .slice(0, limit)
  return { galaxy: publicGalaxyRef(binding.galaxy), letters }
}

function readInbox(baseDir, galaxyId) {
  const dir = inboxDir(baseDir, galaxyId)
  let names
  try {
    names = fs.readdirSync(dir)
  } catch (error) {
    if (error?.code === 'ENOENT') return []
    throw error
  }
  return names.filter((name) => /^l-[a-z0-9]+-[a-z0-9]{8,32}\.json$/.test(name)).map((name) => {
    const id = name.slice(0, -5)
    const entry = readRecordFile(path.join(dir, name), id)
    if (entry.status !== 'accepted' || entry.to.galaxyId !== galaxyId) {
      throw new LetterError('letter-record-invalid', '收件箱里有一封信读不清，没有继续动它。', 500)
    }
    return entry
  })
}

export function listInbox(baseDir, rawSid, options = {}) {
  const binding = requireGalaxy(baseDir, rawSid)
  const limit = clampLimit(options.limit)
  const letters = readInbox(baseDir, binding.galaxyId).sort((a, b) => {
    return (Number(b.acceptedAt) || 0) - (Number(a.acceptedAt) || 0) || newestFirst(a, b)
  }).slice(0, limit)
  return { galaxy: publicGalaxyRef(binding.galaxy), letters }
}

export function acceptLetter(baseDir, rawSid, rawId, now = Date.now()) {
  const binding = requireGalaxy(baseDir, rawSid)
  const id = normalizeLetterId(rawId)
  return withLetterLock(baseDir, id, () => {
    const letter = readRecordFile(recordFile(baseDir, id), id)
    if (!letter) throw new LetterError('letter-not-found', '虚空里没有这封信，也许它已经被决定了。', 404)
    if (letter.to.galaxyId !== binding.galaxyId) {
      throw new LetterError('not-recipient', '这封信不是寄给当前星系的，不能替它收下。', 403)
    }
    const file = path.join(inboxDir(baseDir, binding.galaxyId), id + '.json')
    let existing = null
    try { existing = readRecordFile(file, id) } catch (error) { throw error }
    if (existing && (existing.status !== 'accepted' || existing.to.galaxyId !== binding.galaxyId)) {
      throw new LetterError('letter-record-invalid', '收件箱里这封信的状态不对，没有继续动它。', 500)
    }
    if (letter.status === 'accepted') {
      if (!existing) {
        const acceptedAt = Number.isFinite(letter.decidedAt) ? letter.decidedAt : now
        writeJsonAtomic(file, { ...letter, status: 'accepted', acceptedAt, acceptedBy: binding.galaxyId })
      }
      return { changed: false, already: true, letter }
    }
    if (letter.status === 'rejected') {
      throw new LetterError('letter-already-decided', '这封信已经拒收了，不能再收下。', 409)
    }
    const acceptedAt = existing && Number.isFinite(existing.acceptedAt) ? existing.acceptedAt : now
    if (!existing) {
      writeJsonAtomic(file, { ...letter, status: 'accepted', acceptedAt, acceptedBy: binding.galaxyId })
    }
    const updated = { ...letter, status: 'accepted', decidedAt: acceptedAt }
    writeJsonAtomic(recordFile(baseDir, id), updated)
    return { changed: true, already: false, letter: updated }
  })
}

export function rejectLetter(baseDir, rawSid, rawId, now = Date.now()) {
  const binding = requireGalaxy(baseDir, rawSid)
  const id = normalizeLetterId(rawId)
  return withLetterLock(baseDir, id, () => {
    const letter = readRecordFile(recordFile(baseDir, id), id)
    if (!letter) throw new LetterError('letter-not-found', '虚空里没有这封信，也许它已经被决定了。', 404)
    if (letter.to.galaxyId !== binding.galaxyId) {
      throw new LetterError('not-recipient', '这封信不是寄给当前星系的，不能替它拒收。', 403)
    }
    if (letter.status === 'rejected') return { changed: false, already: true, letter }
    if (letter.status === 'accepted') {
      throw new LetterError('letter-already-decided', '这封信已经收下了，不能再拒收。', 409)
    }
    const file = path.join(inboxDir(baseDir, binding.galaxyId), id + '.json')
    const existing = readRecordFile(file, id)
    if (existing) {
      // 上次收下时已写好收件副本，却没来得及改信封：按收下补记，不覆盖成拒收。
      const acceptedAt = Number.isFinite(existing.acceptedAt) ? existing.acceptedAt : now
      const healed = { ...letter, status: 'accepted', decidedAt: acceptedAt }
      writeJsonAtomic(recordFile(baseDir, id), healed)
      throw new LetterError('letter-already-decided', '这封信已经收下了，不能再拒收。', 409)
    }
    const updated = { ...letter, status: 'rejected', decidedAt: now }
    writeJsonAtomic(recordFile(baseDir, id), updated)
    return { changed: true, already: false, letter: updated }
  })
}

export function lettersView(baseDir, rawSid) {
  const binding = requireGalaxy(baseDir, rawSid)
  const drifting = listDrifting(baseDir, rawSid).letters
  const inbox = listInbox(baseDir, rawSid).letters
  const outbox = listOutbox(baseDir, rawSid).letters
  const access = galaxyAccessSnapshot(baseDir)
  const targets = access.galaxies.filter((galaxy) => galaxy.id !== binding.galaxyId).map((galaxy) => ({
    id: galaxy.id, name: galaxy.name, modeLabel: galaxy.modeLabel,
  }))
  return {
    ok: true,
    galaxy: { id: binding.galaxy.id, name: binding.galaxy.name, modeLabel: binding.galaxy.modeLabel },
    targets,
    drifting,
    inbox,
    outbox,
    counts: {
      drifting: drifting.length,
      inbox: inbox.length,
      outbox: outbox.length,
      accepted: outbox.filter((letter) => letter.status === 'accepted').length,
      rejected: outbox.filter((letter) => letter.status === 'rejected').length,
    },
  }
}
