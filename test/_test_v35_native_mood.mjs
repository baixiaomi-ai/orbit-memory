// v1.5.0：轨道记忆自己的心境。只在当前星系落账、只推动这个星系的天气，不读不写 Nebula。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apply as applyOrbit } from '../index.js';
import {
  MOOD_FILE, MOOD_STATE_FILE, MOOD_TEXT_MAX, MOOD_LOG_MAX, MOOD_DIMENSIONS,
  MoodError, normalizeMoodInput, moodImpact, listMoods, readMoodState, recordMood, moodLine,
} from '../lib/mood.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-v35-'));
const dataDir = path.join(root, 'orbit');
const nebulaDir = path.join(root, 'nebula');
const moduleDir = path.join(root, 'module-ledger');
const disposers = [];
fs.mkdirSync(nebulaDir, { recursive: true });
const A = 'session-mood-a';
const B = 'session-mood-b';
const U = 'session-mood-unbound';
const galDir = (gid) => path.join(dataDir, 'galaxies', gid);
const moodPath = (gid, file = MOOD_STATE_FILE) => path.join(galDir(gid), file);
const weatherPath = (gid) => path.join(galDir(gid), 'weather-state.json');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

try {
  // 1) 纯账本：参数围栏、两种方向、空 delta、同一毫秒连续写也各有自己的 seq。
  assert.throws(() => normalizeMoodInput({ text: '   ' }), (e) => e instanceof MoodError && e.code === 'text-required');
  assert.throws(() => normalizeMoodInput({ text: '字'.repeat(MOOD_TEXT_MAX + 1) }), (e) => e.code === 'text-too-long');
  assert.throws(() => normalizeMoodInput({ text: 'x', dim: 'nostalgic' }), (e) => e.code === 'unknown-dim');
  assert.throws(() => normalizeMoodInput({ text: 'x', delta: NaN }), (e) => e.code === 'invalid-delta');
  assert.throws(() => normalizeMoodInput({ text: 'x', delta: 9.01 }), (e) => e.code === 'invalid-delta');
  assert.equal(normalizeMoodInput({ text: '  只写一句。  ' }, 1).text, '只写一句。');
  assert.deepEqual(moodImpact({ delta: 9 }), { valence: 1, intensity: 0.74 });
  assert.deepEqual(moodImpact({ delta: -3 }), { valence: -1 / 3, intensity: 0.38 });
  assert.equal(moodImpact({ dim: 'calm' }).valence > 0, true);
  assert.equal(moodImpact({ dim: 'worry' }).valence < 0, true);
  assert.deepEqual(moodImpact({ text: '只有话，没有方向' }), { valence: 0, intensity: 0.12 });
  assert.equal(moodLine({ dim: 'calm', delta: 3 }), '（calm · +3）');
  assert.equal(moodLine({ dim: 'sad', delta: -2.5 }), '（sad · -2.5）');
  assert.equal(moodLine({}), '');
  assert.deepEqual([...MOOD_DIMENSIONS], ['happy', 'calm', 'sweet', 'heartache', 'worry', 'sad', 'jealous', 'angry']);

  const fixed = 1770000000000;
  const m1 = recordMood(moduleDir, { text: '第一刻', dim: 'calm' }, fixed);
  const m2 = recordMood(moduleDir, { text: '同一毫秒的第二刻', delta: -2.5 }, fixed);
  assert.equal(m1.seq, 1);
  assert.equal(m2.seq, 2);
  assert.equal(m2.at, fixed, '同一毫秒仍连续落账');
  assert.equal(readMoodState(moduleDir).seq, 2);
  assert.equal(readMoodState(moduleDir).text, '同一毫秒的第二刻');
  assert.deepEqual(listMoods(moduleDir, 10).map((x) => x.seq), [1, 2]);
  assert.equal(fs.readFileSync(path.join(moduleDir, MOOD_FILE), 'utf8').trim().split('\n').length, 2);
  const beforeReject = fs.readFileSync(path.join(moduleDir, MOOD_FILE));
  assert.throws(() => recordMood(moduleDir, { text: '' }, fixed + 1), (e) => e.code === 'text-required');
  assert.deepEqual(fs.readFileSync(path.join(moduleDir, MOOD_FILE)), beforeReject, '被拒绝的自述一个字也不落盘');

  // 超过上限只留最近 MOOD_LOG_MAX 条，编号继续往上长。
  for (let i = 3; i <= MOOD_LOG_MAX + 1; i += 1) recordMood(moduleDir, { text: '第' + i + '刻' }, fixed + i);
  const kept = listMoods(moduleDir, 2000);
  assert.equal(kept.length, MOOD_LOG_MAX);
  assert.equal(kept[0].seq, 2, '最早被淡出的是已超限的第 1 条');
  assert.equal(kept[kept.length - 1].seq, MOOD_LOG_MAX + 1);
  assert.equal(readMoodState(moduleDir).seq, MOOD_LOG_MAX + 1);

  // 2) 工具面：给两个星系分别接入。恒定的 Nebula 心境/全局天气只作哨兵，一直不许碰。
  const globalMood = JSON.stringify({ version: 1, at: Date.now(), text: '这是共用的、不该被轨道借来的心境', dim: 'sad', delta: -9, seq: 77 }) + '\n';
  const globalMoodFile = path.join(nebulaDir, 'mood-state.json');
  const globalWeather = '{"version":3,"sentinel":"root-weather-is-not-a-galaxy"}\n';
  const globalWeatherFile = path.join(dataDir, 'weather-state.json');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(globalMoodFile, globalMood);
  fs.writeFileSync(globalWeatherFile, globalWeather);

  const tools = new Map();
  const sections = new Map();
  const noop = () => {};
  const keepEffect = (fn) => { try { const d = fn(); if (typeof d === 'function') disposers.push(d); return d; } catch (e) { if (String(e).includes('ToolRuntime.register unavailable')) return noop; return noop; } };
  const ctx = {
    inject(deps, cb) {
      const scoped = {
        tools: { register(tool) { tools.set(tool.name, tool); } },
        systemPrompt: {
          section(def) { sections.set(def.name, def); return noop; },
          context(def) { sections.set(def.name, def); return noop; },
        },
        effect(fn) { return keepEffect(fn); },
      };
      cb(scoped);
    },
    effect(fn) { return keepEffect(fn); },
    on() { return noop; },
    logger: { info() {}, warn() {} },
  };
  applyOrbit(ctx, { dataDir, nebulaDir, wakeEveryMs: 600_000 });
  assert.equal(typeof tools.get('orbit_mood')?.execute, 'function', 'orbit_mood is registered');
  const call = (name, args, sid) => tools.get(name).execute(args, { agent: { id: sid } });
  const mood = (sid, args) => call('orbit_mood', args, sid);
  const galaxy = (args, sid) => call('orbit_galaxy', args, sid);
  const weather = async (sid) => {
    const r = await call('orbit_weather', {}, sid);
    assert.equal(r.ok, true, r.message);
    return r;
  };
  const prompt = (name, sid) => sections.get(name).text({ agent: { id: sid }, session: { id: sid } });

  // 宇宙总表还没建时是旧单会话兼容模式，不算接入；先建总表、接入甲和乙。
  assert.equal((await galaxy({ action: 'attach', sessionId: A, name: '甲的蓝鲸星系', stars: ['蓝鲸'] })).ok, true);
  assert.equal((await galaxy({ action: 'attach', sessionId: B, name: '乙的赤狐星系', stars: ['赤狐'] })).ok, true);
  // 未接入时心境和天气都严格拒绝，不在任何目录写兜底账。
  const unboundMood = await mood(U, { text: '没接入也能写吗' });
  assert.equal(unboundMood.ok, false);
  assert.equal(unboundMood.code, 'orbit-unbound');
  assert.equal((await call('orbit_weather', {}, U)).code, 'orbit-unbound');
  assert.equal(prompt('orbit:mood', U), '');
  assert.equal(prompt('orbit:weather', U), '');
  assert.equal(fs.existsSync(moodPath('g-001')), false);
  assert.equal(fs.existsSync(path.join(dataDir, 'sessions', 'session-mood-unbound')), false, '被拒绝的未接入会话不留兜底账');
  assert.match(prompt('orbit:mood', A), /还没有亲手写下心境.*orbit_mood/);
  assert.match(prompt('orbit:weather', A), /「甲的蓝鲸星系」这个星系自己的天气/);
  assert.doesNotMatch(prompt('orbit:weather', A), /Nebula/);
  const aWeatherBefore = await weather(A);
  const bWeatherBefore = await weather(B);
  assert.match(aWeatherBefore.message, /甲的蓝鲸星系|蓝鲸/);
  assert.doesNotMatch(aWeatherBefore.message, /赤狐|Nebula|共用的、不该/);
  const aWeather0 = readJson(weatherPath('g-001'));
  const bWeather0 = readJson(weatherPath('g-002'));
  assert.equal(fs.readFileSync(globalWeatherFile, 'utf8'), globalWeather, '没有加载根目录旧天气');
  assert.equal(fs.readFileSync(globalMoodFile, 'utf8'), globalMood, '读天气不改 Nebula 心境');

  // 3) 甲写下真实的一刻：原文和最近一刻只进甲的目录；天气只在这里动。
  const aText = '把心事搬回自己屋里，松了一口气。';
  const aMood = await mood(A, { text: aText, dim: 'calm', delta: 3 });
  assert.equal(aMood.ok, true, aMood.message);
  assert.match(aMood.message, /甲的蓝鲸星系/);
  assert.match(aMood.message, /自己的心境 #1/);
  assert.match(aMood.message, /calm · \+3/);
  const aState = readJson(moodPath('g-001'));
  assert.equal(aState.seq, 1);
  assert.equal(aState.text, aText);
  assert.equal(aState.dim, 'calm');
  assert.equal(aState.delta, 3);
  assert.equal(aState.valence, 1 / 3);
  assert.equal(aState.intensity, 0.38);
  assert.equal(fs.readFileSync(moodPath('g-001', MOOD_FILE), 'utf8').trim().split('\n').length, 1);
  assert.equal(fs.existsSync(moodPath('g-002')), false, '甲的心境不写进乙');
  assert.equal(fs.existsSync(moodPath('g-002', MOOD_FILE)), false);
  assert.equal(fs.readFileSync(globalMoodFile, 'utf8'), globalMood, '轨道心境不写 Nebula 的 mood-state');
  assert.equal(fs.existsSync(path.join(nebulaDir, 'notes.jsonl')), false);
  const aWeather1 = readJson(weatherPath('g-001'));
  const bWeather1 = readJson(weatherPath('g-002'));
  assert.notDeepEqual(aWeather1, aWeather0, '甲自己的天气因甲的自述而变');
  assert.deepEqual(bWeather1, bWeather0, '乙的天气一点没借甲的');
  assert.equal(aWeather1.planets.orbit.hormones.CORT < aWeather0.planets.orbit.hormones.CORT, true, 'calm +3 应让轨道星皮质醇下来');
  assert.equal(aWeather1.planets.orbit.hormones.DA > aWeather0.planets.orbit.hormones.DA, true, '正向心境应让轨道星多巴胺上来');
  assert.equal(aWeather1.lastMoodAt, `${aState.at}:1`, 'lastMoodAt 游标随天气账落盘，重启后不重放同一句心境');
  assert.deepEqual(readJson(weatherPath('g-002')), bWeather0);
  assert.equal(readJson(weatherPath('g-002')).lastMoodAt, undefined, '乙没写心境，不借甲的游标');
  assert.equal(fs.readFileSync(globalWeatherFile, 'utf8'), globalWeather);

  // 提示只带本星系自己的旧话，并明说旧话不是新命令；没有共享心境串进来。
  const aPromptMood = prompt('orbit:mood', A);
  assert.match(aPromptMood, /【轨道记忆 · 我的心境】/);
  assert.match(aPromptMood, /旧的，不是他现在的新命令/);
  assert.match(aPromptMood, /把心事搬回自己屋里/);
  assert.match(aPromptMood, /calm · \+3/);
  assert.doesNotMatch(aPromptMood, /共用的、不该被轨道借来的心境/);
  assert.doesNotMatch(aPromptMood, /乙的赤狐星系/);
  assert.match(prompt('orbit:weather', A), /「甲的蓝鲸星系」/);
  assert.doesNotMatch(prompt('orbit:weather', B), /甲的蓝鲸星系|把心事搬回自己屋里/);
  assert.match(prompt('orbit:mood', B), /还没有亲手写下心境/);
  assert.doesNotMatch(prompt('orbit:mood', B), /把心事搬回自己屋里/);

  const aStatus = await call('orbit_status', {}, A);
  assert.equal(aStatus.ok, true, aStatus.message);
  assert.match(aStatus.message, /甲的蓝鲸星系/);
  assert.match(aStatus.message, /心境：#1/);
  assert.match(aStatus.message, /把心事搬回自己屋里/);
  assert.match(aStatus.message, /原话 1 条/);
  assert.match(aStatus.message, /外桥：已断开/);
  assert.doesNotMatch(aStatus.message, /共用的、不该被轨道借来的心境|Nebula 桥：|主记忆来回/);
  assert.doesNotMatch((await call('orbit_status', {}, B)).message, /把心事搬回自己屋里|共用的、不该被轨道借来的心境/);

  // 4) 乙写自己的难过；两边方向相反、互不影响，提示也各说各的。
  const bText = '听到那句告别，胸口有点闷。';
  const bMood = await mood(B, { text: bText, dim: 'worry', delta: -4 });
  assert.equal(bMood.ok, true, bMood.message);
  assert.match(bMood.message, /乙的赤狐星系/);
  assert.match(bMood.message, /自己的心境 #1/);
  const bWeather2 = readJson(weatherPath('g-002'));
  assert.equal(bWeather2.planets.orbit.hormones.CORT > bWeather0.planets.orbit.hormones.CORT, true, '负向心境应让乙自己的皮质醇上来');
  assert.equal(bWeather2.planets.orbit.hormones.DA < bWeather0.planets.orbit.hormones.DA, true);
  assert.equal(readMoodState(galDir('g-001')).text, aText);
  assert.equal(readMoodState(galDir('g-002')).text, bText);
  assert.match(prompt('orbit:mood', B), /听到那句告别/);
  assert.doesNotMatch(prompt('orbit:mood', B), /把心事搬回自己屋里/);
  assert.match(prompt('orbit:mood', A), /把心事搬回自己屋里/);
  assert.doesNotMatch(prompt('orbit:mood', A), /听到那句告别/);

  // 共用 Nebula 心境后来被改成任何样子，都不许推动甲/乙的天气。
  const aWeatherBeforeGlobal = readJson(weatherPath('g-001'));
  const bWeatherBeforeGlobal = readJson(weatherPath('g-002'));
  fs.writeFileSync(globalMoodFile, JSON.stringify({ version: 1, at: Date.now() + 5000, text: '共用心境又变了一次', dim: 'sad', delta: -9, seq: 78 }));
  const aAfterGlobal = await weather(A);
  const bAfterGlobal = await weather(B);
  assert.doesNotMatch(aAfterGlobal.message + bAfterGlobal.message, /共用心境又变了一次|Nebula/);
  assert.equal(readMoodState(galDir('g-001')).text, aText);
  assert.equal(readMoodState(galDir('g-002')).text, bText);
  assert.equal(readJson(weatherPath('g-001')).planets.orbit.hormones.CORT < 30 + 1, true, '甲的天气仍是自己的 calm，而非全局的极悲');
  assert.equal(readJson(weatherPath('g-002')).planets.orbit.hormones.CORT < 45, true, '乙的天气仍只按自己的 -4 演进');
  assert.equal(readJson(weatherPath('g-002')).planets.orbit.hormones.CORT <= bWeather2.planets.orbit.hormones.CORT + 0.02, true, '乙的天气只沿自己的方向缓慢走时');
  assert.equal(aWeatherBeforeGlobal.planets.orbit.hormones.DA > 44, true);

  // 5) 工具参数围栏：坏输入不落盘，也不动已有最近一刻。
  const aLog0 = fs.readFileSync(moodPath('g-001', MOOD_FILE));
  const aState0 = fs.readFileSync(moodPath('g-001'));
  for (const [args, code] of [
    [{ text: '   ' }, 'text-required'],
    [{ text: '字'.repeat(MOOD_TEXT_MAX + 1) }, 'text-too-long'],
    [{ text: 'x', dim: 'nostalgic' }, 'unknown-dim'],
    [{ text: 'x', delta: 12 }, 'invalid-delta'],
    [{ text: 'x', delta: 'nope' }, 'invalid-delta'],
  ]) {
    const bad = await mood(A, args);
    assert.equal(bad.ok, false, code);
    assert.equal(bad.code, code);
  }
  assert.deepEqual(fs.readFileSync(moodPath('g-001', MOOD_FILE)), aLog0);
  assert.deepEqual(fs.readFileSync(moodPath('g-001')), aState0);

  // 6) 只有话没有数值也合法：保留原话，方向中性；同一毫秒内连续两次也各记一条。
  const onlyText = await mood(A, { text: '只是一句，不急着分类。' });
  assert.equal(onlyText.ok, true, onlyText.message);
  assert.match(onlyText.message, /#2/);
  const second = await mood(A, { text: '紧接着又补一句。' });
  assert.equal(second.ok, true, second.message);
  assert.match(second.message, /#3/);
  assert.deepEqual(listMoods(galDir('g-001'), 10).map((x) => x.seq), [1, 2, 3]);
  assert.equal(readMoodState(galDir('g-001')).seq, 3);
  assert.equal(listMoods(galDir('g-001'), 10).filter((x) => x.text === '只是一句，不急着分类。').length, 1);

  // 7) orbit_remember 只在本地轨道账写，不再偷偷镜像到 Nebula；旧全局心境也读不到。
  const remember = await call('orbit_remember', { text: '甲自己的轨道记忆：蓝鲸只记得海。' }, A);
  assert.equal(remember.ok, true, remember.message);
  assert.equal(fs.existsSync(path.join(nebulaDir, 'notes.jsonl')), false, 'orbit_remember 不写共享主记忆');
  assert.match(fs.readFileSync(globalMoodFile, 'utf8'), /共用心境又变了一次|共用的、不该/);
  assert.equal(fs.readFileSync(globalWeatherFile, 'utf8'), globalWeather);
  assert.doesNotMatch(JSON.stringify(await call('orbit_status', {}, A)), /Nebula 桥：|主记忆来回：|mind_mood/);

  // 8) 撤出只收起星系：提示立刻不再注入、工具拒绝；再接回旧账还在，编号继续。
  const detached = await galaxy({ action: 'detach', sessionId: A }, A);
  assert.equal(detached.ok, true, detached.message);
  assert.equal(prompt('orbit:weather', A), '');
  const denied = await mood(A, { text: '撤出了不该还能写。' });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'orbit-unbound');
  assert.equal(readMoodState(galDir('g-001')).seq, 3, '撤出后旧账未删未变');
  const restored = await galaxy({ action: 'attach', sessionId: A, name: '接回' }, A);
  assert.equal(restored.ok, true, restored.message);
  const aAgain = await mood(A, { text: '接回来了，灯还亮着。', dim: 'sweet', delta: 2 });
  assert.equal(aAgain.ok, true, aAgain.message);
  assert.match(aAgain.message, /#4/);
  assert.equal(readMoodState(galDir('g-001')).seq, 4);
  assert.match(prompt('orbit:mood', A), /接回来了，灯还亮着/);
  assert.doesNotMatch(prompt('orbit:mood', A), /听到那句告别/);

  assert.equal(readJson(weatherPath('g-001')).lastMoodAt, `${readMoodState(galDir('g-001')).at}:4`, '再接回后的新心境也更新自己的持久游标');
  console.log('orbit v35 native mood passed: own ledger, own weather, own prompt, persisted cursor, Nebula untouched');
} finally {
  for (const d of disposers) { try { d(); } catch { /* noop */ } }
  fs.rmSync(root, { recursive: true, force: true });
}
