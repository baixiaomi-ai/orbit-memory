import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 1.8.0 · 星系详情是一张工作台：轨道记忆是默认页，世界与星间信使各占一个标签页。
// 静态接线回归（真实渲染、点击与滚动另在实机验收）；守住只看所需、隐藏不卸载。
const here = path.dirname(fileURLToPath(import.meta.url));
const client = fs.readFileSync(path.join(here, '..', 'client.js'), 'utf8');

// 默认只看轨道记忆，不把整张抽象地图铺在记录下面。
assert.match(client, /const \[detailTab, setDetailTab\] = useState\('orbit'\);/);
assert.match(client, /useEffect\(\(\) => \{\s*setSearch\(''\);\s*setDetailTab\('orbit'\);\s*\}, \[ledgerTarget\]\);/);
assert.match(client, /function AbstractMapPanel[\s\S]{0,420}const \[open, setOpen\] = useState\(false\);/);
const mapStart = client.indexOf('function AbstractMapPanel(');
const mapEnd = client.indexOf('\n    function ', mapStart + 10);
const abstractMap = client.slice(mapStart, mapEnd);
assert.ok(abstractMap.includes("t('mapOpen')"), 'abstract map still has an explicit reveal button');
assert.ok(!abstractMap.includes('useState(true)'), 'abstract map must start folded');

