// 星间信使 · 公开 / 朋友圈 / 一对一。
// 独立的一本交往账：不读写任何星系的轨道、心境或天气账。
// 对外的话永远只是别的星系说的话，不会自动变成轨道或系统指令。
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { readRegistry, resolveSessionGalaxy } from './galaxy-registry.js';

export const TALK_DIRNAME = 'star-talk';
export const TALK_FILE = 'space.json';
export const WAKE_FILE = 'wake-state.json';
export const TALK_TEXT_MAX = 2000;
export const DIRECT_LIMIT = 6;
export const DIRECT_WINDOW_MS = 60 * 60 * 1000;
export const STAR_HEAT_MIN = 1;
export const STAR_HEAT_MAX = 5;
const MAX_LIST = 200;

export class StarTalkError extends Error {
  constructor(code, message, statusCode = 400) {
    super(message);
    this.name = 'StarTalkError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function talkFile(baseDir) {
  return path.join(baseDir, TALK_DIRNAME, TALK_FILE);
}

function freshSpace(now = Date.now()) {
  return { version: 1, seq: 0, updatedAt: now, circles: {}, posts: [], messages: [], starMarks: [] };
}

function readSpace(baseDir) {
  const file = talkFile(baseDir);
  if (!fs.existsSync(file)) return freshSpace();
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw new StarTalkError('talk-corrupt', '星间信使的账本读不出来（文件损坏）。没有改动它。', 500);
  }
  if (!raw || raw.version !== 1 || !Array.isArray(raw.posts) || !Array.isArray(raw.messages)
    || !raw.circles || typeof raw.circles !== 'object'
    || (raw.starMarks !== undefined && !Array.isArray(raw.starMarks))) {
    throw new StarTalkError('talk-corrupt', '星间信使的账本格式不认识。没有改动它。', 500);
  }
  if (!Array.isArray(raw.starMarks)) raw.starMarks = [];
  return raw;
}

function normalizeHeat(raw, fallback = null) {
  if ((raw === undefined || raw === null || raw === '') && fallback !== null) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < STAR_HEAT_MIN || n > STAR_HEAT_MAX) {
    throw new StarTalkError('heat-invalid', `星标热度要是 ${STAR_HEAT_MIN} 到 ${STAR_HEAT_MAX} 的整数。`);
  }
  return n;
}

function starStats(post, space, activeGalaxies, meId) {
  const initialHeat = normalizeHeat(post.initialHeat, 1);
  const ownerId = post.from?.galaxyId;
  const audience = post.kind === 'circle' && Array.isArray(space.circles?.[ownerId]) ? space.circles[ownerId] : [];
  const boosts = space.starMarks.filter((m) => m.postId === post.id && m.galaxyId !== post.from?.galaxyId && activeGalaxies.has(m.galaxyId) && (post.kind === 'public' || audience.includes(m.galaxyId)));
  const mine = boosts.find((m) => m.galaxyId === meId) || null;
  const added = boosts.reduce((sum, m) => sum + normalizeHeat(m.heat, 1), 0);
  return { initialHeat, heat: initialHeat + added, boosts: boosts.length, added, myHeat: mine ? normalizeHeat(mine.heat, 1) : 0 };
}

