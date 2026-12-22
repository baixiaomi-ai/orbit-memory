// v0.20.1 抽象地图：只读、可复现、把共现边界说清楚（不碰真数据）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildAbstractMap, formatAbstractMap, cleanForMap, extractTerms, loadSources } from '../lib/abstract-map.js';

const sources = [
  { kind: 'wiki', name: '记忆.md', weight: 1, text: '# 记忆\n\n轨道记忆需要证据。证据让轨道落地。' },
  { kind: 'diary', name: 'd1', weight: 1, text: '小屋外面，轨道想起的时候，证据会回来。' },
  { kind: 'wiki', name: '小屋.md', weight: 1, text: '小屋里的灯留着。小屋很安静，星星在外面。' },
  { kind: 'orbit', name: '#1', orbitId: 1, weight: 1, text: '想起轨道时，记忆里的证据最亮。' },
];
const map = buildAbstractMap({ sources, focus: '轨道' });
if (!map.ok || map.stats.sources !== 4 || map.stats.nodes < 4 || map.stats.edges < 1) throw new Error('map skeleton wrong: ' + JSON.stringify(map.stats));
if (map.focus !== '轨道' || !map.center) throw new Error('focus did not resolve');
if (!map.neighbors.some((n) => n.term === '证据' && n.cooc >= 2)) throw new Error('expected 轨道—证据 cooccurrence: ' + JSON.stringify(map.neighbors));
if (!map.neighbors.some((n) => Array.isArray(n.orbitIds) && n.orbitIds.includes(1))) throw new Error('orbit anchor lost');
const text = formatAbstractMap(map, { limit: 8, depth: 2 });
if (!text.includes('◎ 轨道') || !text.includes('证据') || !text.includes('不是事实')) throw new Error('focused text malformed: ' + text);
if (!Array.isArray(map.center.examples) || !map.center.examples.some((x) => x.source === '认识/记忆.md' && x.text.includes('轨道记忆需要证据'))) {
  throw new Error('center quotes missing or mislabeled: ' + JSON.stringify(map.center.examples));
}
if (map.center.examples.some((x) => x.text.startsWith('#')) || map.neighbors.some((n) => (n.examples || []).some((x) => x.text.startsWith('#')))) {
  throw new Error('markdown heading leaked into quote examples');
}
const evidenceNeighbor = map.neighbors.find((n) => n.term === '证据');
if (!evidenceNeighbor?.examples?.length || !evidenceNeighbor.examples.some((x) => x.source === '认识/记忆.md')) {
  throw new Error('edge quotes missing: ' + JSON.stringify(evidenceNeighbor));
}
if (!text.includes('原句路标') || !text.includes('↳ 认识/记忆.md：「')) throw new Error('focused text should carry source quotes: ' + text);
const bare = formatAbstractMap(map, { limit: 8, examples: 0 });
if (bare.includes('↳') || bare.includes('原句路标')) throw new Error('examples:0 should hide quotes');
const clipped = formatAbstractMap(map, { limit: 8, examples: 99 });
if ((clipped.match(/↳/g) || []).length > 60) throw new Error('examples should clamp to at most 3 per item');

const whole = buildAbstractMap({ sources });
const wholeText = formatAbstractMap(whole, { limit: 6 });
if (!wholeText.includes('整张图的大陆') || !wholeText.includes('读法：')) throw new Error('whole map text malformed');
if (!whole.nodes.some((n) => n.term === '小屋')) throw new Error('second island missing');
if (!whole.nodes.find((n) => n.term === '小屋')?.examples?.some((x) => x.source === '认识/小屋.md' && x.text === '小屋里的灯留着。')) {
  throw new Error('whole map missing source quote');
}
const lamp = buildAbstractMap({ sources, focus: '小屋' });
const lampText = formatAbstractMap(lamp, { limit: 8, examples: 2 });
if (!lampText.includes('↳ 认识/小屋.md：「小屋里的灯留着。」')) throw new Error('focused quote missing: ' + lampText);
if (!lampText.includes('带 ↳ 的是原句路标')) throw new Error('quote disclaimer missing');

const missing = buildAbstractMap({ sources, focus: '不存在的角落' });
const missingText = formatAbstractMap(missing);
if (!missing.missing || !missingText.includes('没找到')) throw new Error('missing focus not reported');

const loose = buildAbstractMap({ sources, focus: '证据' });
if (loose.neighbors.some((n) => n.term === '轨道') === false) throw new Error('focus by plain term failed');

// 清理：代码块、网址、路径不该变成概念
const cleaned = cleanForMap('看 `C:\\secret\\x.js` 和 https://example.com/a，```js\nconst foo = 1\n```\n记住这句话：记忆需要证据。');
if (/secret|example|const foo/.test(cleaned) || !cleaned.includes('记忆需要证据')) throw new Error('cleanForMap leaked noise: ' + cleaned);
const terms = extractTerms('轨道记忆需要证据；AI 与 Nebula 都在。');
for (const t of ['轨道', '记忆', '证据', 'AI', 'Nebula']) if (!terms.includes(t)) throw new Error('missing extracted term ' + t + ': ' + terms.join(','));
if (terms.includes('需要')) throw new Error('stopword leaked: ' + terms.join(','));

// loadSources：临时世界，确认只读活轨道、会读认识/日记/笔记
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-map-v20-'));
fs.mkdirSync(path.join(root, 'room', '认识'), { recursive: true });
fs.mkdirSync(path.join(root, 'room', 'orbit'), { recursive: true });
fs.mkdirSync(path.join(root, 'diary'), { recursive: true });
fs.writeFileSync(path.join(root, 'room', '认识', '页.md'), '认识里的小屋和灯。', 'utf8');
fs.writeFileSync(path.join(root, 'room', '认识', '目录.md'), '目录不该进来。', 'utf8');
fs.writeFileSync(path.join(root, 'room', 'note.md'), '笔记里的星图。', 'utf8');
fs.writeFileSync(path.join(root, 'diary', '2026-12-18.md'), '日记里的天气。', 'utf8');
fs.writeFileSync(path.join(root, 'room', 'orbit', 'orbits.json'), JSON.stringify({ orbits: [
  { id: 1, status: 'orbit', q: 2, text: '活着的轨道。' },
  { id: 2, status: 'terrain', q: 2, text: '落地的地形。' },
  { id: 3, status: 'gone', q: 0.8, text: '已经飞走的旧话。' },
] }), 'utf8');
const read = loadSources({ worldDir: root });
if (read.length !== 5) throw new Error('loadSources wrong count: ' + JSON.stringify(read.map((x) => x.kind + ':' + x.name)));
if (read.some((x) => x.name === '目录' || x.name === '#3')) throw new Error('directory or gone orbit should not load');
if (!read.some((x) => x.kind === 'orbit' && x.orbitId === 1) || !read.some((x) => x.kind === 'orbit' && x.orbitId === 2)) throw new Error('live orbits missing');
const before = fs.readFileSync(path.join(root, 'room', 'orbit', 'orbits.json'), 'utf8');
buildAbstractMap({ worldDir: root });
if (fs.readFileSync(path.join(root, 'room', 'orbit', 'orbits.json'), 'utf8') !== before) throw new Error('buildAbstractMap wrote to the ledger');

console.log('OK', JSON.stringify({ nodes: map.stats.nodes, edges: map.stats.edges, top: map.neighbors.slice(0, 3).map((n) => n.term) }));
