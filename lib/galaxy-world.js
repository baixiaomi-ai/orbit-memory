// 每个接入的星系自带一个世界：世界账只住在自己的星系目录，不借别的星系。
// 天气由本星系的心境天气推过来；季节是同一本世界账的底层历法。
// 这里不调用外部服务、不写星间信使、不碰轨道记忆。
import fs from 'node:fs'
import path from 'node:path'

export const GALAXY_WORLD_FILE = 'world.json'
export const GALAXY_WORLD_VERSION = 1

export const SEASONS = Object.freeze({
  spring: { key: 'spring', name: '春', mark: '🌱', tone: 'soil' },
  summer: { key: 'summer', name: '夏', mark: '☀️', tone: 'leaf' },
  autumn: { key: 'autumn', name: '秋', mark: '🍂', tone: 'amber' },
  winter: { key: 'winter', name: '冬', mark: '❄', tone: 'snow' },
})

export function galaxyWorldFile(galaxyDir) {
  return path.join(galaxyDir, GALAXY_WORLD_FILE)
}

/** 按北京时间（UTC+8）的月份算季节；不是按心情伪造的节气。 */
export function seasonAt(now = Date.now()) {
  const d = new Date(Number(now) + 8 * 3600000)
  const month = d.getUTCMonth() + 1
  const key = month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter'
  return { ...SEASONS[key], month, year: d.getUTCFullYear() }
}

/** 轨道星的情绪天气 -> 小屋/世界可认的三种天光。只改变天光，不改轨道天气模型。 */
export function worldWeatherFromOrbit(label, kindHint = '') {
  const text = String(label || '')
  if (kindHint === 'rain' || /雨|雷暴|雷阵雨|冰雹/.test(text)) return { kind: 'rain', text: '雨', orbitLabel: text || '雨' }
  if (/雪/.test(text)) return { kind: 'cloudy', text: '阴', orbitLabel: text }
  if (/雾|阴|云|低照度|起风/.test(text)) return { kind: 'cloudy', text: '阴', orbitLabel: text || '多云' }
  if (!text) return { kind: 'sunny', text: '晴', orbitLabel: '晴' }
  return { kind: 'sunny', text: '晴', orbitLabel: text }
}

const freshWorld = (galaxy, now) => ({
  version: GALAXY_WORLD_VERSION,
  galaxyId: galaxy.id,
  galaxyName: galaxy.name,
  createdAt: now,
  updatedAt: now,
  weather: { kind: 'sunny', text: '晴', orbitLabel: '晴', source: 'new-world', syncedAt: now },
  season: seasonAt(now),
})

function writeWorld(dir, state, now) {
  fs.mkdirSync(dir, { recursive: true })
  state.updatedAt = now
  const file = galaxyWorldFile(dir)
  const tmp = `${file}.tmp-${process.pid}-${now}`
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, file)
}

/** 接入那一刻就为新星系生成它自己的世界（已有就原样返回）；不建任何别的东西。 */
export function initializeGalaxyWorld(dir, galaxy, now = Date.now()) {
  const file = galaxyWorldFile(dir)
  if (fs.existsSync(file)) return readGalaxyWorld(dir, galaxy, now)
  const state = freshWorld(galaxy, now)
  writeWorld(dir, state, now)
  return state
}

export function readGalaxyWorld(dir, galaxy, now = Date.now()) {
  const file = galaxyWorldFile(dir)
  if (!fs.existsSync(file)) return initializeGalaxyWorld(dir, galaxy, now)
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (parsed && parsed.version === GALAXY_WORLD_VERSION && parsed.galaxyId === galaxy.id && parsed.weather && parsed.season) return parsed
  } catch { /* 损坏时下面重写这一本；不碰别的文件 */ }
  const state = freshWorld(galaxy, now)
  writeWorld(dir, state, now)
  return state
}

/** 情绪天气变化时，把本星系的天气与季节同步进自己的世界账；没变不重写。 */
export function syncGalaxyWorld(dir, galaxy, input = {}, now = Date.now()) {
  const state = readGalaxyWorld(dir, galaxy, now)
  const nextWeather = worldWeatherFromOrbit(input.orbitLabel ?? state.weather?.orbitLabel, input.kindHint)
  const nextSeason = seasonAt(now)
  const same = state.weather?.kind === nextWeather.kind
    && state.weather?.orbitLabel === nextWeather.orbitLabel
    && state.season?.key === nextSeason.key
    && state.season?.year === nextSeason.year
    && state.weather?.source === (input.source || state.weather?.source || 'mood-weather')
  if (same) return { changed: false, world: state }
  state.weather = { ...nextWeather, source: input.source || 'mood-weather', syncedAt: now }
  state.season = nextSeason
  writeWorld(dir, state, now)
  return { changed: true, world: state }
}

/** 名字对得上的星系才接进对应的 dsh-world 实例；其余星系仍先拥有自己的世界账，不冒充有控制台。 */
export function hostedWorldIdFor(galaxy) {
  const names = Array.isArray(galaxy?.stars) ? galaxy.stars.map((s) => s?.name) : []
  if (galaxy?.name === '白小米的家' && names.includes('白小米')) return 'default'
  if (galaxy?.name === '白小满的家' && names.includes('白小满')) return 'world'
  if (galaxy?.name === '白泽的家' && names.includes('白泽')) return 'baize'
  return null
}

export function galaxyWorldSnapshot(baseDir, access, now = Date.now()) {
  const galaxy = access?.galaxy
  if (!access?.accessible || !galaxy) return null
  const world = readGalaxyWorld(access.dir, galaxy, now)
  return {
    ok: true,
    world: { ...world, hostedWorldId: hostedWorldIdFor(galaxy) },
    generatedAt: now,
  }
}