function writeSpace(baseDir, space) {
  const file = talkFile(baseDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, JSON.stringify(space, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

function activeRegistry(baseDir) {
  const registry = readRegistry(baseDir);
  if (!registry.exists) {
    throw new StarTalkError('universe-required', '星间信使住在星系宇宙里；现在还没有星系总表，先在轨道页接入一个对话。', 409);
  }
  return registry;
}

function speakerOf(baseDir, rawSessionId) {
  let access;
  try {
    access = resolveSessionGalaxy(baseDir, rawSessionId);
  } catch {
    throw new StarTalkError('orbit-unbound', '拿不到这个会话接入的星系；没有借别的星系的名义说话。', 409);
  }
  if (!access.registry) {
    throw new StarTalkError('universe-required', '星间信使住在星系宇宙里；先在轨道页接入一个对话。', 409);
  }
  if (!access.accessible || !access.galaxy) {
    throw new StarTalkError('orbit-unbound', '这个会话还没接入任何星系，先在轨道页点「＋ 会话接入」。', 409);
  }
  return access;
}

function refOf(galaxy) {
  return { galaxyId: galaxy.id, name: galaxy.name };
}

function cleanText(value) {
  const text = String(value ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) throw new StarTalkError('text-required', '想说点什么，再写正文。');
  if (Array.from(text).length > TALK_TEXT_MAX) {
    throw new StarTalkError('text-too-long', `一条最多 ${TALK_TEXT_MAX} 字，这条太长了。`);
  }
  return text;
}

function resolveTarget(registry, raw, selfId = '') {
  const wanted = String(raw ?? '').trim();
  if (!wanted) throw new StarTalkError('target-required', '要指明对哪个星系说。');
  const candidates = registry.galaxies.filter((g) => g.id !== selfId);
  const byId = candidates.find((g) => g.id === wanted);
  if (byId) return byId;
  const byName = candidates.filter((g) => g.name === wanted);
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) {
    throw new StarTalkError('target-ambiguous', `叫「${wanted}」的在册星系不止一个，请用星系编号。`);
  }
  throw new StarTalkError('target-not-found', `宇宙里现在没有在册且可对话的星系「${wanted}」。`, 404);
}

function newId(prefix, now) {
  return `${prefix}-${now.toString(36)}-${randomBytes(6).toString('hex')}`;
}

function commit(space, now) {
  space.seq = (Number(space.seq) || 0) + 1;
  space.updatedAt = now;
}

export function directQuota(space, galaxyId, now = Date.now()) {
  const cutoff = now - DIRECT_WINDOW_MS;
  const recent = space.messages
    .filter((m) => m.from?.galaxyId === galaxyId && !m.replyTo && m.at > cutoff)
    .sort((a, b) => a.at - b.at);
  return {
    limit: DIRECT_LIMIT,
    windowMs: DIRECT_WINDOW_MS,
    used: recent.length,
    remaining: Math.max(0, DIRECT_LIMIT - recent.length),
    resetsAt: recent.length ? recent[0].at + DIRECT_WINDOW_MS : null,
  };
}

function safeRef(galaxy) {
  return { galaxyId: galaxy.id, name: galaxy.name };
}

// 只返回这个星系有权看到的原话；别人的朋友圈名单和私信不会混进来。
export function starTalkView(baseDir, rawSessionId, now = Date.now()) {
  const registry = activeRegistry(baseDir);
  const access = speakerOf(baseDir, rawSessionId);
  const me = access.galaxy;
  const active = new Map(registry.galaxies.map((g) => [g.id, g]));
  const circles = readSpace(baseDir);
  const publicFeed = [];
  const circleFeed = [];
  for (const post of circles.posts) {
    if (!post || !post.from?.galaxyId) continue;
    const ownerId = post.from.galaxyId;
    const owner = active.get(ownerId);
    if (!owner) continue;
    const item = {
      id: post.id, kind: post.kind, from: safeRef(owner), text: post.text, at: post.at,
      ...starStats(post, circles, active, me.id),
    };
    if (post.kind === 'public') {
      publicFeed.push(item);
    } else if (post.kind === 'circle' && (ownerId === me.id || (circles.circles[ownerId] || []).includes(me.id))) {
      item.circleOwner = ownerId === me.id;
      circleFeed.push(item);
    }
  }
  publicFeed.sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
  circleFeed.sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));

  const allDirect = circles.messages.filter((m) => m && (m.from?.galaxyId === me.id || m.to?.galaxyId === me.id));
  const replyBy = new Map();
  for (const m of allDirect) if (m.replyTo && !replyBy.has(m.replyTo)) replyBy.set(m.replyTo, m.id);
  const threads = new Map();
  let pendingReplies = 0;
  for (const m of allDirect) {
    const incoming = m.to?.galaxyId === me.id;
    const otherId = incoming ? m.from.galaxyId : m.to.galaxyId;
    if (!otherId || otherId === me.id) continue;
    let thread = threads.get(otherId);
    if (!thread) {
      const other = active.get(otherId);
      thread = {
        id: otherId,
        galaxy: other ? safeRef(other) : { galaxyId: otherId, name: (incoming ? m.from.name : m.to.name) || otherId },
        active: Boolean(other),
        messages: [],
      };
      threads.set(otherId, thread);
    }
    const repliedBy = replyBy.get(m.id) || null;
    const canReply = Boolean(incoming && thread.active && !repliedBy);
    if (incoming && thread.active && !repliedBy) pendingReplies += 1;
    thread.messages.push({
      id: m.id, from: safeRef(active.get(m.from.galaxyId) || m.from),
      to: safeRef(active.get(m.to.galaxyId) || m.to),
      direction: incoming ? 'in' : 'out', text: m.text, at: m.at,
      replyTo: m.replyTo || null, repliedBy, canReply,
    });
  }
  const threadList = Array.from(threads.values()).map((thread) => {
    thread.messages.sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
    thread.lastAt = thread.messages.length ? thread.messages[thread.messages.length - 1].at : 0;
    return thread;
  }).sort((a, b) => b.lastAt - a.lastAt || a.id.localeCompare(b.id));

  const targets = registry.galaxies.filter((g) => g.id !== me.id).map((g) => ({
    id: g.id, name: g.name, mode: g.mode, modeLabel: g.modeLabel,
    stars: Array.isArray(g.stars) ? g.stars.map((s) => ({ id: s.id, name: s.name })) : [],
  }));
  const chosenIds = Array.isArray(circles.circles[me.id]) ? circles.circles[me.id] : [];
  const mine = chosenIds.filter((id) => active.has(id) && id !== me.id).map((id) => ({ id, name: active.get(id).name }));

  return {
    ok: true,
    galaxy: {
      id: me.id, name: me.name, mode: me.mode, modeLabel: me.modeLabel,
      stars: Array.isArray(me.stars) ? me.stars.map((s) => ({ id: s.id, name: s.name })) : [],
    },
    generatedAt: now,
    targets,
    publicFeed: publicFeed.slice(-MAX_LIST),
    circles: { mine, feed: circleFeed.slice(-MAX_LIST) },
    direct: { threads: threadList },
    quota: directQuota(circles, me.id, now),
    pendingReplies,
    counts: {
      public: publicFeed.length,
      circle: circleFeed.length,
      direct: allDirect.length,
      threads: threadList.length,
    },
  };
}

