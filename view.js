// Host half of the orbit memory view.
//
// The Client page cannot read a file, so this plugin exposes one exact JSON
// route that projects the local orbit file. Reading never ticks the orbit or
// writes a ledger. A second exact route only manages the universe: each
// attached conversation brings its own galaxy and detaching hides it without
// touching its ledger; it never edits memory entries.
import { readOrbitSnapshot } from './lib/orbit-data.js'
import { readSkySnapshot } from './lib/sky-data.js'
import { buildAbstractMap } from './lib/abstract-map.js'
import { DEFAULT_DATA_DIR } from './lib/store.js'
import {
  resolveSessionGalaxy,
  resolveUniverseGalaxy,
  galaxyAccessSnapshot,
  attachSession,
  detachSession,
  addStar,
  removeStar,
} from './lib/galaxy-registry.js'
import { runStarTalk } from './lib/star-talk.js'
import { galaxyWorldSnapshot } from './lib/galaxy-world.js'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const name = 'orbit-view-host'

const ROUTE = '/api/dsh-orbit-view/orbits'
const SKY_ROUTE = '/api/dsh-orbit-view/sky'
const MAP_ROUTE = '/api/dsh-orbit-view/map'
const ACCESS_ROUTE = '/api/dsh-orbit-view/access'
const LETTERS_ROUTE = '/api/dsh-orbit-view/letters'
const WORLD_ROUTE = '/api/dsh-orbit-view/world'

class RequestError extends Error {
  constructor(statusCode, code, message) {
    super(message)
    this.statusCode = statusCode
    this.code = code
  }
}

function normalizeSessionId(value) {
  const key = String(value ?? '').trim()
  if (!key || key.length > 180 || /[\u0000-\u001f\u007f]/.test(key)) return ''
  return key
}

// 和轨道账本使用同一个目录名算法：一个会话一本账，请求里的会话 id 只决定
// 读哪一本，不能读根目录的旧账，也不能借别会话的 id 之外的东西翻出别的账。
export function sessionOrbitDir(sessionId, orbitDir = DEFAULT_DATA_DIR) {
  return join(orbitDir, 'sessions', Buffer.from(sessionId, 'utf8').toString('base64url'))
}

export function requestScope(req, orbitDir = DEFAULT_DATA_DIR) {
  let url
  try {
    url = new URL(req.url || '/', 'http://local')
  } catch {
    throw new RequestError(400, 'bad-request', 'request URL is not valid')
  }
  const raw = url.searchParams.get('session')
  if (raw === null || raw === '') {
    throw new RequestError(400, 'session-required', '轨道记忆视图需要 session 参数')
  }
  const sessionId = normalizeSessionId(raw)
  if (!sessionId) {
    throw new RequestError(400, 'invalid-session', '轨道记忆视图的 session 参数无效')
  }
  return { url, sessionId, dir: sessionOrbitDir(sessionId, orbitDir) }
}

function parseAuthority(authority) {
  try {
    return new URL('http://' + authority)
  } catch {
    return null
  }
}

function isLoopbackAddress(address) {
  const value = String(address ?? '')
  return value === '127.0.0.1' || value === '::1' || value === '::ffff:127.0.0.1' || /^127\./.test(value)
}

function isLoopbackHostname(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]' || hostname === '::1') return true
  const parts = hostname.split('.')
  return parts.length === 4 && parts[0] === '127' && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

// Same Host fence the Host uses for /api: a same-origin request from the local
// machine (or from the address the web server is directly bound to) only.
function isRequestAllowed(request) {
  const host = request.headers.host
  if (typeof host !== 'string') return false
  const hostUrl = parseAuthority(host)
  if (hostUrl === null) return false
  if (request.headers['sec-fetch-site'] === 'cross-site') return false
  const origin = request.headers.origin
  if (origin !== undefined) {
    try {
      if (new URL(origin).host !== hostUrl.host) return false
    } catch {
      return false
    }
  }
  if (isLoopbackHostname(hostUrl.hostname)) return isLoopbackAddress(request.socket?.remoteAddress)
  const localAddress = request.socket?.localAddress
  if (typeof localAddress === 'string' && localAddress !== '0.0.0.0' && localAddress !== '::') {
    const local = parseAuthority(localAddress.includes(':') ? `[${localAddress}]` : localAddress)
    if (local !== null && local.hostname === hostUrl.hostname) return true
  }
  return false
}

