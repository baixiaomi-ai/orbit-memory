// 轨道记忆 1.1 的宇宙总表。
//
// 一个宇宙里，每个接入的对话各带一个星系；星系是一本独立的轨道账，可以有
// 单颗、两颗或多颗星（只记伙伴起的名字，不假装它们已经会自己对话）。
// 接入一个对话，宇宙多一个星系；撤出一个，少一个。撤出只是把星系从总表
// 收进 parked，账本一条不删，同一个对话再接回来还是它原来那一本。
// 没有总表时仍沿用 0.24/0.25 的旧办法（每个会话一本账），升级不会让旧测试突然失效。
import fs from 'node:fs';
import path from 'node:path';
import { normalizeSessionKey, sessionDataDir } from './store.js';
import { initializeGalaxyWorld } from './galaxy-world.js';

export const REGISTRY_FILE = 'galaxies.json';
export const GALAXIES_DIRNAME = 'galaxies';
export const MAX_GALAXY_COUNT = 64;
export const MAX_STARS_PER_GALAXY = 24;
export const MAX_GALAXY_NAME_LENGTH = 60;
export const MAX_STAR_NAME_LENGTH = 40;

const GALAXY_ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
const CONTROL_RE = /[\u0000-\u001f\u007f]/;

export class GalaxyRegistryError extends Error {
  constructor(code, message, statusCode = 400) {
    super(message);
    this.name = 'GalaxyRegistryError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

function cleanName(raw, label, maxLength) {
  const value = String(raw ?? '').trim();
  if (!value) throw new GalaxyRegistryError('name-required', `${label}不能是空的`);
  if (value.length > maxLength) {
    throw new GalaxyRegistryError('name-too-long', `${label}最多 ${maxLength} 个字`);
  }
  if (CONTROL_RE.test(value)) {
    throw new GalaxyRegistryError('invalid-name', `${label}里不能带换行或控制字符`);
  }
  return value;
}

export function normalizeGalaxyName(raw) {
  return cleanName(raw, '星系名', MAX_GALAXY_NAME_LENGTH);
}

export function normalizeStarName(raw) {
  return cleanName(raw, '星名', MAX_STAR_NAME_LENGTH);
}

export function normalizeGalaxyId(raw) {
  const id = String(raw ?? '').trim();
  if (!GALAXY_ID_RE.test(id)) {
    throw new GalaxyRegistryError('invalid-galaxy', '星系编号不对；它应该是总表里现有的 g-001 这样的编号');
  }
  return id;
}

export function registryFile(baseDir) {
  return path.join(baseDir, REGISTRY_FILE);
}

export function galaxyDataDir(baseDir, galaxyId) {
  const id = normalizeGalaxyId(galaxyId);
  return path.join(baseDir, GALAXIES_DIRNAME, id);
}

export function galaxyMode(galaxy) {
  const count = Array.isArray(galaxy?.stars) ? galaxy.stars.length : Number(galaxy?.starCount) || 0;
  if (count <= 1) return 'single';
  if (count === 2) return 'binary';
  return 'multi';
}

export function galaxyModeLabel(mode) {
  return mode === 'binary' ? '双星' : mode === 'multi' ? '多星' : '单星';
}

function publicStar(star) {
  return {
    id: String(star.id),
    name: String(star.name),
    ...(typeof star.addedAt === 'number' && Number.isFinite(star.addedAt) ? { addedAt: Math.round(star.addedAt) } : {}),
  };
}

export function publicGalaxy(galaxy) {
  const mode = galaxyMode(galaxy);
  return {
    id: galaxy.id,
    name: galaxy.name,
    mode,
    modeLabel: galaxyModeLabel(mode),
    stars: galaxy.stars.map(publicStar),
    ...(galaxy.home === true ? { home: true } : {}),
    ...(typeof galaxy.createdAt === 'number' && Number.isFinite(galaxy.createdAt) ? { createdAt: Math.round(galaxy.createdAt) } : {}),
    ...(typeof galaxy.updatedAt === 'number' && Number.isFinite(galaxy.updatedAt) ? { updatedAt: Math.round(galaxy.updatedAt) } : {}),
  };
}

function freshRegistry() {
  return { exists: false, version: 1, seq: 0, galaxies: [], bindings: {}, parked: {} };
}

/**
 * 每次从磁盘读最新总表；后端工具和只读视图是两个进程，不能吃旧缓存。
 * 总表缺失是合法的旧模式；总表存在但读坏了则明确报错，不悄悄拿空表覆盖。
 */
export function readRegistry(baseDir) {
  const file = registryFile(baseDir);
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') return freshRegistry();
    throw new GalaxyRegistryError('registry-read-failed', `星系总表读不出来：${String(error?.message ?? error).slice(0, 160)}`, 500);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new GalaxyRegistryError('registry-invalid', '星系总表不是有效的 JSON；没有改它，请先从备份恢复', 500);
  }
  const bad = (why) => {
    throw new GalaxyRegistryError('registry-invalid', `星系总表格式不对（${why}）；没有改它，请先从备份恢复`, 500);
  };
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) bad('不是对象');
  if (parsed.version !== 1) bad('版本不是 1');
  if (!Number.isInteger(parsed.seq) || parsed.seq < 0) bad('seq 不对');
  if (!Array.isArray(parsed.galaxies)) bad('galaxies 不是数组');
  if (parsed.galaxies.length > MAX_GALAXY_COUNT) bad('星系超过总表容量');
  if (!parsed.bindings || typeof parsed.bindings !== 'object' || Array.isArray(parsed.bindings)) bad('bindings 不是对象');

