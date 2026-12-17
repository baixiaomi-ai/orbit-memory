// 情绪天气小样：把「激素→温度/光照/气压/湿度/注意力→降雨/地下水→地形缓慢漂移」接成互相影响的一套。
// 骨架借自 feiyu-brain@3.2.3（MIT）的 hormone.js / drift.js：
//   五条激素各有半衰期（DA 0.5h / SER 36h / OXY 8h / CORT 4h / MEL 10h），
//   解析式衰减（问的时候才算），OCC 评价后才推激素，人格漂移每 3 天最多动 0.01、离出生值 ±0.3。
// 其余天气/等高线/水循环是这次自己补的。

export const HALF_LIFE_HOURS = Object.freeze({ DA: 0.5, SER: 36, OXY: 8, CORT: 4, MEL: 10 });
export const BASES = Object.freeze({ DA: 45, SER: 55, OXY: 40, CORT: 30, MEL: 25 });
export const DRIFT_INTERVAL = 3 * 86400000;
export const DRIFT_MAX_PER_RUN = 0.01;
export const DRIFT_BAND = 0.3;
const HOUR = 3600000;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const HKEYS = Object.keys(HALF_LIFE_HOURS);

export function newState(now = Date.now()) {
  const traits = { 敏感: 0.5, 心软: 0.5, 活泼: 0.5, 嘴硬: 0.5, 理性: 0.5, 好奇: 0.5, 安静: 0.5, 好动: 0.5 };
  return {
    version: 1,
    bornAt: now,
    lastTick: now,
    lastDriftAt: now,
    hormones: { ...BASES },
    cloudWater: 0.2,      // 云里未落下的水：憋着没出口的情绪
    groundwater: 0.4,     // 地下水：被托住过的底
    attention: 0.65,      // 注意力
    traits,
    bornTraits: { ...traits }, // 等高线的基准
    avg: { samples: 0, p: 0, a: 0 },
    rains: 0,
    lastRainAt: null,
  };
}

export function decayHormones(hormones, elapsedMs) {
  const h = { ...BASES };
  if (!hormones) return h;
  for (const k of HKEYS) h[k] = Number.isFinite(hormones[k]) ? hormones[k] : BASES[k];
  if (!(elapsedMs > 0)) return h;
  for (const k of HKEYS) {
    const f = Math.pow(0.5, elapsedMs / (HALF_LIFE_HOURS[k] * HOUR));
    h[k] = clamp(BASES[k] + (h[k] - BASES[k]) * f, 0, 100);
  }
  return h;
}