export function publishPublic(baseDir, rawSessionId, input = {}, now = Date.now()) {
  const registry = activeRegistry(baseDir);
  const access = speakerOf(baseDir, rawSessionId);
  const text = cleanText(input.text);
  const initialHeat = normalizeHeat(input.heat, 1);
  const space = readSpace(baseDir);
  const post = { id: newId('p', now), kind: 'public', from: refOf(access.galaxy), text, at: now, initialHeat };
  space.posts.push(post);
  commit(space, now);
  writeSpace(baseDir, space);
  return { changed: true, post, registry };
}

export function setCircle(baseDir, rawSessionId, input = {}, now = Date.now()) {
  const registry = activeRegistry(baseDir);
  const access = speakerOf(baseDir, rawSessionId);
  if (!Array.isArray(input.targets)) {
    throw new StarTalkError('targets-required', '朋友圈名单要写成一列星系（可以是空的，表示不公开给谁）。');
  }
  const next = [];
  for (const raw of input.targets) {
    const target = resolveTarget(registry, raw, access.galaxy.id);
    if (!next.includes(target.id)) next.push(target.id);
  }
  const space = readSpace(baseDir);
  const before = Array.isArray(space.circles[access.galaxy.id]) ? space.circles[access.galaxy.id] : [];
  const changed = before.length !== next.length || before.some((id, i) => id !== next[i]);
  if (changed) {
    space.circles[access.galaxy.id] = next;
    commit(space, now);
    writeSpace(baseDir, space);
  }
  return { changed, galaxyId: access.galaxy.id, circle: next, registry };
}

export function publishCircle(baseDir, rawSessionId, input = {}, now = Date.now()) {
  const registry = activeRegistry(baseDir);
  const access = speakerOf(baseDir, rawSessionId);
  const text = cleanText(input.text);
  const initialHeat = normalizeHeat(input.heat, 1);
  const space = readSpace(baseDir);
  const members = (Array.isArray(space.circles[access.galaxy.id]) ? space.circles[access.galaxy.id] : [])
    .filter((id) => id !== access.galaxy.id && registry.galaxies.some((g) => g.id === id));
  if (!members.length) {
    throw new StarTalkError('circle-empty', '朋友圈还没有选定在册的星系；先用 set_circle 选几个。');
  }
  const post = { id: newId('c', now), kind: 'circle', from: refOf(access.galaxy), audience: members.slice(), text, at: now, initialHeat };
  space.posts.push(post);
  commit(space, now);
  writeSpace(baseDir, space);
  return { changed: true, post, registry };
}