  const galaxies = [];
  const ids = new Set();
  for (const g of parsed.galaxies) {
    if (!g || typeof g !== 'object' || Array.isArray(g)) bad('星系不是对象');
    const id = String(g.id ?? '');
    if (!GALAXY_ID_RE.test(id) || ids.has(id)) bad(`星系编号重复或无效：${id}`);
    ids.add(id);
    const name = typeof g.name === 'string' ? g.name.trim() : '';
    if (!name || name.length > MAX_GALAXY_NAME_LENGTH || CONTROL_RE.test(name)) bad(`星系 ${id} 的名字无效`);
    if (!Array.isArray(g.stars) || g.stars.length < 1 || g.stars.length > MAX_STARS_PER_GALAXY) bad(`星系 ${id} 的星数不对`);
    const starIds = new Set();
    const stars = [];
    for (const s of g.stars) {
      if (!s || typeof s !== 'object' || Array.isArray(s)) bad(`星系 ${id} 的星不是对象`);
      const sid = String(s.id ?? '');
      const sname = typeof s.name === 'string' ? s.name.trim() : '';
      if (!sid || starIds.has(sid)) bad(`星系 ${id} 的星编号重复或为空`);
      if (!sname || sname.length > MAX_STAR_NAME_LENGTH || CONTROL_RE.test(sname)) bad(`星系 ${id} 的星名无效`);
      starIds.add(sid);
      stars.push(publicStar(s));
    }
    galaxies.push({
      id,
      name,
      stars,
      ...(g.home === true ? { home: true } : {}),
      ...(typeof g.createdAt === 'number' && Number.isFinite(g.createdAt) ? { createdAt: g.createdAt } : {}),
      ...(typeof g.updatedAt === 'number' && Number.isFinite(g.updatedAt) ? { updatedAt: g.updatedAt } : {}),
    });
  }

  const bindings = {};
  const holders = new Set();
  for (const [rawSid, rawGid] of Object.entries(parsed.bindings)) {
    const sid = normalizeSessionKey(rawSid);
    if (!sid) bad('有一条会话 id 无效');
    const gid = String(rawGid ?? '');
    if (!ids.has(gid)) bad(`会话接到了不存在的星系 ${gid}`);
    if (holders.has(gid)) bad(`星系 ${gid} 同时接了两个会话`);
    holders.add(gid);
    bindings[sid] = gid;
  }
  const parked = {};
  const parkedGalaxies = new Set();
  if (parsed.parked !== undefined) {
    if (!parsed.parked || typeof parsed.parked !== 'object' || Array.isArray(parsed.parked)) bad('parked 不是对象');
    for (const [rawSid, rawGid] of Object.entries(parsed.parked)) {
      const sid = normalizeSessionKey(rawSid);
      if (!sid) bad('parked 里有一条会话 id 无效');
      const gid = String(rawGid ?? '');
      if (!ids.has(gid)) bad(`停靠记录指向不存在的星系 ${gid}`);
      if (bindings[sid]) bad(`会话 ${sid} 同时处于接入和停靠状态`);
      if (holders.has(gid)) bad(`星系 ${gid} 同时处于接入和停靠状态`);
      if (parkedGalaxies.has(gid)) bad(`星系 ${gid} 同时停靠在两个会话下`);
      parkedGalaxies.add(gid);
      parked[sid] = gid;
    }
  }
  const activeGalaxies = new Set(holders);
  for (const g of galaxies) {
    if (!activeGalaxies.has(g.id) && !parkedGalaxies.has(g.id)) bad(`星系 ${g.id} 既没接入也没停靠`);
  }
  // 1.3.0 的总表还没有 home 字段：最早从主屋长出来的第一个星系认领它。
  // 读时补齐、下次写表自然落盘；不新增、不删除、不改绑任何星系。
  if (galaxies.length > 0 && !galaxies.some((g) => g.home === true)) galaxies[0].home = true;
  return { exists: true, version: 1, seq: parsed.seq, galaxies, bindings, parked };
}

