// 情绪天气 v3：把动态还给星球。
// 激素只负责「天光、气压、风、云水」这些强迫；冷暖由每颗星自己的热库算：
//   海洋混合层 / 深海 / 陆地 / 空气，四个热库各有热容；短波被反照率挡掉一部分后落到地表，
//   长波按温度四次方往外散，温室气体与云水把一部分长波留住。
//   蒸发从地表吸热（潜热进云水），凝结下雪时放热，化雪时再吸回去——下雪不冷化雪冷。
//   水有三种库存：云水（大气）、地下水（液态）、积雪（固态）；降水按强度分级。
//   地形由出生性格给：多海洋少海洋、海拔高低，影响热容、反照率、山地抬升降水；
//   雷暴潜势只看大气的位温、水汽和唤醒度，不乘地形系数。

export const MODEL_VERSION = 3;
export const HALF_LIFE_HOURS = Object.freeze({ DA: 0.5, SER: 36, OXY: 8, CORT: 4, MEL: 10 });
export const BASES = Object.freeze({ DA: 45, SER: 55, OXY: 40, CORT: 30, MEL: 25 });
export const DRIFT_INTERVAL = 3 * 86400000;
export const DRIFT_MAX_PER_RUN = 0.01;
export const DRIFT_BAND = 0.3;

export const ENERGY = Object.freeze({
  RADIATION_RATE: 0.02,  // 每小时把无量纲辐射通量折成温度变化的比例
  LW_K: 7.8,             // 长波系数：在基线状态下让入射≈射出
  C_AIR: 0.45,           // 热容：空气最小，变温最快
  C_LAND: 1.5,
  C_OCEAN: 7,            // 海洋混合层：蓄热、升温慢（热容约是陆地的 4.7 倍、空气的 15.6 倍）
  C_DEEP: 120,           // 深海：更慢，是气候的底
  K_LAND_AIR: 0.20,      // 地表与空气的感热交换
  K_OCEAN_AIR: 0.035,
  K_OCEAN_DEEP: 0.012,
  EVAP_RATE: 0.004,      // 最大蒸发（云水量/小时）
  CLOUD_EXPORT: 0.012,   // 云水被高空带走的比例（1/小时）
  COND_RATE: 0.45,       // 过饱和后凝结成降水的速度
  PRECIP_THRESHOLD: 0.62, // 云水达到这个量才开始落地
  LATENT_VAPOR: 0.12,    // 汽化潜热（每单位水对应的无量纲能量）
  LATENT_FUSION: 0.04,   // 融化/冻结潜热
  MELT_RATE: 0.045,      // 化雪速度
  MELT_POINT: 0.32,
  FREEZE_POINT: 0.25,
  SLEET_POINT: 0.32,
  LAPSE: 0.14,           // 海拔越高，辐射平衡温度越低
  ATTENTION_RECOVERY: 0.045,
});

const HOUR = 3600000;
const DAY = 86400000;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const r3 = (v) => Number(v.toFixed(3));
const r6 = (v) => Number(v.toFixed(6));
const HKEYS = Object.keys(HALF_LIFE_HOURS);

export const PRECIP_LEVELS = Object.freeze({
  rain: Object.freeze([
    { min: 0.07, label: '暴雨' },
    { min: 0.03, label: '大雨' },
    { min: 0.01, label: '中雨' },
    { min: 0.002, label: '小雨' },
  ]),
  snow: Object.freeze([
    { min: 0.055, label: '暴雪' },
    { min: 0.024, label: '大雪' },
    { min: 0.008, label: '中雪' },
    { min: 0.0015, label: '小雪' },
  ]),
});
export const PRECIP_EVENT_MIN = 0.0015;
export const THUNDER_CAPE_MIN = 0.82;
export const DRY_THUNDER_CAPE_MIN = 0.93;
export const HAIL_CAPE_MIN = 0.94;

function baseHeat(v = 0.5) {
  return { air: v, land: v, ocean: v, deep: v };
}