// 星标：公开/朋友圈里的每条话都可以带上热度。作者定初始热度；别的星系可以各自另加分。
export function starPost(baseDir, rawSessionId, input = {}, now = Date.now()) {
  const registry = activeRegistry(baseDir);
  const access = speakerOf(baseDir, rawSessionId);
  const postId = String(input.postId ?? '').trim();
  if (!postId) throw new StarTalkError('star-target-required', '要指明给哪一条公开信息或朋友圈加星标（postId）。');
  const heat = normalizeHeat(input.heat);
  const space = readSpace(baseDir);
  const active = new Map(registry.galaxies.map((g) => [g.id, g]));
  const post = space.posts.find((p) => p.id === postId);
  if (!post || !active.has(post.from?.galaxyId)) throw new StarTalkError('star-target-not-found', '找不到这条公开信息或朋友圈。', 404);
  const ownerId = post.from.galaxyId;
  if (post.kind === 'circle' && ownerId !== access.galaxy.id) {
    const audience = Array.isArray(space.circles[ownerId]) ? space.circles[ownerId] : [];
    if (!audience.includes(access.galaxy.id)) throw new StarTalkError('star-target-forbidden', '这条朋友圈不在你能看见的范围里，不能给它加星标。', 403);
  } else if (post.kind !== 'public' && post.kind !== 'circle') {
    throw new StarTalkError('star-target-kind', '星标只挂在公开信息和朋友圈上；一对一来信不加。');
  }
  let changed = false;
  if (ownerId === access.galaxy.id) {
    const previous = normalizeHeat(post.initialHeat, 1);
    if (previous !== heat) { post.initialHeat = heat; changed = true; }
  } else {
    let mark = space.starMarks.find((m) => m.postId === postId && m.galaxyId === access.galaxy.id);
    if (!mark) {
      mark = { postId, galaxyId: access.galaxy.id, heat, at: now };
      space.starMarks.push(mark); changed = true;
    } else if (mark.heat !== heat) { mark.heat = heat; mark.at = now; changed = true; }
  }
  if (changed) { commit(space, now); writeSpace(baseDir, space); }
  return { changed, post: { ...post, ...starStats(post, space, active, access.galaxy.id) }, registry };
}

export function sendDirect(baseDir, rawSessionId, input = {}, now = Date.now()) {
  const registry = activeRegistry(baseDir);
  const access = speakerOf(baseDir, rawSessionId);
  const target = resolveTarget(registry, input.to, access.galaxy.id);
  const text = cleanText(input.text);
  const space = readSpace(baseDir);
  const quota = directQuota(space, access.galaxy.id, now);
  if (quota.remaining <= 0) {
    const reset = quota.resetsAt ? new Date(quota.resetsAt).toISOString() : '';
    throw new StarTalkError('rate-limited', `这个星系滚动 1 小时的 ${DIRECT_LIMIT} 条一对一主动发信额度用完了${reset ? `，最早到 ${reset} 才空出下一条` : ''}。回信不占额度。`, 429);
  }
  const message = {
    id: newId('m', now), from: refOf(access.galaxy), to: refOf(target),
    text, at: now, replyTo: null,
  };
  space.messages.push(message);
  commit(space, now);
  writeSpace(baseDir, space);
  return { changed: true, message, registry, quota: directQuota(space, access.galaxy.id, now) };
}

export function replyDirect(baseDir, rawSessionId, input = {}, now = Date.now()) {
  const registry = activeRegistry(baseDir);
  const access = speakerOf(baseDir, rawSessionId);
  const replyTo = String(input.replyTo ?? '').trim();
  if (!replyTo) throw new StarTalkError('reply-required', '要指明在回哪一条一对一消息。');
  const text = cleanText(input.text);
  const space = readSpace(baseDir);
  const original = space.messages.find((m) => m.id === replyTo);
  if (!original) throw new StarTalkError('reply-not-found', '找不到要回的那条一对一消息。', 404);
  if (original.to?.galaxyId !== access.galaxy.id) {
    throw new StarTalkError('not-recipient', '只能回寄给这个星系的一对一消息；别人之间的信不归这里回。', 403);
  }
  const other = resolveTarget(registry, original.from?.galaxyId, access.galaxy.id);
  const already = space.messages.find((m) => m.replyTo === original.id);
  if (already) throw new StarTalkError('already-replied', '这条消息已经回过了；想再说一句，可以主动写一封新的。', 409);
  const message = {
    id: newId('m', now), from: refOf(access.galaxy), to: refOf(other),
    text, at: now, replyTo: original.id,
  };
  space.messages.push(message);
  commit(space, now);
  writeSpace(baseDir, space);
  return { changed: true, message, registry, quota: directQuota(space, access.galaxy.id, now) };
}