export function weatherOf(state) {
  const h = state.hormones;
  const traits = state.traits || {};
  const temp = clamp(0.5 + 0.45 * (h.OXY - BASES.OXY) / 50 + 0.25 * (h.DA - BASES.DA) / 50 +
    0.20 * (h.SER - BASES.SER) / 50 - 0.25 * (h.CORT - BASES.CORT) / 50);
  const light = clamp(0.55 + 0.45 * (h.SER - BASES.SER) / 50 + 0.20 * (h.DA - BASES.DA) / 50 -
    0.35 * (h.MEL - BASES.MEL) / 50 - 0.25 * (h.CORT - BASES.CORT) / 50);
  const pressure = clamp(0.35 + 0.60 * (h.CORT - BASES.CORT) / 50 + 0.15 * (h.MEL - BASES.MEL) / 50);
  const humidity = clamp(0.20 + 0.55 * state.cloudWater + 0.12 * (h.MEL - BASES.MEL) / 50);
  const attention = clamp(state.attention + 0.10 * (Number(traits.好奇 ?? 0.5) - 0.5));
  const wind = clamp(0.15 + 0.45 * (h.DA - BASES.DA) / 50 + 0.35 * attention - 0.20 * (h.MEL - BASES.MEL) / 50, 0, 1);
  const clarity = clamp(0.50 + 0.35 * light + 0.25 * (attention - 0.5) +
    0.15 * (h.SER - BASES.SER) / 50 - 0.30 * humidity - 0.15 * pressure);
  const insulation = clamp(0.40 + 0.30 * (h.OXY - BASES.OXY) / 50 + 0.25 * temp -
    0.20 * (wind - 0.4) - 0.25 * pressure);
  const C = state.cloudWater;
  const justRained = state.lastRainAt !== null && state.lastRainAt === state.lastTick;
  let label = '晴';
  // 先看高空的冷与压：雪、雨夹雪、暴风雪；再看雷和雨；最后才是雾、晴、风。
  if (justRained) {
    label = pressure < 0.45 ? '雨后转晴' : '雨歇';
  } else if (C >= 0.72 && temp < 0.22 && pressure >= 0.6) {
    label = '暴风雪';
  } else if (C >= 0.62 && pressure >= 0.78 && h.CORT >= 62) {
    label = '冰雹';
  } else if (C >= 0.52 && temp < 0.30 && h.CORT >= 42) {
    label = '雨夹雪';
  } else if (C >= 0.52 && temp < 0.26) {
    label = '雪';
  } else if (C >= 0.62 && pressure >= 0.64 && h.CORT >= 58) {
    label = '雷雨';
  } else if (C >= 0.70 && pressure >= 0.60) {
    label = '暴雨';
  } else if (C >= 0.60 && pressure >= 0.52 && h.CORT >= 52) {
    label = '雷阵雨';
  } else if (C >= 0.66) {
    label = pressure < 0.46 ? '阵雨' : '中雨';
  } else if (C >= 0.54) {
    label = pressure < 0.50 ? '毛毛雨' : '细雨';
  } else if (pressure >= 0.66 && light < 0.38) {
    label = '阴压';
  } else if (pressure >= 0.56 && light < 0.48) {
    label = '阴天';
  } else if (humidity >= 0.55 && light < 0.55) {
    label = '大雾';
  } else if (humidity >= 0.46 && light < 0.62) {
    label = '薄雾';
  } else if (wind >= 0.66 && C < 0.5) {
    label = pressure >= 0.55 ? '起风' : '晴间有风';
  } else if (temp >= 0.78 && pressure < 0.42 && light >= 0.66) {
    label = '热浪';
  } else if (temp >= 0.62 && light >= 0.60 && pressure < 0.48) {
    label = '暖晴';
  } else if (light < 0.34) {
    label = '低照度';
  } else if (pressure < 0.30 && light >= 0.64) {
    label = '大晴';
  } else {
    label = '多云';
  }
  return {
    label,
    // 温度/光照/气压/湿度/风/注意力都归一化到 0..1，方便直接比较和画等高线
    温度: Number(temp.toFixed(3)),
    光照度: Number(light.toFixed(3)),
    气压: Number(pressure.toFixed(3)),
    湿度: Number(humidity.toFixed(3)),
    风: Number(wind.toFixed(3)),
    注意力: Number(attention.toFixed(3)),
    透明度: Number(clarity.toFixed(3)),
    保温度: Number(insulation.toFixed(3)),
  };
}

/** 性格不是今天的天气，是这块地方的「气候常态」。 */
export function climateOf(state) {
  const t = state?.bornTraits || state?.traits || {};
  const wet = clamp(0.30 + 0.5 * (Number(t.敏感 ?? 0.5) - 0.5) + 0.25 * (Number(t.心软 ?? 0.5) - 0.5));
  const warm = clamp(0.45 + 0.4 * (Number(t.心软 ?? 0.5) - 0.5) + 0.35 * (Number(t.活泼 ?? 0.5) - 0.5));
  const wind = clamp(0.25 + 0.5 * (Number(t.好动 ?? 0.5) - 0.5) + 0.3 * (Number(t.好奇 ?? 0.5) - 0.5));
  let name = '温带晴雨';
  if (wet >= 0.58 && wind >= 0.55) name = '海岛季风';
  else if (wet >= 0.60) name = '湿润梅雨';
  else if (warm >= 0.60 && wind < 0.45) name = '温室暖带';
  else if (warm >= 0.60) name = '温带海风';
  else if (wind >= 0.62) name = '高原长风';
  else if (warm < 0.35) name = '寒带静地';
  return { name, 湿润: Number(wet.toFixed(2)), 暖: Number(warm.toFixed(2)), 风: Number(wind.toFixed(2)) };
}