function writeRegistry(baseDir, registry) {
  fs.mkdirSync(baseDir, { recursive: true });
  const file = registryFile(baseDir);
  const tmp = `${file}.tmp-${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const payload = {
    version: 1,
    seq: registry.seq,
    galaxies: registry.galaxies,
    bindings: registry.bindings,
    parked: registry.parked || {},
  };
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

function normalizeStars(rawStars, fallback, now) {
  let values;
  if (Array.isArray(rawStars)) values = rawStars;
  else if (typeof rawStars === 'string') values = rawStars.split(/[，,、;；\n]+/u);
  else values = [];
  const names = [];
  for (const raw of values) {
    if (typeof raw !== 'string' && typeof raw !== 'number') {
      if (raw && typeof raw === 'object' && typeof raw.name === 'string') {
        const name = normalizeStarName(raw.name);
        if (!names.includes(name)) names.push(name);
      }
      continue;
    }
    const text = String(raw).trim();
    if (!text) continue;
    const name = normalizeStarName(text);
    if (!names.includes(name)) names.push(name);
  }
  if (!names.length) names.push(normalizeStarName(fallback));
  if (names.length > MAX_STARS_PER_GALAXY) {
    throw new GalaxyRegistryError('too-many-stars', `一个星系最多挂 ${MAX_STARS_PER_GALAXY} 颗星`);
  }
  return names.map((name, index) => ({ id: `s-${index + 1}`, name, addedAt: now }));
}

function snapshotOf(registry) {
  const activeIds = new Set(Object.values(registry.bindings));
  const active = registry.galaxies.filter((galaxy) => activeIds.has(galaxy.id));
  const count = Object.keys(registry.bindings).length;
  return {
    enabled: registry.exists,
    universe: { conversations: count, galaxies: active.length },
    galaxies: active.map(publicGalaxy),
    bindings: { ...registry.bindings },
  };
}

/** 只读的星系总览：给页面、orbit_status 和 orbit_galaxy(list) 用。 */
export function galaxyAccessSnapshot(baseDir) {
  return snapshotOf(readRegistry(baseDir));
}

/**
 * 按总编号找当前接入宇宙的一个星系，只读。撤出（parked）的星系不算在宇宙里，
 * 即使它的目录还在，也不能从页面按编号翻出来。
 */
export function resolveUniverseGalaxy(baseDir, rawGalaxyId) {
  const registry = readRegistry(baseDir);
  if (!registry.exists) throw new GalaxyRegistryError('no-registry', '还没有宇宙总表', 409);
  const galaxyId = normalizeGalaxyId(rawGalaxyId);
  const entry = Object.entries(registry.bindings).find(([, boundId]) => boundId === galaxyId);
  const galaxy = registry.galaxies.find((g) => g.id === galaxyId);
  if (!entry || !galaxy) {
    throw new GalaxyRegistryError('galaxy-not-found', `宇宙里现在没有接入中的星系 ${galaxyId}`, 404);
  }
  return {
    galaxy: publicGalaxy(galaxy),
    galaxyId,
    sessionId: entry[0],
    // 视图按目标星系（不是请求方）决定是否保留主屋记忆库；显式打开
    // 白小米的家时也必须带上这个标记，和默认读自己的分支一致。
    home: galaxy.home === true,
    dir: galaxyDataDir(baseDir, galaxyId),
  };
}

/**
 * 会话 → 账本目录。显式星系模式里没接入就没有账本，不拿旧 sessions/ 账顶替。
 */
export function resolveSessionGalaxy(baseDir, rawSessionId) {
  const sessionId = normalizeSessionKey(rawSessionId);
  if (!sessionId) throw new GalaxyRegistryError('invalid-session', '会话 id 无效，没动轨道记忆');
  const registry = readRegistry(baseDir);
  if (!registry.exists) {
    return {
      registry: false,
      accessible: true,
      legacy: true,
      bound: false,
      mode: 'legacy',
      sessionId,
      galaxyId: null,
      galaxy: null,
      storageKey: `legacy:${sessionId}`,
      dir: sessionDataDir(baseDir, sessionId),
    };
  }
  const galaxyId = registry.bindings[sessionId] || null;
  if (!galaxyId) {
    return {
      registry: true,
      accessible: false,
      legacy: false,
      bound: false,
      mode: 'unbound',
      sessionId,
      galaxyId: null,
      galaxy: null,
      storageKey: null,
      dir: null,
    };
  }
  const galaxy = registry.galaxies.find((g) => g.id === galaxyId) || null;
  if (!galaxy) {
    throw new GalaxyRegistryError('registry-invalid', '会话接到的星系不在总表里；没有动轨道记忆', 500);
  }
  return {
    registry: true,
    accessible: true,
    legacy: false,
    bound: true,
    mode: galaxyMode(galaxy),
    sessionId,
    galaxyId,
    galaxy: publicGalaxy(galaxy),
    storageKey: `galaxy:${galaxyId}`,
    dir: galaxyDataDir(baseDir, galaxyId),
  };
}

/**
 * 把一个对话接入宇宙。第一次接入会为它新建一个星系（名字、星数由 input 定）；
 * 曾经撤出又接回来的，恢复它自己的旧星系和账本，不会多出一颗重复的。
 */
export function attachSession(baseDir, rawSessionId, input = {}, now = Date.now()) {
  const sessionId = normalizeSessionKey(rawSessionId);
  if (!sessionId) throw new GalaxyRegistryError('invalid-session', '要接入的会话 id 无效，没动宇宙');
  const registry = readRegistry(baseDir);
  const existing = registry.bindings[sessionId];
  if (existing) {
    const galaxy = registry.galaxies.find((g) => g.id === existing);
    if (!galaxy) throw new GalaxyRegistryError('registry-invalid', '这个对话接到的星系不在总表里', 500);
    return {
      changed: false, restored: false, galaxy: publicGalaxy(galaxy), sessionId,
      access: snapshotOf(registry),
    };
  }
  const parkedId = registry.parked[sessionId];
  if (parkedId) {
    const galaxy = registry.galaxies.find((g) => g.id === parkedId);
    if (!galaxy) throw new GalaxyRegistryError('registry-invalid', '要接回的旧星系不在总表里', 500);
    delete registry.parked[sessionId];
    registry.bindings[sessionId] = parkedId;
    galaxy.updatedAt = now;
    registry.exists = true;
    initializeGalaxyWorld(galaxyDataDir(baseDir, galaxy.id), galaxy, now);
    writeRegistry(baseDir, registry);
    return {
      changed: true, restored: true, galaxy: publicGalaxy(galaxy), sessionId,
      access: snapshotOf(registry),
    };
  }
  if (registry.galaxies.length >= MAX_GALAXY_COUNT) {
    throw new GalaxyRegistryError('too-many-galaxies', `轨道记忆最多挂 ${MAX_GALAXY_COUNT} 个星系`);
  }
  const name = normalizeGalaxyName(input.name);
  const stars = normalizeStars(input.stars, name, now);
  let seq = registry.seq;
  let id;
  do {
    seq += 1;
    id = `g-${String(seq).padStart(3, '0')}`;
  } while (registry.galaxies.some((g) => g.id === id));
  // 总表里的第一个星系是从主屋长出来的那一个：它用自己的轨道账，也认领
  // world 根目录里白小米自己的日记、认识、笔记和相册。后来的星系不借主屋的库。
  const galaxy = { id, name, stars, ...(registry.galaxies.length === 0 ? { home: true } : {}), createdAt: now, updatedAt: now };
  registry.seq = seq;
  registry.galaxies.push(galaxy);
  registry.bindings[sessionId] = id;
  registry.exists = true;
  // 每接入一个新星系，就替它生成一个只属于自己的世界账。
  initializeGalaxyWorld(galaxyDataDir(baseDir, id), galaxy, now);
  writeRegistry(baseDir, registry);
  return {
    changed: true, restored: false, galaxy: publicGalaxy(galaxy), sessionId,
    access: snapshotOf(registry),
  };
}

/** 把一个对话连同它的星系从宇宙里收起；账本不删，留在 parked 等它回来。 */
export function detachSession(baseDir, rawSessionId, now = Date.now()) {
  const registry = readRegistry(baseDir);
  if (!registry.exists) throw new GalaxyRegistryError('no-registry', '还没有宇宙总表', 409);
  const sessionId = normalizeSessionKey(rawSessionId);
  if (!sessionId) throw new GalaxyRegistryError('invalid-session', '要撤出的会话 id 无效');
  const existing = registry.bindings[sessionId];
  if (!existing) {
    return { changed: false, sessionId, access: snapshotOf(registry) };
  }
  delete registry.bindings[sessionId];
  registry.parked[sessionId] = existing;
  const galaxy = registry.galaxies.find((g) => g.id === existing);
  if (galaxy) galaxy.updatedAt = now;
  writeRegistry(baseDir, registry);
  return { changed: true, sessionId, galaxyId: existing, access: snapshotOf(registry) };
}

export function addStar(baseDir, rawGalaxyId, rawName, now = Date.now()) {
  const registry = readRegistry(baseDir);
  if (!registry.exists) throw new GalaxyRegistryError('no-registry', '还没有星系总表', 409);
  const galaxyId = normalizeGalaxyId(rawGalaxyId);
  const galaxy = registry.galaxies.find((g) => g.id === galaxyId);
  if (!galaxy) throw new GalaxyRegistryError('galaxy-not-found', `找不到星系 ${galaxyId}`, 404);
  const name = normalizeStarName(rawName);
  if (galaxy.stars.some((s) => s.name === name)) {
    throw new GalaxyRegistryError('star-exists', `「${galaxy.name}」里已经有一颗叫「${name}」的星了`);
  }
  if (galaxy.stars.length >= MAX_STARS_PER_GALAXY) {
    throw new GalaxyRegistryError('too-many-stars', `一个星系最多挂 ${MAX_STARS_PER_GALAXY} 颗星`);
  }
  const nextId = 's-' + (galaxy.stars.reduce((max, s) => {
    const n = Number(String(s.id).match(/\d+$/)?.[0] || 0);
    return Math.max(max, n);
  }, 0) + 1);
  galaxy.stars.push({ id: nextId, name, addedAt: now });
  galaxy.updatedAt = now;
  writeRegistry(baseDir, registry);
  return { galaxy: publicGalaxy(galaxy), access: snapshotOf(registry) };
}

/**
 * 从星系名册里撤掉一颗星，只认它在名册里的名字或编号。
 * 星系至少留一颗星；撤星不碰轨道账本，也不动这个星系和对话的接入关系。
 */
export function removeStar(baseDir, rawGalaxyId, rawStar, now = Date.now()) {
  const registry = readRegistry(baseDir);
  if (!registry.exists) throw new GalaxyRegistryError('no-registry', '还没有星系总表', 409);
  const galaxyId = normalizeGalaxyId(rawGalaxyId);
  const galaxy = registry.galaxies.find((g) => g.id === galaxyId);
  if (!galaxy) throw new GalaxyRegistryError('galaxy-not-found', `找不到星系 ${galaxyId}`, 404);
  const wanted = String(rawStar ?? '').trim();
  if (!wanted) throw new GalaxyRegistryError('star-required', '要撤掉哪颗星？给我它在名册里的名字或编号');
  if (CONTROL_RE.test(wanted)) throw new GalaxyRegistryError('invalid-star', '星名或编号里不能带换行或控制字符');
  const index = galaxy.stars.findIndex((s) => s.name === wanted || s.id === wanted);
  if (index < 0) throw new GalaxyRegistryError('star-not-found', `「${galaxy.name}」里没有叫「${wanted}」的星`, 404);
  if (galaxy.stars.length <= 1) {
    throw new GalaxyRegistryError('last-star', '星系里至少留一颗星；想收起整个星系，请用「撤出」，账本会留着');
  }
  const [removed] = galaxy.stars.splice(index, 1);
  galaxy.updatedAt = now;
  writeRegistry(baseDir, registry);
  return { galaxy: publicGalaxy(galaxy), removed: publicStar(removed), access: snapshotOf(registry) };
}

/** 给 orbit_status 用的一行话；读总表失败也不该拖垮整个状态。 */
export function accessSummary(baseDir, rawSessionId) {
  try {
    const access = resolveSessionGalaxy(baseDir, rawSessionId);
    if (!access.registry) return '旧模式：还没有宇宙总表，按会话直接分账';
    if (!access.accessible) return '当前对话还没接入这个宇宙；接入后它会带进一个自己的星系';
    const g = access.galaxy;
    const snapshot = galaxyAccessSnapshot(baseDir);
    return `${g.id}「${g.name}」${g.modeLabel}（${g.stars.map((s) => s.name).join('、')}）↔ 当前对话；宇宙共 ${snapshot.universe.conversations} 个对话 / ${snapshot.universe.galaxies} 个星系`;
  } catch (error) {
    return '星系总表读不出来：' + String(error?.message ?? error).slice(0, 120);
  }
}