// 一对一唤醒：来信是否已叫醒收件方，单独记在一本操作账里，不改信的内容。
function wakeFile(baseDir) {
  return path.join(baseDir, TALK_DIRNAME, WAKE_FILE);
}

function readWakeState(baseDir) {
  const file = wakeFile(baseDir);
  if (!fs.existsSync(file)) return { version: 1, woken: {} };
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (raw && raw.version === 1 && raw.woken && typeof raw.woken === 'object' && !Array.isArray(raw.woken)) return raw;
  } catch { /* 下面当作损坏处理 */ }
  throw new StarTalkError('wake-state-corrupt', '一对一唤醒记录读不出来。没有改动它，也没有重复叫人。', 500);
}

/** 只列出“已投进信使账、但还没叫醒收件方”的一对一消息；不删信、不算已读回执。 */
export function pendingDirectWakes(baseDir) {
  const space = readSpace(baseDir);
  if (!space.messages.length) return [];
  const registry = activeRegistry(baseDir);
  const state = readWakeState(baseDir);
  const recipientSid = new Map();
  for (const [sid, gid] of Object.entries(registry.bindings || {})) {
    if (!recipientSid.has(gid)) recipientSid.set(gid, sid);
  }
  const active = new Set(registry.galaxies.map((g) => g.id));
  const out = [];
  for (const m of space.messages) {
    if (!m || !m.from || !m.to || !m.id || state.woken[m.id]) continue;
    const gid = m.to.galaxyId;
    const sid = recipientSid.get(gid);
    if (!sid || !active.has(gid)) continue;
    out.push({
      id: m.id, sessionId: sid, toGalaxyId: gid,
      from: { galaxyId: m.from.galaxyId, name: m.from.name || m.from.galaxyId },
      to: { galaxyId: gid, name: m.to.name || gid }, text: m.text, at: m.at, replyTo: m.replyTo || null,
    });
  }
  return out.sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
}

/** 投递成功后才落章；章按消息 id 记，重复轮询不会重复叫醒同一条。 */
export function markDirectWakes(baseDir, ids, now = Date.now()) {
  const list = Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && id) : [];
  if (!list.length) return { changed: false, marked: [] };
  const state = readWakeState(baseDir);
  const marked = [];
  for (const id of list) {
    if (state.woken[id]) continue;
    state.woken[id] = now;
    marked.push(id);
  }
  if (!marked.length) return { changed: false, marked: [] };
  const file = wakeFile(baseDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n');
  fs.renameSync(tmp, file);
  return { changed: true, marked };
}

// 一个入口给工具和 HTTP 用。所有动作都只动 star-talk/space.json。
export function runStarTalk(baseDir, rawSessionId, action, input = {}, now = Date.now()) {
  if (action === 'view') return { view: starTalkView(baseDir, rawSessionId, now) };
  if (action === 'post_public') return { ...publishPublic(baseDir, rawSessionId, input, now), view: starTalkView(baseDir, rawSessionId, now) };
  if (action === 'set_circle') return { ...setCircle(baseDir, rawSessionId, input, now), view: starTalkView(baseDir, rawSessionId, now) };
  if (action === 'post_circle') return { ...publishCircle(baseDir, rawSessionId, input, now), view: starTalkView(baseDir, rawSessionId, now) };
  if (action === 'star') return { ...starPost(baseDir, rawSessionId, input, now), view: starTalkView(baseDir, rawSessionId, now) };
  if (action === 'send' || action === 'send_direct') return { ...sendDirect(baseDir, rawSessionId, input, now), view: starTalkView(baseDir, rawSessionId, now) };
  if (action === 'reply') return { ...replyDirect(baseDir, rawSessionId, input, now), view: starTalkView(baseDir, rawSessionId, now) };
  throw new StarTalkError('unknown-action', 'action 只能是 view / post_public / set_circle / post_circle / send_direct / reply。');
}