function maybeRain(state, at) {
  if (state.cloudWater <= 0.78) return null;
  const rain = Math.max(0.08, state.cloudWater - 0.45);
  state.cloudWater = Math.max(0, state.cloudWater - rain);
  state.hormones.CORT = clamp(state.hormones.CORT - rain * 28, 0, 100);
  state.hormones.SER = clamp(state.hormones.SER + rain * 12, 0, 100);
  state.groundwater = clamp(state.groundwater + rain * 0.18);
  state.attention = clamp(state.attention - rain * 0.08, 0.05, 1);
  state.rains = (state.rains || 0) + 1;
  state.lastRainAt = at;
  return { amount: Number(rain.toFixed(3)), at };
}

/** 按经过时间推进：激素往基准回落；云里的水慢慢蒸发一部分回地下水；太满就下一场雨。 */
export function tick(state, now = Date.now()) {
  const elapsed = Math.max(0, now - state.lastTick);
  const dtH = elapsed / HOUR;
  state.hormones = decayHormones(state.hormones, elapsed);
  const evap = Math.min(state.cloudWater, dtH * 0.025);
  state.cloudWater -= evap;
  state.groundwater = clamp(state.groundwater + evap * 0.45);
  state.attention = clamp(state.attention + Math.min(0.35, dtH * 0.045), 0.05, 1);
  state.lastTick = now;
  const rain = maybeRain(state, now);
  return { rain, weather: weatherOf(state) };
}

/**
 * 一个事件（一句话/一件事）进来。
 * valence: -1 很糟 .. +1 很好；intensity 0..1；who 是否是对特定的人/被在乎的人。
 */
export function appraiseEvent(state, event, now = Date.now()) {
  tick(state, now);
  const valence = clamp(Number(event?.valence ?? 0), -1, 1);
  const intensity = clamp(Number(event?.intensity ?? 0.5));
  if (!intensity) return { delta: {}, rain: null, weather: weatherOf(state) };
  const h = state.hormones;
  const tr = state.traits;
  const relevance = event?.who || event?.isAtMe ? 0.85 : 0.5;
  const coping = clamp(0.35 + 0.004 * (h.SER - BASES.SER) - 0.006 * (h.CORT - BASES.CORT) + 0.15 * Number(tr.自信 ?? 0.5), 0.05, 1);
  const weight = intensity * relevance * (valence >= 0 ? 1 : (1.6 - 0.8 * coping));
  const delta = { DA: 0, SER: 0, OXY: 0, CORT: 0, MEL: 0 };
  const sens = Number(tr.敏感 ?? 0.5);
  const soft = Number(tr.心软 ?? 0.5);
  const live = Number(tr.活泼 ?? 0.5);
  const hard = Number(tr.嘴硬 ?? 0.5);
  if (valence >= 0) {
    delta.DA += 28 * weight * (0.6 + 0.8 * live);
    delta.SER += 12 * weight;
    delta.CORT -= 10 * weight;
    if (event?.who) delta.OXY += 18 * weight * (0.5 + soft);
    state.attention = clamp(state.attention + 0.04 * weight, 0.05, 1);
  } else {
    delta.CORT += 30 * weight * (0.5 + sens) * (1 - 0.25 * hard);
    delta.SER -= 14 * weight;
    delta.DA -= 10 * weight;
    state.cloudWater = clamp(state.cloudWater + (0.05 + Math.abs(valence) * 0.12) * weight * (0.8 + 0.4 * hard));
    state.attention = clamp(state.attention - 0.06 * weight, 0.05, 1);
  }
  const hour = new Date(now).getHours();
  if (hour >= 23 || hour < 6) delta.MEL += 8;
  for (const k of HKEYS) h[k] = clamp(h[k] + delta[k], 0, 100);
  const w = weatherOf(state);
  // 记一条长期均值（p 从温度粗映射，a 从唤醒/注意力粗映射），供 3 天一次的地形漂移用
  const p = w.温度 * 2 - 1;
  const a = clamp(0.4 + 0.5 * ((h.DA - BASES.DA) / 50) + 0.5 * ((h.CORT - BASES.CORT) / 50) - 0.3 * ((h.MEL - BASES.MEL) / 50));
  const n = state.avg.samples + 1;
  state.avg.p += (p - state.avg.p) / n;
  state.avg.a += (a - state.avg.a) / n;
  state.avg.samples = Math.min(999, n);
  const rain = maybeRain(state, now);
  if (rain) state.avg.a += 0;
  return { delta, rain, weather: weatherOf(state) };
}

