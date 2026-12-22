// Host half of the read-only orbit memory view.
//
// The Client page cannot read a file, so this plugin exposes one exact JSON
// route that projects the local orbit file. The route is read-only: it never
// ticks the orbit, never writes the file, and returns no other data.
import { readOrbitSnapshot } from './lib/orbit-data.js'
import { readSkySnapshot } from './lib/sky-data.js'
import { buildAbstractMap } from './lib/abstract-map.js'
import { DEFAULT_DATA_DIR, DEFAULT_NEBULA_DIR } from './lib/store.js'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const name = 'orbit-view-host'

const ROUTE = '/api/dsh-orbit-view/orbits'
const SKY_ROUTE = '/api/dsh-orbit-view/sky'
const MAP_ROUTE = '/api/dsh-orbit-view/map'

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
      writeJson(res, 500, { ok: false, code: 'read-failed', route: label, message })
    }
  }
}

export function apply(ctx, config) {
  const cfg = config ?? {}
  const dataDir = cfg.dataDir || DEFAULT_DATA_DIR
  const nebulaDir = cfg.nebulaDir || DEFAULT_NEBULA_DIR
  const worldDir = cfg.worldDir || join(homedir(), '.dsh', 'worlds', 'default')
  const skyAccessFile = cfg.skyAccessFile || join(dirname(dataDir), 'sky', 'access.jsonl')
  const orbitFile = join(dataDir, 'orbits.json')
  const readOrbit = () => readOrbitSnapshot({ file: orbitFile, nebulaDir })
  const readSky = () => readSkySnapshot({
    worldDir,
    accessFile: skyAccessFile,
    starsFile: join(dirname(skyAccessFile), 'stars.json'),
  })
  // 抽象地图：只读同句共现，供星图页里那张概念草图用。Map 不能直接 JSON 化。
  const readMap = (req) => {
    let focus = ''
    try {
      focus = new URL(req.url || '/', 'http://local').searchParams.get('focus') || ''
    } catch {}
    const map = buildAbstractMap({ worldDir, dataDir, focus })
    return { ...map, adjacency: Object.fromEntries(map.adjacency) }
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
        handler: makeHandler(getConnection, readOrbit, 'orbits'),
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
      return () => {
        disposeMap()
        disposeSky()
        disposeOrbits()
      }
    }, 'orbit view: read-only data routes')
  })
}