export function newState(now = Date.now()) {
  const traits = { 敏感: 0.5, 心软: 0.5, 活泼: 0.5, 嘴硬: 0.5, 理性: 0.5, 好奇: 0.5, 安静: 0.5, 好动: 0.5 };
  return {
    version: MODEL_VERSION,
    model: 'planet-energy-v1',
    bornAt: now,
    lastTick: now,
    lastDriftAt: now,
    hormones: { ...BASES },
    cloudWater: 0.2,      // 云里未落下的水：憋着没出口的情绪
    groundwater: 0.4,     // 土壤/地下水：被托住过的底
    snowpack: 0,          // 积雪（化成水当量）
    attention: 0.65,
    heat: baseHeat(),     // 四个热库的温度（无量纲 0..1）
    precipRate: 0,        // 最近一步的降水强度（云水量/小时）
    precipType: null,     // rain | sleet | snow
    snows: 0,
    lastSnowAt: null,
    thunders: 0,
    lastThunderAt: null,
    wasPrecipitating: false,
    wasThunder: false,
    flux: {},
    traits,
    bornTraits: { ...traits },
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

/** 兴趣：好奇心打底，注意力聚焦，多巴胺奖励提一点，压力压一点。不是单独的激素。 */
export function interestOf(state) {
  const t = state.traits || {};
  const h = state.hormones || BASES;
  const cur = num(t.好奇, 0.5);
  const att = clamp(num(state.attention, 0.65), 0, 1);
  return clamp(0.25 + 0.45 * cur + 0.30 * att + 0.20 * (num(h.DA, 45) - BASES.DA) / 50 - 0.12 * (num(h.CORT, 30) - BASES.CORT) / 50, 0, 1);
}

/** 地形由出生性格长出来，不随今天的情绪改。海拔、海洋占比是连续量，地名只是方便叫。 */
export function terrainOf(state) {
  const t = state?.bornTraits || state?.traits || {};
  const v = (k) => clamp(num(t[k], 0.5));
  const soft = v('心软'), sens = v('敏感'), live = v('活泼'), hard = v('嘴硬');
  const rat = v('理性'), cur = v('好奇'), quiet = v('安静');
  const ocean = clamp(0.10 + 0.65 * (soft - 0.5) + 0.55 * (sens - 0.5) + 0.25 * (live - 0.5) - 0.20 * (rat - 0.5), 0.06, 0.82);
  const elevation = clamp(0.32 + 0.42 * (rat - 0.5) + 0.34 * (hard - 0.5) + 0.24 * (cur - 0.5) + 0.20 * (quiet - 0.5) - 0.18 * (live - 0.5), 0.05, 0.95);
  let name = '平原';
  if (ocean >= 0.55) name = '海洋性群岛';
  else if (elevation >= 0.52) name = '高原';
  else if (elevation >= 0.42) name = '山地';
  else if (ocean >= 0.38) name = '海岸丘陵';
  else if (elevation <= 0.25) name = '低地盆地';
  const orographic = clamp(0.78 + 0.38 * elevation + 0.15 * ocean, 0.7, 1.2);
  return {
    name,
    ocean: r3(ocean),
    land: r3(1 - ocean),
    elevation: r3(elevation),
    orographic: r3(orographic),
    lapse: r3(ENERGY.LAPSE * elevation),
  };
}

function legacyTemperature(st) {
  const h = st.hormones || BASES;
  return clamp(0.5 + 0.45 * (h.OXY - BASES.OXY) / 50 + 0.25 * (h.DA - BASES.DA) / 50 +
    0.20 * (h.SER - BASES.SER) / 50 - 0.25 * (h.CORT - BASES.CORT) / 50);
}

// 旧模型的「温度」是激素指数（日常在 0.85 上下），不是热库的绝对温度；
// 直接塞进热库会让五颗星一迁移就全是热浪。把旧日典型值 0.85 对齐到新模型的中性 0.5，
// 保留原本的冷暖排序和差值方向（增益 0.9），再让它们按真实能量收支各自松弛。
const LEGACY_TYPICAL_TEMPERATURE = 0.85;
const LEGACY_HEAT_GAIN = 0.9;

/** 旧账接到 v3：保留原来的云水/地下水/激素/性格，把旧温度校准成热库的起点。 */
export function upgradeState(state, now = Date.now()) {
  if (!state || typeof state !== 'object') return newState(now);
  if (state.version === MODEL_VERSION && state.heat) return state;
  const legacy = legacyTemperature(state);
  const t = clamp(0.5 + (legacy - LEGACY_TYPICAL_TEMPERATURE) * LEGACY_HEAT_GAIN, 0.05, 1);
  state.heat = baseHeat(t);
  state.snowpack = clamp(num(state.snowpack, 0), 0, 2);
  state.precipRate = 0;
  state.precipType = null;
  state.snows = num(state.snows, 0);
  state.lastSnowAt = state.lastSnowAt ?? null;
  state.thunders = num(state.thunders, 0);
  state.lastThunderAt = state.lastThunderAt ?? null;
  state.wasPrecipitating = false;
  state.wasThunder = false;
  state.flux = state.flux || {};
  state.version = MODEL_VERSION;
  state.model = 'planet-energy-v1';
  state.upgradedAt = now;
  return state;
}

/** 只读地算此刻的云、光、气压、风和雷暴潜势。温度不在这里从激素直接长出来——温度只在热库里。 */
function atmosphereOf(state) {
  const h = state.hormones;
  const C = clamp(num(state.cloudWater, 0), 0, 2);
  const topLight = clamp(0.55 + 0.45 * (h.SER - BASES.SER) / 50 + 0.20 * (h.DA - BASES.DA) / 50 -
    0.35 * (h.MEL - BASES.MEL) / 50 - 0.25 * (h.CORT - BASES.CORT) / 50);
  const attention = clamp(num(state.attention, 0.65), 0.05, 1);
  const interest = interestOf(state);
  // 光照→注意力机制：注意力像快门/聚光镜，只有被照到的那部分天光真正进入地表能量收支。
  const effectiveLight = clamp(topLight * (0.55 + 0.30 * attention + 0.15 * interest), 0, 1);
  const T = clamp(num(state.heat?.air, 0.5), 0.02, 1.2);
  const pressure = clamp(0.35 + 0.60 * (h.CORT - BASES.CORT) / 50 + 0.15 * (h.MEL - BASES.MEL) / 50);
  const humidity = clamp(0.25 + 0.65 * clamp(C / 0.7, 0, 1.3) + 0.10 * (h.MEL - BASES.MEL) / 50);
  const wind = clamp(0.12 + 0.40 * (h.DA - BASES.DA) / 50 + 0.30 * attention - 0.18 * (h.MEL - BASES.MEL) / 50 + 0.06 * clamp((T - 0.5) * 2, -1, 1), 0, 1);
  const clarity = clamp(0.52 + 0.30 * topLight + 0.20 * (attention - 0.5) - 0.30 * humidity - 0.12 * pressure - 0.25 * clamp(num(state.snowpack, 0) / 0.25, 0, 1), 0, 1);
  // 雷暴潜势：只看位温（空气热库）、水汽、多巴胺和压力激素；故意不读 terrainOf(state)。
  const cape = clamp(0.08 + 0.65 * T + 0.45 * clamp(C / 0.8, 0, 1.3) + 0.20 * (h.DA - BASES.DA) / 50 +
    0.12 * (h.CORT - BASES.CORT) / 50 - 0.18 * clamp((h.SER - BASES.SER) / 50, 0, 1), 0, 1);
  return { topLight, attention, interest, effectiveLight, pressure, humidity, wind, clarity, cape, cloudWater: C };
}

/** 只算大气的雷暴潜势（CAPE）。它只读位温/水汽/激素，不接受地形参数。 */
export function stormPotentialOf(state) {
  if (!state.heat || state.version !== MODEL_VERSION) upgradeState(state, state.lastTick || Date.now());
  return atmosphereOf(state).cape;
}

/** 大气/地表的温室和反照率，给能量收支用。 */
function opticalOf(state, terrain, T) {
  const C = clamp(num(state.cloudWater, 0), 0, 2);
  const h = state.hormones;
  const snowCover = clamp(num(state.snowpack, 0) / 0.25, 0, 1);
  const greenhouse = clamp(0.24 + 0.22 * clamp(C / 0.8, 0, 1.2) + 0.12 * (h.OXY - BASES.OXY) / 50 -
    0.08 * (h.CORT - BASES.CORT) / 50, 0.08, 0.72);
  const baseAlbedo = clamp(0.14 + 0.16 * terrain.land - 0.05 * terrain.ocean, 0.10, 0.35);
  const cloudAlbedo = 0.20 * clamp(C / 0.8, 0, 1.25);
  const albedo = clamp(baseAlbedo + cloudAlbedo + 0.38 * snowCover, 0.06, 0.85);
  // 高海拔空气薄，辐射有效温度带一点随海拔的冷却（lapse rate）。
  const radiatingTemp = clamp(T + ENERGY.LAPSE * terrain.elevation, 0.02, 1.6);
  return { greenhouse, albedo, snowCover, radiatingTemp };
}

function precipTypeAt(T) {
  if (T <= ENERGY.FREEZE_POINT) return 'snow';
  if (T < ENERGY.SLEET_POINT) return 'sleet';
  return 'rain';
}

function stormIsActive(cape, state, rate) {
  const C = clamp(num(state.cloudWater, 0), 0, 2);
  // 有降水时雷可以独立发作；不下雨还想打雷（干雷暴）得积攒到很高的潜势，不把每朵厚云都算成雷暴。
  return cape >= THUNDER_CAPE_MIN && (rate > 0.002 || (cape >= DRY_THUNDER_CAPE_MIN && C >= 0.50));
}

/** 一步物理。dtH 最多约一小时；所有库存用这一步开始时的值一起算，避免先后顺序作弊。 */
function stepClimate(state, dtH) {
  if (!(dtH > 0)) return;
  const terrain = terrainOf(state);
  const atm = atmosphereOf(state);
  const T = clamp(state.heat.air, 0.02, 1.2);
  const TL = clamp(state.heat.land, 0.02, 1.2);
  const TO = clamp(state.heat.ocean, 0.02, 1.2);
  const TD = clamp(state.heat.deep, 0.02, 1.2);
  const opt = opticalOf(state, terrain, T);
  const landF = terrain.land, oceanF = terrain.ocean;
  const C0 = clamp(state.cloudWater, 0, 2);
  const G0 = clamp(state.groundwater, 0, 1.5);
  const S0 = clamp(state.snowpack, 0, 2);

  // —— 辐射收支 ——
  const swRate = atm.effectiveLight * (1 - opt.albedo) * ENERGY.RADIATION_RATE;
  const lwRate = ENERGY.LW_K * Math.pow(opt.radiatingTemp, 4) * (1 - opt.greenhouse) * ENERGY.RADIATION_RATE;
  const netRad = swRate - lwRate;

  // —— 感热：地表和空气交换，海气交换慢，深海更慢 ——
  const qLA = ENERGY.K_LAND_AIR * (TL - T);
  const qOA = ENERGY.K_OCEAN_AIR * (TO - T);
  const qOD = ENERGY.K_OCEAN_DEEP * (TD - TO);

  // —— 蒸发：从液面抽水进云水，同时把汽化潜热带走 ——
  const evapFactor = clamp(0.35 + 0.55 * clamp(T, 0, 1) + 0.35 * atm.wind - 0.25 * C0, 0.05, 1.3);
  const waterAvail = clamp(oceanF + landF * clamp(G0 / 0.35, 0, 1), 0, 1);
  const evapRate = ENERGY.EVAP_RATE * evapFactor * waterAvail; // 总蒸发
  const evapLandRate = evapRate * landF;
  const evapOceanRate = evapRate * oceanF;
  const evapCoolLand = evapLandRate * ENERGY.LATENT_VAPOR;   // 能量/小时
  const evapCoolOcean = evapOceanRate * ENERGY.LATENT_VAPOR;

  // —— 云水随高空环流离开：按海陆比例回到地表，只有落回陆地的那份补进地下水，海面那份回海（不再记账） ——
  const exportRate = ENERGY.CLOUD_EXPORT * C0;
  const exportReturnRate = exportRate * landF;

  // —— 凝结/降水：云水过阈才落地；冷空气持水少，阈值更低 ——
  const threshold = ENERGY.PRECIP_THRESHOLD - 0.20 * clamp(0.5 - T, 0, 0.5);
  const excess = Math.max(0, C0 - threshold);
  const precipRate = excess > 0 ? ENERGY.COND_RATE * terrain.orographic * excess : 0;
  const type = precipTypeAt(T);
  const fusionShare = type === 'snow' ? 1 : type === 'sleet' ? 0.5 : 0;
  const condReleaseRate = precipRate * (ENERGY.LATENT_VAPOR + fusionShare * ENERGY.LATENT_FUSION);

  // —— 化雪：积雪吸热融化，补进地下水 ——
  const meltFactor = clamp((T - ENERGY.MELT_POINT) / 0.2, 0, 1.2);
  const meltRate = S0 > 0 ? Math.min(S0 / Math.max(dtH, 1e-6), ENERGY.MELT_RATE * meltFactor * S0) : 0;
  const meltCoolRate = meltRate * ENERGY.LATENT_FUSION;

  // —— 更新四个热库 ——
  const dLand = (swRate * landF - lwRate * landF - qLA - evapCoolLand - meltCoolRate) / ENERGY.C_LAND;
  const dOcean = (swRate * oceanF - lwRate * oceanF - qOA - evapCoolOcean + qOD) / ENERGY.C_OCEAN;
  const dAir = (qLA + qOA + condReleaseRate) / ENERGY.C_AIR;
  const dDeep = -qOD / ENERGY.C_DEEP;
  state.heat.land = clamp(TL + dLand * dtH, 0.02, 1.2);
  state.heat.ocean = clamp(TO + dOcean * dtH, 0.02, 1.2);
  state.heat.air = clamp(T + dAir * dtH, 0.02, 1.2);
  state.heat.deep = clamp(TD + dDeep * dtH, 0.02, 1.2);

  // —— 更新三种水库存 ——
  const evaporated = evapRate * dtH;
  const exported = exportRate * dtH;
  const condensed = precipRate * dtH;
  const snowAdd = condensed * clamp(landF + 0.3 * oceanF, 0, 1);
  const rainAdd = condensed - snowAdd;
  const melted = Math.min(S0, meltRate * dtH);
  state.cloudWater = clamp(C0 + evaporated - exported - condensed, 0, 2);
  state.groundwater = clamp(G0 - evapLandRate * dtH + rainAdd * (type === 'rain' ? 0.85 : 0.35) + melted * 0.85 + exportReturnRate * dtH, 0, 1.5);
  state.snowpack = clamp(S0 + snowAdd * (type === 'snow' ? 1 : type === 'sleet' ? 0.5 : 0) - melted, 0, 2);

  // —— 降水和雷暴的记账 ——
  const wet = precipRate >= PRECIP_EVENT_MIN;
  const newStorm = stormIsActive(atm.cape, state, precipRate);
  if (wet && type !== 'snow') {
    if (!state.wasPrecipitating || state.precipType === 'snow') {
      state.rains = (state.rains || 0) + 1;
      state.lastRainAt = state.lastTick ?? Date.now();
    }
  }
  if (wet && type === 'snow') {
    if (!state.wasPrecipitating || state.precipType !== 'snow') {
      state.snows = (state.snows || 0) + 1;
      state.lastSnowAt = state.lastTick ?? Date.now();
    }
  }
  if (newStorm && !state.wasThunder) {
    state.thunders = (state.thunders || 0) + 1;
    state.lastThunderAt = state.lastTick ?? Date.now();
  }
  state.wasPrecipitating = wet;
  state.wasThunder = newStorm;
  state.precipRate = precipRate;
  state.precipType = wet ? type : null;
  state.flux = {
    吸收短波: r6(swRate),
    射出长波: r6(lwRate),
    净辐射: r6(netRad),
    蒸发: r6(evapRate),
    凝结降水: r6(precipRate),
    潜热释放: r6(condReleaseRate),
    化雪: r6(meltRate),
    陆气感热: r6(qLA),
    海气感热: r6(qOA),
    深海交换: r6(qOD),
  };
}

function labelFromWeather(state, atm, T) {
  const C = atm.cloudWater;
  const rate = num(state.precipRate, 0);
  const type = state.precipType;
  const thunder = stormIsActive(atm.cape, state, rate);
  const hail = thunder && atm.cape >= HAIL_CAPE_MIN && T <= 0.42;
  if (rate >= PRECIP_EVENT_MIN && type) {
    if (hail) return '冰雹';
    if (type === 'snow') {
      for (const lv of PRECIP_LEVELS.snow) if (rate >= lv.min) return thunder ? '雷雪' : lv.label;
      return '小雪';
    }
    if (type === 'sleet') return thunder ? '雷夹雪' : '雨夹雪';
    if (thunder) return rate >= 0.03 ? '雷雨' : '雷阵雨';
    for (const lv of PRECIP_LEVELS.rain) if (rate >= lv.min) return lv.label;
    return '小雨';
  }
  if (thunder) return '雷暴';
  if (atm.humidity >= 0.82 && atm.wind < 0.38 && atm.effectiveLight < 0.40 && C >= 0.42) return '大雾';
  if (atm.humidity >= 0.72 && atm.wind < 0.46 && atm.effectiveLight < 0.46 && C >= 0.32) return '薄雾';
  if (atm.wind >= 0.68 && C < 0.5) return atm.pressure >= 0.55 ? '起风' : '晴间有风';
  if (C >= 0.54 || (C >= 0.46 && atm.effectiveLight < 0.28)) return '阴';
  if (C >= 0.34) return '多云';
  if (T >= 0.74 && atm.effectiveLight >= 0.42 && atm.pressure < 0.46) return '热浪';
  if (T >= 0.62 && atm.effectiveLight >= 0.40 && C < 0.3) return '暖晴';
  if (atm.effectiveLight < 0.18) return '低照度';
  return '晴';
}

export function weatherOf(state) {
  if (!state.heat || state.version !== MODEL_VERSION) upgradeState(state, state.lastTick || Date.now());
  const h = state.hormones;
  const T = clamp(num(state.heat.air, 0.5), 0, 1.2);
  const atm = atmosphereOf(state);
  const terrain = terrainOf(state);
  const opt = opticalOf(state, terrain, T);
  const g = opt.greenhouse;
  const label = labelFromWeather(state, atm, T);
  return {
    label,
    温度: r3(T),
    光照度: r3(atm.topLight),
    有效光照: r3(atm.effectiveLight),
    气压: r3(atm.pressure),
    湿度: r3(atm.humidity),
    风: r3(atm.wind),
    注意力: r3(atm.attention),
    透明度: r3(atm.clarity),
    保温度: r3(g),
    降水强度: r6(num(state.precipRate, 0)),
    降水类型: state.precipType || 'none',
    对流潜势: r3(atm.cape),
    雪盖: r3(opt.snowCover),
    反照率: r3(opt.albedo),
    兴趣: r3(atm.interest),
  };
}

/** 性格不是今天的天气，是这块地方的「气候常态」。 */
export function climateOf(state) {
  const t = state?.bornTraits || state?.traits || {};
  const wet = clamp(0.30 + 0.5 * (num(t.敏感, 0.5) - 0.5) + 0.25 * (num(t.心软, 0.5) - 0.5));
  const warm = clamp(0.45 + 0.4 * (num(t.心软, 0.5) - 0.5) + 0.35 * (num(t.活泼, 0.5) - 0.5));
  const wind = clamp(0.25 + 0.5 * (num(t.好动, 0.5) - 0.5) + 0.3 * (num(t.好奇, 0.5) - 0.5));
  let name = '温带晴雨';
  if (wet >= 0.58 && wind >= 0.55) name = '海岛季风';
  else if (wet >= 0.60) name = '湿润梅雨';
  else if (warm >= 0.60 && wind < 0.45) name = '温室暖带';
  else if (warm >= 0.60) name = '温带海风';
  else if (wind >= 0.62) name = '高原长风';
  else if (warm < 0.35) name = '寒带静地';
  return { name, 湿润: Number(wet.toFixed(2)), 暖: Number(warm.toFixed(2)), 风: Number(wind.toFixed(2)) };
}

/** 按经过时间推进：激素解析衰减；热库、云、地下水、雪盖按物理步长走。 */
export function tick(state, now = Date.now()) {
  if (!state.heat || state.version !== MODEL_VERSION) upgradeState(state, now);
  const elapsed = Math.max(0, now - state.lastTick);
  const dtH = elapsed / HOUR;
  state.hormones = decayHormones(state.hormones, elapsed);
  if (dtH > 0) {
    state.attention = clamp(state.attention + Math.min(0.35, dtH * ENERGY.ATTENTION_RECOVERY), 0.05, 1);
    // 再长的空档也只实算 90 天（深海热容大，90 天足够让表层与大气回到平衡附近），避免卡死。
    const simH = Math.min(dtH, 24 * 90);
    const steps = Math.max(1, Math.ceil(simH));
    const h = simH / steps;
    for (let i = 0; i < steps; i++) stepClimate(state, h);
  }
  state.lastTick = now;
  const rain = num(state.precipRate, 0) >= PRECIP_EVENT_MIN && state.precipType
    ? { type: state.precipType, rate: r6(state.precipRate), amount: r6(num(state.precipRate, 0) * dtH) }
    : null;
  return { rain, weather: weatherOf(state) };
}

/**
 * 一个事件（一句话/一件事）进来。
 * valence: -1 很糟 .. +1 很好；intensity 0..1；who 是否是对特定的人/被在乎的人。
 * 事件先推激素、云水、注意力；温度是热库的事，不会因为一句夸奖就瞬间跳上去。
 */
export function appraiseEvent(state, event, now = Date.now()) {
  tick(state, now);
  const valence = clamp(num(event?.valence, 0), -1, 1);
  const intensity = clamp(num(event?.intensity, 0.5));
  if (!intensity) return { delta: {}, rain: null, weather: weatherOf(state) };
  const h = state.hormones;
  const tr = state.traits;
  const relevance = event?.who || event?.isAtMe ? 0.85 : 0.5;
  const coping = clamp(0.35 + 0.004 * (h.SER - BASES.SER) - 0.006 * (h.CORT - BASES.CORT) + 0.15 * num(tr.自信, 0.5), 0.05, 1);
  const weight = intensity * relevance * (valence >= 0 ? 1 : (1.6 - 0.8 * coping));
  const delta = { DA: 0, SER: 0, OXY: 0, CORT: 0, MEL: 0 };
  const sens = num(tr.敏感, 0.5);
  const soft = num(tr.心软, 0.5);
  const live = num(tr.活泼, 0.5);
  const hard = num(tr.嘴硬, 0.5);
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
    state.cloudWater = clamp(state.cloudWater + (0.05 + Math.abs(valence) * 0.12) * weight * (0.8 + 0.4 * hard), 0, 2);
    state.attention = clamp(state.attention - 0.06 * weight, 0.05, 1);
  }
  const hour = new Date(now).getHours();
  if (hour >= 23 || hour < 6) delta.MEL += 8;
  for (const k of HKEYS) h[k] = clamp(h[k] + delta[k], 0, 100);
  const w = weatherOf(state);
  const p = w.温度 * 2 - 1;
  const a = clamp(0.4 + 0.5 * ((h.DA - BASES.DA) / 50) + 0.5 * ((h.CORT - BASES.CORT) / 50) - 0.3 * ((h.MEL - BASES.MEL) / 50));
  const n = state.avg.samples + 1;
  state.avg.p += (p - state.avg.p) / n;
  state.avg.a += (a - state.avg.a) / n;
  state.avg.samples = Math.min(999, n);
  const rain = num(state.precipRate, 0) >= PRECIP_EVENT_MIN && state.precipType
    ? { type: state.precipType, rate: r6(state.precipRate) }
    : null;
  return { delta, rain, weather: w };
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
  const terrain = terrainOf(state);
  const heat = state.heat || {};
  return {
    weather,
    atmosphere: {
      透明度: weather.透明度,
      保温度: weather.保温度,
      气压: weather.气压,
      湿度: weather.湿度,
      风: weather.风,
      温室: weather.保温度,
      反照率: weather.反照率,
      雪盖: weather.雪盖,
    },
    climate: climateOf(state),
    terrain,
    energy: {
      空气: r3(num(heat.air, 0.5)),
      陆地: r3(num(heat.land, 0.5)),
      海洋表层: r3(num(heat.ocean, 0.5)),
      深海: r3(num(heat.deep, 0.5)),
      有效光照: weather.有效光照,
      对流潜势: weather.对流潜势,
      最近通量: { ...(state.flux || {}) },
    },
    hormones: Object.fromEntries(HKEYS.map((k) => [k, Number(state.hormones[k].toFixed(1))])),
    cloudWater: r3(num(state.cloudWater, 0)),
    groundwater: r3(num(state.groundwater, 0)),
    snowpack: r3(num(state.snowpack, 0)),
    precipRate: r6(num(state.precipRate, 0)),
    precipType: state.precipType || null,
    rains: state.rains || 0,
    snows: state.snows || 0,
    thunders: state.thunders || 0,
    traits: Object.fromEntries(Object.entries(state.traits).map(([k, v]) => [k, Number(v.toFixed(4))])),
  };
}

// ---- 五颗记忆星球：各有自己的大气层、热库、气候与性格 ----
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
  // 从各自海拔对应的辐射平衡附近出发，不硬把五颗星都按同一个温度启动。
  const base = clamp(0.5 - ENERGY.LAPSE * terrainOf(s).elevation, 0.08, 0.95);
  s.heat = baseHeat(base);
  return s;
}