// 一个星系只展开一张身份卡 + 一组标签；三个 pane 只有一个可见。
assert.match(client, /const detailTabs = detailGalaxy \? \[/);
assert.match(client, /id: 'orbit', icon: '✦', label: '轨道记忆'/);
assert.match(client, /id: 'world', icon: '❖', label: '世界'/);
assert.match(client, /id: 'talk', icon: '✉', label: '星间信使'/);
assert.match(client, /const activeDetailTab = detailTabs\.some\(\(tab\) => tab\.id === detailTab\) \? detailTab : 'orbit';/);
assert.match(client, /className: 'dshdeck-pane', key: 'pane-orbit'[\s\S]{0,100}hidden: activeDetailTab !== 'orbit'/);
assert.match(client, /className: 'dshdeck-pane dshdeck-paneWorld', key: 'pane-world'[\s\S]{0,100}hidden: activeDetailTab !== 'world'/);
assert.match(client, /className: 'dshdeck-pane dshdeck-paneTalk', key: 'pane-talk'[\s\S]{0,100}hidden: activeDetailTab !== 'talk'/);
assert.match(client, /onClick: \(\) => setDetailTab\(tab\.id\)/);
assert.match(client, /h\('div', \{ className: 'dshdeck-tabs'[\s\S]{0,600}detailTabs\.map/);
assert.equal((client.match(/className: 'dshdeck-tab'/g) || []).length, 1, 'one tab button template for all views');
assert.equal((client.match(/className: 'dshdeck-pane/g) || []).length >= 3, true, 'three detail panes');
assert.match(client, /\.dshdeck-pane\[hidden\] \{ display: none !important; \}/);

// 身份头只出现一次；星图/条目的旧堆叠不再直接挂在 render 上。
assert.equal((client.match(/className: 'dshuniv-detailHead'/g) || []).length, 1, 'detail header rendered from one place');
assert.match(client, /const galaxyDeck = detailGalaxy \? h\('section', \{ className: 'dshdeck'[\s\S]{0,300}\[\s*detailHead,/);
assert.match(client, /universeMode \? null : galaxyDeck,/);
assert.equal(client.includes('universeMode ? null : letterPanel'), false, 'talk card no longer stacked outside the deck');
assert.equal(client.includes('universeMode ? null : skyBlock'), false, 'sky no longer rendered as its own outer layer');
assert.equal((client.match(/const waiting = !accessReady/g) || []).length, 1, 'only one loading placeholder');
assert.equal((client.match(/const detailBar = detailMode/g) || []).length, 1, 'only one detail back bar');

// 世界从属工作台：受控显示，不再自带第二个“收起世界”按钮。
const worldStart = client.indexOf('function WorldPanel(');
const worldEnd = client.indexOf('\n    function ', worldStart + 10);
const world = client.slice(worldStart, worldEnd);
assert.match(world, /^function WorldPanel\(\{ sessionId, galaxyId, galaxyName, tick, active = false \}\) \{/);
assert.ok(!world.includes('const [open, setOpen]'), 'world visibility is owned by the detail tab');
assert.ok(!world.includes('收起世界'), 'no nested world toggle');
assert.ok(world.includes("style: active ? undefined : { display: 'none' }"));
assert.match(world, /if \(!sessionId \|\| !galaxyId \|\| !active\) return undefined;/);
assert.ok(!world.includes('let active = true'), 'fetch cancellation flag must not shadow the active prop');
assert.match(world, /let alive = true;/);
assert.match(world, /\[sessionId, galaxyId, tick, retry, active\]/);
assert.match(world, /const Console = active && world && world\.hostedWorldId \? hostedConsoleFor\(world\.hostedWorldId\) : null;/);
assert.match(client, /tick: reloadToken, active: activeDetailTab === 'world'/);
assert.match(client, /className: 'dshworld-live'/);
// 进入世界标签才拉取世界数据；隐藏保留状态，不每15秒重查或重挂。
assert.ok(!world.includes('if (!open'), 'hidden world cannot keep polling');
assert.match(client, /className: 'dshdeck-pane dshdeck-paneWorld'[\s\S]{0,100}hidden: activeDetailTab !== 'world'/);

// 信使是只读往来匣：仍只在当前自己的星系里挂载，切走再切回不卸载，visible 门控仍只发 GET。
assert.match(client, /const ownDetailGalaxy = Boolean\(detailGalaxy && detailGalaxy\.id === currentGalaxyId\);/);
assert.match(client, /const letterPanel = accessReady && accessEnabled && ownDetailGalaxy/);
const talkStart = client.indexOf('function StarTalkPanel(');
const talkEnd = client.indexOf('\n    function ', talkStart + 10);
const talk = client.slice(talkStart, talkEnd);
assert.match(talk, /^function StarTalkPanel\(\{ sessionId, tick, onChanged, visible = true \}\) \{/);
assert.match(talk, /if \(!sessionId \|\| !visible\) return undefined;/);
assert.match(talk, /\[sessionId, tick, retry, visible\]/);
assert.equal(talk.includes('return null;'), false, 'mounted talk panel stays alive when switching tabs');
assert.equal(talk.includes('publicText'), false, 'draft state is gone: the panel is read-only');
assert.equal(talk.includes('textarea'), false, 'read-only panel has no composer');
assert.equal(talk.includes("h('select'"), false, 'read-only panel has no picker');
assert.equal(talk.includes("method: 'POST'"), false, 'read-only panel only issues GET');
assert.match(talk, /这里是只读往来匣/);
assert.match(client, /onChanged: refresh, visible: detailTab === 'talk'/);
assert.match(client, /const talkPane = letterPanel \? h\('div'[\s\S]{0,220}hidden: activeDetailTab !== 'talk'/);

// 旧模式和布局边界：legacy 仍然能看；总览仍然只有星图，不提前挂详情工作台。
assert.match(client, /const legacyStack = legacySelected && accessReady \? h\('div', \{ className: 'dshdeck dshdeck--legacy'/);
assert.match(client, /universeMode \? null : legacyStack,/);
assert.match(client, /const universeStage = accessReady && accessEnabled && \(universeMode \|\| \(detailMode && detailGalaxy\)\)/);
assert.match(client, /const detailGalaxy = detailMode && selectedGalaxy && selectedGalaxy\.id === ledgerTarget/);

// 视觉压缩：详情身份头嵌入外框，控制台共享页面滚动，不另造高度。
assert.match(client, /\.dshuniv--detail \.dshuniv-stage\.has-selected \{ min-height: 306px;/);
assert.match(client, /\.dshdeck > \.dshuniv-detailHead \{ border: 0;/);
assert.match(client, /\.dshdeck \.dshworld-wrap \{ border: 0;/);
assert.match(client, /\.dshworld-console \{[^}]*overflow: visible;/);

console.log('v38 unified UI passed: orbit-first tabbed workbench, folded map, controlled world pane, read-only talk box, legacy fallback');