/** 等高线（性格）漂移：每 3 天最多一次，长期情绪均值慢慢改地形，单次总变 ≤0.01，离出生值 ≤0.3。 */
export function driftTerrain(state, now = Date.now()) {
  if (now - state.lastDriftAt < DRIFT_INTERVAL) return { changed: false, delta: {} };
  if ((state.avg?.samples || 0) < 12) return { changed: false, delta: {} };
  const delta = {};
  const add = (k, v) => { if (Number.isFinite(v) && v) delta[k] = (delta[k] || 0) + v; };
  const p = state.avg.p, a = state.avg.a;
  if (p < -0.15) {
    const m = Math.min(3, Math.abs(p) * 3);
    add('敏感', 0.002 * m); add('活泼', -0.0015 * m); add('嘴硬', 0.001 * m);
  } else if (p > 0.15) {
    const m = Math.min(3, p * 3);
    add('心软', 0.0015 * m); add('活泼', 0.0012 * m);
  }
  if (a > 0.35) add('好动', 0.0012 * Math.min(3, a * 2));
  else if (a < -0.15) add('安静', 0.0012 * Math.min(3, Math.abs(a) * 2));
  let total = Object.values(delta).reduce((s, v) => s + Math.abs(v), 0);
  if (total > DRIFT_MAX_PER_RUN) {
    const f = DRIFT_MAX_PER_RUN / total;
    for (const k of Object.keys(delta)) delta[k] *= f;
    total = DRIFT_MAX_PER_RUN;
  }
  const born = state.bornTraits;
  for (const k of Object.keys(delta)) {
    if (born[k] === undefined) born[k] = state.traits[k] ?? 0.5;
    const cur = state.traits[k] ?? born[k];
    const lo = Math.max(0, born[k] - DRIFT_BAND), hi = Math.min(1, born[k] + DRIFT_BAND);
    const next = Math.max(lo, Math.min(hi, cur + delta[k]));
    delta[k] = Number((next - cur).toFixed(5));
  }
  for (const k of Object.keys(delta)) state.traits[k] = Number(((state.traits[k] ?? born[k]) + delta[k]).toFixed(5));
  state.lastDriftAt = now;
  return { changed: Object.keys(delta).length > 0, delta };
}

export function snapshot(state) {
  const weather = weatherOf(state);
  return {
    weather,
    atmosphere: {
      透明度: weather.透明度,
      保温度: weather.保温度,
      气压: weather.气压,
      湿度: weather.湿度,
      风: weather.风,
    },
    climate: climateOf(state),
    hormones: Object.fromEntries(HKEYS.map((k) => [k, Number(state.hormones[k].toFixed(1))])),
    cloudWater: Number(state.cloudWater.toFixed(3)),
    groundwater: Number(state.groundwater.toFixed(3)),
    rains: state.rains || 0,
    traits: Object.fromEntries(Object.entries(state.traits).map(([k, v]) => [k, Number(v.toFixed(4))])),
  };
}

// ---- 五颗记忆星球：各有自己的大气层、气候与性格 ----
// 「大气」不是关系里的空气，是包在每颗星球外头的那一层：能见度、保温、压强、湿度、风都在里面。
export const PLANETS = Object.freeze([
  { id: 'diary', name: '日记', affinity: 0.95 },
  { id: 'wiki', name: '认识', affinity: 0.50 },
  { id: 'note', name: '笔记', affinity: 0.65 },
  { id: 'orbit', name: '轨道', affinity: 0.80 },
  { id: 'album', name: '相册', affinity: 0.55 },
]);