export function newPlanetSystem(now = Date.now()) {
  return {
    version: MODEL_VERSION,
    createdAt: now,
    lastTick: now,
    planets: Object.fromEntries(PLANETS.map((p) => [p.id, newPlanetState(p.id, now)])),
  };
}

/** 五颗星各自走时；大气环流只做很小的一口交换（云水、注意力、皮质醇、催产素），热库各算各的。 */
export function tickPlanetSystem(system, now = Date.now()) {
  if (!system || !system.planets) return system;
  if (system.version !== MODEL_VERSION) {
    for (const s of Object.values(system.planets)) upgradeState(s, now);
    system.version = MODEL_VERSION;
  }
  const states = Object.values(system.planets);
  if (!states.length) return system;
  const elapsed = Math.max(0, now - num(system.lastTick, now));
  for (const s of states) tick(s, now);
  if (elapsed > 0) {
  const avg = (key) => states.reduce((n, s) => n + num(s[key], 0), 0) / states.length;
  const avgCloud = avg('cloudWater');
  const avgAttention = avg('attention');
  const avgCort = states.reduce((n, s) => n + s.hormones.CORT, 0) / states.length;
  const avgOxy = states.reduce((n, s) => n + s.hormones.OXY, 0) / states.length;
  for (const s of states) {
    s.cloudWater = clamp(s.cloudWater + (avgCloud - s.cloudWater) * 0.03, 0, 2);
    s.attention = clamp(s.attention + (avgAttention - s.attention) * 0.03, 0.05, 1);
    s.hormones.CORT = clamp(s.hormones.CORT + (avgCort - s.hormones.CORT) * 0.02, 0, 100);
    s.hormones.OXY = clamp(s.hormones.OXY + (avgOxy - s.hormones.OXY) * 0.02, 0, 100);
    driftTerrain(s, now);
  }
  }
  system.lastTick = now;
  system.version = MODEL_VERSION;
  return system;
}

/** 一个情绪事件落进来：可指定一颗星（planet），不给就按每颗星的感受力（affinity）分别落一点。 */
export function appraisePlanetEvent(system, event = {}, now = Date.now(), options = {}) {
  tickPlanetSystem(system, now);
  const target = options.planet && system.planets[options.planet] ? options.planet : null;
  for (const p of PLANETS) {
    if (target && p.id !== target) continue;
    const intensity = clamp(num(event.intensity, 0.5) * (target ? 1 : p.affinity), 0, 1);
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
  return { version: MODEL_VERSION, lastTick: system?.lastTick ?? null, planets };
}
