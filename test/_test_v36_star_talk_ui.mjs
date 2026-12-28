// v36: 1.6.0 hand-drawn universe canvas + three-scope star talk, checked without a browser runtime.
// 2026-12-25: 星间信使从可写界面改成只读往来匣——面板里只留 GET，写入控件与 POST 逻辑全部退场。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const client = fs.readFileSync(path.join(root, 'client.js'), 'utf8')

// The old archived panel is gone; the new one is a single self-contained component.
assert.equal(client.includes('dshlet-'), false, 'retired letter styles should not remain')
assert.equal(client.includes('function LetterPanel'), false, 'retired letter panel should not remain')
assert.match(client, /function StarTalkPanel\(\{ sessionId, tick, onChanged, visible = true \}\)/)
assert.match(client, /\[tab, setTab\] = useState\('public'\)/)
assert.match(client, /fetch\(talkUrl\(sessionId\)/)

// 只读往来匣：面板只发 GET，没有任何写入控件、写入 action 或 POST 逻辑。
const talkStart = client.indexOf('function StarTalkPanel(')
const talkEnd = client.indexOf('\n    function ', talkStart + 10)
const talk = client.slice(talkStart, talkEnd)
assert.ok(talk.includes("method: 'GET'"), 'star talk panel still loads through GET talkUrl(sessionId)')
assert.equal(talk.includes("method: 'POST'"), false, 'read-only talk panel must not POST')
assert.equal(client.includes('postTalkAction'), false, 'postTalkAction is unused and should be removed')
assert.equal(talk.includes('textarea'), false, 'read-only talk panel must not render a textarea')
assert.equal(talk.includes("h('select'"), false, 'read-only talk panel must not render a select / heat picker')
for (const gone of ['dshtalk-compose', 'dshtalk-pick', 'dshtalk-replyBox', 'dshtalk-msgActions', 'dshtalk-heat']) {
  assert.equal(talk.includes(gone), false, `retired write control ${gone} should not be rendered`)
}
for (const gone of ['sendPublic', 'sendCircle', 'sendDirect', 'sendReply', "'post_public'", "'set_circle'", "'post_circle'", "'send_direct'", "action: 'star'"]) {
  assert.equal(talk.includes(gone), false, `retired write logic ${gone} should be gone from StarTalkPanel`)
}
for (const label of ['放进公开信息', '保存名单', '写进朋友圈', '主动寄一封', '回这封', '把回信送过去', '先不回']) {
  assert.equal(talk.includes(label), false, `retired write button ${label} should be gone`)
}
assert.equal((talk.match(/h\('button'/g) || []).length, 3, 'only tab switch, thread switch and GET retry buttons remain')

// 只读界面仍保留三个标签、身份与计数、消息气泡、热度摘要和只读说明。
for (const cls of ['dshtalk-wrap', 'dshtalk-tabs', 'dshtalk-tab', 'dshtalk-roster', 'dshtalk-quota', 'dshtalk-threadTab', 'dshtalk-msgIn', 'dshtalk-msgOut', 'dshtalk-starRow', 'dshtalk-readonly']) {
  assert.ok(client.includes(`.${cls}`), `missing star talk style ${cls}`)
}
for (const gone of ['.dshtalk-compose', '.dshtalk-pick', '.dshtalk-replyBox', '.dshtalk-heat', '.dshtalk-notice', '.dshtalk-msgActions']) {
  assert.equal(client.includes(gone), false, `retired star talk style ${gone} should be removed`)
}
assert.match(talk, /tabButton\('public', '公开信息', 0\)/)
assert.match(talk, /tabButton\('circle', '朋友圈', 0\)/)
assert.match(talk, /tabButton\('direct', '一对一', pending \|\| 0\)/)
assert.match(talk, /'公开 ' \+ counts\.public/)
assert.match(talk, /'朋友圈 ' \+ counts\.circle/)
assert.match(talk, /'一对一 ' \+ counts\.direct/)
assert.match(talk, /✦ 星标热度 /)
assert.match(talk, /初始 ' \+ \(Number\(post\.initialHeat\) \|\| 1\) \+ ' · 其他星系 ' \+ \(Number\(post\.boosts\) \|\| 0\) \+ ' 个添了 ' \+ \(Number\(post\.added\) \|\| 0\) \+ ' 分'/)
assert.match(talk, /这里是只读往来匣，写信、回信、改名单、添热度都由星系在自己的对话里用工具完成。/)
assert.match(talk, /errorText && phase !== 'error' \? h\('div', \{ className: 'dshgal-error', key: 'error', role: 'alert' \}, errorText\) : null/, 'refresh errors must still be shown when old data is on screen')
assert.match(talk, /不自动写进任何星系的轨道、心境或天气/)
assert.match(talk, /公开信息还空着。/)
assert.match(talk, /这里还静悄悄的。/)
assert.match(talk, /还没有一对一往来。/)
assert.match(talk, /我的朋友圈名单：/)
assert.match(talk, /名单是空的/)
assert.match(talk, /回信不占额度/)
assert.match(talk, /已经回过这封/)
assert.match(talk, /还没回过/)

// The canvas is composed of worlds, not the previous grid of cards.
assert.equal(client.includes('dshuniv-grid'), false, 'old universe grid should be retired')
assert.equal(client.includes('dshuniv-card'), false, 'old universe cards should be retired')
assert.match(client, /function UniverseOverview\(\{ access, sessions, sessionId, selectedId = null, canEnter, onOpen, onBack \}\)/)
assert.match(client, /const shape = index % 2 === 0 \? 'spiral' : 'cluster'/)
assert.match(client, /className: 'dshuniv-world dshuniv-world--' \+ shape/)
assert.match(client, /onClick: \(\) => onOpen\(galaxy\.id\)/)
assert.match(client, /onDoubleClick: onCanvasDoubleClick/)
assert.match(client, /const onCanvasDoubleClick = \(event\) => \{[\s\S]{0,260}target\.closest\('button'\)[\s\S]{0,30}onBack\(\)/)
assert.match(client, /\.dshuniv-world\.is-selected \{ transform: scale\(1\.34\)/)
assert.match(client, /\.dshuniv-world\.is-dim \{ transform: scale\(\.80\)/)
assert.match(client, /\.dshuniv-stage \{[^}]*border-radius: 28px/)
assert.match(client, /@media \(prefers-reduced-motion: reduce\)/)

// One stage stays above the details; only the current galaxy's own detail gets the read-only talk panel.
assert.match(client, /const detailGalaxy = detailMode && selectedGalaxy && selectedGalaxy\.id === ledgerTarget/)
assert.match(client, /const universeStage = accessReady && accessEnabled && \(universeMode \|\| \(detailMode && detailGalaxy\)\)/)
assert.match(client, /selectedId: detailMode && detailGalaxy \? detailGalaxy\.id : null/)
assert.match(client, /const letterPanel = accessReady && accessEnabled && ownDetailGalaxy[\s\S]{0,180}h\(StarTalkPanel/)
assert.match(client, /key: 'talk:' \+ sessionId \+ ':' \+ currentGalaxyId/)
assert.match(client, /hidden: activeDetailTab !== 'talk'/)
assert.match(client, /universeStage,/)
assert.equal((client.match(/h\(StarTalkPanel/g) || []).length, 1, 'star talk panel should mount from one place')
assert.equal((client.match(/h\(UniverseOverview/g) || []).length, 1, 'universe canvas should mount from one place')

// The browser only talks to the view route; no direct tool invocation or old accept/reject verbs.
assert.equal(client.includes('orbit_letters'), false, 'UI must not call the host tool directly')
assert.equal(client.includes("action: 'accept'"), false, 'old accept action should be gone')
assert.equal(client.includes("action: 'reject'"), false, 'old reject action should be gone')

console.log('v36 star talk UI passed: universe canvas, enlarge-in-place, double-click back, read-only talk box with three scopes and GET-only loading')