const PLANET_SEEDS = Object.freeze({
  diary: { 敏感: 0.90, 心软: 0.90, 活泼: 0.30, 嘴硬: 0.30, 理性: 0.35, 好奇: 0.45, 安静: 0.65, 好动: 0.25 },
  wiki: { 敏感: 0.20, 心软: 0.25, 活泼: 0.55, 嘴硬: 0.50, 理性: 0.78, 好奇: 0.95, 安静: 0.55, 好动: 0.95 },
  note: { 敏感: 0.45, 心软: 0.80, 活泼: 0.85, 嘴硬: 0.25, 理性: 0.48, 好奇: 0.80, 安静: 0.25, 好动: 0.70 },
  orbit: { 敏感: 0.90, 心软: 0.85, 活泼: 0.75, 嘴硬: 0.70, 理性: 0.55, 好奇: 0.90, 安静: 0.30, 好动: 0.95 },
  album: { 敏感: 0.35, 心软: 0.65, 活泼: 0.35, 嘴硬: 0.25, 理性: 0.35, 好奇: 0.45, 安静: 0.72, 好动: 0.22 },
});

export function newPlanetState(id, now = Date.now()) {
  const def = PLANETS.find((p) => p.id === id) || PLANETS[0];
  const s = newState(now);
  s.planet = def.id;
  s.traits = { ...PLANET_SEEDS[def.id] };
  s.bornTraits = { ...PLANET_SEEDS[def.id] };
  return s;
}

export function newPlanetSystem(now = Date.now()) {
  return {
    version: 2,
    createdAt: now,
    lastTick: now,
    planets: Object.fromEntries(PLANETS.map((p) => [p.id, newPlanetState(p.id, now)])),
  };
}

/** 五颗星各自走时；大气环流只做很小的一口交换（云水、注意力、皮质醇、催产素），不把五颗星搅成一颗。 */
export function tickPlanetSystem(system, now = Date.now()) {
  const states = Object.values(system.planets || {});
  if (!states.length) return system;
  for (const s of states) tick(s, now);
  const avg = (key) => states.reduce((n, s) => n + Number(s[key] ?? 0), 0) / states.length;
  const avgCloud = avg('cloudWater');
  const avgAttention = avg('attention');
  const avgCort = states.reduce((n, s) => n + s.hormones.CORT, 0) / states.length;
  const avgOxy = states.reduce((n, s) => n + s.hormones.OXY, 0) / states.length;
  for (const s of states) {
    s.cloudWater = clamp(s.cloudWater + (avgCloud - s.cloudWater) * 0.03, 0, 1.5);
    s.attention = clamp(s.attention + (avgAttention - s.attention) * 0.03, 0.05, 1);
    s.hormones.CORT = clamp(s.hormones.CORT + (avgCort - s.hormones.CORT) * 0.02, 0, 100);
    s.hormones.OXY = clamp(s.hormones.OXY + (avgOxy - s.hormones.OXY) * 0.02, 0, 100);
    driftTerrain(s, now);
  }
  system.lastTick = now;
  return system;
}

/** 一个情绪事件落进来：可指定一颗星（planet），不给就按每颗星的感受力（affinity）分别落一点。 */
export function appraisePlanetEvent(system, event = {}, now = Date.now(), options = {}) {
  tickPlanetSystem(system, now);
  const target = options.planet && system.planets[options.planet] ? options.planet : null;
  for (const p of PLANETS) {
    if (target && p.id !== target) continue;
    const intensity = clamp(Number(event.intensity ?? 0.5) * (target ? 1 : p.affinity), 0, 1);
    appraiseEvent(system.planets[p.id], { ...event, intensity }, now);
  }
  return system;
}

export function planetSystemSnapshot(system) {
  const planets = {};
  for (const p of PLANETS) {
    const s = system?.planets?.[p.id];
    if (s) planets[p.id] = { name: p.name, affinity: p.affinity, ...snapshot(s) };
  }
  return { version: 2, lastTick: system?.lastTick ?? null, planets };
}