/**
 * Exact routes run before the Host's /api admission check, so ask the
 * connection service for the same decision. Missing or failing admission
 * fails closed instead of exposing the route.
 */
async function admissionRejection(request, connection) {
  if (connection === undefined || connection === null) return 503
  const admit = connection.admit
  if (typeof admit === 'function') {
    try {
      let admission = admit.call(connection, request)
      if (admission && typeof admission.then === 'function') admission = await admission
      if (admission && typeof admission === 'object' && 'rejection' in admission) return admission.rejection
      if (admission && typeof admission === 'object' && 'peer' in admission) return undefined
      return 503
    } catch {
      return 503
    }
  }
  const reject = connection.requestRejection
  if (typeof reject !== 'function') return 503
  try {
    return reject.call(connection, request) ?? undefined
  } catch {
    return 503
  }
}

function writeJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
  })
  res.end(payload)
}

function makeHandler(getConnection, read, label) {
  return async function handleRead(req, res) {
    const rejection = await admissionRejection(req, getConnection())
    if (rejection !== undefined) {
      const status = rejection === 401 || rejection === 403 ? rejection : 503
      writeJson(res, status, { ok: false, code: 'admission', message: 'host admission did not accept this request' })
      return
    }
    if (!isRequestAllowed(req)) {
      writeJson(res, 403, { ok: false, code: 'origin', message: 'requests must come from the local host' })
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      writeJson(res, 405, { ok: false, code: 'method', message: `method not allowed: ${req.method ?? ''}` })
      return
    }
    try {
      writeJson(res, 200, await read(req))
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const status = Number.isInteger(error?.statusCode) ? error.statusCode : 500
      writeJson(res, status, { ok: false, code: error?.code || 'read-failed', route: label, message })
    }
  }
}

async function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const fail = (error) => {
      if (settled) return
      settled = true
      reject(error)
    }
    req.on('data', (chunk) => {
      if (settled) return
      size += chunk.length
      if (size > maxBytes) {
        fail(new RequestError(413, 'payload-too-large', 'request body is too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim()
        const value = raw ? JSON.parse(raw) : {}
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          throw new RequestError(400, 'bad-body', 'request body must be a JSON object')
        }
        resolve(value)
      } catch (error) {
        reject(error instanceof RequestError ? error : new RequestError(400, 'invalid-json', 'request body is not valid JSON'))
      }
    })
    req.on('error', (error) => fail(new RequestError(400, 'bad-request', error instanceof Error ? error.message : String(error))))
  })
}

function makeAccessHandler(getConnection, read, mutate, label) {
  return async function handleAccess(req, res) {
    const rejection = await admissionRejection(req, getConnection())
    if (rejection !== undefined) {
      const status = rejection === 401 || rejection === 403 ? rejection : 503
      writeJson(res, status, { ok: false, code: 'admission', message: 'host admission did not accept this request' })
      return
    }
    if (!isRequestAllowed(req)) {
      writeJson(res, 403, { ok: false, code: 'origin', message: 'requests must come from the local host' })
      return
    }
    try {
      if (req.method === 'GET' || req.method === 'HEAD') {
        writeJson(res, 200, await read(req))
        return
      }
      if (req.method === 'POST') {
        const body = await readJsonBody(req)
        writeJson(res, 200, await mutate(body))
        return
      }
      writeJson(res, 405, { ok: false, code: 'method', message: `method not allowed: ${req.method ?? ''}` })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const status = Number.isInteger(error?.statusCode) ? error.statusCode : 500
      writeJson(res, status, { ok: false, code: error?.code || 'access-failed', route: label, message })
    }
  }
}

export function apply(ctx, config) {
  const cfg = config ?? {}
  const dataDir = cfg.dataDir || DEFAULT_DATA_DIR
  const worldDir = cfg.worldDir || join(homedir(), '.dsh', 'worlds', 'default')
  const skyAccessFile = cfg.skyAccessFile || join(dirname(dataDir), 'sky', 'access.jsonl')
  const bindingOf = (req) => {
    const scope = requestScope(req, dataDir)
    const access = resolveSessionGalaxy(dataDir, scope.sessionId)
    return { scope, access }
  }
  // 当前对话必须已接入宇宙。已接入后可以只读打开宇宙里任意一个仍在册的星系
  // （?galaxy=g-002）；撤出的、不存在的或路径样的编号一律拒绝。
  const ledgerFor = (scope, access) => {
    if (!access.accessible) {
      throw new RequestError(409, 'session-unbound', '这个会话还没接入任何星系，先在轨道页点「＋ 会话接入」')
    }
    const requested = scope.url.searchParams.get('galaxy') || ''
    if (!requested) {
      return {
        dir: access.dir,
        galaxy: access.galaxy || null,
        galaxyId: access.galaxyId || null,
        legacy: access.legacy === true,
        home: access.galaxy?.home === true,
        ownerSessionId: access.sessionId,
      }
    }
    if (access.legacy) {
      throw new RequestError(409, 'galaxy-not-available', '旧模式还没有可选择的星系，先在轨道页接入一个对话')
    }
    return resolveUniverseGalaxy(dataDir, requested)
  }
  const requireLedger = (req) => {
    const { scope, access } = bindingOf(req)
    const target = ledgerFor(scope, access)
    return { url: scope.url, sessionId: scope.sessionId, access, ...target }
  }
  const readOrbits = async (req) => {
    const { scope, access } = bindingOf(req)
    const galaxies = galaxyAccessSnapshot(dataDir)
    if (!access.accessible) {
      if (scope.url.searchParams.get('galaxy')) {
        throw new RequestError(409, 'session-unbound', '这个会话还没接入任何星系，先在轨道页点「＋ 会话接入」')
      }
      return {
        ok: true, missing: true, unbound: true, bound: false, legacy: false,
        file: null, now: Date.now(), sessionId: access.sessionId,
        items: [], counts: { total: 0, orbit: 0, terrain: 0, nebula: 0, gone: 0 }, seq: null,
        events: [], mainStars: [], mainError: null, scopedSession: true, access: galaxies,
      }
    }
    const target = ledgerFor(scope, access)
    const snapshot = await readOrbitSnapshot({ file: join(target.dir, 'orbits.json'), scopedSession: true })
    return {
      ...snapshot,
      sessionId: access.sessionId,
      unbound: false,
      bound: true,
      legacy: target.legacy === true,
      ownerSessionId: target.ownerSessionId || target.sessionId,
      ...(target.galaxy ? { galaxy: target.galaxy, galaxyId: target.galaxyId } : {}),
      access: galaxies,
    }
  }
  const readSky = (req) => {
    const scope = requireLedger(req)
    return readSkySnapshot({
      worldDir,
      accessFile: skyAccessFile,
      starsFile: join(dirname(skyAccessFile), 'stars.json'),
      orbitDir: scope.dir,
      // 主屋星系用的是白小米自己的轨道账，也保留她在 world 根目录里的
      // 日记、认识、笔记和相册；别的星系不借这些库。旧模式照旧读全库。
      galaxyOnly: scope.legacy !== true && scope.home !== true,
    })
  }
  const readMap = (req) => {
    const scope = requireLedger(req)
    const focus = scope.url.searchParams.get('focus') || ''
    const map = buildAbstractMap({ worldDir, focus, dataDir: scope.dir, onlyOrbit: scope.legacy !== true && scope.home !== true })
    return { ...map, adjacency: Object.fromEntries(map.adjacency) }
  }
  const readAccess = () => ({ ok: true, ...galaxyAccessSnapshot(dataDir) })
  const readWorld = (req) => {
    const target = requireLedger(req)
    if (!target.galaxy) throw new RequestError(409, 'galaxy-not-available', '这个星系还没有自己的世界，先在轨道页点「＋ 会话接入」')
    return galaxyWorldSnapshot(dataDir, { accessible: true, galaxy: target.galaxy, dir: target.dir })
  }
  const readLetters = (req) => {
    const scope = requestScope(req, dataDir)
    return runStarTalk(dataDir, scope.sessionId, 'view').view
  }
  const mutateLetters = async (body) => {
    const action = String(body?.action ?? '').trim()
    const allowed = new Set(['post_public', 'set_circle', 'post_circle', 'send_direct', 'send', 'reply'])
    if (!allowed.has(action)) throw new RequestError(400, 'unknown-action', 'action must be post_public, set_circle, post_circle, send_direct, or reply')
    const sid = typeof body?.sessionId === 'string' ? body.sessionId : ''
    const normalized = action === 'send' ? 'send_direct' : action
    const { view, registry: _registry, ...result } = runStarTalk(dataDir, sid, normalized, {
      to: body?.to, targets: body?.targets, text: body?.text, replyTo: body?.replyTo,
    })
    return { ok: true, action: normalized, ...result, view }
  }
  const mutateAccess = async (body) => {
    const action = String(body?.action ?? '').trim()
    if (action === 'attach' || action === 'create') {
      const result = attachSession(dataDir, body.sessionId, { name: body.name, stars: body.stars })
      return { ok: true, action: 'attach', ...result, access: galaxyAccessSnapshot(dataDir) }
    }
    if (action === 'detach' || action === 'unbind') {
      const result = detachSession(dataDir, body.sessionId)
      return { ok: true, action: 'detach', ...result, access: galaxyAccessSnapshot(dataDir) }
    }
    if (action === 'add_star') {
      const result = addStar(dataDir, body.galaxyId, body.name)
      return { ok: true, action, ...result, access: galaxyAccessSnapshot(dataDir) }
    }
    if (action === 'remove_star') {
      const result = removeStar(dataDir, body.galaxyId, body.star ?? body.name)
      return { ok: true, action, ...result, access: galaxyAccessSnapshot(dataDir) }
    }
    throw new RequestError(400, 'unknown-action', 'action must be attach, detach, add_star, or remove_star')
  }
  ctx.inject(['webServer'], (sctx) => {
    // connection.admit reads connection.authentication on newer Hosts, so the
    // request has to be admitted from a context that injected that service.
    let connectionContext = sctx
    const injectAuth = typeof sctx.inject === 'function' ? sctx.inject.bind(sctx) : ctx.inject.bind(ctx)
    injectAuth(['connection.authentication'], (actx) => {
      connectionContext = actx
      actx.effect(() => () => {
        if (connectionContext === actx) connectionContext = sctx
      }, 'orbit view: admission context')
    })

    sctx.effect(() => {
      const getConnection = () => {
        try {
          return connectionContext.get('connection')
        } catch {
          return undefined
        }
      }
      const server = sctx.get('webServer')
      const disposeOrbits = server.register({
        kind: 'exact',
        path: ROUTE,
        handler: makeHandler(getConnection, readOrbits, 'orbits'),
      })
      const disposeSky = server.register({
        kind: 'exact',
        path: SKY_ROUTE,
        handler: makeHandler(getConnection, readSky, 'sky'),
      })
      const disposeMap = server.register({
        kind: 'exact',
        path: MAP_ROUTE,
        handler: makeHandler(getConnection, readMap, 'map'),
      })
      const disposeAccess = server.register({
        kind: 'exact',
        path: ACCESS_ROUTE,
        handler: makeAccessHandler(getConnection, readAccess, mutateAccess, 'access'),
      })
      const disposeLetters = server.register({
        kind: 'exact',
        path: LETTERS_ROUTE,
        handler: makeAccessHandler(getConnection, readLetters, mutateLetters, 'letters'),
      })
      const disposeWorld = server.register({
        kind: 'exact',
        path: WORLD_ROUTE,
        handler: makeAccessHandler(getConnection, readWorld, null, 'world'),
      })
      return () => {
        disposeWorld()
        disposeLetters()
        disposeAccess()
        disposeMap()
        disposeSky()
        disposeOrbits()
      }
    }, 'orbit view: ledger and galaxy access routes')
  })
}
