window.__ModuleLoader__.load({
  id: '@dsh-local/view-e8722911-d47f-4a44-a8b5-845fe32073c1',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const PANEL_ID = 'view-e8722911-orbit';
    const BRIDGE_PATH = 'api/dsh-orbit-view/orbits';
    const SKY_PATH = 'api/dsh-orbit-view/sky';
    const MAP_PATH = 'api/dsh-orbit-view/map';
    const ACCESS_PATH = 'api/dsh-orbit-view/access';
    const LETTERS_PATH = 'api/dsh-orbit-view/letters';
    const WORLD_PATH = 'api/dsh-orbit-view/world';
    const REFRESH_MS = 15000;
    const SKY_HEIGHT = 396;
    const MAX_WIDTH = 960;
    const NO_STARS = [];

    // ---------- locale ----------

    let localeFace = null;
    const localeListeners = new Set();

    const localeId = (value) => String(value === null || value === undefined ? '' : value).trim().toLowerCase().split(/[-_]/)[0];

    function hostLocale() {
      let snapshot;
      try {
        snapshot = localeFace?.getSnapshot?.() ?? localeFace?.getLocale?.();
      } catch {
        snapshot = undefined;
      }
      const browser = typeof navigator === 'undefined' ? '' : (navigator.languages && navigator.languages[0]) || navigator.language;
      return localeId(snapshot && snapshot.active) || localeId(browser) || 'en';
    }

    function subscribeLocale(listener) {
      localeListeners.add(listener);
      return () => {
        localeListeners.delete(listener);
      };
    }

    function notifyLocale() {
      for (const listener of Array.from(localeListeners)) {
        try {
          listener();
        } catch {
          /* a listener must not break the others */
        }
      }
    }

    const STRINGS = {
      zh: {
        panelLabel: '轨道记忆',
        title: '轨道记忆',
        readOnly: '记忆只读 · 星系接入可改',
        autoRefresh: '每 15 秒自动刷新',
        updatedAt: '最近刷新 {time}',
        refresh: '刷新',
        refreshing: '刷新中…',
        loading: '读取中…',
        retry: '重试',
        legendReturn: 'e < 1：会被拉回来',
        legendEscape: 'e ≥ 1：正在飞走',
        legendDue: '到点 = 下一次回来的时刻',
        countsTotal: '共 {count} 条',
        statusOrbit: '轨道中',
        statusNebula: '星云体',
        statusTerrain: '已落地',
        statusGone: '已飞走',
        fieldQ: '热值 q',
        fieldE: '离心率 e',
        fieldVisits: '回访 {count} 次',
        dueLabel: '距下次回来',
        dueOverdue: '已到点',
        dueNebula: '碎了，等重组',
        dueLanded: '已落地',
        dueNone: '不会再回来',
        dueFar: '在外圈飘着，快飞走了',
        proofBadge: '正证据 {count}',
        proofPending: '待核 {count}',
        linksLabel: '牵连 {ids}',
        evidenceShow: '点开看证据',
        evidenceHide: '收起证据',
        evidenceEmpty: '还没有证据',
        evidenceKindUser: '原话',
        evidenceKindArtifact: '实跑/文件',
        evidenceKindSelf: '自述',
        evidenceVerified: '正证据',
        evidencePending: '待核',
        evidenceRef: '出处：{ref}',
        detailClose: '关闭',
        detailEvidence: '证据',
        detailLinks: '牵连',
        detailFragments: '碎片',
        detailHistory: '曾碎过',
        detailTrace: '想起流水',
        detailTraceSummary: '被想起 {recall} 次（主动 {manual} · 主记忆 {memory} · Nebula {nebula}）· 回访 {visits} 次',
        detailTraceNone: '还没被想起过',
        detailTradeRecent: '最近',
        detailDrag: '按住可拖 · 点一下看详情',
        emptyTitle: '轨道里还没有东西',
        emptyHint: '记下第一条之后，它会出现在这里。',
        missingTitle: '数据文件还不存在',
        missingHint: '轨道插件在第一次记录时才会创建这个文件。',
        errorTitle: '读取失败',
        emptyText: '（没有原文）',
        infinity: '∞',
        source: '数据文件',
        searchPlaceholder: '搜轨道与主记忆…',
        searchCount: '匹配 {orbit} 条轨道 · {main} 颗主记忆星',
        searchEmpty: '没有匹配的记忆',
        mainStarSection: '主记忆星（Nebula）',
        mainStarLive: '亮着',
        mainStarSuperseded: '已被取代',
        mainStarSunken: '沉底',
        mainStarGone: '已失效',
        mapTitle: '抽象地图',
        mapSubtitle: '只读草图 · 概念在同一句里和谁常挨着',
        mapOpen: '展开抽象地图',
        mapClose: '收起',
        mapStats: '{sources} 份记忆 · {nodes} 个概念 · {edges} 条共现线',
        mapDisclaimer: '一起出现只说明常挨着，不是事实，也不是证据。',
        mapLoading: '正在抽概念…',
        mapEmpty: '概念还不够多，再多记几笔就画出来了。',
        mapFocusPlaceholder: '围着哪个概念看？比如 五线',
        mapSee: '看周围',
        mapBack: '回整张图',
        mapNeighbors: '挨着谁',
        mapMissing: '图里还没长出「{term}」这个概念。',
        mapClick: '点一个词看它周围；点中心可以回到整张图。',
        mapSourceWiki: '认识',
        mapSourceDiary: '日记',
        mapSourceNote: '笔记',
        mapSourceOrbit: '轨道',
        seconds: '{count} 秒',
        minutes: '{m} 分 {s} 秒',
        hours: '{h} 小时 {m} 分',
        days: '{d} 天 {h} 小时',
      },
      en: {
        panelLabel: 'Orbit memory',
        title: 'Orbit memory',
        readOnly: 'Read-only memories · galaxy access editable',
        autoRefresh: 'Refreshes every 15 s',
        updatedAt: 'Updated {time}',
        refresh: 'Refresh',
        refreshing: 'Refreshing…',
        loading: 'Loading…',
        retry: 'Retry',
        legendReturn: 'e < 1: pulled back',
        legendEscape: 'e ≥ 1: flying away',
        legendDue: 'Due time = next return',
        countsTotal: '{count} total',
        statusOrbit: 'In orbit',
        statusNebula: 'Nebula',
        statusTerrain: 'Landed',
        statusGone: 'Escaped',
        fieldQ: 'Heat q',
        fieldE: 'Eccentricity e',
        fieldVisits: 'Visited {count}×',
        dueLabel: 'Next return in',
        dueOverdue: 'Due now',
        dueNebula: 'Shattered, waiting to re-form',
        dueLanded: 'Landed',
        dueNone: 'No return',
        dueFar: 'Drifting far out, close to escaping',
        proofBadge: '{count} proof',
        proofPending: '{count} pending',
        linksLabel: 'Linked to {ids}',
        evidenceShow: 'Show evidence',
        evidenceHide: 'Hide evidence',
        evidenceEmpty: 'No evidence yet',
        evidenceKindUser: 'Quoted words',
        evidenceKindArtifact: 'Artifact',
        evidenceKindSelf: 'Self report',
        evidenceVerified: 'verified',
        evidencePending: 'pending',
        evidenceRef: 'Source: {ref}',
        detailClose: 'Close',
        detailEvidence: 'Evidence',
        detailLinks: 'Links',
        detailFragments: 'Fragments',
        detailHistory: 'Before it shattered',
        detailTrace: 'Recall trace',
        detailTraceSummary: '{recall} recalls (active {manual} · main memory {memory} · Nebula {nebula}) · {visits} visits',
        detailTraceNone: 'Not recalled yet',
        detailTradeRecent: 'Recent',
        detailDrag: 'Drag to move · click for details',
        emptyTitle: 'Nothing in orbit yet',
        emptyHint: 'The first remembered item will show up here.',
        missingTitle: 'Data file does not exist yet',
        missingHint: 'The orbit plugin creates it with the first remembered item.',
        errorTitle: 'Could not read the file',
        emptyText: '(no text)',
        infinity: '∞',
        source: 'Data file',
        searchPlaceholder: 'Search orbit + main memory…',
        searchCount: '{orbit} orbit · {main} main stars',
        searchEmpty: 'No matching memories',
        mainStarSection: 'Main memory stars (Nebula)',
        mainStarLive: 'live',
        mainStarSuperseded: 'superseded',
        mainStarSunken: 'sunken',
        mainStarGone: 'gone',
        mapTitle: 'Abstract map',
        mapSubtitle: 'Read-only sketch · which concepts sit near each other in a sentence',
        mapOpen: 'Show abstract map',
        mapClose: 'Collapse',
        mapStats: '{sources} memories · {nodes} concepts · {edges} co-occurrence lines',
        mapDisclaimer: 'Appearing together only means they sit near each other. It is neither fact nor proof.',
        mapLoading: 'Pulling concepts out…',
        mapEmpty: 'Not enough concepts yet. A few more notes will grow the map.',
        mapFocusPlaceholder: 'Which concept? e.g. 五线',
        mapSee: 'Look around',
        mapBack: 'Whole map',
        mapNeighbors: 'Sits near',
        mapMissing: '“{term}” has not grown into this map yet.',
        mapClick: 'Click a word to look around it; click the center to return to the whole map.',
        mapSourceWiki: 'Wiki',
        mapSourceDiary: 'Diary',
        mapSourceNote: 'Notes',
        mapSourceOrbit: 'Orbit',
        seconds: '{count}s',
        minutes: '{m}m {s}s',
        hours: '{h}h {m}m',
        days: '{d}d {h}h',
      },
    };

    function dictionary() {
      return STRINGS[hostLocale()] || STRINGS.en;
    }

    function t(key, vars) {
      const table = dictionary();
      let text = table[key];
      if (text === undefined) text = STRINGS.en[key];
      if (text === undefined) return key;
      if (!vars) return text;
      return text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined ? match : String(vars[name])));
    }

    // ---------- formatting ----------

    const pad2 = (value) => String(value).padStart(2, '0');
    const FAR_RETURN_MS = 30 * 24 * 3600 * 1000;

    function formatRemaining(ms, locale) {
      let total = Math.floor(Math.max(0, ms) / 1000);
      const days = Math.floor(total / 86400);
      total -= days * 86400;
      const hours = Math.floor(total / 3600);
      total -= hours * 3600;
      const minutes = Math.floor(total / 60);
      const seconds = total - minutes * 60;
      if (days > 0) return t('days', { d: days, h: hours });
      if (hours > 0) return t('hours', { h: hours, m: pad2(minutes) });
      if (minutes > 0) return t('minutes', { m: minutes, s: pad2(seconds) });
      return t('seconds', { count: seconds });
    }

    const dueFormatters = new Map();

    function dueFormatter(locale, withYear) {
      const key = locale + (withYear ? ':y' : ':n');
      let formatter = dueFormatters.get(key);
      if (formatter === undefined) {
        try {
          formatter = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
            year: withYear ? 'numeric' : undefined,
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          });
        } catch {
          formatter = null;
        }
        dueFormatters.set(key, formatter);
      }
      return formatter;
    }

    function formatDueAt(value, locale) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
      const date = new Date(value);
      const withYear = date.getFullYear() !== new Date().getFullYear();
      const formatter = dueFormatter(locale, withYear);
      if (formatter === null) return date.toLocaleString();
      return formatter.format(date);
    }

    function formatClock(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
      const date = new Date(value);
      return pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds());
    }

    function heatText(value) {
      return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(3) : '—';
    }

    function eccentricityText(value) {
      if (typeof value !== 'number') return '—';
      if (value === Infinity) return t('infinity');
      return Number.isFinite(value) ? value.toFixed(3) : '—';
    }

    // ---------- data ----------

    function withSessionQuery(pathname, sessionId, galaxyId) {
      const params = new URLSearchParams();
      if (sessionId) params.set('session', sessionId);
      if (galaxyId) params.set('galaxy', galaxyId);
      const query = params.toString();
      return query ? pathname + '?' + query : pathname;
    }

    function bridgeUrl(sessionId, galaxyId) {
      const pathname = withSessionQuery(BRIDGE_PATH, sessionId, galaxyId);
      try {
        return new URL(pathname, document.baseURI).toString();
      } catch {
        return '/' + pathname;
      }
    }

    function accessUrl() {
      try {
        return new URL(ACCESS_PATH, document.baseURI).toString();
      } catch {
        return '/' + ACCESS_PATH;
      }
    }

    async function postGalaxyAccess(payload) {
      const response = await fetch(accessUrl(), {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body || body.ok !== true) {
        throw new Error(body && typeof body.message === 'string' && body.message !== ''
          ? body.message
          : 'HTTP ' + response.status);
      }
      return body;
    }

    function talkUrl(sessionId) {
      const pathname = withSessionQuery(LETTERS_PATH, sessionId);
      try {
        return new URL(pathname, document.baseURI).toString();
      } catch {
        return '/' + pathname;
      }
    }

    function worldUrl(sessionId, galaxyId) {
      const pathname = withSessionQuery(WORLD_PATH, sessionId, galaxyId);
      try {
        return new URL(pathname, document.baseURI).toString();
      } catch {
        return '/' + pathname;
      }
    }

    const CSS = `
.dshorb-page { height: 100%; min-height: 0; overflow-y: auto; box-sizing: border-box;
  padding: 20px 150px 28px 24px; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.5;
  font-family: inherit; }
.dshorb-inner { max-width: ${MAX_WIDTH}px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
.dshorb-head { display: flex; flex-direction: column; gap: 6px; }
.dshorb-headRow { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.dshorb-title { margin: 0; font-size: 17px; font-weight: 600; letter-spacing: .01em; color: var(--dsw-alias-label-primary); }
.dshorb-actions { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.dshorb-updated { color: var(--dsw-alias-label-tertiary); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.dshorb-refresh { appearance: none; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); border-radius: var(--dsw-radius-md); padding: 4px 11px; font: inherit;
  font-size: 12px; line-height: 1.2; cursor: pointer; transition: background 150ms ease, color 150ms ease; }
.dshorb-refresh:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dshorb-refresh:disabled { opacity: .55; cursor: default; }
.dshorb-refresh:focus-visible { outline: none; box-shadow: 0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color); }
.dshorb-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: var(--dsw-alias-label-tertiary); font-size: 11px; }
.dshorb-dot { opacity: .55; }
.dshorb-path { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11px;
  color: var(--dsw-alias-label-quaternary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshorb-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.dshorb-chip { border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); border-radius: 999px; padding: 1px 9px; font-size: 11px;
  font-variant-numeric: tabular-nums; white-space: nowrap; }
.dshorb-chipOrbit { color: var(--dsw-alias-brand-primary); }
.dshorb-chipNebula { color: var(--dsw-alias-label-primary); border-style: dashed; }
.dshorb-chipGone { color: var(--dsw-alias-label-tertiary); }
.dshorb-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; color: var(--dsw-alias-label-tertiary); font-size: 11px; }
.dshorb-banner { border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1); padding: 9px 12px; font-size: 12px; display: flex;
  align-items: center; gap: 10px; flex-wrap: wrap; }
.dshorb-bannerError { color: var(--dsw-alias-state-error-primary); }
.dshorb-bannerMain { flex: 1 1 220px; min-width: 0; }
.dshorb-bannerDetail { color: var(--dsw-alias-label-tertiary); font-size: 11px; overflow-wrap: anywhere; }
    .dshorb-searchWrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0 0 10px; }
    .dshorb-searchInput { flex: 1 1 220px; min-width: 0; height: 30px; border: 1px solid var(--dsw-alias-border-l2);
      border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
      padding: 0 10px; font: inherit; font-size: 12px; outline: none; }
    .dshorb-searchInput:focus { border-color: var(--dsw-alias-border-l3); }
    .dshorb-searchCount { font-size: 11px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }
    .dshorb-mainSection { margin-top: 10px; }
    .dshorb-mainTitle { font-size: 11px; color: var(--dsw-alias-label-tertiary); margin: 0 0 6px; letter-spacing: .02em; }
    .dshorb-mainList { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; list-style: none; }
    .dshorb-mainItem { border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md);
      background: var(--dsw-alias-bg-layer-1); padding: 7px 9px; }
    .dshorb-mainHead { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: baseline; font-size: 10px;
      color: var(--dsw-alias-label-tertiary); margin-bottom: 3px; }
    .dshorb-mainKind { color: var(--dsw-alias-label-secondary); }
    .dshorb-mainText { font-size: 12px; line-height: 1.45; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
    .dshorb-list { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; }
.dshorb-item { display: flex; flex-direction: column; gap: 0; overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2);
  border-radius: var(--dsw-radius-lg); }
.dshorb-itemSummary { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 9px 14px;
  cursor: pointer; user-select: none; outline: none; }
.dshorb-itemSummary:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dshorb-itemSummary:focus-visible { box-shadow: inset 0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color); }
.dshorb-chevron { flex: 0 0 auto; width: 12px; color: var(--dsw-alias-label-tertiary); font-size: 11px; text-align: center; }
.dshorb-sessionBadge { flex: 0 1 auto; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; padding: 0 7px; font-size: 10px;
  line-height: 17px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); }
.dshorb-preview { flex: 1 1 120px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dshorb-summaryDue { flex: 0 0 auto; font-size: 11px; font-weight: 500; white-space: nowrap; }
.dshorb-details { display: flex; flex-direction: column; gap: 8px; padding: 9px 14px 12px 34px;
  border-top: 1px solid var(--dsw-alias-border-l1); }
.dshorb-detailLabel { color: var(--dsw-alias-label-tertiary); font-size: 10px; letter-spacing: .04em; }
.dshorb-main { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; gap: 5px; }
.dshorb-itemHead { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; color: var(--dsw-alias-label-tertiary);
  font-size: 11px; font-variant-numeric: tabular-nums; }
.dshorb-id { font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dshorb-pill { border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; padding: 0 7px;
  font-size: 10px; line-height: 16px; letter-spacing: .02em; color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-1); white-space: nowrap; }
.dshorb-pillOrbit { color: var(--dsw-alias-brand-primary); }
.dshorb-pillNebula { color: var(--dsw-alias-label-primary); border-style: dashed; }
.dshorb-pillTerrain { color: var(--dsw-alias-state-business-primary); }
.dshorb-pillGone { color: var(--dsw-alias-label-tertiary); }
.dshorb-proofYes { color: var(--dsw-alias-state-business-primary); }
.dshorb-proofNo { color: var(--dsw-alias-label-tertiary); }
.dshorb-proofBtn { appearance: none; cursor: pointer; font: inherit; font-size: 10px; line-height: 16px;
  padding: 0 7px; letter-spacing: .02em; }
.dshorb-proofBtn:hover { background: var(--dsw-alias-interactive-bg-hover); border-color: var(--dsw-alias-border-l3); }
.dshorb-proofBtn:focus-visible { outline: none; box-shadow: 0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color); }
.dshorb-links { color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }
.dshorb-why { color: var(--dsw-alias-label-tertiary); font-size: 11px; overflow-wrap: anywhere; white-space: pre-wrap; }
.dshorb-evidence { margin: 2px 0 0; padding: 8px 10px; border-left: 2px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); border-radius: 0 var(--dsw-radius-md) var(--dsw-radius-md) 0;
  display: flex; flex-direction: column; gap: 7px; }
.dshorb-evidenceItem { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dshorb-evidenceHead { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; font-size: 10px;
  color: var(--dsw-alias-label-tertiary); }
.dshorb-evidenceKind { color: var(--dsw-alias-label-secondary); }
.dshorb-evidenceOk { color: var(--dsw-alias-state-business-primary); }
.dshorb-evidenceWait { color: var(--dsw-alias-state-warn-tertiary); }
.dshorb-evidenceQuote { font-size: 12px; line-height: 1.45; color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere; white-space: pre-wrap; }
.dshorb-evidenceRef { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 10px;
  color: var(--dsw-alias-label-quaternary); overflow-wrap: anywhere; }
.dshorb-evidenceEmpty { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dshorb-text { font-size: 13px; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; white-space: pre-wrap; }
.dshorb-params { display: flex; flex-wrap: wrap; gap: 3px 14px; color: var(--dsw-alias-label-tertiary);
  font-size: 11px; font-variant-numeric: tabular-nums; }
.dshorb-param strong { font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dshorb-due { flex: 0 0 auto; min-width: 118px; display: flex; flex-direction: column; align-items: flex-end; gap: 1px; text-align: right; }
.dshorb-dueLabel { color: var(--dsw-alias-label-tertiary); font-size: 10px; letter-spacing: .02em; white-space: nowrap; }
.dshorb-dueValue { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.dshorb-dueSoon { color: var(--dsw-alias-state-warn-tertiary); }
.dshorb-duePast { color: var(--dsw-alias-state-error-primary); }
.dshorb-dueNone { color: var(--dsw-alias-label-tertiary); font-weight: 500; }
.dshorb-dueFar { color: var(--dsw-alias-label-tertiary); font-weight: 500; white-space: normal; max-width: 180px; line-height: 1.35; }
.dshorb-dueAt { color: var(--dsw-alias-label-quaternary); font-size: 10px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.dshorb-summaryDue.dshorb-dueValue { font-size: 12px; }
.dshorb-summaryDue.dshorb-dueSoon { color: #f5c27a; }
.dshorb-empty { border: 1px dashed var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg);
  padding: 26px 16px; display: flex; flex-direction: column; gap: 4px; align-items: center; text-align: center; }
.dshorb-emptyTitle { color: var(--dsw-alias-label-secondary); font-size: 13px; font-weight: 500; }
.dshorb-emptyHint { color: var(--dsw-alias-label-tertiary); font-size: 12px; }
.dshsky { position: relative; overflow: hidden; height: ${SKY_HEIGHT}px; flex: 0 0 auto;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-lg);
  background:
    radial-gradient(ellipse at 50% 52%, rgba(120,150,255,.13), rgba(120,150,255,0) 68%),
    var(--dsw-alias-bg-layer-1); }
.dshsky-star { position: absolute; border-radius: 50%; background: var(--dsw-alias-label-secondary); }
.dshsky-ring { position: absolute; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 50%; }
.dshsky-sun { position: absolute; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #fff, #ffe9a8 55%, #ffb45e);
  box-shadow: 0 0 22px rgba(255,190,100,.55); }
.dshsky-sunText { position: absolute; transform: translateX(-50%); font-size: 11px;
  color: var(--dsw-alias-label-tertiary); }
.dshsky-planet { position: absolute; overflow: hidden; border-radius: 50%; will-change: left, top; }
.dshsky-snowcap { position: absolute; left: -12%; right: -12%; top: -6%; pointer-events: none;
  background: radial-gradient(ellipse at 50% 0%, rgba(255,255,255,.98) 0%, rgba(226,240,255,.9) 42%, rgba(226,240,255,0) 72%); }
.dshsky-flake { position: absolute; width: 2px; height: 2px; border-radius: 50%; background: #f2f8ff;
  box-shadow: 0 0 3px rgba(235,245,255,.9); opacity: 0; pointer-events: none; will-change: left, top, opacity; }
.dshsky-drop { position: absolute; width: 2px; height: 4px; border-radius: 50%; background: #a9dcff;
  opacity: 0; pointer-events: none; will-change: left, top, opacity; }
.dshsky-petal { position: absolute; width: 4px; height: 3px; border-radius: 65% 35% 65% 35%; background: #ffb7d0;
  box-shadow: 0 0 2px rgba(255,190,215,.8); opacity: 0; pointer-events: none; will-change: left, top, opacity; }
.dshsky-mote { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #ffe892;
  box-shadow: 0 0 5px rgba(255,225,130,.95); opacity: 0; pointer-events: none; will-change: left, top, opacity; }
.dshsky-leaf { position: absolute; width: 5px; height: 3px; border-radius: 75% 0 75% 0; background: #ffb35c;
  box-shadow: 0 0 2px rgba(255,170,90,.8); opacity: 0; pointer-events: none; will-change: left, top, opacity; }
.dshsky-label { position: absolute; transform: translate(-50%,-50%); font-size: 11px; white-space: nowrap;
  color: var(--dsw-alias-label-secondary); text-shadow: 0 0 4px var(--dsw-alias-bg-layer-1); }
.dshsky-hint { position: absolute; left: 12px; right: 12px; bottom: 7px; font-size: 11px; line-height: 14px;
  color: var(--dsw-alias-label-quaternary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dshsky-cometRing { position: absolute; border: 1px dashed var(--dsw-alias-border-l1); border-radius: 50%; opacity: .55; }
.dshsky-comet { position: absolute; border-radius: 50%; will-change: left, top; }
.dshsky-tail { position: absolute; left: 0; top: 0; border-radius: 2px; transform-origin: 0 50%;
  pointer-events: none; will-change: transform, width; }
.dshsky-moon { position: absolute; width: 3px; height: 3px; border-radius: 50%; will-change: left, top;
  box-shadow: 0 0 4px currentColor; }
.dshsky-links { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; z-index: 1; }
  .dshsky-link { stroke: #8fd3ff; stroke-opacity: .6; stroke-width: 1.25; vector-effect: non-scaling-stroke; }
  .dshsky-linkNebula { stroke: #c9a6ff; stroke-opacity: .85; stroke-width: 1.5; stroke-dasharray: 4 3; }
  .dshsky-linkCause { stroke: #ffc26e; stroke-opacity: .78; stroke-width: 1.45; }
  .dshsky-linkCorrects { stroke: #c7b3ff; stroke-opacity: .82; stroke-width: 1.35; stroke-dasharray: 2 3; }
.dshsky-star, .dshsky-ring, .dshsky-sun, .dshsky-sunText, .dshsky-label, .dshsky-hint,
.dshsky-tail, .dshsky-moon { pointer-events: none; }
.dshsky-nebula { position: absolute; border-radius: 50%; pointer-events: auto; cursor: grab; touch-action: none;
  user-select: none; -webkit-user-select: none; filter: blur(.2px); z-index: 2; will-change: left, top, transform; }
.dshsky-nebula:active { cursor: grabbing; }
.dshsky-comet { pointer-events: auto; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; z-index: 3; will-change: left, top; }
.dshsky-comet:active { cursor: grabbing; }
.dshsky-comet::before { content: ''; position: absolute; inset: -10px; border-radius: 50%; }
.dshsky-nodeActive.dshsky-nebula { box-shadow: 0 0 0 1px #c9a6ffaa, 0 0 18px #c9a6ff77; }
.dshsky-nodeActive.dshsky-comet { outline: 1px solid #ffffffcc; outline-offset: 3px; }
.dshsky-mainStar { position: absolute; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; padding: 0; border: 0;
  border-radius: 50%; opacity: .78; cursor: pointer; z-index: 1; pointer-events: auto; will-change: left, top; }
.dshsky-mainStar:hover { opacity: 1; }
.dshsky-mainStarPinned { width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; opacity: 1; }
.dshsky-mainStarGone { opacity: .28; filter: grayscale(.8); }
.dshsky-mainStarActive { outline: 1px solid #ffffffcc; outline-offset: 3px; opacity: 1; }
.dshsky-nodeActive.dshsky-mainStar { outline: 1px solid #ffffffcc; outline-offset: 3px; opacity: 1; }
.dshsky-ageRing { position: absolute; border: 1px dashed rgba(176, 204, 255, .12); border-radius: 50%;
  pointer-events: none; z-index: 0; }
.dshsky-ageRingNew { border-color: rgba(176, 204, 255, .20); }
.dshsky-timeBand { position: absolute; left: 10px; right: 10px; bottom: 28px; height: 58px; z-index: 4;
  box-sizing: border-box; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1); box-shadow: 0 2px 10px rgba(0, 0, 0, .16); overflow: hidden; }
.dshsky-timeTitle { position: absolute; left: 8px; top: 3px; max-width: 47%; overflow: hidden; white-space: nowrap;
  text-overflow: ellipsis; font-size: 9px; letter-spacing: .04em;
  color: var(--dsw-alias-label-tertiary); pointer-events: none; }
.dshsky-timeHead { position: absolute; right: 7px; top: 1px; display: flex; align-items: center; gap: 4px; z-index: 3; }
.dshsky-timeCount { font-size: 9px; letter-spacing: .02em; white-space: nowrap;
  color: var(--dsw-alias-label-quaternary); pointer-events: none; font-variant-numeric: tabular-nums; }
.dshsky-timeScrub { width: 86px; height: 12px; margin: 0; padding: 0; cursor: pointer; accent-color: #8fd3ff; }
.dshsky-timeReset { height: 15px; padding: 0 5px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px;
  background: transparent; color: var(--dsw-alias-label-tertiary); font-size: 8.5px; line-height: 13px; cursor: pointer; }
.dshsky-timeReset:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-tertiary); }
.dshsky-timePlot { position: absolute; left: 16px; right: 16px; top: 0; bottom: 0; }
.dshsky-timeAxis { position: absolute; left: 0; right: 0; top: 29px; height: 1px;
  background: var(--dsw-alias-border-l2); pointer-events: none; }
.dshsky-timeTick { position: absolute; top: 29px; width: 1px; height: 5px;
  background: var(--dsw-alias-label-quaternary); opacity: .6; pointer-events: none; }
.dshsky-timeTickLabel { position: absolute; top: 40px; transform: translateX(-50%); font-size: 8.5px;
  color: var(--dsw-alias-label-quaternary); white-space: nowrap; font-variant-numeric: tabular-nums; pointer-events: none; }
.dshsky-timeTickFirst { transform: none; }
.dshsky-timeTickLast { transform: translateX(-100%); }
.dshsky-timeDot { position: absolute; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; padding: 0;
  border: 1px solid transparent; border-radius: 50%; cursor: pointer; z-index: 2; opacity: .88;
  transition: transform .12s ease, opacity .12s ease; }
.dshsky-timeDot:hover { transform: scale(1.55); opacity: 1; z-index: 6; }
.dshsky-timeDotGone { opacity: .3 !important; filter: grayscale(.7); }
.dshsky-timeDotPast { opacity: .12 !important; filter: grayscale(.7); }
.dshsky-timeCut { position: absolute; top: 17px; bottom: 1px; width: 1px; margin-left: -.5px; pointer-events: none; z-index: 3;
  background: rgba(255, 255, 255, .65); box-shadow: 0 0 7px rgba(143, 211, 255, .85); }
.dshsky-pastDim { opacity: .10 !important; filter: saturate(.3); }
.dshsky-timeOrbit { width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 1.5px; transform: rotate(45deg); }
.dshsky-timeOrbit:hover { transform: rotate(45deg) scale(1.55); }
.dshsky-timeMainPinned { width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; opacity: 1; }
.dshsky-timeActive { outline: 1px solid #ffffffcc; outline-offset: 2px; opacity: 1; z-index: 7; }
.dshsky-cometBadge { position: absolute; padding: 0 4px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-tertiary); font-size: 9px; line-height: 13px;
  font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none; }
.dshsky-cometBadgeProof { color: var(--dsw-alias-state-business-primary); }
.dshsky-detail { position: absolute; right: 10px; top: 10px; width: min(310px, 52%); max-height: calc(100% - 54px);
  overflow-y: auto; z-index: 8; box-sizing: border-box; padding: 10px 11px; display: flex; flex-direction: column; gap: 6px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-2); box-shadow: 0 8px 24px rgba(0,0,0,.28);
  color: var(--dsw-alias-label-primary); cursor: default; text-align: left; }
.dshsky-detail[hidden] { display: none; }
.dshsky-detailHead { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; font-size: 11px;
  color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.dshsky-detailTitle { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; min-width: 0; }
.dshsky-detailClose { appearance: none; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); border-radius: 999px; padding: 0 7px; font: inherit; font-size: 10px;
  line-height: 17px; cursor: pointer; white-space: nowrap; }
.dshsky-detailClose:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dshsky-detailText { font-size: 12px; line-height: 1.45; color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere; white-space: pre-wrap; }
.dshsky-detailWhy { font-size: 10px; line-height: 1.4; color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere; white-space: pre-wrap; }
.dshsky-detailMeta { display: flex; flex-wrap: wrap; gap: 3px 10px; font-size: 10px;
  color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.dshsky-detailSection { border-top: 1px solid var(--dsw-alias-border-l1); padding-top: 5px; display: flex;
  flex-direction: column; gap: 4px; }
.dshsky-detailSectionTitle { font-size: 10px; color: var(--dsw-alias-label-tertiary); letter-spacing: .03em; }
  .dshsky-detailLinks { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; }
  .dshsky-detailLinkRow { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; max-width: 100%; }
  .dshsky-detailLinkWhy { font-size: 10px; line-height: 1.45; color: var(--dsw-alias-label-secondary);
    overflow-wrap: anywhere; white-space: pre-wrap; padding-left: 2px; }
  .dshsky-detailLinkCause { border-color: rgba(255, 183, 94, .62); color: #ffc26e; }
  .dshsky-detailLinkCorrects { border-color: rgba(185, 156, 255, .62); color: #c7b3ff; }
.dshsky-detailLink { border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  border-radius: 999px; padding: 0 7px; font-size: 10px; line-height: 17px; color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums; white-space: nowrap; }
.dshsky-detailEv { display: flex; flex-direction: column; gap: 1px; }
.dshsky-detailEvHead { display: flex; flex-wrap: wrap; gap: 4px 6px; font-size: 10px; color: var(--dsw-alias-label-tertiary); }
.dshsky-detailEvQuote { font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere; white-space: pre-wrap; }
.dshsky-detailEvRef { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 9px;
  color: var(--dsw-alias-label-quaternary); overflow-wrap: anywhere; }
.dshsky-detailFragments { display: flex; flex-wrap: wrap; gap: 4px; }
.dshsky-detailFragment { border: 1px dashed var(--dsw-alias-border-l2); border-radius: 4px; padding: 1px 5px;
  font-size: 10px; line-height: 1.35; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1);
  overflow-wrap: anywhere; }
.dshsky-detailHistory { display: flex; flex-direction: column; gap: 1px; padding-left: 6px;
  border-left: 2px solid var(--dsw-alias-border-l2); }
.dshsky-detailHistoryText { font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere; white-space: pre-wrap; }
.dshsky-detailSpiral { display: flex; flex-direction: column; gap: 5px; }
.dshsky-spiralRing { display: flex; flex-direction: column; gap: 2px; padding: 3px 0 4px 8px;
  border-left: 2px solid rgba(255, 183, 94, .62); }
.dshsky-spiralRing:first-child { border-left-color: #ffc26e; }
.dshsky-spiralRingHead { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 7px; font-size: 10px;
  color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.dshsky-spiralRingNo { color: #ffc26e; font-weight: 600; }
.dshsky-spiralRingWhy { font-size: 10px; line-height: 1.4; color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere; white-space: pre-wrap; }
.dshsky-spiralRingText { font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere; white-space: pre-wrap; }
.dshsky-spiralRingText::before { content: '↳ '; color: var(--dsw-alias-label-quaternary); }
.dshsky-detailTraceSummary { font-size: 10px; line-height: 1.4; color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums; }
.dshsky-detailTrace { display: flex; flex-direction: column; gap: 3px; }
.dshsky-detailTraceRow { display: flex; flex-wrap: wrap; gap: 2px 6px; font-size: 10px; line-height: 1.35; }
.dshsky-detailTraceTime { color: var(--dsw-alias-label-quaternary); font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 9px; white-space: nowrap; }
.dshsky-detailTraceKind { color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dshsky-detailTraceNote { color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }
.dshmap-panel { border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-alias-bg-layer-1); padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; }
.dshmap-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dshmap-title { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.dshmap-subtitle { font-size: 11px; color: var(--dsw-alias-label-tertiary); flex: 1 1 220px; min-width: 0; }
.dshmap-btn { appearance: none; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); border-radius: var(--dsw-radius-md, 8px); padding: 3px 9px; font: inherit;
  font-size: 11px; line-height: 1.35; cursor: pointer; transition: background 150ms ease, color 150ms ease; }
.dshmap-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dshmap-btn:focus-visible, .dshmap-input:focus-visible { outline: none; box-shadow: 0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color); }
.dshmap-body { display: flex; flex-direction: column; gap: 8px; }
.dshmap-meta { display: flex; gap: 4px 12px; flex-wrap: wrap; align-items: center; color: var(--dsw-alias-label-tertiary);
  font-size: 11px; font-variant-numeric: tabular-nums; }
.dshmap-form { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.dshmap-input { flex: 1 1 190px; min-width: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); padding: 4px 9px; font: inherit; font-size: 12px; }
.dshmap-input::placeholder { color: var(--dsw-alias-label-quaternary); }
.dshmap-canvas { overflow-x: auto; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md, 8px);
  background: radial-gradient(ellipse at 28% 20%, rgba(125,211,252,.08), transparent 50%),
    radial-gradient(ellipse at 76% 76%, rgba(196,181,253,.08), transparent 48%), var(--dsw-alias-bg-layer-2); }
.dshmap-svg { display: block; width: 100%; min-width: 560px; height: auto; user-select: none; }
.dshmap-edge { stroke: var(--dsw-alias-label-tertiary); stroke-width: 1; vector-effect: non-scaling-stroke; }
.dshmap-node { cursor: pointer; stroke: var(--dsw-alias-bg-layer-1); stroke-width: 1.5; transition: opacity 140ms ease; }
.dshmap-node:hover { stroke: var(--dsw-alias-label-primary); stroke-width: 2; }
.dshmap-wiki { fill: #7dd3fc; }
.dshmap-diary { fill: #fbbf24; }
.dshmap-note { fill: #86efac; }
.dshmap-orbit { fill: #c4b5fd; }
.dshmap-center { stroke: var(--dsw-alias-label-primary); stroke-width: 2.6; }
.dshmap-label { fill: var(--dsw-alias-label-secondary); font-size: 11px; text-anchor: middle; pointer-events: none;
  paint-order: stroke; stroke: var(--dsw-alias-bg-layer-1); stroke-width: 3px; stroke-linejoin: round; }
.dshmap-labelFocus { fill: var(--dsw-alias-label-primary); font-weight: 600; font-size: 12px; }
.dshmap-legend { display: flex; gap: 4px 10px; flex-wrap: wrap; align-items: center; font-size: 10px; color: var(--dsw-alias-label-tertiary); }
.dshmap-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 3px; vertical-align: 0; }
.dshmap-note-text { color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 1.45; }
.dshmap-focusLine { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.45; }
.dshmap-neighbors { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
.dshmap-neighbor { appearance: none; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); border-radius: 999px; padding: 2px 8px; font: inherit; font-size: 11px;
  cursor: pointer; white-space: nowrap; }
.dshmap-neighbor:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.dshmap-neighbor b { font-weight: 600; color: var(--dsw-alias-label-primary); }
.dshmap-neighbor span { margin-left: 4px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
@media (max-width: 900px) { .dshorb-page { padding: 16px 16px calc(16px + env(safe-area-inset-bottom)); } }
@media (max-width: 560px) {
  .dshorb-page { padding: 14px 12px calc(14px + env(safe-area-inset-bottom)); }
  .dshorb-due { align-items: flex-start; text-align: left; min-width: 0; flex-direction: row; flex-wrap: wrap;
    align-items: baseline; gap: 2px 8px; }
  .dshsky-hint { left: 8px; right: 8px; font-size: 10px; line-height: 1.25; max-height: 42px; overflow: hidden; }
  .dshsky-label { font-size: 10px; }
  .dshsky-cometBadge { font-size: 8px; line-height: 12px; padding: 0 3px; }
  .dshsky-timeTitle { display: none; }
  .dshsky-timeScrub { width: 76px; }
  .dshsky-timeReset { display: none; }
  .dshsky-detail { left: 8px; right: 8px; top: auto; bottom: 38px; width: auto; max-height: 50%; }
  .dshmap-subtitle { display: none; }
}
.dshgal-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.24)); border-radius: 10px; }
.dshgal-summary { flex: 1 1 260px; min-width: 0; }
.dshgal-name { font-weight: 600; }
.dshgal-muted { opacity: .68; font-size: 12px; }
.dshgal-btn { cursor: pointer; padding: 5px 10px; border-radius: 8px; font: inherit;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: transparent; color: inherit; }
.dshgal-btnPrimary { border-color: rgba(121, 105, 230, .6); background: rgba(121, 105, 230, .12); }
.dshgal-btn:disabled { cursor: default; opacity: .45; }
.dshgal-panel { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 10px;
  background: rgba(128,128,128,.06); border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.2)); }
.dshgal-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dshgal-section { font-size: 12px; font-weight: 600; opacity: .86; margin-top: 2px; }
.dshgal-list { display: flex; flex-direction: column; gap: 6px; }
.dshgal-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,.10); }
.dshgal-itemCurrent { border-color: rgba(121, 105, 230, .55); background: rgba(121, 105, 230, .08); }
.dshgal-itemInfo { min-width: 0; flex: 1 1 auto; }
.dshgal-badge { display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 999px; font-size: 11px; background: rgba(121, 105, 230, .24); }
.dshgal-field { display: flex; flex-direction: column; gap: 3px; flex: 1 1 180px; min-width: 140px; font-size: 12px; }
.dshgal-input, .dshgal-select { width: 100%; box-sizing: border-box; padding: 6px 8px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28)); background: transparent; color: inherit; font: inherit; }
.dshgal-select option { color: #222; background: #fff; }
.dshgal-error { color: #c44; font-size: 12px; }
.dshgal-note { font-size: 12px; opacity: .72; line-height: 1.55; }
.dshtalk-wrap { display: flex; flex-direction: column; gap: 14px; padding: 16px 18px; border-radius: 16px;
  border: 1px solid rgba(145,132,255,.28); color: inherit;
  background: radial-gradient(circle at 92% 4%, rgba(145,120,255,.13), transparent 34%), radial-gradient(circle at 4% 100%, rgba(255,188,105,.06), transparent 36%), rgba(128,128,128,.035);
  box-shadow: 0 8px 28px rgba(25,20,70,.10); }
.dshtalk-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px 16px; }
.dshtalk-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.dshtalk-star { width: 34px; height: 34px; flex: none; display: grid; place-items: center; border-radius: 50%; font-size: 17px; color: #ffe0a3;
  background: radial-gradient(circle at 38% 34%, rgba(255,244,206,.34), rgba(232,164,92,.10) 55%, transparent 74%); box-shadow: inset 0 0 0 1px rgba(255,205,135,.27), 0 0 18px rgba(232,164,92,.15); }
.dshtalk-title { font-size: 16px; font-weight: 650; letter-spacing: .04em; line-height: 1.35; }
.dshtalk-sub { font-size: 11px; opacity: .62; margin-top: 2px; line-height: 1.45; overflow-wrap: anywhere; }
.dshtalk-counts { display: flex; flex-wrap: wrap; gap: 6px; }
.dshtalk-pill { display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px; font-size: 11px; line-height: 1.55;
  border: 1px solid rgba(128,128,128,.20); background: rgba(128,128,128,.07); white-space: nowrap; font-variant-numeric: tabular-nums; }
.dshtalk-pill.has-wait { color: #ffd38a; border-color: rgba(255,190,110,.30); background: rgba(232,164,92,.09); }
.dshtalk-tabs { display: flex; gap: 4px; padding: 4px; border-radius: 11px; background: rgba(0,0,0,.15); border: 1px solid rgba(128,128,128,.16); width: fit-content; max-width: 100%; overflow-x: auto; }
.dshtalk-tab { appearance: none; -webkit-appearance: none; border: 0; background: transparent; color: inherit; cursor: pointer; font: inherit; font-size: 13px; font-weight: 600;
  display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border-radius: 8px; white-space: nowrap; opacity: .64; transition: background .16s ease, opacity .16s ease, box-shadow .16s ease; }
.dshtalk-tab:hover { opacity: 1; background: rgba(128,128,128,.08); }
.dshtalk-tab.is-active { opacity: 1; color: #f1edff; background: linear-gradient(135deg, rgba(139,124,246,.32), rgba(118,101,235,.18)); box-shadow: inset 0 0 0 1px rgba(167,154,255,.23), 0 2px 10px rgba(30,20,90,.13); }
.dshtalk-tab:focus-visible, .dshtalk-threadTab:focus-visible, .dshtalk-wrap button:focus-visible { outline: 2px solid #9b8df5; outline-offset: 2px; }
.dshtalk-tabBadge { display: inline-grid; place-items: center; min-width: 17px; height: 17px; padding: 0 4px; box-sizing: border-box; border-radius: 999px; font-size: 10px; color: #2a1a08; background: #ffd38a; }
.dshtalk-pane { display: flex; flex-direction: column; gap: 12px; }
.dshtalk-readonly { font-size: 11px; line-height: 1.6; padding: 7px 11px; border-radius: 9px; border: 1px dashed rgba(128,128,128,.26); background: rgba(128,128,128,.045); opacity: .82; overflow-wrap: anywhere; }
.dshtalk-sectionTitle { font-size: 12px; font-weight: 650; opacity: .70; letter-spacing: .03em; margin-top: 2px; line-height: 1.5; }
.dshtalk-feed { display: flex; flex-direction: column; gap: 8px; }
.dshtalk-post { display: flex; flex-direction: column; gap: 5px; padding: 10px 12px; border-radius: 11px; border: 1px solid rgba(128,128,128,.17); background: rgba(128,128,128,.04); }
.dshtalk-postHead { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 8px; }
.dshtalk-author { font-size: 12px; font-weight: 650; color: #bfb2ff; }
.dshtalk-mine { font-size: 10px; line-height: 1.5; padding: 1px 6px; border-radius: 999px; color: #ffd38a; background: rgba(232,164,92,.11); border: 1px solid rgba(255,190,110,.16); }
.dshtalk-time { margin-left: auto; font-size: 10px; opacity: .46; white-space: nowrap; font-variant-numeric: tabular-nums; }
.dshtalk-text { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; line-height: 1.68; }
.dshtalk-starRow { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 9px; padding-top: 7px; margin-top: 1px; border-top: 1px dashed rgba(128,128,128,.17); font-size: 11px; line-height: 1.5; }
.dshtalk-starTotal { font-weight: 650; color: #ffd38a; white-space: nowrap; }
.dshtalk-starBreak { opacity: .57; overflow-wrap: anywhere; }
.dshtalk-roster { padding: 10px 12px; border-radius: 11px; border: 1px solid rgba(128,128,128,.17); background: rgba(128,128,128,.03); font-size: 12px; line-height: 1.65; overflow-wrap: anywhere; }
.dshtalk-empty { display: flex; flex-direction: column; align-items: center; gap: 9px; padding: 16px 14px; text-align: center; border: 1px dashed rgba(128,128,128,.27); border-radius: 11px; font-size: 12px; line-height: 1.65; opacity: .72; }
.dshtalk-quota { display: flex; flex-direction: column; gap: 6px; padding: 11px 13px; border-radius: 12px; border: 1px solid rgba(255,190,110,.18);
  background: radial-gradient(circle at 100% 0, rgba(255,190,110,.08), transparent 46%), rgba(232,164,92,.035); }
.dshtalk-quotaTitle { font-size: 12px; font-weight: 650; color: #ffd9a4; line-height: 1.5; font-variant-numeric: tabular-nums; }
.dshtalk-quotaBar { height: 4px; border-radius: 999px; overflow: hidden; background: rgba(128,128,128,.16); }
.dshtalk-quotaFill { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg,#e8a45c,#ffe1a8); transition: width .25s ease; }
.dshtalk-threads { display: flex; flex-wrap: wrap; gap: 8px; }
.dshtalk-threadTab { appearance: none; -webkit-appearance: none; cursor: pointer; color: inherit; font: inherit; text-align: left; display: flex; flex-direction: column; gap: 2px; max-width: 220px; padding: 8px 11px; border-radius: 10px; position: relative;
  border: 1px solid rgba(128,128,128,.20); background: rgba(128,128,128,.045); transition: border-color .16s ease, background .16s ease; }
.dshtalk-threadTab:hover { border-color: rgba(154,140,250,.46); }
.dshtalk-threadTab.is-active { border-color: rgba(154,140,250,.62); background: rgba(139,124,246,.11); }
.dshtalk-threadName { font-size: 12px; font-weight: 650; line-height: 1.45; overflow-wrap: anywhere; }
.dshtalk-threadLast { font-size: 10px; opacity: .48; line-height: 1.45; max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshtalk-wait { position: absolute; top: -7px; right: -5px; padding: 0 5px; border-radius: 999px; font-size: 9px; line-height: 1.6; color: #2a1a08; background: #ffd38a; box-shadow: 0 1px 5px rgba(0,0,0,.16); }
.dshtalk-thread { display: flex; flex-direction: column; gap: 9px; padding: 12px; border-radius: 12px; border: 1px solid rgba(128,128,128,.17); background: rgba(128,128,128,.028); }
.dshtalk-threadHead { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; font-weight: 650; line-height: 1.5; }
.dshtalk-status { font-size: 10px; font-weight: 400; padding: 1px 7px; border-radius: 999px; opacity: .72; background: rgba(128,128,128,.13); }
.dshtalk-messages { display: flex; flex-direction: column; gap: 8px; }
.dshtalk-msg { display: flex; flex-direction: column; gap: 4px; max-width: min(86%, 680px); padding: 9px 12px; border-radius: 12px; border: 1px solid rgba(128,128,128,.17); }
.dshtalk-msgIn { align-self: flex-start; border-color: rgba(116,198,157,.24); background: rgba(116,198,157,.055); border-top-left-radius: 4px; }
.dshtalk-msgOut { align-self: flex-end; border-color: rgba(139,124,246,.27); background: rgba(139,124,246,.075); border-top-right-radius: 4px; }
.dshtalk-msgMeta { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 10px; opacity: .54; line-height: 1.5; }
.dshtalk-msgIn .dshtalk-msgMeta { color: #8ed6b1; }
.dshtalk-msgOut .dshtalk-msgMeta { color: #bfb2ff; }
.dshtalk-replied { font-size: 10px; opacity: .5; line-height: 1.45; }
.dshtalk-foot { font-size: 11px; line-height: 1.68; opacity: .52; padding: 1px 2px 0; }
@media (max-width: 620px) {
  .dshtalk-wrap { padding: 13px 12px; gap: 11px; }
  .dshtalk-msg { max-width: 96%; }
  .dshtalk-tab { padding: 7px 10px; }
  .dshtalk-time { margin-left: 0; }
}

.dshuniv { display: flex; flex-direction: column; gap: 14px; }
.dshuniv-hero { position: relative; overflow: hidden; padding: 20px 22px 18px; border-radius: 16px;
  border: 1px solid rgba(128,128,128,.24);
  background: radial-gradient(circle at 88% 14%, rgba(139,124,246,.22), transparent 38%), radial-gradient(circle at 12% 120%, rgba(82,166,255,.12), transparent 46%), rgba(128,128,128,.05); }
.dshuniv-kicker { font-size: 11px; letter-spacing: .18em; color: #a99bf5; font-weight: 600; margin-bottom: 4px; }
.dshuniv-title { margin: 0; font-size: 22px; line-height: 1.3; font-weight: 650; letter-spacing: .01em; }
.dshuniv-counts { margin-top: 5px; font-size: 13px; color: var(--dsw-alias-label-secondary, inherit); font-variant-numeric: tabular-nums; opacity: .86; }
.dshuniv-lead { margin-top: 9px; max-width: 620px; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-tertiary, inherit); }
.dshuniv-lock { margin-top: 10px; padding: 8px 10px; border-radius: 8px; font-size: 12px; line-height: 1.6;
  background: rgba(232,164,92,.10); border: 1px solid rgba(232,164,92,.26); color: #d9a25d; }
.dshuniv-here { font-size: 11px; color: #e9b86e; white-space: nowrap; }
.dshuniv-sigil { display: flex; align-items: center; gap: 9px; height: 32px; padding: 0 2px; }
.dshuniv-sigilStar { display: block; width: 8px; height: 8px; border-radius: 50%; flex: none;
  background: #b7a9ff; box-shadow: 0 0 10px 2px rgba(155,141,245,.55); }
.dshuniv-sigilStar:nth-child(2) { background: #ffd38a; box-shadow: 0 0 10px 2px rgba(255,196,110,.48); }
.dshuniv-sigilStar:nth-child(3) { background: #8fd8ff; box-shadow: 0 0 10px 2px rgba(112,196,255,.50); }
.dshuniv-sigilStar:nth-child(4) { background: #ff9fc8; box-shadow: 0 0 10px 2px rgba(255,143,194,.46); }
.dshuniv-sigilStar:nth-child(n+5) { background: #a9e8c8; box-shadow: 0 0 9px 1px rgba(142,224,185,.42); }
.dshuniv-sigil-single .dshuniv-sigilStar { width: 15px; height: 15px; box-shadow: 0 0 16px 4px rgba(155,141,245,.55); }
.dshuniv-sigil-binary { gap: 5px; }
.dshuniv-sigil-binary .dshuniv-sigilStar { width: 13px; height: 13px; }
.dshuniv-empty { padding: 26px 18px; text-align: center; border: 1px dashed rgba(128,128,128,.32); border-radius: 14px;
  font-size: 13px; color: var(--dsw-alias-label-secondary, inherit); }
.dshuniv-note { font-size: 11px; line-height: 1.6; opacity: .58; padding: 0 2px; }
.dshuniv-detailBar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.dshuniv-back { appearance: none; cursor: pointer; padding: 5px 11px; border-radius: 8px; font: inherit; color: inherit;
  border: 1px solid rgba(128,128,128,.30); background: rgba(128,128,128,.07); }
.dshuniv-back:hover { border-color: rgba(149,134,255,.62); background: rgba(139,124,246,.10); }
.dshuniv-back:focus-visible { outline: 2px solid #9b8df5; outline-offset: 2px; }
.dshuniv-crumb { font-size: 12px; opacity: .68; }
.dshuniv-detailHead { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 14px 16px; border-radius: 14px;
  border: 1px solid rgba(128,128,128,.24);
  background: radial-gradient(circle at 92% 10%, rgba(139,124,246,.20), transparent 38%), rgba(128,128,128,.045); }
.dshuniv-detailInfo { flex: 1 1 280px; min-width: 0; }
.dshuniv-detailKicker { font-size: 11px; letter-spacing: .06em; color: #b7a9ff; margin-bottom: 2px; }
.dshuniv-detailName { font-size: 18px; font-weight: 650; line-height: 1.4; overflow-wrap: anywhere; }
.dshuniv-detailStars { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
.dshuniv-starPill { display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px; border-radius: 999px; font-size: 12px;
  background: rgba(128,128,128,.11); border: 1px solid rgba(128,128,128,.22); }
.dshuniv-starPill::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #b7a9ff; box-shadow: 0 0 7px rgba(155,141,245,.6); }
.dshuniv-detailMeta { margin-top: 7px; font-size: 12px; line-height: 1.55; opacity: .68; overflow-wrap: anywhere; }
.dshuniv-stage { position: relative; isolation: isolate; overflow: hidden; display: flex; flex-direction: column; gap: 8px; min-height: 318px; padding: 18px 22px 22px; border-radius: 28px; color: #ece9ff;
  border: 1.5px solid rgba(164,149,255,.36);
  background: radial-gradient(ellipse at 18% 26%, rgba(87,70,177,.36), transparent 44%), radial-gradient(ellipse at 86% 78%, rgba(48,126,184,.18), transparent 46%), radial-gradient(circle at 55% 46%, rgba(159,141,255,.10), transparent 35%), linear-gradient(155deg, #191631 0%, #121126 52%, #15142d 100%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.065), inset 0 0 42px rgba(106,88,211,.07), 0 14px 36px rgba(18,13,55,.20);
  transition: min-height .38s ease, padding .38s ease; }
.dshuniv-stage::before { content: ''; position: absolute; inset: 9px; z-index: 0; border-radius: 21px; pointer-events: none;
  border: 1px solid rgba(185,173,255,.105); box-shadow: inset 0 0 30px rgba(152,135,255,.035); }
.dshuniv-stage.has-selected { min-height: 374px; padding-bottom: 18px; }
.dshuniv-stageHead { position: relative; z-index: 3; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 14px; }
.dshuniv-stageKicker { font-size: 11px; font-weight: 600; letter-spacing: .18em; color: #b9adff; line-height: 1.5; }
.dshuniv-stageHint { font-size: 11px; line-height: 1.5; opacity: .55; letter-spacing: .02em; }
.dshuniv-stageSky { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }
.dshuniv-stageSky::before { content: ''; position: absolute; inset: 0;
  background-image: radial-gradient(circle at 16% 62%, rgba(193,183,255,.22) 0 1px, transparent 1.5px), radial-gradient(circle at 74% 28%, rgba(193,183,255,.16) 0 1.2px, transparent 1.8px), radial-gradient(circle at 47% 84%, rgba(193,183,255,.14) 0 1px, transparent 1.5px); background-size: 173px 151px, 211px 197px, 137px 163px; }
.dshuniv-stageSky i { position: absolute; width: var(--speck-size, 1px); height: var(--speck-size, 1px); border-radius: 50%; background: #e6e0ff; opacity: .35; box-shadow: 0 0 6px rgba(190,180,255,.65); animation: dshTwinkle 4.8s ease-in-out infinite; animation-delay: var(--speck-delay, 0s); }
@keyframes dshTwinkle { 0%, 100% { opacity: .16; transform: scale(.82); } 50% { opacity: .82; transform: scale(1.18); } }
@keyframes dshFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@keyframes dshOrbit { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
.dshuniv-worlds { position: relative; z-index: 2; flex: 1 1 auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 20px 28px; padding: 22px 18px 16px; transition: gap .35s ease, padding .35s ease; }
.dshuniv-worlds.is-focus { gap: 12px 18px; padding-top: 38px; padding-bottom: 32px; }
.dshuniv-worldSlot { display: flex; align-items: center; justify-content: center; min-width: 0; }
.dshuniv-world { --world-hue: 38; position: relative; appearance: none; -webkit-appearance: none; border: 0; background: transparent; color: #ece9ff; font: inherit; cursor: pointer;
  display: flex; flex-direction: column; align-items: center; gap: 3px; min-width: 166px; max-width: 218px; padding: 4px 10px 6px; border-radius: 22px; text-align: center;
  transform: scale(1); opacity: 1; filter: saturate(1); transform-origin: center center;
  transition: transform .38s cubic-bezier(.2,.8,.2,1), opacity .32s ease, filter .32s ease; }
.dshuniv-world:hover:not(:disabled):not(.is-selected) { transform: translateY(-4px) scale(1.035); }
.dshuniv-world:focus-visible { outline: 2px solid hsl(var(--world-hue), 90%, 76%); outline-offset: 3px; }
.dshuniv-world:disabled { cursor: default; opacity: .66; }
.dshuniv-world.is-selected { transform: scale(1.34); z-index: 4; }
.dshuniv-world.is-dim { transform: scale(.80); opacity: .36; filter: saturate(.5); }
.dshuniv-world.is-dim:hover:not(:disabled) { opacity: .9; filter: saturate(.9); transform: scale(.93); }
.dshuniv-worldArt { position: relative; display: grid; place-items: center; width: 164px; height: 164px; flex: none; animation: dshFloat 6.4s ease-in-out infinite; }
.dshuniv-worldSlot:nth-child(2n) .dshuniv-worldArt { animation-delay: -2.1s; animation-duration: 7.2s; }
.dshuniv-worldSlot:nth-child(3n) .dshuniv-worldArt { animation-delay: -4.1s; animation-duration: 6.9s; }
.dshuniv-worldGlow { position: absolute; inset: 14px; border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle at 45% 43%, hsla(var(--world-hue), 96%, 82%, .32), hsla(var(--world-hue), 86%, 64%, .12) 42%, transparent 72%); filter: blur(3px); transition: opacity .3s ease; }
.dshuniv-world.is-selected .dshuniv-worldGlow { opacity: 1; filter: blur(1px); background: radial-gradient(circle at 45% 43%, hsla(var(--world-hue), 96%, 84%, .43), hsla(var(--world-hue), 88%, 66%, .17) 44%, transparent 74%); }
.dshuniv-worldRings { position: absolute; inset: 4px; display: block; border-radius: 50%; pointer-events: none; animation: dshOrbit 38s linear infinite; }
.dshuniv-worldRings i { position: absolute; display: block; box-sizing: border-box; border-radius: 50%; border: 1px solid hsla(var(--world-hue), 92%, 79%, .30); box-shadow: 0 0 7px hsla(var(--world-hue), 88%, 70%, .07); }
.dshuniv-ringOne { inset: 5px 14px 7px 13px; transform: rotate(-28deg); border-color: hsla(var(--world-hue), 96%, 82%, .44) !important; }
.dshuniv-ringTwo { inset: 22px 1px 20px 3px; transform: rotate(32deg); border-color: hsla(var(--world-hue), 92%, 79%, .25) !important; }
.dshuniv-ringThree { inset: 37px 22px 34px 24px; transform: rotate(-8deg); border-style: dashed !important; border-color: hsla(var(--world-hue), 92%, 82%, .24) !important; }
.dshuniv-worldPetals { position: absolute; inset: 16px; display: block; border-radius: 50%; pointer-events: none; }
.dshuniv-worldPetals i { position: absolute; left: 50%; top: 50%; width: 41px; height: 41px; margin: -20.5px; border-radius: 50%; box-sizing: border-box;
  border: 1px solid hsla(var(--world-hue), 92%, 82%, .26);
  background: radial-gradient(circle at 36% 30%, hsla(var(--world-hue), 98%, 91%, .70), hsla(var(--world-hue), 86%, 68%, .34) 42%, hsla(var(--world-hue), 78%, 48%, .10) 67%, transparent 73%);
  box-shadow: inset 0 0 8px hsla(var(--world-hue), 90%, 75%, .28), 0 0 13px hsla(var(--world-hue), 88%, 64%, .14); }
.dshuniv-worldPetals i:nth-child(1) { transform: rotate(-18deg) translate(30px) rotate(18deg); }
.dshuniv-worldPetals i:nth-child(2) { transform: rotate(38deg) translate(32px) rotate(-38deg); }
.dshuniv-worldPetals i:nth-child(3) { transform: rotate(96deg) translate(29px) rotate(-96deg); }
.dshuniv-worldPetals i:nth-child(4) { transform: rotate(156deg) translate(32px) rotate(-156deg); }
.dshuniv-worldPetals i:nth-child(5) { transform: rotate(216deg) translate(29px) rotate(-216deg); }
.dshuniv-worldPetals i:nth-child(6) { transform: rotate(274deg) translate(31px) rotate(-274deg); }
.dshuniv-worldHeart { position: absolute; width: 52px; height: 52px; border-radius: 50%; pointer-events: none; border: 1px solid hsla(var(--world-hue), 100%, 86%, .52); box-shadow: 0 0 18px hsla(var(--world-hue), 95%, 72%, .26), inset 0 0 13px hsla(var(--world-hue), 95%, 72%, .13); }
.dshuniv-worldSeed { position: absolute; width: 10px; height: 10px; border-radius: 50%; background: hsl(var(--world-hue), 82%, 82%); box-shadow: 0 0 12px hsla(var(--world-hue), 92%, 72%, .8); }
.dshuniv-worldStars { position: absolute; left: 50%; top: 50%; width: 0; height: 0; display: block; pointer-events: none; }
.dshuniv-worldStar { position: absolute; left: -6px; top: -6px; display: block; width: 12px; height: 12px; border-radius: 50%;
  background: radial-gradient(circle at 34% 31%, #fff, hsl(var(--star-hue), 96%, 81%) 32%, hsl(var(--star-hue), 88%, 61%) 69%, hsla(var(--star-hue), 84%, 40%, .88) 100%);
  box-shadow: 0 0 7px hsla(var(--star-hue), 96%, 74%, .88), 0 0 17px hsla(var(--star-hue), 94%, 66%, .46);
  transform: rotate(var(--star-angle)) translateX(var(--star-radius)) rotate(calc(-1 * var(--star-angle))); }
.dshuniv-world:not(.is-selected) .dshuniv-worldStar { animation: dshTwinkle 3.8s ease-in-out infinite; animation-delay: calc(var(--star-index, 0) * -.55s); }
.dshuniv-worldName { margin-top: 3px; max-width: 100%; font-size: 15px; line-height: 1.4; font-weight: 650; letter-spacing: .015em; overflow-wrap: anywhere; text-shadow: 0 1px 10px rgba(8,5,30,.55); }
.dshuniv-worldStarsNames { max-width: 100%; font-size: 11px; line-height: 1.52; color: hsl(var(--world-hue), 82%, 81%); overflow-wrap: anywhere; opacity: .96; }
.dshuniv-worldMeta { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px 7px; font-size: 10px; line-height: 1.5; opacity: .58; font-variant-numeric: tabular-nums; }
.dshuniv-worldOpen { margin-top: 3px; font-size: 10px; line-height: 1.5; color: #c7bdff; opacity: .78; transition: color .2s ease, opacity .2s ease; }
.dshuniv-world:hover .dshuniv-worldOpen, .dshuniv-world.is-selected .dshuniv-worldOpen { opacity: 1; color: #ffe0a3; }
.dshuniv-stageBack { align-self: flex-start; position: relative; z-index: 4; appearance: none; -webkit-appearance: none; cursor: pointer; color: #ece9ff; font: inherit; font-size: 12px; line-height: 1.5; padding: 6px 13px; border-radius: 999px; border: 1px solid rgba(190,180,255,.28); background: rgba(255,255,255,.055); transition: background .16s ease, border-color .16s ease; }
.dshuniv-stageBack:hover { background: rgba(139,124,246,.17); border-color: rgba(190,180,255,.55); }
.dshuniv-stageBack:focus-visible { outline: 2px solid #b9adff; outline-offset: 2px; }
.dshuniv--detail { gap: 12px; }
.dshuniv--detail .dshuniv-detailHead { animation: dshDetailIn .34s ease both; }
@keyframes dshDetailIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) {
  .dshuniv-stageSky i, .dshuniv-worldArt, .dshuniv-worldRings, .dshuniv-world:not(.is-selected) .dshuniv-worldStar, .dshuniv--detail .dshuniv-detailHead { animation: none !important; }
  .dshuniv-world, .dshuniv-stage { transition: none; }
}

.dshworld-wrap { display: flex; flex-direction: column; gap: 10px; padding: 13px 16px; border-radius: 14px;
  border: 1px solid rgba(142,181,255,.24); background: linear-gradient(120deg, rgba(53,92,142,.14), rgba(93,74,143,.10)); }
.dshworld-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; }
.dshworld-title { display: flex; align-items: center; gap: 8px; font-weight: 650; letter-spacing: .04em; }
.dshworld-sub { font-size: 11px; opacity: .66; line-height: 1.5; margin-top: 2px; overflow-wrap: anywhere; }
.dshworld-btn { cursor: pointer; padding: 6px 13px; border-radius: 999px; font: inherit; font-size: 12px; color: #e9efff;
  border: 1px solid rgba(164,190,255,.42); background: rgba(111,146,220,.15); }
.dshworld-btn:hover { background: rgba(131,157,239,.26); }
.dshworld-sky { display: flex; gap: 8px 20px; flex-wrap: wrap; align-items: center; padding: 10px 12px; border-radius: 11px;
  background: rgba(16,27,47,.36); border: 1px solid rgba(165,190,255,.14); font-size: 12px; }
.dshworld-seasonMark { font-size: 21px; line-height: 1; margin-right: 6px; vertical-align: -3px; }
.dshworld-kv { display: inline-flex; gap: 6px; align-items: baseline; }
.dshworld-kv b { font-weight: 600; color: #ebf2ff; }
.dshworld-kv span { color: #a9bdd8; }
.dshworld-note { font-size: 11px; line-height: 1.6; opacity: .62; }
.dshworld-console { border: 1px solid rgba(165,190,255,.18); border-radius: 12px; overflow: visible; padding: 4px 12px 12px;
  background: rgba(12,18,31,.38); }
.dshworld-error { color: #ffb4aa; font-size: 12px; }

/* 1.8.0 · one galaxy workbench: identity, world and orbit share tabs instead of stacking cards. */
.dshuniv--detail .dshuniv-stage.has-selected { min-height: 306px; padding-top: 12px; padding-bottom: 12px; }
.dshuniv--detail .dshuniv-worlds.is-focus { padding-top: 14px; padding-bottom: 14px; }
.dshdeck { overflow: hidden; border: 1px solid rgba(128,128,128,.24); border-radius: 18px;
  background: radial-gradient(circle at 92% 0%, rgba(139,124,246,.16), transparent 35%), rgba(128,128,128,.035); }
.dshdeck > .dshuniv-detailHead { border: 0; border-radius: 0; background: transparent; padding: 16px 18px 13px; animation: none; }
.dshdeck-tabs { display: flex; align-items: stretch; gap: 2px; padding: 0 12px; overflow-x: auto; border-top: 1px solid rgba(128,128,128,.16); border-bottom: 1px solid rgba(128,128,128,.22); background: rgba(128,128,128,.035); }
.dshdeck-tab { appearance: none; -webkit-appearance: none; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; background: transparent; color: var(--dsw-alias-label-secondary, inherit); cursor: pointer; font: inherit; display: flex; align-items: center; gap: 8px; padding: 10px 13px 9px; text-align: left; white-space: nowrap; opacity: .68; transition: opacity .16s ease, background .16s ease, border-color .16s ease; }
.dshdeck-tab:hover { opacity: 1; background: rgba(128,128,128,.07); }
.dshdeck-tab.is-active { opacity: 1; color: var(--dsw-alias-label-primary, inherit); border-bottom-color: #9b8df5; background: linear-gradient(to top, rgba(139,124,246,.13), transparent); }
.dshdeck-tab:focus-visible { outline: 2px solid #9b8df5; outline-offset: -2px; }
.dshdeck-tabIcon { color: #b7a9ff; font-size: 14px; line-height: 1; }
.dshdeck-tabText { display: flex; flex-direction: column; gap: 1px; }
.dshdeck-tabText b { font-size: 13px; font-weight: 650; line-height: 1.35; }
.dshdeck-tabText small { font-size: 10px; font-weight: 400; line-height: 1.3; opacity: .55; }
.dshdeck-body { min-width: 0; }
.dshdeck-pane { min-width: 0; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 14px; }
.dshdeck-pane[hidden] { display: none !important; }
.dshdeck .dshworld-wrap { border: 0; border-radius: 0; padding: 0; background: transparent; }
.dshworld-live { font-size: 10px; line-height: 1.5; padding: 2px 9px; border-radius: 999px; color: #a9c9ef; border: 1px solid rgba(165,190,255,.20); background: rgba(111,146,220,.08); white-space: nowrap; }
.dshdeck .dshtalk-wrap { border: 0; border-radius: 0; padding: 0; background: transparent; }
.dshdeck--legacy { border-radius: 14px; }
@media (max-width: 720px) {
  .dshdeck-tabText small { display: none; }
  .dshdeck-tab { padding: 10px 11px; gap: 6px; }
  .dshdeck-pane { padding: 12px; }
}

@media (max-width: 620px) {
  .dshuniv-stage { padding: 15px 13px 18px; min-height: 290px; border-radius: 23px; }
  .dshuniv-stage.has-selected { min-height: 340px; }
  .dshuniv-worlds { gap: 16px 12px; padding: 16px 4px 12px; }
  .dshuniv-worlds.is-focus { padding-top: 32px; }
  .dshuniv-world { min-width: 148px; }
}

`;

    // ---------- components ----------

    function hashPhase(id) {
      let seed = 0;
      for (const ch of String(id)) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
      return seed / 997;
    }

    function clamp(value, low, high) {
      return Math.min(high, Math.max(low, value));
    }

    // 每颗星有自己的四季：u 是 Age / Cadence 的小数部分（0 = 刚添了新东西，1 = 下一个东西快来）。
    // 冬：下雪，落时不冷；春：化雪，才泛冷，同时飘花瓣；夏：流萤、暖光；秋：落叶、暖光。
    function seasonWeather(u) {
      const WINTER_END = 0.24;
      const SPRING_END = 0.5;
      const SUMMER_END = 0.75;
      const calm = { snowing: 0, cover: 0, cold: 0, melting: 0, spring: 0, summer: 0, autumn: 0, warm: 0 };
      if (u < WINTER_END) {
        const grow = clamp(u / 0.05, 0, 1);
        const fade = 1 - clamp((u - 0.19) / 0.05, 0, 1);
        return { ...calm, snowing: Math.min(grow, fade), cover: Math.sqrt(clamp(u / 0.17, 0, 1)) };
      }
      if (u < SPRING_END) {
        const p = (u - WINTER_END) / (SPRING_END - WINTER_END);
        const ease = p * p * (3 - 2 * p);
        return { ...calm, cover: 1 - ease, cold: Math.sin(Math.PI * p), melting: p, spring: Math.sin(Math.PI * p) };
      }
      if (u < SUMMER_END) {
        const p = (u - SPRING_END) / (SUMMER_END - SPRING_END);
        const glow = Math.sin(Math.PI * p);
        return { ...calm, summer: glow, warm: 0.8 * glow };
      }
      const p = (u - SUMMER_END) / (1 - SUMMER_END);
      const glow = Math.sin(Math.PI * p);
      return { ...calm, autumn: glow, warm: 0.62 * glow };
    }

    /**
     * The sky: every memory library is one planet. Radius comes from how often
     * that library changes, size from how many entries it holds, eccentricity
     * from e = 1/q where q is the library's heat. Alongside them, the short
     * one-line orbit memories fly as comets: their real period and real q
     * drive a small eccentric orbit, and the nearer they come the longer the
     * tail. React renders one empty container; a single animation frame loop
     * then moves everything.
     */
    function Sky({ libs, orbits, stars, events, mainStars }) {
      const hostRef = useRef(null);
      const dragStoreRef = useRef({ offsets: {}, selectedId: null, timeRatio: 1 });

      useEffect(() => {
        const host = hostRef.current;
        if (!host || !Array.isArray(libs) || libs.length === 0) return undefined;

        host.textContent = '';
        const dragStore = dragStoreRef.current;
        const savedOffset = (id) => {
          const saved = dragStore.offsets[id];
          return saved ? { dx: saved.dx, dy: saved.dy } : { dx: 0, dy: 0 };
        };

        const SVG_NS = 'http://www.w3.org/2000/svg';
        const linkSvg = document.createElementNS(SVG_NS, 'svg');
        linkSvg.setAttribute('class', 'dshsky-links');
        linkSvg.setAttribute('aria-hidden', 'true');
        host.appendChild(linkSvg);

        const width = Math.max(320, host.clientWidth || 640);
        const height = SKY_HEIGHT;
        const cx = width / 2;
        const cy = height / 2 + 6;
        const usable = Math.max(60, Math.min(width / 2 - 46, cy - 42));

        const cadenceOf = (lib) => (Number.isFinite(lib.cadenceH) && lib.cadenceH > 0 ? lib.cadenceH : 24);
        const maxCadence = Math.max(...libs.map(cadenceOf));
        const starList = Array.isArray(stars) ? stars : [];
        const impacts = {};
        for (const s of starList) {
          if (s.verdict === 'impact' && s.target) impacts[s.target] = (impacts[s.target] || 0) + 1;
        }
        const maxCount = Math.max(1, ...libs.map((lib) => (lib.count || 0) + (impacts[lib.id] || 0)));

        for (let i = 0; i < 60; i += 1) {
          const star = document.createElement('div');
          star.className = 'dshsky-star';
          const size = 1 + Math.random() * 1.4;
          star.style.cssText = 'left:' + Math.random() * 100 + '%;top:' + Math.random() * 100 +
            '%;width:' + size + 'px;height:' + size + 'px;opacity:' + (0.1 + Math.random() * 0.35);
          host.appendChild(star);
        }

        const sun = document.createElement('div');
        sun.className = 'dshsky-sun';
        sun.style.left = cx + 'px';
        sun.style.top = cy + 'px';
        host.appendChild(sun);

        const sunText = document.createElement('div');
        sunText.className = 'dshsky-sunText';
        sunText.textContent = '我';
        sunText.style.left = cx + 'px';
        sunText.style.top = cy + 21 + 'px';
        host.appendChild(sunText);

        const bodies = libs.map((lib, index) => {
          const cadence = cadenceOf(lib);
          const a = clamp(72 + 148 * Math.pow(cadence / maxCadence, 0.42), 72, usable);
          const hoursSince = lib.lastTs === null || lib.lastTs === undefined
            ? 999
            : Math.max(0, (Date.now() - lib.lastTs) / 3600000);
          // 五颗星都带 heat：各自从真实的写入/保存/回访痕迹算出来。
          // 只有旧快照里缺 heat 的星，才退回「离上次新增多久」的旧算法。
          const heatQ = lib.heat && Number.isFinite(lib.heat.q) && lib.heat.q > 0 ? lib.heat.q : null;
          const q = heatQ !== null ? heatQ : 1 + 3 * Math.exp(-hoursSince / 26);
          const e = clamp(1 / q, 0.15, 0.6);
          // 热了回来得勤一点：以 q=2 为平常，q 越高周期越短，凉了慢慢拉长。
          const periodH = cadence * (heatQ !== null ? 2 / heatQ : 1);
          const mass = (lib.count || 0) + (impacts[lib.id] || 0);
          const size = 10 + 9 * Math.log(mass + 1) / Math.log(maxCount + 1);

          const ring = document.createElement('div');
          ring.className = 'dshsky-ring';
          const rw = a * 2;
          const rh = a * 2 * Math.sqrt(1 - e * e);
          ring.style.cssText = 'left:' + (cx - rw / 2) + 'px;top:' + (cy - rh / 2) +
            'px;width:' + rw + 'px;height:' + rh + 'px';
          host.appendChild(ring);

          const planet = document.createElement('div');
          planet.className = 'dshsky-planet';
          const baseShadow = '0 0 10px ' + lib.color + '66';
          planet.style.cssText = 'width:' + size + 'px;height:' + size + 'px;' +
            'background:radial-gradient(circle at 38% 34%, #fff 0%, ' + lib.color + ' 42%, rgba(10,16,32,.9) 100%);' +
            'box-shadow:' + baseShadow;
          const snowcap = document.createElement('div');
          snowcap.className = 'dshsky-snowcap';
          planet.appendChild(snowcap);
          host.appendChild(planet);

          const label = document.createElement('div');
          label.className = 'dshsky-label';
          label.textContent = lib.name + ' ' + mass + (heatQ !== null ? ' · 热 ' + heatQ.toFixed(2) : '');
          label.style.color = lib.color;
          host.appendChild(label);

          // 犹豫没定的临时念头：绕着这颗行星转的小卫星
          const moons = [];
          for (const s of starList) {
            if (s.verdict !== 'satellite' || s.target !== lib.id) continue;
            const m = document.createElement('div');
            m.className = 'dshsky-moon';
            m.style.background = lib.color;
            m.style.color = lib.color;
            m.title = s.text;
            host.appendChild(m);
            moons.push({ el: m, i: moons.length });
          }

          // 这颗星自己的雪片和融雪滴
          const flakes = [];
          for (let k = 0; k < 6; k += 1) {
            const f = document.createElement('div');
            f.className = 'dshsky-flake';
            host.appendChild(f);
            flakes.push(f);
          }
          const drops = [];
          for (let k = 0; k < 3; k += 1) {
            const d = document.createElement('div');
            d.className = 'dshsky-drop';
            host.appendChild(d);
            drops.push(d);
          }
          // 春天飘的花瓣、夏天的流萤、秋天的落叶——都只绕着这一颗星
          const petals = [];
          const motes = [];
          const leaves = [];
          for (let k = 0; k < 4; k += 1) {
            const pe = document.createElement('div');
            pe.className = 'dshsky-petal';
            host.appendChild(pe);
            petals.push(pe);
            const mo = document.createElement('div');
            mo.className = 'dshsky-mote';
            host.appendChild(mo);
            motes.push(mo);
            const le = document.createElement('div');
            le.className = 'dshsky-leaf';
            host.appendChild(le);
            leaves.push(le);
          }

          return { lib, a, e, heatQ, period: periodH * 3600000, size, planet, snowcap, baseShadow, flakes, drops, petals, motes, leaves, label, moons,
            phase: (hashPhase(lib.id) + index * 0.27) % 1 };
        });

        const orbitLib = libs.find((lib) => lib.id === 'orbit');
        const cometColor = orbitLib && typeof orbitLib.color === 'string' ? orbitLib.color : '#8fd3ff';
        const orbitItems = Array.isArray(orbits) ? orbits : [];
        const cometSpecs = orbitItems
          .filter((it) => it && it.status === 'orbit' && typeof it.q === 'number' && it.q > 0 &&
            typeof it.dueAt === 'number' && typeof it.periodMs === 'number' && it.periodMs > 0)
          .map((it) => ({
            star: false,
            id: 'o' + it.id,
            rawId: it.id,
            q: it.q,
            dueAt: it.dueAt,
            periodMs: it.periodMs,
            text: it.text || '',
            item: it,
            proof: proofOf(it),
            pending: pendingProofOf(it),
            links: linkIdsOf(it),
            linkDetails: Array.isArray(it.linkDetails) ? it.linkDetails : [],
          }));
        // 还在天上的临时念头：先画成彗星，等我给它一个去路
        for (const s of starList) {
          if (s.verdict !== 'pending') continue;
          const base = typeof s.bornAt === 'number' ? s.bornAt : Date.now();
          cometSpecs.push({ star: true, id: s.id, q: 1.25, dueAt: base + 25000, periodMs: 55000, text: s.text || '' });
        }
        const timedNodes = [];
        const nebulas = orbitItems
          .filter((it) => it && it.status === 'nebula')
          .map((it, idx) => {
            // 多团星云按黄金角错开，少挤在同一侧；每团仍带自己的相位。
            const ang = (hashPhase('na' + it.id) * 0.72 + idx * 2.399963) % (Math.PI * 2);
            const rad = clamp(64 + usable * (0.25 + 0.43 * hashPhase('nr' + it.id)), 64, usable * 0.92);
            const x = cx + Math.cos(ang) * rad;
            const y = cy + Math.sin(ang) * rad * 0.62;
            const w = 42 + 18 * hashPhase('nw' + it.id);
            const hgt = w * 0.62;
            const tint = '#c9a6ff';
            const cloud = document.createElement('div');
            cloud.className = 'dshsky-nebula';
            cloud.title = typeof it.text === 'string' ? it.text : '';
            cloud.style.cssText = 'left:' + (x - w / 2) + 'px;top:' + (y - hgt / 2) + 'px;width:' + w +
              'px;height:' + hgt + 'px;background:radial-gradient(ellipse at 40% 45%, ' + tint + 'cc 0%, ' +
              tint + '66 30%, ' + tint + '22 58%, transparent 74%),radial-gradient(ellipse at 68% 60%, #8fd3ff99 0%, transparent 62%);';
            host.appendChild(cloud);
            const proof = proofOf(it);
            const pending = pendingProofOf(it);
            const badge = document.createElement('span');
            badge.className = 'dshsky-cometBadge' + (proof > 0 ? ' dshsky-cometBadgeProof' : '');
            badge.textContent = t('statusNebula') + ' · ✓' + proof + (pending > 0 ? '+' + pending : '');
            badge.style.left = clamp(x + w * 0.28, 4, width - 104) + 'px';
            badge.style.top = clamp(y + hgt * 0.42, 4, height - 18) + 'px';
            host.appendChild(badge);
            const saved = savedOffset(it.id);
            if (typeof it.bornAt === 'number' && Number.isFinite(it.bornAt)) {
              timedNodes.push({ at: it.bornAt, els: [cloud, badge] });
            }
            return { rawId: it.id, status: 'nebula', x, y, baseX: x, baseY: y, w, h: hgt,
              dx: saved.dx, dy: saved.dy, links: linkIdsOf(it), cloud, badge, el: cloud, item: it,
              phase: hashPhase('np' + it.id) };
          });
        // Nebula 主记忆的星尘：不属于任一行星轨道，像一圈很薄的光尘悬在外圈。
        const EMO_TINTS = {
          happy: '#ffd27a', calm: '#8fd3ff', sweet: '#ffa6d2',
          sad: '#b69cff', worry: '#9cc2ff', heartache: '#ffb2c8',
          angry: '#ff8f8f', jealous: '#c7dd8a',
        };
        const mainList = Array.isArray(mainStars) ? mainStars : [];
        const ageRatios = [0.55, 0.68, 0.81, 0.94];
        const ageTitles = ['3 天内', '3–14 天', '14–60 天', '更久（60 天前）'];
        if (mainList.length > 0) {
          ageRatios.forEach((ratio, index) => {
            const rad = usable * ratio;
            const ring = document.createElement('div');
            ring.className = 'dshsky-ageRing' + (index === 0 ? ' dshsky-ageRingNew' : '');
            ring.title = '主记忆年轮 · ' + ageTitles[index];
            ring.style.cssText = 'left:' + (cx - rad) + 'px;top:' + (cy - rad * 0.64) +
              'px;width:' + (rad * 2) + 'px;height:' + (rad * 2 * 0.64) + 'px;';
            host.appendChild(ring);
          });
        }
        const mainNow = Date.now();
        const mainDots = mainList.slice(0, 180).map((star, idx) => {
          const ang = (hashPhase('ms' + (star.uid || star.id)) * 0.78 + idx * 2.399963) % (Math.PI * 2);
          const ageDays = typeof star.at === 'number' && Number.isFinite(star.at)
            ? Math.max(0, (mainNow - star.at) / 86400000)
            : null;
          const ringIndex = ageDays === null ? 3 : ageDays <= 3 ? 0 : ageDays <= 14 ? 1 : ageDays <= 60 ? 2 : 3;
          const jitter = (hashPhase('mr' + (star.uid || star.id)) - 0.5) * 0.025;
          const rad = clamp(usable * (ageRatios[ringIndex] + jitter), 28, usable * 0.99);
          const x = cx + Math.cos(ang) * rad;
          const y = cy + Math.sin(ang) * rad * 0.64;
          const tint = EMO_TINTS[star.emo] || '#cfd8e3';
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'dshsky-mainStar' +
            (star.pinned ? ' dshsky-mainStarPinned' : '') +
            (star.status && star.status !== 'live' ? ' dshsky-mainStarGone' : '');
          el.style.cssText = 'left:' + x + 'px;top:' + y + 'px;background:' + tint + ';box-shadow:0 0 6px ' + tint + 'aa;';
          el.title = (star.kind ? star.kind + ' #' + star.id + ' · ' : '') +
            (ageDays === null ? '' : Math.round(ageDays) + ' 天前 · ') + String(star.text || '').slice(0, 100);
          el.addEventListener('pointerdown', (event) => event.stopPropagation());
          el.addEventListener('click', (event) => {
            event.stopPropagation();
            selectNode({ mainStar: true, rawId: 'ms:' + (star.uid || star.id), x, y, el, star });
          });
          host.appendChild(el);
          if (typeof star.at === 'number' && Number.isFinite(star.at)) timedNodes.push({ at: star.at, els: [el] });
          return { mainStar: true, rawId: 'ms:' + (star.uid || star.id), x, y, el, star };
        });

        // 时间星带：把主记忆（按落下的时刻）和轨道念头（按写下的时刻）放到同一条轴上。
        // 点带上的小点也能打开同一个详情面板；它不写盘，只是另一条看见时间的路。
        const timePoints = [];
        for (const star of mainList.slice(0, 180)) {
          if (typeof star.at === 'number' && Number.isFinite(star.at)) timePoints.push({ at: star.at, main: true, star });
        }
        for (const it of orbitItems) {
          if (it && typeof it.bornAt === 'number' && Number.isFinite(it.bornAt)) timePoints.push({ at: it.bornAt, main: false, it });
        }
        if (timePoints.length > 0) {
          let minAt = timePoints[0].at;
          let maxAt = timePoints[0].at;
          for (const p of timePoints) {
            if (p.at < minAt) minAt = p.at;
            if (p.at > maxAt) maxAt = p.at;
          }
          const span = Math.max(6 * 3600000, maxAt - minAt);
          const start = maxAt === minAt ? maxAt - span / 2 : minAt;
          const end = start + span;
          const posOf = (at) => clamp((at - start) / (end - start), 0, 1) * 100;
          const tickText = (at) => {
            const d = new Date(at);
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            if (span <= 36 * 3600000) {
              return mm + '-' + dd + ' ' + String(d.getHours()).padStart(2, '0') + ':' +
                String(d.getMinutes()).padStart(2, '0');
            }
            return mm + '-' + dd;
          };
          const band = document.createElement('div');
          band.className = 'dshsky-timeBand';
          band.setAttribute('role', 'group');
          band.setAttribute('aria-label', '时间星带');
          band.addEventListener('pointerdown', (event) => event.stopPropagation());
          band.addEventListener('click', (event) => event.stopPropagation());
          const title = document.createElement('div');
          title.className = 'dshsky-timeTitle';
          title.textContent = '时间星带 · 拨年轮看那时已经有的记忆';
          band.appendChild(title);
          const head = document.createElement('div');
          head.className = 'dshsky-timeHead';
          const scrub = document.createElement('input');
          scrub.type = 'range';
          scrub.className = 'dshsky-timeScrub';
          scrub.min = '0';
          scrub.max = '1000';
          scrub.step = '1';
          const savedRatio = Number.isFinite(dragStore.timeRatio) ? clamp(dragStore.timeRatio, 0, 1) : 1;
          scrub.value = String(Math.round(savedRatio * 1000));
          scrub.title = '拨年轮：往左看更早的时候，往右回到现在';
          scrub.setAttribute('aria-label', '拨时间年轮');
          const reset = document.createElement('button');
          reset.type = 'button';
          reset.className = 'dshsky-timeReset';
          reset.textContent = '现在';
          reset.title = '回到现在（全部）';
          const count = document.createElement('span');
          count.className = 'dshsky-timeCount';
          head.appendChild(scrub);
          head.appendChild(reset);
          head.appendChild(count);
          band.appendChild(head);
          const plot = document.createElement('div');
          plot.className = 'dshsky-timePlot';
          const axis = document.createElement('div');
          axis.className = 'dshsky-timeAxis';
          plot.appendChild(axis);
          const cutLine = document.createElement('div');
          cutLine.className = 'dshsky-timeCut';
          cutLine.hidden = true;
          plot.appendChild(cutLine);
          [0, 0.5, 1].forEach((ratio, tickIndex) => {
            const tick = document.createElement('div');
            tick.className = 'dshsky-timeTick';
            tick.style.left = ratio * 100 + '%';
            plot.appendChild(tick);
            const label = document.createElement('div');
            label.className = 'dshsky-timeTickLabel' + (tickIndex === 0 ? ' dshsky-timeTickFirst' : tickIndex === 2 ? ' dshsky-timeTickLast' : '');
            label.style.left = ratio * 100 + '%';
            label.textContent = tickText(start + span * ratio);
            plot.appendChild(label);
          });
          let mainLane = 0;
          let orbitLane = 0;
          for (const p of timePoints) {
            const xPercent = posOf(p.at);
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'dshsky-timeDot';
            dot.style.left = xPercent + '%';
            if (p.main) {
              const star = p.star;
              const tint = EMO_TINTS[star.emo] || '#cfd8e3';
              dot.classList.add('dshsky-timeMain');
              dot.style.top = (22 + (mainLane % 2) * 4) + 'px';
              dot.style.background = tint;
              dot.style.boxShadow = '0 0 5px ' + tint + '99';
              if (star.pinned) dot.classList.add('dshsky-timeMainPinned');
              if (star.status && star.status !== 'live') dot.classList.add('dshsky-timeDotGone');
              dot.title = formatMoment(star.at) + ' · ' + (star.kind || '主记忆') + (star.id !== undefined ? ' #' + star.id : '') +
                ' · ' + String(star.text || '').slice(0, 90);
              dot.setAttribute('aria-label', dot.title);
              dot.addEventListener('click', (event) => {
                event.stopPropagation();
                selectNode({ mainStar: true, rawId: 'ms:' + (star.uid || star.id), x: null, y: null, el: dot, star });
              });
              mainLane += 1;
            } else {
              const it = p.it;
              dot.classList.add('dshsky-timeOrbit');
              dot.style.top = (32 + (orbitLane % 2) * 4) + 'px';
              dot.style.background = cometColor;
              dot.style.boxShadow = '0 0 5px ' + cometColor + '99';
              if (it.status === 'terrain' || it.status === 'gone') dot.classList.add('dshsky-timeDotGone');
              dot.title = formatMoment(it.bornAt) + ' · #' + it.id + ' ' + statusLabel(it.status) + ' · ' +
                String(it.text || '').slice(0, 90);
              dot.setAttribute('aria-label', dot.title);
              dot.addEventListener('click', (event) => {
                event.stopPropagation();
                selectNode({ rawId: it.id, item: it, status: it.status, el: dot });
              });
              orbitLane += 1;
            }
            p.dot = dot;
            plot.appendChild(dot);
          }
          function applyScrubRatio(ratio, remember = true) {
            const r = clamp(Number.isFinite(ratio) ? ratio : 1, 0, 1);
            if (remember) dragStore.timeRatio = r;
            const cutoff = start + span * r;
            const atNow = r >= 0.999;
            cutLine.hidden = atNow;
            cutLine.style.left = r * 100 + '%';
            for (const p of timePoints) {
              if (p.dot) p.dot.classList.toggle('dshsky-timeDotPast', !atNow && p.at > cutoff);
            }
            for (const node of timedNodes) {
              const past = !atNow && node.at > cutoff;
              for (const el of node.els) el.classList.toggle('dshsky-pastDim', past);
            }
            const mains = timePoints.filter((p) => p.main);
            const orbitsP = timePoints.filter((p) => !p.main);
            if (atNow) {
              count.textContent = mainList.length + ' 主星 · ' + orbitItems.length + ' 轨道';
            } else {
              const m = mains.filter((p) => p.at <= cutoff).length;
              const o = orbitsP.filter((p) => p.at <= cutoff).length;
              count.textContent = tickText(cutoff) + ' · 主 ' + m + '/' + mains.length + ' · 轨 ' + o + '/' + orbitsP.length;
            }
          }
          applyScrubRatio(savedRatio, false);
          scrub.addEventListener('input', () => applyScrubRatio(Number(scrub.value) / 1000));
          reset.addEventListener('click', () => {
            scrub.value = '1000';
            applyScrubRatio(1);
          });
          scrub.addEventListener('pointerdown', (event) => event.stopPropagation());
          scrub.addEventListener('click', (event) => event.stopPropagation());
          // 彗星 / 星云体在下面才建完；建完后由这里补一次，把拨过的年轮也套到它们身上。
          host._applyScrub = applyScrubRatio;
          band.appendChild(plot);
          host.appendChild(band);
        }

        const comets = cometSpecs.map((it) => {
            const e = it.star ? 0.8 : clamp(1 / it.q, 0.2, 0.9);
            const periodH = it.periodMs / 3600000;
            const a = it.star
              ? clamp(70 + 90 * hashPhase(it.id), 70, usable * 0.65)
              : clamp(28 + 86 * Math.pow(periodH / 110, 0.4), 28, usable * 0.6);
            const size = clamp(4 + 2.5 * Math.min(1.6, it.q - 1), 4, 8);

            const ring = document.createElement('div');
            ring.className = 'dshsky-cometRing';
            const rw = a * 2;
            const rh = a * 2 * Math.sqrt(1 - e * e);
            ring.style.cssText = 'left:' + (cx - rw / 2) + 'px;top:' + (cy - rh / 2) +
              'px;width:' + rw + 'px;height:' + rh + 'px';
            host.appendChild(ring);

            const tail = document.createElement('div');
            tail.className = 'dshsky-tail';
            tail.style.background = 'linear-gradient(90deg, ' + cometColor + 'cc, ' + cometColor + '00)';
            tail.style.height = Math.max(1.5, size * 0.55) + 'px';
            host.appendChild(tail);

            const head = document.createElement('div');
            head.className = 'dshsky-comet';
            head.style.cssText = 'width:' + size + 'px;height:' + size + 'px;' +
              'background:radial-gradient(circle at 40% 40%, #fff 0%, ' + cometColor + ' 55%, ' + cometColor + '00 100%);' +
              'box-shadow:0 0 8px ' + cometColor + 'aa';
            head.title = typeof it.text === 'string' ? it.text : '';
            host.appendChild(head);

            let badge = null;
            if (!it.star && (it.proof > 0 || it.pending > 0)) {
              badge = document.createElement('span');
              badge.className = 'dshsky-cometBadge' + (it.proof > 0 ? ' dshsky-cometBadgeProof' : '');
              badge.textContent = '✓' + it.proof + (it.pending > 0 ? '+' + it.pending : '');
              badge.title = t('proofBadge', { count: it.proof }) +
                (it.pending > 0 ? ' · ' + t('proofPending', { count: it.pending }) : '');
              host.appendChild(badge);
            }

            const saved = it.rawId !== undefined ? savedOffset(it.rawId) : { dx: 0, dy: 0 };
            return {
              it, item: it.item, a, e, size, ring, head, tail, badge, el: head,
              x: cx, y: cy,
              dx: saved.dx, dy: saved.dy,
              rawId: it.rawId,
              links: it.links || [],
              status: it.star ? 'star' : 'orbit',
            };
          });
        for (const c of comets) {
          const born = c.it && !c.it.star && c.it.item ? c.it.item.bornAt : null;
          if (typeof born === 'number' && Number.isFinite(born)) {
            timedNodes.push({ at: born, els: [c.ring, c.head, c.tail, c.badge].filter(Boolean) });
          }
        }
        if (typeof host._applyScrub === 'function') {
          host._applyScrub(Number.isFinite(dragStore.timeRatio) ? dragStore.timeRatio : 1, false);
        }

        const nodeById = new Map();
        for (const c of comets) if (!c.it.star && c.rawId !== undefined) nodeById.set(c.rawId, c);
        for (const n of nebulas) nodeById.set(n.rawId, n);
        const linkLines = [];
        const seenLinks = new Set();
        for (const from of nodeById.values()) {
          for (const toId of from.links) {
            const to = nodeById.get(toId);
            if (!to || to === from) continue;
            const key = Math.min(from.rawId, to.rawId) + ':' + Math.max(from.rawId, to.rawId);
            if (seenLinks.has(key)) continue;
            seenLinks.add(key);
            const line = document.createElementNS(SVG_NS, 'line');
            const touchesNebula = from.status === 'nebula' || to.status === 'nebula';
            const meta = (from.linkDetails || []).find((x) => x && x.id === toId);
            const relationClass = meta && meta.relation === 'cause' ? ' dshsky-linkCause'
              : meta && meta.relation === 'corrects' ? ' dshsky-linkCorrects' : '';
            line.setAttribute('class', 'dshsky-link' + relationClass + (touchesNebula ? ' dshsky-linkNebula' : ''));
            linkSvg.appendChild(line);
            linkLines.push({ line, from, to, nebula: touchesNebula, phase: (from.rawId + to.rawId) % 7 });
          }
        }

        const hint = document.createElement('div');
        hint.className = 'dshsky-hint';
        const heatLibs = libs.filter((lib) => lib && lib.heat && Number.isFinite(lib.heat.q));
        hint.textContent = '行星 = 一本记忆 · 每颗有四季 · 彗星 = 轨道念头 · 小点是 Nebula 主记忆（圈越外越旧）· 底部时间星带可点' +
          (heatLibs.length
            ? ' · 热都按真实痕迹算（' + heatLibs.map((lib) => lib.name + ' ' + lib.heat.events).join(' / ') + ' 条）'
            : '') + ' · ' + t('detailDrag');
        hint.title = hint.textContent;
        host.appendChild(hint);

        // 点开星云/彗星看详情；按住拖动，拖完位置偏一点，线还跟着走。
        const itemById = new Map(orbitItems.map((it) => [it.id, it]));
        const detailEl = document.createElement('div');
        detailEl.className = 'dshsky-detail';
        detailEl.hidden = true;
        detailEl.addEventListener('pointerdown', (event) => event.stopPropagation());
        detailEl.addEventListener('click', (event) => event.stopPropagation());
        host.appendChild(detailEl);

        function domNode(tag, className, text) {
          const el = document.createElement(tag);
          if (className) el.className = className;
          if (text !== undefined && text !== null) el.textContent = text;
          return el;
        }

        let selectedNode = null;
        let activeDrag = null;

        function closeDetail() {
          if (selectedNode && selectedNode.el) selectedNode.el.classList.remove('dshsky-nodeActive');
          selectedNode = null;
          dragStore.selectedId = null;
          detailEl.hidden = true;
          detailEl.textContent = '';
        }

        function renderDetail(node) {
          if (node.mainStar) {
            const star = node.star || {};
            detailEl.textContent = '';
            const head = domNode('div', 'dshsky-detailHead');
            const title = domNode('div', 'dshsky-detailTitle');
            title.appendChild(domNode('span', 'dshorb-id', '主记忆 #' + (star.id ?? '?')));
            title.appendChild(domNode('span', 'dshsky-detailSectionTitle', star.kind || ''));
            if (star.pinned) title.appendChild(domNode('span', 'dshsky-detailSectionTitle', '★ 钉住'));
            if (star.status && star.status !== 'live') {
              title.appendChild(domNode('span', 'dshsky-detailWhy',
                star.status === 'superseded' ? '已被取代' : star.status === 'sunken' ? '已沉底' : '已失效'));
            }
            head.appendChild(title);
            const closeBtn = domNode('button', 'dshsky-detailClose', t('detailClose'));
            closeBtn.type = 'button';
            closeBtn.addEventListener('click', (event) => {
              event.stopPropagation();
              closeDetail();
            });
            head.appendChild(closeBtn);
            detailEl.appendChild(head);
            detailEl.appendChild(domNode('div', 'dshsky-detailText', star.text || t('emptyText')));
            const bits = [];
            if (star.at) {
              bits.push(formatMoment(star.at));
              const ageDays = Math.max(0, (Date.now() - star.at) / 86400000);
              bits.push(ageDays < 1 ? '今天' : Math.round(ageDays) + ' 天前');
            }
            if (star.emo) bits.push('情绪 ' + star.emo);
            if (Number.isFinite(star.imp)) bits.push('imp ' + star.imp);
            if (Number.isFinite(star.w)) bits.push('w ' + star.w);
            if (Number.isFinite(star.e)) bits.push('e ' + star.e);
            if (Number.isFinite(star.depth)) bits.push('深度 ' + star.depth);
            if (star.via) bits.push(star.via);
            detailEl.appendChild(domNode('div', 'dshsky-detailMeta', bits.join(' · ')));
            return;
          }
          const item = node.item || itemById.get(node.rawId) || {};
          detailEl.textContent = '';
          const head = domNode('div', 'dshsky-detailHead');
          const title = domNode('div', 'dshsky-detailTitle');
          title.appendChild(domNode('span', 'dshorb-id', '#' + (node.rawId !== undefined ? node.rawId : '?')));
          const status = item.status || node.status;
          title.appendChild(domNode('span', statusPillClass(status), statusLabel(status)));
          head.appendChild(title);
          const closeBtn = domNode('button', 'dshsky-detailClose', t('detailClose'));
          closeBtn.type = 'button';
          closeBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            closeDetail();
          });
          head.appendChild(closeBtn);
          detailEl.appendChild(head);
          detailEl.appendChild(domNode('div', 'dshsky-detailText', item.text || t('emptyText')));
          if (item.nebula && item.nebula.why) {
            detailEl.appendChild(domNode('div', 'dshsky-detailWhy', '碎了：' + item.nebula.why));
          }
          const fragments = item.nebula && Array.isArray(item.nebula.fragments)
            ? item.nebula.fragments.filter((s) => typeof s === 'string' && s.trim() !== '')
            : [];
          if (fragments.length > 0) {
            const sec = domNode('div', 'dshsky-detailSection');
            sec.appendChild(domNode('div', 'dshsky-detailSectionTitle', t('detailFragments')));
            const wrap = domNode('div', 'dshsky-detailFragments');
            for (const fragment of fragments.slice(0, 12)) {
              wrap.appendChild(domNode('span', 'dshsky-detailFragment', fragment));
            }
            sec.appendChild(wrap);
            detailEl.appendChild(sec);
          }
          const spiral = item.spiral && typeof item.spiral === 'object' ? item.spiral : {};
          const rings = Array.isArray(spiral.rings) ? spiral.rings.filter(Boolean) : [];
          if (rings.length > 0) {
            const sec = domNode('div', 'dshsky-detailSection');
            const ceiling = Number.isFinite(item.heatCeiling) ? item.heatCeiling : spiral.ceiling;
            sec.appendChild(domNode('div', 'dshsky-detailSectionTitle',
              '螺旋 ' + rings.length + ' 圈 · 热度容量 ' + heatText(ceiling) + '（每圈 +0.5，无封顶）'));
            const wrap = domNode('div', 'dshsky-detailSpiral');
            for (const ring of [...rings].reverse()) {
              const row = domNode('div', 'dshsky-spiralRing');
              const meta = domNode('div', 'dshsky-spiralRingHead');
              meta.appendChild(domNode('span', 'dshsky-spiralRingNo', '第 ' + (ring.n || '?') + ' 圈'));
              meta.appendChild(domNode('span', '', spiralEventName(ring.event)));
              if (ring.at) meta.appendChild(domNode('span', '', formatMoment(ring.at)));
              meta.appendChild(domNode('span', '', '正证据 ' + (Number.isFinite(ring.proof) ? ring.proof : 0)));
              if (Number.isFinite(ring.ceiling)) meta.appendChild(domNode('span', '', '容量 ' + heatText(ring.ceiling)));
              row.appendChild(meta);
              if (typeof ring.why === 'string' && ring.why.trim()) {
                row.appendChild(domNode('div', 'dshsky-spiralRingWhy', ring.why.trim()));
              }
              row.appendChild(domNode('div', 'dshsky-spiralRingText', ring.text || t('emptyText')));
              wrap.appendChild(row);
            }
            sec.appendChild(wrap);
            detailEl.appendChild(sec);
          }
          const history = Array.isArray(item.nebulaHistory) ? item.nebulaHistory.filter(Boolean) : [];
          if (history.length > 0 && rings.length === 0) {
            const sec = domNode('div', 'dshsky-detailSection');
            sec.appendChild(domNode('div', 'dshsky-detailSectionTitle', t('detailHistory')));
            for (const old of history.slice(-2).reverse()) {
              const row = domNode('div', 'dshsky-detailHistory');
              row.appendChild(domNode('div', 'dshsky-detailHistoryText', old.text || t('emptyText')));
              if (old.why) row.appendChild(domNode('div', 'dshsky-detailEvRef', '碎了：' + old.why));
              if (old.at) row.appendChild(domNode('div', 'dshsky-detailEvRef', formatMoment(old.at)));
              sec.appendChild(row);
            }
            detailEl.appendChild(sec);
          }
          const visits = Number.isFinite(item.visits) ? item.visits : 0;
          const capacity = Number.isFinite(item.heatCeiling) ? item.heatCeiling : spiral.ceiling;
          detailEl.appendChild(domNode('div', 'dshsky-detailMeta',
            t('fieldQ') + ' ' + heatText(item.q) + (Number.isFinite(capacity) ? '/' + heatText(capacity) : '') +
            ' · ' + t('fieldE') + ' ' + eccentricityText(item.e) +
            ' · ' + t('fieldVisits', { count: visits })));
          const recall = Number.isFinite(item.recallCount) ? item.recallCount : 0;
          const memoryRecall = Number.isFinite(item.memoryRecallCount) ? item.memoryRecallCount : 0;
          const nebulaRecall = Number.isFinite(item.nebulaRecallCount) ? item.nebulaRecallCount : 0;
          const manualRecall = Math.max(0, recall - memoryRecall - nebulaRecall);
          const traceSec = domNode('div', 'dshsky-detailSection');
          traceSec.appendChild(domNode('div', 'dshsky-detailSectionTitle', t('detailTrace')));
          traceSec.appendChild(domNode('div', 'dshsky-detailTraceSummary', recall > 0
            ? t('detailTraceSummary', {
                recall, manual: manualRecall, memory: memoryRecall, nebula: nebulaRecall, visits,
              })
            : t('detailTraceNone')));
          const itemEvents = (Array.isArray(events) ? events : [])
            .filter((ev) => ev && (ev.id === node.rawId || ev.otherId === node.rawId))
            .slice(-5)
            .reverse();
          if (itemEvents.length > 0) {
            const trail = domNode('div', 'dshsky-detailTrace');
            for (const ev of itemEvents) {
              const line = domNode('div', 'dshsky-detailTraceRow');
              line.appendChild(domNode('span', 'dshsky-detailTraceTime', formatMoment(ev.at)));
              line.appendChild(domNode('span', 'dshsky-detailTraceKind', traceName(ev.type)));
              const extras = [];
              if (ev.otherId !== undefined && ev.otherId !== node.rawId) extras.push('→ #' + ev.otherId);
              if (ev.rid !== undefined) extras.push('rid #' + ev.rid);
              if (ev.why) extras.push(String(ev.why));
              if (Number.isFinite(ev.q)) extras.push('q ' + heatText(ev.q));
              if (extras.length > 0) {
                line.appendChild(domNode('span', 'dshsky-detailTraceNote', extras.join(' · ')));
              }
              trail.appendChild(line);
            }
            traceSec.appendChild(trail);
          }
          detailEl.appendChild(traceSec);
          const linkIds = linkIdsOf(item);
          if (linkIds.length > 0) {
            const section = domNode('div', 'dshsky-detailSection');
            section.appendChild(domNode('div', 'dshsky-detailSectionTitle', t('detailLinks')));
            const wrap = domNode('div', 'dshsky-detailLinks');
            const details = Array.isArray(item.linkDetails) ? item.linkDetails : [];
            for (const linkId of linkIds) {
              const target = itemById.get(linkId);
              const detail = details.find((x) => x && x.id === linkId) || {};
              const relation = detail.relation === 'cause' || detail.relation === 'corrects' ? detail.relation : '';
              const outward = detail.role !== 'to';
              const arrow = relation === 'cause' ? (outward ? '→' : '←') : relation === 'corrects' ? (outward ? '⇢' : '⇠') : '↔';
              const kind = relation === 'cause' ? '因果' : relation === 'corrects' ? (outward ? '纠正' : '被纠正') : '牵连';
              const chip = domNode('span', 'dshsky-detailLink' + (relation ? ' dshsky-detailLink' + (relation === 'cause' ? 'Cause' : 'Corrects') : ''),
                arrow + ' ' + kind + ' #' + linkId + (target ? ' · ' + statusLabel(target.status) : ''));
              if (target && typeof target.text === 'string') chip.title = target.text + (detail.why ? '\n' + detail.why : '');
              const row = domNode('div', 'dshsky-detailLinkRow');
              row.appendChild(chip);
              if (typeof detail.why === 'string' && detail.why.trim()) {
                row.appendChild(domNode('div', 'dshsky-detailLinkWhy', detail.why.trim()));
              }
              wrap.appendChild(row);
            }
            section.appendChild(wrap);
            detailEl.appendChild(section);
          }
          const evidence = evidenceOf(item);
          const evSection = domNode('div', 'dshsky-detailSection');
          evSection.appendChild(domNode('div', 'dshsky-detailSectionTitle', t('detailEvidence')));
          if (evidence.length === 0) {
            evSection.appendChild(domNode('div', 'dshsky-detailWhy', t('evidenceEmpty')));
          } else {
            for (const ev of evidence) {
              const row = domNode('div', 'dshsky-detailEv');
              const evHead = domNode('div', 'dshsky-detailEvHead');
              evHead.appendChild(domNode('span', 'dshorb-evidenceKind', evidenceKindLabel(ev && ev.kind)));
              const ok = ev && ev.verified === true;
              evHead.appendChild(domNode('span', ok ? 'dshorb-evidenceOk' : 'dshorb-evidenceWait',
                ok ? '✓ ' + t('evidenceVerified') : '… ' + t('evidencePending')));
              row.appendChild(evHead);
              row.appendChild(domNode('div', 'dshsky-detailEvQuote', ev && typeof ev.quote === 'string' ? ev.quote : ''));
              if (ev && typeof ev.ref === 'string' && ev.ref !== '') {
                row.appendChild(domNode('div', 'dshsky-detailEvRef', t('evidenceRef', { ref: ev.ref })));
              }
              evSection.appendChild(row);
            }
          }
          detailEl.appendChild(evSection);
        }

        function selectNode(node) {
          if (selectedNode === node) {
            closeDetail();
            return;
          }
          if (selectedNode && selectedNode.el) selectedNode.el.classList.remove('dshsky-nodeActive');
          selectedNode = node;
          dragStore.selectedId = node.rawId !== undefined ? node.rawId : null;
          if (node.el) node.el.classList.add('dshsky-nodeActive');
          renderDetail(node);
          detailEl.hidden = false;
        }

        function bindDrag(node, el) {
          el.addEventListener('pointerdown', (event) => {
            if (typeof event.button === 'number' && event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            try { el.setPointerCapture(event.pointerId); } catch { /* not fatal */ }
            activeDrag = {
              node, el, pointerId: event.pointerId,
              sx: event.clientX, sy: event.clientY,
              ox: node.dx || 0, oy: node.dy || 0,
              moved: false,
            };
          });
          el.addEventListener('pointermove', (event) => {
            if (!activeDrag || activeDrag.el !== el || activeDrag.pointerId !== event.pointerId) return;
            const dx = event.clientX - activeDrag.sx;
            const dy = event.clientY - activeDrag.sy;
            if (Math.abs(dx) + Math.abs(dy) > 4) activeDrag.moved = true;
            node.dx = clamp(activeDrag.ox + dx, -width, width);
            node.dy = clamp(activeDrag.oy + dy, -height, height);
            if (node.rawId !== undefined) {
              dragStore.offsets[node.rawId] = { dx: node.dx, dy: node.dy };
            }
          });
          const finish = (event) => {
            if (!activeDrag || activeDrag.el !== el || activeDrag.pointerId !== event.pointerId) return;
            const moved = activeDrag.moved;
            activeDrag = null;
            try { el.releasePointerCapture(event.pointerId); } catch { /* not fatal */ }
            if (!moved) selectNode(node);
          };
          el.addEventListener('pointerup', finish);
          el.addEventListener('pointercancel', () => {
            if (activeDrag && activeDrag.el === el) activeDrag = null;
          });
        }

        for (const nb of nebulas) bindDrag(nb, nb.el);
        for (const c of comets) if (!c.it.star && c.el) bindDrag(c, c.el);
        if (dragStore.selectedId !== null) {
          const restored = nodeById.get(dragStore.selectedId);
          if (restored) selectNode(restored);
        }
        const onHostPointerDown = (event) => {
          if (event.target === host) closeDetail();
        };
        host.addEventListener('pointerdown', onHostPointerDown);

        let frame = 0;
        const draw = () => {
          const now = Date.now();
          for (const body of bodies) {
            const period = body.period;
            const anchor = body.lib.lastTs === null || body.lib.lastTs === undefined ? now : body.lib.lastTs;
            const raw = (now - anchor) / period + body.phase;
            const nu = ((raw % 1) + 1) % 1 * Math.PI * 2;
            const r = body.a * (1 - body.e * body.e) / (1 + body.e * Math.cos(nu));
            const x = cx + r * Math.cos(nu);
            const y = cy + r * Math.sin(nu) * Math.sqrt(1 - body.e * body.e);
            body.planet.style.left = x - body.size / 2 + 'px';
            body.planet.style.top = y - body.size / 2 + 'px';

            // 一颗星一场自己的雪：雪片只在这颗星周围落，融雪时它才泛冷。
            const u = anchor === now ? 0 : (((now - anchor) / period) % 1 + 1) % 1;
            const weather = seasonWeather(u);
            body.snowcap.style.height = (body.size * (0.06 + 0.55 * weather.cover)) + 'px';
            body.snowcap.style.opacity = weather.cover > 0.01 ? '1' : '0';
            const glows = [body.baseShadow];
            if (weather.cold > 0.02) {
              glows.push('0 0 ' + (8 + 16 * weather.cold).toFixed(1) + 'px rgba(150,205,255,' +
                (0.62 * weather.cold).toFixed(3) + ')');
            }
            if (weather.warm > 0.02) {
              glows.push('0 0 ' + (7 + 15 * weather.warm).toFixed(1) + 'px rgba(255,191,116,' +
                (0.52 * weather.warm).toFixed(3) + ')');
            }
            body.planet.style.boxShadow = glows.join(', ');
            const seed = hashPhase(body.lib.id);
            for (let k = 0; k < body.flakes.length; k += 1) {
              const f = body.flakes[k];
              if (weather.snowing <= 0.01) {
                f.style.opacity = '0';
                continue;
              }
              const t = (((now / 1000) * (0.42 + k * 0.035) + k * 0.19 + seed) % 1 + 1) % 1;
              const spread = body.size * (0.9 + 1.7 * ((k * 0.37 + seed) % 1));
              const side = (k % 2 === 0 ? 1 : -1) * spread * (0.35 + 0.65 * ((k * 0.61 + 0.3) % 1));
              const fx = x + side * (0.7 + 0.3 * t) + Math.sin(now / 650 + k * 1.7) * 1.2;
              const fy = y - body.size * 0.42 - (1 - t) * body.size * 2.1;
              f.style.left = (fx - 1) + 'px';
              f.style.top = (fy - 1) + 'px';
              f.style.opacity = String(clamp(weather.snowing * Math.sin(Math.PI * t) * 0.95, 0, 1));
            }
            for (let k = 0; k < body.drops.length; k += 1) {
              const d = body.drops[k];
              if (weather.melting <= 0.01 || weather.cover <= 0.02) {
                d.style.opacity = '0';
                continue;
              }
              const t = (((now / 1000) * 0.75 + k * 0.37 + seed) % 1 + 1) % 1;
              const dx = x + (k - 1) * body.size * 0.42 + Math.sin(seed * 20 + k) * 1.2;
              const dy = y + body.size * 0.3 + t * body.size * 1.5;
              d.style.left = (dx - 1) + 'px';
              d.style.top = (dy - 2) + 'px';
              d.style.opacity = String(clamp(weather.cold * (1 - t) * 0.9, 0, 1));
            }
            // 春：化雪时飘几片花瓣；夏：流萤绕着暖光飞；秋：落叶一片片往下旋。
            for (let k = 0; k < body.petals.length; k += 1) {
              const pe = body.petals[k];
              if (weather.spring <= 0.01) {
                pe.style.opacity = '0';
              } else {
                const t = (((now / 1000) * (0.3 + k * 0.045) + k * 0.23 + seed) % 1 + 1) % 1;
                const sway = Math.sin(now / 900 + k * 1.9 + seed * 5) * body.size * 0.42;
                const px = x + (k % 2 === 0 ? 1 : -1) * body.size * (0.25 + 0.55 * ((k * 0.31 + seed) % 1)) + sway * (0.45 + 0.55 * t);
                const py = y - body.size * 2.0 + t * body.size * 3.8;
                pe.style.left = (px - 2) + 'px';
                pe.style.top = (py - 1.5) + 'px';
                pe.style.transform = 'rotate(' + (35 + 200 * t + k * 43).toFixed(0) + 'deg)';
                pe.style.opacity = String(clamp(weather.spring * Math.sin(Math.PI * t) * 0.92, 0, 1));
              }
              const mo = body.motes[k];
              if (weather.summer <= 0.01) {
                mo.style.opacity = '0';
              } else {
                const ang = now / 1250 * (0.65 + k * 0.08) * (k % 2 === 0 ? 1 : -1) + k * 1.57 + seed * 6.28;
                const rx = body.size * (0.88 + 0.28 * Math.sin(now / 2100 + k));
                const ry = body.size * (0.56 + 0.15 * Math.cos(now / 1700 + k * 2));
                const px = x + Math.cos(ang) * rx;
                const py = y + Math.sin(ang) * ry - body.size * 0.12;
                mo.style.left = (px - 1.5) + 'px';
                mo.style.top = (py - 1.5) + 'px';
                mo.style.opacity = String(clamp(weather.summer * (0.5 + 0.5 * Math.sin(now / 420 + k * 2.1) * Math.sin(now / 420 + k * 2.1)) * 0.95, 0, 1));
              }
              const le = body.leaves[k];
              if (weather.autumn <= 0.01) {
                le.style.opacity = '0';
              } else {
                const t = (((now / 1000) * (0.32 + k * 0.05) + k * 0.27 + seed) % 1 + 1) % 1;
                const px = x + Math.sin(t * Math.PI * 2 + k * 1.7 + seed * 6) * body.size * (0.55 + 0.4 * t);
                const py = y - body.size * 2.1 + t * body.size * 4.2;
                le.style.left = (px - 2.5) + 'px';
                le.style.top = (py - 1.5) + 'px';
                le.style.transform = 'rotate(' + (20 + 260 * t + k * 61).toFixed(0) + 'deg)';
                le.style.opacity = String(clamp(weather.autumn * Math.sin(Math.PI * t) * 0.9, 0, 1));
              }
            }
            const dx = x - cx;
            const dy = y - cy;
            const len = Math.hypot(dx, dy) || 1;
            const off = body.size / 2 + 20;
            body.label.style.left = clamp(x + (dx / len) * off, 24, width - 24) + 'px';
            body.label.style.top = clamp(y + (dy / len) * off, 12, height - 12) + 'px';
            for (const moon of body.moons) {
              const ang = (now / 1600) * (1 + moon.i * 0.13) + moon.i * 2.1;
              const rad = body.size / 2 + 5 + moon.i * 3;
              moon.el.style.left = (x + Math.cos(ang) * rad - 1.5) + 'px';
              moon.el.style.top = (y + Math.sin(ang) * rad - 1.5) + 'px';
            }
          }
          for (const nb of nebulas) {
            const breath = Math.sin(now / 1500 + nb.phase * Math.PI * 2);
            const nx = clamp(nb.baseX + nb.dx, nb.w / 2 + 4, width - nb.w / 2 - 4);
            const ny = clamp(nb.baseY + nb.dy, nb.h / 2 + 4, height - nb.h / 2 - 18);
            nb.x = nx;
            nb.y = ny;
            nb.cloud.style.left = (nx - nb.w / 2) + 'px';
            nb.cloud.style.top = (ny - nb.h / 2) + 'px';
            nb.cloud.style.transform = 'scale(' + (1 + 0.045 * breath).toFixed(3) + ')';
            nb.cloud.style.opacity = String(0.84 + 0.16 * (0.5 + 0.5 * breath));
            if (nb.badge) {
              nb.badge.style.left = clamp(nx + nb.w * 0.28, 4, width - 104) + 'px';
              nb.badge.style.top = clamp(ny + nb.h * 0.42, 4, height - 18) + 'px';
            }
          }
          for (const c of comets) {
            const raw = (now - c.it.dueAt) / c.it.periodMs; // 到点那一刻正好在近日点
            const nu = ((raw % 1) + 1) % 1 * Math.PI * 2;
            const r = c.a * (1 - c.e * c.e) / (1 + c.e * Math.cos(nu));
            const gx = cx + r * Math.cos(nu);
            const gy = cy + r * Math.sin(nu) * Math.sqrt(1 - c.e * c.e);
            const x = clamp(gx + c.dx, 6, width - 6);
            const y = clamp(gy + c.dy, 6, height - 6);
            c.x = x;
            c.y = y;
            c.head.style.left = x - c.size / 2 + 'px';
            c.head.style.top = y - c.size / 2 + 'px';
            if (c.badge) {
              c.badge.style.left = clamp(x + c.size / 2 + 3, 4, width - 34) + 'px';
              c.badge.style.top = clamp(y - c.size / 2 - 9, 4, height - 16) + 'px';
            }
            const angle = Math.atan2(y - cy, x - cx);
            const near = clamp(1 - (r - c.a * (1 - c.e)) / (c.a * 2 * c.e + 0.001), 0, 1);
            const tailLen = 5 + 26 * near;
            c.tail.style.width = tailLen + 'px';
            c.tail.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'rad) translateY(-50%)';
            c.head.style.opacity = String(0.55 + 0.45 * near);
          }
          for (const link of linkLines) {
            link.line.setAttribute('x1', link.from.x);
            link.line.setAttribute('y1', link.from.y);
            link.line.setAttribute('x2', link.to.x);
            link.line.setAttribute('y2', link.to.y);
            if (link.nebula) {
              link.line.style.strokeDashoffset = String((-now / 85 + link.phase * 4) % 1000);
            }
          }
          frame = window.requestAnimationFrame(draw);
        };
        frame = window.requestAnimationFrame(draw);

        return () => {
          host.removeEventListener('pointerdown', onHostPointerDown);
          window.cancelAnimationFrame(frame);
          host.textContent = '';
        };
      }, [libs, orbits, stars, events, mainStars]);

      return h('div', { className: 'dshsky', ref: hostRef, role: 'group', 'aria-label': t('panelLabel') });
    }

    function OrbitIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 16;
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
      }, [
        h('ellipse', {
          key: 'ring',
          cx: 12,
          cy: 12,
          rx: 9.2,
          ry: 3.8,
          transform: 'rotate(-24 12 12)',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          opacity: 0.85,
        }),
        h('circle', { key: 'core', cx: 12, cy: 12, r: 2.4, fill: 'currentColor' }),
        h('circle', { key: 'moon', cx: 20.4, cy: 8.26, r: 1.05, fill: 'currentColor', opacity: 0.7 }),
      ]);
    }

    function statusPillClass(status) {
      if (status === 'nebula') return 'dshorb-pill dshorb-pillNebula';
      if (status === 'terrain') return 'dshorb-pill dshorb-pillTerrain';
      if (status === 'gone') return 'dshorb-pill dshorb-pillGone';
      return 'dshorb-pill dshorb-pillOrbit';
    }

    function statusLabel(status) {
      if (status === 'nebula') return t('statusNebula');
      if (status === 'terrain') return t('statusTerrain');
      if (status === 'gone') return t('statusGone');
      return t('statusOrbit');
    }

    function proofOf(item) {
      return item && Number.isFinite(item.proof) ? item.proof : 0;
    }

    function pendingProofOf(item) {
      return item && Number.isFinite(item.unverified) ? item.unverified : 0;
    }

    function linkIdsOf(item) {
      const raw = item && Array.isArray(item.links) ? item.links : [];
      const out = [];
      for (const l of raw) {
        const id = typeof l === 'number' ? l : (l && typeof l === 'object' ? l.id : null);
        if (typeof id === 'number' && Number.isFinite(id) && !out.includes(id)) out.push(id);
      }
      return out;
    }

    function evidenceOf(item) {
      return item && Array.isArray(item.evidence) ? item.evidence : [];
    }

    function evidenceKindLabel(kind) {
      if (kind === 'user') return t('evidenceKindUser');
      if (kind === 'artifact') return t('evidenceKindArtifact');
      return t('evidenceKindSelf');
    }

    const TRACE_NAMES = {
      zh: {
        new: '记下', merge: '并入旧话', evidence: '补证据', shatter: '碎成星云', 'auto-shatter': '自动碎成星云',
        link: '牵线', 'reform-blocked': '重组被拦', reform: '重组落地', revisit: '回访', 'revisit-unproved': '回访（欠证）',
        settle: '落地', rehearse: '主动想起', 'bridge-rehearse': 'Nebula 想起', 'memory-rehearse': '主记忆翻到',
        'memory-writeback': '写回主记忆', 'bind-nebula': '绑定 Nebula', 'nebula-conflict': '识破顶撞',
        restore: '恢复', forget: '放手', reopen: '重新托起', refine: '带着新证据改写',
      },
      en: {
        new: 'created', merge: 'merged', evidence: 'evidence', shatter: 'shattered', 'auto-shatter': 'auto-shattered',
        link: 'linked', 'reform-blocked': 're-form blocked', reform: 're-formed', revisit: 'revisited',
        'revisit-unproved': 'revisit (no proof)', settle: 'settled', rehearse: 'active recall',
        'bridge-rehearse': 'Nebula recall', 'memory-rehearse': 'main-memory recall', 'memory-writeback': 'written to main memory',
        'bind-nebula': 'bound to Nebula', 'nebula-conflict': 'conflict spotted', restore: 'restored', forget: 'let go',
        reopen: 'lifted back into orbit', refine: 'refined with new proof',
      },
    };

    function traceName(type) {
      const locale = hostLocale() === 'zh' ? 'zh' : 'en';
      return (TRACE_NAMES[locale] && TRACE_NAMES[locale][type]) || TRACE_NAMES.en[type] || String(type || 'event');
    }

    const SPIRAL_EVENT_NAMES = {
      zh: {
        settle: '落成地形', reopen: '新正证据把地形重新托起', refine: '带着新证据改写并转圈',
        shatter: '碎成星云体', reform: '带着新证据重新凝形',
      },
      en: {
        settle: 'settled into terrain', reopen: 'lifted from terrain by fresh proof', refine: 'refined with fresh proof',
        shatter: 'shattered into nebula', reform: 're-formed with fresh proof',
      },
    };

    function spiralEventName(type) {
      const locale = hostLocale() === 'zh' ? 'zh' : 'en';
      return (SPIRAL_EVENT_NAMES[locale] && SPIRAL_EVENT_NAMES[locale][type]) || String(type || 'turn');
    }

    function formatMoment(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
      const d = new Date(value);
      return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function EvidenceList({ evidence }) {
      const list = Array.isArray(evidence) ? evidence : [];
      if (list.length === 0) {
        return h('div', { className: 'dshorb-evidence' }, [
          h('div', { className: 'dshorb-evidenceEmpty', key: 'empty' }, t('evidenceEmpty')),
        ]);
      }
      return h('div', { className: 'dshorb-evidence' }, list.map((ev, index) => {
        const ok = ev && ev.verified === true;
        return h('div', { className: 'dshorb-evidenceItem', key: 'ev' + index }, [
          h('div', { className: 'dshorb-evidenceHead', key: 'head' }, [
            h('span', { className: 'dshorb-evidenceKind', key: 'kind' }, evidenceKindLabel(ev && ev.kind)),
            h('span', { className: ok ? 'dshorb-evidenceOk' : 'dshorb-evidenceWait', key: 'state' },
              ok ? '✓ ' + t('evidenceVerified') : '… ' + t('evidencePending')),
          ]),
          h('div', { className: 'dshorb-evidenceQuote', key: 'quote' }, ev && typeof ev.quote === 'string' ? ev.quote : ''),
          ev && typeof ev.ref === 'string' && ev.ref !== ''
            ? h('div', { className: 'dshorb-evidenceRef', key: 'ref' }, t('evidenceRef', { ref: ev.ref }))
            : null,
        ]);
      }));
    }

    function OrbitItem({ item, now, sessionLabel }) {
      const locale = hostLocale();
      const [open, setOpen] = useState(false);
      const inOrbit = item.status === 'orbit' && typeof item.dueAt === 'number';
      const remaining = inOrbit ? item.dueAt - now : null;
      const farOut = inOrbit && remaining > FAR_RETURN_MS;
      const proof = proofOf(item);
      const pending = pendingProofOf(item);
      const pendingText = pending > 0 ? ' · ' + t('proofPending', { count: pending }) : '';
      const links = linkIdsOf(item);
      const evidence = evidenceOf(item);
      const rawText = typeof item.text === 'string' ? item.text : '';
      const previewText = (rawText.trim() === '' ? t('emptyText') : rawText).replace(/\s+/g, ' ').trim();
      const label = sessionLabel || '当前对话';
      const toggle = () => setOpen((value) => !value);
      const onSummaryKeyDown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggle();
        }
      };

      let dueValue;
      let dueValueClass = 'dshorb-dueValue';
      if (!inOrbit) {
        dueValue = item.status === 'orbit'
          ? '—'
          : item.status === 'nebula'
            ? t('dueNebula')
            : item.status === 'terrain'
              ? t('dueLanded')
              : t('dueNone');
        dueValueClass += ' dshorb-dueNone';
      } else if (remaining <= 0) {
        dueValue = t('dueOverdue');
        dueValueClass += ' dshorb-duePast';
      } else if (farOut) {
        dueValue = t('dueFar');
        dueValueClass += ' dshorb-dueFar';
      } else {
        dueValue = formatRemaining(remaining, locale);
        if (remaining < 3600000) dueValueClass += ' dshorb-dueSoon';
      }

      const summary = h('div', {
        key: 'summary',
        className: 'dshorb-itemSummary',
        role: 'button',
        tabIndex: 0,
        'aria-expanded': open,
        title: open ? '点击收起' : '点击展开详情',
        onClick: toggle,
        onKeyDown: onSummaryKeyDown,
      }, [
        h('span', { key: 'chevron', className: 'dshorb-chevron', 'aria-hidden': 'true' }, open ? '▾' : '▸'),
        h('span', { key: 'id', className: 'dshorb-id' }, '#' + item.id),
        h('span', { key: 'pill', className: statusPillClass(item.status) }, statusLabel(item.status)),
        h('span', { key: 'session', className: 'dshorb-sessionBadge', title: '所属会话：' + label }, '会话 · ' + label),
        h('span', { key: 'preview', className: 'dshorb-preview' }, previewText),
        inOrbit
          ? h('span', { key: 'due', className: dueValueClass + ' dshorb-summaryDue', title: t('dueLabel') }, dueValue)
          : null,
      ]);

      const details = open ? h('div', { key: 'details', className: 'dshorb-details' }, [
        h('div', { key: 'head', className: 'dshorb-itemHead' }, [
          h('span', { key: 'visits' }, t('fieldVisits', { count: item.visits })),
          item.spiral && Number.isFinite(item.spiral.turns) && item.spiral.turns > 0
            ? h('span', { key: 'spiral', title: '落地不是终点：旧话留在每一圈，容量随圈数上长' }, '螺旋 ' + item.spiral.turns + ' 圈')
            : null,
          h('span', {
            key: 'proof',
            className: 'dshorb-pill ' + (proof > 0 ? 'dshorb-proofYes' : 'dshorb-proofNo'),
          }, '✓ ' + t('proofBadge', { count: proof }) + pendingText),
          links.length > 0
            ? h('span', { key: 'links', className: 'dshorb-links' },
                t('linksLabel', { ids: links.map((id) => '#' + id).join(' ') }))
            : null,
          inOrbit && !farOut
            ? h('span', { key: 'dueAt', className: 'dshorb-dueAt' }, t('dueLabel') + ' ' + formatDueAt(item.dueAt, locale))
            : null,
        ]),
        h('div', { key: 'text', className: 'dshorb-text' }, rawText === '' ? t('emptyText') : rawText),
        item.nebula && item.nebula.why
          ? h('div', { key: 'why', className: 'dshorb-why' }, '碎了：' + item.nebula.why)
          : null,
        h('div', { key: 'proofLabel', className: 'dshorb-detailLabel' }, '正证据' + pendingText),
        h(EvidenceList, { key: 'evidence', evidence }),
        h('div', { key: 'params', className: 'dshorb-params' }, [
          h('span', { key: 'q' }, [t('fieldQ') + ' ', h('strong', { key: 'v' }, heatText(item.q))]),
          h('span', { key: 'e' }, [t('fieldE') + ' ', h('strong', { key: 'v' }, eccentricityText(item.e))]),
          Number.isFinite(item.heatCeiling)
            ? h('span', { key: 'cap' }, '热度容量 ' + heatText(item.heatCeiling))
            : null,
        ]),
      ]) : null;

      return h('li', { className: 'dshorb-item' + (open ? ' dshorb-itemOpen' : ' dshorb-itemFolded') }, [summary, details]);
    }

    function EmptyState({ kind }) {
      const title = kind === 'missing' ? t('missingTitle') : t('emptyTitle');
      const hint = kind === 'missing' ? t('missingHint') : t('emptyHint');
      return h('div', { className: 'dshorb-empty' }, [
        h('div', { className: 'dshorb-emptyTitle', key: 'title' }, title),
        h('div', { className: 'dshorb-emptyHint', key: 'hint' }, hint),
      ]);
    }

    function MainStarItem({ star }) {
      const statusLabel = {
        live: t('mainStarLive'),
        superseded: t('mainStarSuperseded'),
        sunken: t('mainStarSunken'),
        gone: t('mainStarGone'),
      }[star?.status] || String(star?.status || '');
      const meta = [star?.kind || '', star?.emo || '', star?.at ? formatMoment(star.at) : '', statusLabel]
        .filter(Boolean)
        .join(' · ');
      return h('li', { className: 'dshorb-mainItem' }, [
        h('div', { className: 'dshorb-mainHead', key: 'head' }, [
          h('span', { className: 'dshorb-mainKind', key: 'kind' }, '✦ #' + (star?.id ?? '?')),
          h('span', { key: 'meta' }, meta),
        ]),
        h('div', { className: 'dshorb-mainText', key: 'text' }, star?.text || t('emptyText')),
      ]);
    }

    // ---------- abstract map (read-only concept sketch) ----------

    function mapSeed(text) {
      let h = 2166136261;
      for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    }

    function mapRandom(seed) {
      let s = seed >>> 0;
      return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
    }

    function mapSourceOf(node) {
      const s = node && node.sources ? node.sources : {};
      const entries = [['orbit', (s.orbit || 0) * 1.1], ['wiki', s.wiki || 0], ['diary', s.diary || 0], ['note', s.note || 0]];
      entries.sort((a, b) => b[1] - a[1]);
      return entries[0][1] > 0 ? entries[0][0] : 'orbit';
    }

    function mapRadius(node) {
      const w = Number.isFinite(node.weight) ? node.weight : (node.count || 1);
      return Math.max(4.5, Math.min(16, 4 + Math.sqrt(Math.max(1, w)) * 0.85));
    }

    function mapLayout(data) {
      const W = 720;
      const H = 300;
      const padX = 30;
      const padTop = 24;
      const padBottom = 30;
      const focus = data && data.focus ? data.focus : null;
      const neighbors = data && Array.isArray(data.neighbors) ? data.neighbors.slice(0, 20) : [];
      const showingFocus = Boolean(focus && data.center && neighbors.length > 0);

      if (showingFocus) {
        const center = data.center;
        const cNode = {
          term: center.term, x: W / 2, y: H / 2, r: Math.min(20, mapRadius(center) + 3),
          src: mapSourceOf(center), centerNode: true, node: center,
        };
        const outerN = Math.min(10, neighbors.length);
        const innerN = Math.max(0, neighbors.length - outerN);
        const nodes = [cNode];
        neighbors.forEach((n, i) => {
          const outer = i < outerN;
          const angle = outer
            ? (i / outerN) * Math.PI * 2 + 0.22
            : ((i - outerN) / Math.max(1, innerN)) * Math.PI * 2 + 0.48;
          const rx = outer ? 274 : 158;
          const ry = outer ? 104 : 54;
          nodes.push({
            term: n.term,
            x: W / 2 + Math.cos(angle) * rx,
            y: H / 2 + Math.sin(angle) * ry,
            r: Math.min(14, mapRadius(n)),
            src: mapSourceOf(n),
            centerNode: false,
            node: n,
          });
        });
        const pos = new Map(nodes.map((n) => [n.term, n]));
        const edges = [];
        if (pos.size > 1) {
          // 焦点图只画从中心伸出去的那几条线；线的轻重就是关联强度。
          nodes.slice(1).forEach((n) => {
            edges.push({ a: cNode.term, b: n.term, strength: Number(n.node.strength) || 0, cooc: Number(n.node.cooc) || 0 });
          });
        }
        return { W, H, nodes, edges, showingFocus, pos };
      }

      const top = data && Array.isArray(data.nodes) ? data.nodes.slice(0, 32) : [];
      if (top.length === 0) return { W, H, nodes: [], edges: [], showingFocus: false, pos: new Map() };
      const rand = mapRandom(mapSeed(top.map((n) => n.term).join('|')));
      const g = top.map((node, i) => {
        const angle = (i / top.length) * Math.PI * 2 + rand() * 0.7;
        const rr = 70 + rand() * 145;
        return {
          term: node.term,
          x: W / 2 + Math.cos(angle) * rr,
          y: H / 2 + Math.sin(angle) * rr * 0.43,
          vx: 0, vy: 0, r: mapRadius(node), src: mapSourceOf(node), centerNode: false, node,
        };
      });
      const index = new Map(g.map((n) => [n.term, n]));
      const edges = (data.edges || []).filter((e) => index.has(e.a) && index.has(e.b)).slice(0, 180);
      let temp = 1;
      for (let step = 0; step < 130; step += 1) {
        for (const n of g) { n.vx = 0; n.vy = 0; }
        const k = Math.sqrt((W * H) / g.length) * 0.62;
        for (let i = 0; i < g.length; i += 1) {
          for (let j = i + 1; j < g.length; j += 1) {
            const a = g[i]; const b = g[j];
            let dx = a.x - b.x; let dy = a.y - b.y;
            let d = Math.sqrt(dx * dx + dy * dy);
            if (d < 0.5) { dx = (rand() - 0.5) * 2; dy = (rand() - 0.5) * 2; d = 1; }
            const f = (k * k / Math.max(12, d)) * 0.026;
            const ux = dx / d; const uy = dy / d;
            a.vx += ux * f; a.vy += uy * f; b.vx -= ux * f; b.vy -= uy * f;
          }
        }
        for (const e of edges) {
          const a = index.get(e.a); const b = index.get(e.b);
          const dx = b.x - a.x; const dy = b.y - a.y;
          const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
          const f = (d - k * 0.66) * 0.012 * (0.55 + (Number(e.strength) || 0) * 0.7);
          const ux = dx / d; const uy = dy / d;
          a.vx += ux * f; a.vy += uy * f; b.vx -= ux * f; b.vy -= uy * f;
        }
        for (const n of g) {
          n.vx += (W / 2 - n.x) * 0.0035;
          n.vy += (H / 2 - n.y) * 0.009;
          const cap = 9 * temp;
          n.vx = Math.max(-cap, Math.min(cap, n.vx * 0.64));
          n.vy = Math.max(-cap, Math.min(cap, n.vy * 0.64));
          n.x = Math.max(padX, Math.min(W - padX, n.x + n.vx * temp));
          n.y = Math.max(padTop + n.r, Math.min(H - padBottom - n.r, n.y + n.vy * temp));
        }
        temp *= 0.975;
      }
      return { W, H, nodes: g, edges, showingFocus: false, pos: index };
    }

    function AbstractMapPanel({ tick, sessionId, galaxyId }) {
      const [open, setOpen] = useState(false);
      const [focus, setFocus] = useState('');
      const [draft, setDraft] = useState('');
      const [data, setData] = useState(null);
      const [phase, setPhase] = useState('idle');
      const [error, setError] = useState('');
      const [retry, setRetry] = useState(0);
      const hadData = useRef(false);
      const loadedScope = useRef('');

      useEffect(() => {
        if (!open || !sessionId) return undefined;
        let active = true;
        const scopeKey = sessionId + '\u0000' + (galaxyId || '') + '\u0000' + focus;
        const changed = loadedScope.current !== scopeKey;
        if (changed) {
          loadedScope.current = scopeKey;
          hadData.current = false;
          setData(null);
        }
        if (!hadData.current) setPhase('loading');
        setError('');
        let url;
        const params = new URLSearchParams();
        params.set('session', sessionId);
        if (galaxyId) params.set('galaxy', galaxyId);
        if (focus) params.set('focus', focus);
        const suffix = '?' + params.toString();
        try {
          url = new URL(MAP_PATH + suffix, document.baseURI).toString();
        } catch {
          url = '/' + MAP_PATH + suffix;
        }
        fetch(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
          .then((response) => response.json().catch(() => null).then((body) => ({ status: response.status, body })))
          .then((result) => {
            if (!active) return;
            if (!result.body || result.body.ok !== true) {
              setPhase(hadData.current ? 'ready' : 'error');
              setError(result.body && result.body.message ? String(result.body.message) : 'HTTP ' + result.status);
              return;
            }
            hadData.current = true;
            setData(result.body);
            setPhase('ready');
          })
          .catch((err) => {
            if (!active || (err && err.name === 'AbortError')) return;
            setPhase(hadData.current ? 'ready' : 'error');
            setError(err instanceof Error ? err.message : String(err));
          });
        return () => { active = false; };
      }, [open, focus, tick, retry, sessionId, galaxyId]);

      const layout = useMemo(() => mapLayout(data), [data]);
      const stats = data && data.stats ? data.stats : null;
      const center = data && data.center ? data.center : null;
      const neighbors = data && Array.isArray(data.neighbors) ? data.neighbors : [];
      const missingFocus = Boolean(data && data.missing);

      const goFocus = (term) => {
        const clean = String(term || '').trim();
        setDraft(clean);
        setFocus(clean);
      };

      const header = h('div', { className: 'dshmap-head', key: 'head' }, [
        h('span', { className: 'dshmap-title', key: 'title' }, t('mapTitle')),
        h('span', { className: 'dshmap-subtitle', key: 'sub' }, t('mapSubtitle')),
        h('button', { className: 'dshmap-btn', key: 'toggle', type: 'button', onClick: () => setOpen((v) => !v), 'aria-expanded': open },
          open ? t('mapClose') : t('mapOpen')),
      ]);
      const children = [header];

      if (open) {
        if (!data && (phase === 'loading' || phase === 'idle')) {
          children.push(h('div', { className: 'dshmap-note-text', key: 'loading' }, t('mapLoading')));
        } else if (!data && error) {
          children.push(h('div', { className: 'dshorb-banner dshorb-bannerError', key: 'error', role: 'alert' }, [
            h('div', { className: 'dshorb-bannerMain', key: 'main' }, error),
            h('button', { className: 'dshmap-btn', key: 'retry', type: 'button', onClick: () => setRetry((v) => v + 1) }, t('retry')),
          ]));
        } else if (data) {
          const legend = h('div', { className: 'dshmap-legend', key: 'legend' }, [
            h('span', { key: 'wiki' }, [h('i', { className: 'dshmap-dot', style: { background: '#7dd3fc' }, key: 'd' }), t('mapSourceWiki')]),
            h('span', { key: 'diary' }, [h('i', { className: 'dshmap-dot', style: { background: '#fbbf24' }, key: 'd' }), t('mapSourceDiary')]),
            h('span', { key: 'note' }, [h('i', { className: 'dshmap-dot', style: { background: '#86efac' }, key: 'd' }), t('mapSourceNote')]),
            h('span', { key: 'orbit' }, [h('i', { className: 'dshmap-dot', style: { background: '#c4b5fd' }, key: 'd' }), t('mapSourceOrbit')]),
          ]);
          children.push(h('div', { className: 'dshmap-body', key: 'body' }, [
            stats ? h('div', { className: 'dshmap-meta', key: 'meta' }, [
              h('span', { key: 'stats' }, t('mapStats', { sources: stats.sources, nodes: stats.nodes, edges: stats.edges })),
              legend,
            ]) : null,
            h('form', { className: 'dshmap-form', key: 'form', onSubmit: (e) => { e.preventDefault(); goFocus(draft); } }, [
              h('input', {
                className: 'dshmap-input', key: 'input', type: 'text', value: draft,
                onChange: (e) => setDraft(e.target.value), placeholder: t('mapFocusPlaceholder'),
                'aria-label': t('mapFocusPlaceholder'),
              }),
              h('button', { className: 'dshmap-btn', key: 'see', type: 'submit' }, t('mapSee')),
              focus ? h('button', { className: 'dshmap-btn', key: 'back', type: 'button', onClick: () => goFocus('') }, t('mapBack')) : null,
            ]),
            missingFocus ? h('div', { className: 'dshmap-note-text', key: 'missing' }, t('mapMissing', { term: data.focusRaw || focus })) : null,
            center && !missingFocus ? h('div', { className: 'dshmap-focusLine', key: 'focus' },
              '◎ ' + center.term + ' · 出现 ' + center.count + ' 次 / ' + center.docCount + ' 份记忆'
              + (center.sources ? ' · ' + [center.sources.orbit ? t('mapSourceOrbit') + ' ' + center.sources.orbit : '', center.sources.wiki ? t('mapSourceWiki') + ' ' + center.sources.wiki : '', center.sources.diary ? t('mapSourceDiary') + ' ' + center.sources.diary : '', center.sources.note ? t('mapSourceNote') + ' ' + center.sources.note : ''].filter(Boolean).join(' · ') : '')
            ) : null,
            layout.nodes.length === 0 ? h('div', { className: 'dshmap-note-text', key: 'empty' }, t('mapEmpty')) : null,
            layout.nodes.length > 0 ? h('div', { className: 'dshmap-canvas', key: 'canvas' },
              h('svg', { className: 'dshmap-svg', viewBox: '0 0 ' + layout.W + ' ' + layout.H, role: 'img', 'aria-label': t('mapTitle') }, [
                ...layout.edges.map((e, i) => {
                  const a = layout.pos.get(e.a); const b = layout.pos.get(e.b);
                  if (!a || !b) return null;
                  return h('line', {
                    key: 'e' + i, className: 'dshmap-edge', x1: a.x.toFixed(1), y1: a.y.toFixed(1), x2: b.x.toFixed(1), y2: b.y.toFixed(1),
                    strokeOpacity: (layout.showingFocus ? 0.18 : 0.05) + Math.min(0.32, (Number(e.strength) || 0) * 0.46),
                    strokeWidth: 0.8 + Math.min(1.1, Math.log2(2 + (Number(e.cooc) || 0)) * 0.22),
                  });
                }),
                ...layout.nodes.map((n) => {
                  const isCenter = Boolean(n.centerNode);
                  const tooltip = n.term + ' · 出现 ' + (n.node.count || 0) + ' 次 · ' + (n.node.docCount || 0) + ' 份记忆';
                  const label = n.term.length > 9 ? n.term.slice(0, 9) + '…' : n.term;
                  return h('g', {
                    key: 'n-' + n.term, transform: 'translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')',
                    role: 'button', tabIndex: 0, onClick: () => goFocus(isCenter ? '' : n.term),
                    onKeyDown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); goFocus(isCenter ? '' : n.term); } },
                  }, [
                    h('title', { key: 'tip' }, tooltip),
                    h('circle', { key: 'dot', className: 'dshmap-node dshmap-' + n.src + (isCenter ? ' dshmap-center' : ''), r: n.r.toFixed(1) }),
                    h('text', { key: 'label', className: 'dshmap-label' + (isCenter ? ' dshmap-labelFocus' : ''), y: (n.r + 13).toFixed(1) }, label),
                  ]);
                }),
              ]), null) : null,
            layout.showingFocus && neighbors.length > 0 ? h('div', { className: 'dshmap-neighbors', key: 'neighbors' }, [
              h('span', { className: 'dshmap-note-text', key: 'label' }, t('mapNeighbors') + '：'),
              ...neighbors.slice(0, 14).map((n) => h('button', {
                key: 'nb-' + n.term, type: 'button', className: 'dshmap-neighbor', onClick: () => goFocus(n.term),
                title: '一起出现 ' + n.cooc + ' 次',
              }, [h('b', { key: 'b' }, n.term), h('span', { key: 's' }, Math.round((Number(n.strength) || 0) * 100) + '%')])),
            ]) : null,
            h('div', { className: 'dshmap-note-text', key: 'disclaimer' }, t('mapDisclaimer') + ' ' + t('mapClick')),
          ]));
        }
      }
      return h('div', { className: 'dshmap-panel', key: 'map' }, children);
    }

    function selectSessionChoices(state) {
      const byId = state && state.byId
      if (!byId || typeof byId !== 'object') return '[]'
      // 只有用户开的对话可以接进宇宙。审查、整理等子智能体挂在同一个
      // state 里，但它们的 id 不是 session- 开头，不能占一个星系。
      const rows = Object.values(byId)
        .filter((session) => session && typeof session === 'object')
        .map((session) => {
          const id = String(session.id ?? session.sessionId ?? '')
          if (!id.startsWith('session-')) return null
          const title = String(session.title ?? session.name ?? session.displayTitle ?? '').trim().slice(0, 80)
          return id ? { id, title } : null
        })
        .filter(Boolean)
        .slice(0, 120)
      return JSON.stringify(rows)
    }

    function talkTime(ms) {
      const value = Number(ms);
      if (!Number.isFinite(value)) return '';
      try {
        return new Date(value).toLocaleString('zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      } catch {
        return '';
      }
    }

    // 宿主 Console 是工厂每次新建的函数。若每次随轨道页倒计时重新取一次，
    // React 会把它当成另一种组件，整座世界每秒卸载重挂、清空页签和滚动位置。
    // 按 world id 认住同一份组件，让轨道页自己的重绘不再重启它。
    const hostedWorldConsoles = new Map();
    function hostedConsoleFor(worldId) {
      const key = String(worldId || '');
      if (!key) return null;
      if (hostedWorldConsoles.has(key)) return hostedWorldConsoles.get(key);
      if (typeof window === 'undefined' || typeof window.__dshWorldConsoleFor !== 'function') return null;
      try {
        const component = window.__dshWorldConsoleFor(key);
        if (typeof component === 'function') {
          hostedWorldConsoles.set(key, component);
          return component;
        }
      } catch { /* 宿主组件尚未就绪，下次重绘再取，不缓存失败。 */ }
      return null;
    }

    function WorldPanel({ sessionId, galaxyId, galaxyName, tick, active = false }) {
      const [data, setData] = useState(null);
      const [phase, setPhase] = useState('loading');
      const [errorText, setErrorText] = useState('');
      const [retry, setRetry] = useState(0);

      useEffect(() => {
        if (!sessionId || !galaxyId || !active) return undefined;
        let alive = true;
        fetch(worldUrl(sessionId, galaxyId), { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
          .then((response) => response.json().catch(() => null).then((body) => ({ response, body })))
          .then(({ response, body }) => {
            if (!alive) return;
            if (!response.ok || !body || body.ok !== true) {
              setPhase(data ? 'ready' : 'error');
              setErrorText(body && body.message ? String(body.message) : 'HTTP ' + response.status);
              return;
            }
            setData(body);
            setPhase('ready');
            setErrorText('');
          })
          .catch((error) => {
            if (!alive) return;
            setPhase(data ? 'ready' : 'error');
            setErrorText(error instanceof Error ? error.message : String(error));
          });
        return () => { alive = false; };
      }, [sessionId, galaxyId, tick, retry, active]);

      const world = data && data.world ? data.world : null;
      const Console = active && world && world.hostedWorldId ? hostedConsoleFor(world.hostedWorldId) : null;
      const shell = world ? '这个星系的世界账' : '世界';
      return h('section', { className: 'dshworld-wrap', key: 'world:' + galaxyId, style: active ? undefined : { display: 'none' } }, [
        h('div', { className: 'dshworld-bar', key: 'bar' }, [
          h('div', { key: 'label' }, [
            h('div', { className: 'dshworld-title', key: 'title' }, '✦ ' + shell),
            h('div', { className: 'dshworld-sub', key: 'sub' }, world
              ? '单星「' + galaxyName + '」自己的天气与季节。' + (world.hostedWorldId ? '控制台打开的是它在旧小屋里的那个世界。' : '这个小世界先住在这里，不借别的小屋。')
              : '接入星系时生成一个单独的世界；天气跟着这个星系的心情，季节跟着此刻的历法。'),
          ].filter(Boolean)),
          h('span', { key: 'live', className: 'dshworld-live' }, world && world.hostedWorldId ? '已接通小屋控制台' : '自己的小世界'),
        ]),
        active ? h('div', { key: 'body' }, [
          phase === 'loading' ? h('div', { className: 'dshworld-note', key: 'loading' }, '正在打开这个小世界…') : null,
          phase === 'error' ? h('div', { className: 'dshworld-error', key: 'err' }, '世界没打开：' + (errorText || '接口没有回应') + ' ') : null,
          phase === 'error' ? h('button', { className: 'dshworld-btn', key: 'retry', type: 'button', onClick: () => { setPhase('loading'); setRetry(retry + 1); } }, '再试一次') : null,
          world ? h('div', { className: 'dshworld-sky', key: 'sky' }, [
            h('span', { className: 'dshworld-kv', key: 'season' }, [h('span', { className: 'dshworld-seasonMark', key: 'mark' }, world.season.mark), h('span', { key: 'k' }, '季节 '), h('b', { key: 'v' }, world.season.year + ' · ' + world.season.name)]),
            h('span', { className: 'dshworld-kv', key: 'weather' }, [h('span', { key: 'k' }, '天气 '), h('b', { key: 'v' }, world.weather.text + '（' + world.weather.orbitLabel + '）')]),
            h('span', { className: 'dshworld-kv', key: 'source' }, [h('span', { key: 'k' }, '由本星系心情同步 '), h('b', { key: 'v' }, world.weather.source)]),
          ]) : null,
          world ? (Console ? h('div', { className: 'dshworld-console', key: 'console' }, h(Console, { worlds: [world.hostedWorldId] })) : h('div', { className: 'dshworld-note', key: 'own' }, [
            world.hostedWorldId
              ? '控制台组件还没装好：刷新一下页面再点「世界」。这个星系的世界账已经在这里了。'
              : '这是 ' + galaxyName + ' 自己的一个小世界：有天气、有季节，安安静静住在这里。旧小屋还没有为它开房间，所以这里先不假装有房间控制台。',
          ])) : null,
        ].filter(Boolean)) : null,
      ].filter(Boolean));
    }

    function StarTalkPanel({ sessionId, tick, onChanged, visible = true }) {
      const [tab, setTab] = useState('public');
      const [data, setData] = useState(null);
      const [phase, setPhase] = useState('loading');
      const [errorText, setErrorText] = useState('');
      const [threadId, setThreadId] = useState('');
      const [retry, setRetry] = useState(0);

      useEffect(() => {
        if (!sessionId || !visible) return undefined;
        let active = true;
        fetch(talkUrl(sessionId), {
          method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' },
        })
          .then((response) => response.json().catch(() => null).then((body) => ({ response, body })))
          .then(({ response, body }) => {
            if (!active) return;
            if (!response.ok || !body || body.ok !== true) {
              setPhase(data ? 'ready' : 'error');
              setErrorText(body && body.message ? String(body.message) : (body && body.code === 'orbit-unbound' ? '' : 'HTTP ' + response.status));
              return;
            }
            setData(body);
            setPhase('ready');
          })
          .catch((error) => {
            if (!active) return;
            setPhase(data ? 'ready' : 'error');
            setErrorText(error instanceof Error ? error.message : String(error));
          });
        return () => { active = false; };
      }, [sessionId, tick, retry, visible]);

      const galaxy = data && data.galaxy ? data.galaxy : null;
      const publicFeed = data && Array.isArray(data.publicFeed) ? data.publicFeed : [];
      const circleMine = data && data.circles && Array.isArray(data.circles.mine) ? data.circles.mine : [];
      const circleFeed = data && data.circles && Array.isArray(data.circles.feed) ? data.circles.feed : [];
      const threads = data && data.direct && Array.isArray(data.direct.threads) ? data.direct.threads : [];
      const quota = data && data.quota ? data.quota : { limit: 6, used: 0, remaining: 6, resetsAt: null };
      const counts = data && data.counts ? data.counts : { public: 0, circle: 0, direct: 0, threads: 0 };
      const pending = data && Number.isFinite(Number(data.pendingReplies)) ? Number(data.pendingReplies) : 0;
      const selectedThread = threads.find((item) => item.id === threadId) || threads[0] || null;
      const selectedThreadId = selectedThread ? selectedThread.id : '';

      const tabButton = (id, label, badge) => h('button', {
        key: 'tab-' + id, type: 'button', role: 'tab', 'aria-selected': tab === id,
        className: 'dshtalk-tab' + (tab === id ? ' is-active' : ''),
        onClick: () => setTab(id),
      }, [
        h('span', { key: 'label' }, label),
        badge ? h('span', { className: 'dshtalk-tabBadge', key: 'badge' }, String(badge)) : null,
      ].filter(Boolean));

      // 只读往来匣：帖子只展示作者、时间、原话和星标热度摘要，不提供任何添分或改写入口。
      const postCard = (post, keyPrefix) => h('div', { className: 'dshtalk-post', key: keyPrefix + post.id }, [
        h('div', { className: 'dshtalk-postHead', key: 'head' }, [
          h('span', { className: 'dshtalk-author', key: 'author' }, post.from && post.from.name ? post.from.name : '未知星系'),
          post.circleOwner ? h('span', { className: 'dshtalk-mine', key: 'mine' }, '我写的') : null,
          h('span', { className: 'dshtalk-time', key: 'time' }, talkTime(post.at)),
        ].filter(Boolean)),
        h('div', { className: 'dshtalk-text', key: 'text' }, post.text),
        h('div', { className: 'dshtalk-starRow', key: 'stars' }, [
          h('span', { className: 'dshtalk-starTotal', key: 'total' }, '✦ 星标热度 ' + (Number(post.heat) || 1)),
          h('span', { className: 'dshtalk-starBreak', key: 'breakdown' }, '初始 ' + (Number(post.initialHeat) || 1) + ' · 其他星系 ' + (Number(post.boosts) || 0) + ' 个添了 ' + (Number(post.added) || 0) + ' 分'),
        ]),
      ]);

      let body = null;
      if (phase === 'error' && !data) {
        body = h('div', { className: 'dshtalk-empty', key: 'load-error' }, [
          h('div', { key: 't' }, '星间信使没能打开：' + (errorText || '接口没有回应')),
          h('button', { key: 'retry', type: 'button', className: 'dshgal-btn', onClick: () => { setPhase('loading'); setRetry((value) => value + 1); } }, '再试一次'),
        ]);
      } else if (!data) {
        body = h('div', { className: 'dshtalk-empty', key: 'loading' }, '正在打开星间信使…');
      } else if (tab === 'public') {
        body = h('div', { className: 'dshtalk-pane', key: 'pane-public', role: 'tabpanel' }, [
          h('div', { className: 'dshtalk-sectionTitle', key: 'feed-title' }, '公开 · ' + publicFeed.length + ' 条'),
          publicFeed.length
            ? h('div', { className: 'dshtalk-feed', key: 'feed' }, publicFeed.slice().reverse().map((post) => postCard(post, 'pub:')))
            : h('div', { className: 'dshtalk-empty', key: 'empty' }, '公开信息还空着。'),
        ]);
      } else if (tab === 'circle') {
        body = h('div', { className: 'dshtalk-pane', key: 'pane-circle', role: 'tabpanel' }, [
          h('div', { className: 'dshtalk-roster', key: 'roster' },
            circleMine.length ? '我的朋友圈名单：' + circleMine.map((item) => item.name).join('、') : '我的朋友圈名单：名单是空的'),
          h('div', { className: 'dshtalk-sectionTitle', key: 'feed-title' }, '我能看见的朋友圈 · ' + circleFeed.length + ' 条'),
          circleFeed.length
            ? h('div', { className: 'dshtalk-feed', key: 'feed' }, circleFeed.slice().reverse().map((post) => postCard(post, 'cir:')))
            : h('div', { className: 'dshtalk-empty', key: 'empty' }, '这里还静悄悄的。'),
        ]);
      } else {
        let threadView = null;
        if (selectedThread) {
          threadView = h('div', { className: 'dshtalk-thread', key: 'thread' }, [
            h('div', { className: 'dshtalk-threadHead', key: 'head' }, [
              h('span', { key: 'name' }, '与 ' + (selectedThread.galaxy ? selectedThread.galaxy.name : '未知星系') + ' 的一对一'),
              selectedThread.active === false ? h('span', { className: 'dshtalk-status', key: 'gone' }, '已撤出 · 仅保留往来') : null,
            ].filter(Boolean)),
            h('div', { className: 'dshtalk-messages', key: 'messages' }, selectedThread.messages.map((message) => {
              const incoming = message.direction === 'in';
              const state = message.replyTo ? (incoming ? '对方的回信' : '我的回信') : (incoming ? '寄给我的' : '我主动寄出');
              const replied = message.repliedBy
                ? (incoming ? '已经回过这封' : '对方已经回过')
                : (incoming ? '还没回过' : '对方还没回');
              return h('div', { className: 'dshtalk-msg ' + (incoming ? 'dshtalk-msgIn' : 'dshtalk-msgOut'), key: message.id }, [
                h('div', { className: 'dshtalk-msgMeta', key: 'meta' }, [
                  h('span', { key: 'state' }, state),
                  h('span', { key: 'time' }, talkTime(message.at)),
                ]),
                h('div', { className: 'dshtalk-text', key: 'text' }, message.text),
                h('div', { className: 'dshtalk-replied', key: 'replied' }, replied),
              ]);
            })),
          ]);
        } else {
          threadView = h('div', { className: 'dshtalk-empty', key: 'no-thread' }, '还没有一对一往来。');
        }
        body = h('div', { className: 'dshtalk-pane', key: 'pane-direct', role: 'tabpanel' }, [
          h('div', { className: 'dshtalk-quota', key: 'quota' }, [
            h('div', { className: 'dshtalk-quotaTitle', key: 'title' },
              '主动发信额度 · 还剩 ' + quota.remaining + ' / ' + quota.limit + ' 条'),
            h('div', { className: 'dshgal-note', key: 'note' },
              '每个星系滚动 1 小时最多主动寄出 ' + quota.limit + ' 条一对一；回信不占额度，只算主动发出去的第一句。'
              + (quota.resetsAt ? ' 最早一条将在 ' + talkTime(quota.resetsAt) + ' 之后空出额度。' : '')),
            h('div', { className: 'dshtalk-quotaBar', key: 'bar' },
              h('span', { className: 'dshtalk-quotaFill', style: { width: Math.round(Math.max(0, Math.min(1, quota.remaining / Math.max(1, quota.limit))) * 100) + '%' } })),
          ]),
          h('div', { className: 'dshtalk-sectionTitle', key: 'threads-title' }, '一对一往来 · ' + threads.length + ' 个星系' + (pending ? ' · ' + pending + ' 条等我回' : '')),
          threads.length ? h('div', { className: 'dshtalk-threads', key: 'thread-tabs', role: 'tablist', 'aria-label': '一对一对话星系' }, threads.map((thread) => {
            const waiting = thread.messages.some((message) => message.canReply);
            return h('button', {
              key: thread.id, type: 'button', role: 'tab', 'aria-selected': thread.id === selectedThreadId,
              className: 'dshtalk-threadTab' + (thread.id === selectedThreadId ? ' is-active' : ''),
              onClick: () => setThreadId(thread.id),
            }, [
              h('span', { className: 'dshtalk-threadName', key: 'name' }, thread.galaxy ? thread.galaxy.name : thread.id),
              h('span', { className: 'dshtalk-threadLast', key: 'last' }, thread.messages.length ? thread.messages[thread.messages.length - 1].text : ''),
              waiting ? h('span', { className: 'dshtalk-wait', key: 'wait' }, '待回') : null,
            ].filter(Boolean));
          })) : null,
          threadView,
        ]);
      }

      const activeTab = tab === 'public' ? '公开信息' : (tab === 'circle' ? '朋友圈' : '一对一');
      return h('section', { className: 'dshtalk-wrap', 'aria-label': '星间信使' }, [
        h('div', { className: 'dshtalk-top', key: 'top' }, [
          h('div', { className: 'dshtalk-brand', key: 'brand' }, [
            h('span', { className: 'dshtalk-star', key: 'star', 'aria-hidden': 'true' }, '✦'),
            h('div', { key: 'words' }, [
              h('div', { className: 'dshtalk-title', key: 'title' }, '星间信使'),
              h('div', { className: 'dshtalk-sub', key: 'sub' }, galaxy ? '我现在是 ' + galaxy.name + ' · ' + galaxy.modeLabel : '三个地方：公开、朋友圈、一对一'),
            ]),
          ]),
          h('div', { className: 'dshtalk-counts', key: 'counts' }, [
            h('span', { className: 'dshtalk-pill', key: 'p' }, '公开 ' + counts.public),
            h('span', { className: 'dshtalk-pill', key: 'c' }, '朋友圈 ' + counts.circle),
            h('span', { className: 'dshtalk-pill' + (pending ? ' has-wait' : ''), key: 'd' }, '一对一 ' + counts.direct + (pending ? ' · 等我回 ' + pending : '')),
          ]),
        ]),
        h('div', { className: 'dshtalk-tabs', key: 'tabs', role: 'tablist', 'aria-label': '来往范围' }, [
          tabButton('public', '公开信息', 0),
          tabButton('circle', '朋友圈', 0),
          tabButton('direct', '一对一', pending || 0),
        ]),
        h('div', { className: 'dshtalk-readonly', key: 'readonly', role: 'note' },
          '这里是只读往来匣，写信、回信、改名单、添热度都由星系在自己的对话里用工具完成。'),
        errorText && phase !== 'error' ? h('div', { className: 'dshgal-error', key: 'error', role: 'alert' }, errorText) : null,
        body,
        h('div', { className: 'dshtalk-foot', key: 'foot' },
          '现在我打开的是「' + activeTab + '」。这里的话只在星间信使自己的往来账里，不自动写进任何星系的轨道、心境或天气，也不会替谁做决定。'),
      ].filter(Boolean));
    }

    function GalaxyAccessPanel({ access, sessions, sessionId, onChanged }) {
      const bindings = access && access.bindings && typeof access.bindings === 'object' ? access.bindings : {}
      const galaxies = access && Array.isArray(access.galaxies) ? access.galaxies : []
      const counts = access && access.universe && typeof access.universe === 'object'
        ? access.universe
        : { conversations: Object.keys(bindings).length, galaxies: galaxies.length }
      const legacyMode = Boolean(access && access.enabled === false)
      const boundEntries = Object.keys(bindings).map((sid) => ({
        sid,
        galaxy: galaxies.find((galaxy) => galaxy.id === bindings[sid]) || null,
      })).filter((entry) => entry.galaxy)
      const currentGalaxyId = bindings[sessionId] || ''
      const currentGalaxy = galaxies.find((galaxy) => galaxy.id === currentGalaxyId) || null
      const boundAccess = Boolean(currentGalaxy)
      const freeSessions = sessions.filter((session) => !bindings[session.id])

      const [open, setOpen] = useState(!boundAccess)
      const [target, setTarget] = useState(sessionId || (freeSessions[0] && freeSessions[0].id) || '')
      const [name, setName] = useState('')
      const [stars, setStars] = useState('')
      const [busy, setBusy] = useState(false)
      const [errorText, setErrorText] = useState('')
      const [notice, setNotice] = useState('')

      useEffect(() => {
        if (!boundAccess) setOpen(true)
      }, [boundAccess])

      useEffect(() => {
        if (freeSessions.length === 0) {
          if (target !== '') setTarget('')
          return
        }
        if (!freeSessions.some((session) => session.id === target)) setTarget(freeSessions[0].id)
      }, [sessions, access, target])

      const sessionTitle = (sid) => {
        const found = sessions.find((session) => session.id === sid)
        return (found && found.title) || ('对话 ' + String(sid).slice(0, 8))
      }
      const submit = async (payload, done) => {
        if (busy) return
        setBusy(true)
        setErrorText('')
        setNotice('')
        try {
          const result = await postGalaxyAccess(payload)
          setNotice(done(result))
          setOpen(true)
          onChanged()
        } catch (error) {
          setErrorText(error instanceof Error ? error.message : String(error))
        } finally {
          setBusy(false)
        }
      }
      const attachSession = () => {
        if (!target) {
          setErrorText('先选一个还没接入这个宇宙的对话。')
          return
        }
        const starNames = stars.split(/[\s,，、;；]+/).map((part) => part.trim()).filter(Boolean)
        const chosenTitle = sessionTitle(target)
        const galaxyName = name.trim() || (chosenTitle + '的星系')
        submit({ action: 'attach', sessionId: target, name: galaxyName, stars: starNames }, (result) => {
          const galaxy = result.galaxy
          const universe = result.access && result.access.universe
          const tail = universe ? ('宇宙现在 ' + universe.conversations + ' 个对话、' + universe.galaxies + ' 个星系。') : ''
          if (!result.changed) return '这个对话本来就在宇宙里，仍是' + (galaxy ? galaxy.modeLabel + '「' + galaxy.name + '」。' : '它自己的星系。')
          if (!galaxy) return '已接入，宇宙多了一个星系。' + tail
          return (result.restored ? '接回了它原来的' : '新接入，宇宙多了一个') + galaxy.modeLabel + '「' + galaxy.name + '」。' + tail
        })
        setName('')
        setStars('')
      }

      let summary
      if (boundAccess) {
        summary = h('div', { className: 'dshgal-summary', key: 'summary' }, [
          h('span', { className: 'dshgal-name', key: 'universe' }, '宇宙 · ' + counts.conversations + ' 个对话 → ' + counts.galaxies + ' 个星系'),
          h('span', { className: 'dshgal-muted', key: 'name' }, ' · 当前对话：' + currentGalaxy.modeLabel + '「' + currentGalaxy.name + '」'),
          h('span', { className: 'dshgal-muted', key: 'stars' }, ' · ' + currentGalaxy.stars.map((star) => star.name).join(' / ')),
        ])
      } else if (legacyMode) {
        summary = h('div', { className: 'dshgal-summary dshgal-muted', key: 'summary' },
          '旧模式：每个对话按自己的 id 直接分账。接入后，这里会成为一个带星系的宇宙。')
      } else {
        summary = h('div', { className: 'dshgal-summary dshgal-muted', key: 'summary' },
          '宇宙 · ' + counts.conversations + ' 个对话 → ' + counts.galaxies + ' 个星系 · 当前对话还没接入。接入时，它会带进一个自己的星系。')
      }

      const rows = [h('div', { className: 'dshgal-row', key: 'bar' }, [
        summary,
        boundAccess ? null : h('span', { key: 'tag', className: 'dshgal-muted' }, '未接入'),
        h('button', {
          key: 'toggle', type: 'button', className: 'dshgal-btn',
          onClick: () => setOpen(!open),
        }, open ? '收起' : '＋ 会话接入'),
      ])]

      if (open) {
        const body = []
        body.push(h('div', { className: 'dshgal-section', key: 'universeTitle' },
          '这个宇宙 · ' + counts.conversations + ' 个对话 → ' + counts.galaxies + ' 个星系'))
        if (boundEntries.length > 0) {
          body.push(h('div', { className: 'dshgal-list', key: 'universeList' }, boundEntries.map(({ sid, galaxy }) => {
            const current = sid === sessionId
            return h('div', { className: 'dshgal-item' + (current ? ' dshgal-itemCurrent' : ''), key: sid }, [
              h('div', { className: 'dshgal-itemInfo', key: 'info' }, [
                h('div', { key: 'line' }, [
                  h('span', { key: 'title', className: 'dshgal-name' }, sessionTitle(sid)),
                  current ? h('span', { key: 'badge', className: 'dshgal-badge' }, '当前') : null,
                  h('span', { key: 'arrow', className: 'dshgal-muted' }, ' → '),
                  h('span', { key: 'galaxy' }, galaxy.modeLabel + '「' + galaxy.name + '」'),
                ]),
                h('div', { key: 'stars', className: 'dshgal-muted' }, '星：' + galaxy.stars.map((star) => star.name).join(' / ') + ' · ' + galaxy.id),
              ]),
              h('button', {
                key: 'detach', type: 'button', className: 'dshgal-btn', disabled: busy,
                onClick: () => submit({ action: 'detach', sessionId: sid }, (result) => {
                  const u = result.access && result.access.universe
                  const tail = u ? ('现在 ' + u.conversations + ' 个对话、' + u.galaxies + ' 个星系。') : ''
                  return (result.changed ? '已把这个对话和它的星系从宇宙里收起；' + tail : '它本来就不在宇宙里；' + tail) + '账本还留着，没有删。'
                }),
              }, '撤出'),
            ])
          })))
        } else {
          body.push(h('div', { className: 'dshgal-muted', key: 'noGalaxy' }, '宇宙里还没有星系。接入下面一个对话，它就会带进自己的那一个。'))
        }

        body.push(h('div', { className: 'dshgal-section', key: 'attachTitle' }, '接入一个对话 → 宇宙多一个星系'))
        if (freeSessions.length > 0) {
          const chosen = freeSessions.find((session) => session.id === target) || freeSessions[0]
          body.push(h('div', { className: 'dshgal-row', key: 'target' }, [
            h('label', { className: 'dshgal-field', key: 'session' }, [
              h('span', { key: 'label' }, '要接入的对话'),
              h('select', {
                key: 'select', className: 'dshgal-select', value: target,
                onChange: (event) => setTarget(event.target.value),
              }, freeSessions.map((session) => h('option', { key: session.id, value: session.id }, sessionTitle(session.id)))),
            ]),
            h('label', { className: 'dshgal-field', key: 'name' }, [
              h('span', { key: 'label' }, '它的星系名（可改）'),
              h('input', {
                key: 'input', className: 'dshgal-input', type: 'text', value: name, maxLength: 60,
                placeholder: chosen ? sessionTitle(chosen.id) + '的星系' : '比如：我们的星系',
                onChange: (event) => setName(event.target.value),
              }),
            ]),
            h('label', { className: 'dshgal-field', key: 'stars' }, [
              h('span', { key: 'label' }, '住着哪些星（顿号或逗号分开）'),
              h('input', {
                key: 'input', className: 'dshgal-input', type: 'text', value: stars, maxLength: 300,
                placeholder: '一颗＝单星，两颗＝双星，三颗以上＝多星',
                onChange: (event) => setStars(event.target.value),
              }),
            ]),
            h('button', {
              key: 'attach', type: 'button', className: 'dshgal-btn dshgal-btnPrimary', disabled: busy,
              onClick: attachSession,
            }, busy ? '正在接入…' : '接入 · 宇宙 +1'),
          ]))
        } else {
          body.push(h('div', { className: 'dshgal-muted', key: 'none' }, '现在能看到的对话都已经在宇宙里了。新开一个对话后，再回这里把它接进来。'))
        }
        if (notice) body.push(h('div', { className: 'dshgal-note', key: 'notice', role: 'status' }, notice))
        if (errorText) body.push(h('div', { className: 'dshgal-error', key: 'error', role: 'alert' }, errorText))
        body.push(h('div', { className: 'dshgal-note', key: 'note' },
          '一个宇宙里，每个接入的对话各有一个星系、各记各的账，不会把一个星系的记忆借给另一个。接入一个对话，宇宙多一个星系；撤出一个，少一个。撤出只把星系收起来，不删账本；同一个对话再接回来，还是它原来那一本。'))
        rows.push(h('div', { className: 'dshgal-panel', key: 'panel' }, body))
      }
      return h('div', { className: 'dshgal-wrap', key: 'galaxy-access' }, rows)
    }

    // 默认页：手稿里的宇宙画布。星系不是列表卡片，而是画布上有各自形状的星体；
    // 点一个，它放大，详情落在画布下方；双击空处回到整个宇宙。
    function UniverseOverview({ access, sessions, sessionId, selectedId = null, canEnter, onOpen, onBack }) {
      const bindings = access && access.bindings && typeof access.bindings === 'object' ? access.bindings : {};
      const galaxies = access && Array.isArray(access.galaxies) ? access.galaxies : [];
      const counts = access && access.universe && typeof access.universe === 'object'
        ? access.universe
        : { conversations: Object.keys(bindings).length, galaxies: galaxies.length };
      const entries = galaxies.map((galaxy) => {
        const sid = Object.keys(bindings).find((key) => bindings[key] === galaxy.id) || '';
        return { galaxy, sid };
      });
      const sessionTitle = (sid) => {
        const found = sessions.find((session) => session.id === sid);
        return (found && found.title) || ('对话 ' + String(sid).slice(0, 8));
      };
      const hues = [38, 320, 196, 268, 158, 18, 228, 48];
      const specks = [[7, 19, 1], [15, 69, 2], [24, 36, 1], [33, 82, 2], [41, 12, 1], [51, 55, 1], [58, 28, 2], [66, 76, 1], [72, 18, 1], [81, 47, 2], [90, 70, 1], [95, 24, 2], [12, 48, 1], [86, 88, 1]];
      const worlds = entries.map(({ galaxy, sid }, index) => {
        const current = sid === sessionId;
        const selected = selectedId === galaxy.id;
        const dimmed = Boolean(selectedId) && !selected;
        const stars = Array.isArray(galaxy.stars) ? galaxy.stars : [];
        const names = stars.map((star) => star.name);
        const shown = stars.slice(0, 7);
        const shape = index % 2 === 0 ? 'spiral' : 'cluster';
        const hue = hues[index % hues.length];
        const label = galaxy.modeLabel + '「' + galaxy.name + '」· 星：' + names.join('、')
          + ' · 对话：' + sessionTitle(sid) + (current ? '（当前对话）' : '') + ' · ' + galaxy.id;
        return h('button', {
          key: galaxy.id, type: 'button',
          className: 'dshuniv-world dshuniv-world--' + shape + (selected ? ' is-selected' : '') + (dimmed ? ' is-dim' : '') + (current ? ' is-here' : ''),
          style: { '--world-hue': String(hue) },
          disabled: !canEnter, onClick: () => onOpen(galaxy.id),
          'aria-pressed': selected,
          'aria-label': canEnter ? ('查看' + label) : (label + ' · 当前对话接入后可查看'),
          'data-galaxy': galaxy.id,
        }, [
          h('span', { className: 'dshuniv-worldArt', key: 'art', 'aria-hidden': 'true' }, [
            h('span', { className: 'dshuniv-worldGlow', key: 'glow' }),
            shape === 'spiral'
              ? h('span', { className: 'dshuniv-worldRings', key: 'rings' }, [
                  h('i', { className: 'dshuniv-ringOne', key: 'r1' }),
                  h('i', { className: 'dshuniv-ringTwo', key: 'r2' }),
                  h('i', { className: 'dshuniv-ringThree', key: 'r3' }),
                ])
              : h('span', { className: 'dshuniv-worldPetals', key: 'petals' }, [
                  h('i', { key: 'p1' }), h('i', { key: 'p2' }), h('i', { key: 'p3' }), h('i', { key: 'p4' }),
                  h('i', { key: 'p5' }), h('i', { key: 'p6' }),
                ]),
            current ? h('span', { className: 'dshuniv-worldHeart', key: 'heart' }) : null,
            stars.length === 0 ? h('span', { className: 'dshuniv-worldSeed', key: 'seed' }) : null,
            shown.length === 0 ? null : h('span', { className: 'dshuniv-worldStars', key: 'stars' }, shown.map((star, starIndex) => {
              const angle = shown.length === 1 ? (shape === 'cluster' ? -52 : -34) : (-90 + starIndex * (360 / shown.length));
              const radius = shown.length === 1 ? 0 : (shape === 'spiral' ? (starIndex % 2 === 0 ? 24 : 34) : (24 + (starIndex % 3) * 8));
              return h('span', {
                key: star.id || star.name || starIndex,
                className: 'dshuniv-worldStar',
                style: {
                  '--star-angle': angle + 'deg',
                  '--star-radius': radius + 'px',
                  '--star-hue': String((hue + 24 + starIndex * 37) % 360),
                  '--star-index': String(starIndex),
                },
              });
            })),
          ].filter(Boolean)),
          h('span', { className: 'dshuniv-worldName', key: 'name' }, galaxy.name),
          h('span', { className: 'dshuniv-worldStarsNames', key: 'star-names' }, names.join(' / ')),
          h('span', { className: 'dshuniv-worldMeta', key: 'meta' }, [
            h('span', { key: 'mode' }, galaxy.modeLabel + ' · ' + galaxy.id),
            current ? h('span', { className: 'dshuniv-here', key: 'here' }, '当前对话') : null,
          ].filter(Boolean)),
          h('span', { className: 'dshuniv-worldOpen', key: 'open' },
            canEnter ? (selected ? '↓ 详情在下面' : '点击查看详情 →') : '当前对话接入后可查看'),
        ]);
      });
      const onCanvasDoubleClick = (event) => {
        if (!selectedId || typeof onBack !== 'function') return;
        const target = event.target;
        if (target && typeof target.closest === 'function' && target.closest('button')) return;
        onBack();
      };
      return h('section', { className: 'dshuniv' + (selectedId ? ' dshuniv--detail' : ''), key: 'universe', 'aria-label': '宇宙总览' }, [
        !selectedId ? h('div', { className: 'dshuniv-hero', key: 'hero' }, [
          h('div', { className: 'dshuniv-kicker', key: 'kicker' }, '一个宇宙'),
          h('h2', { className: 'dshuniv-title', key: 'title' }, '宇宙里的星系'),
          h('div', { className: 'dshuniv-counts', key: 'counts' },
            counts.conversations + ' 个对话 · ' + counts.galaxies + ' 个星系'),
          h('div', { className: 'dshuniv-lead', key: 'lead' },
          '每个接入的对话，各有自己的星系和一本账。白小米的家认领主屋里的日记、认识、笔记、相册和自己的轨道；别的星系只照自己的轨道账，不借她的库，空着就留白。'),
          canEnter ? null : h('div', { className: 'dshuniv-lock', key: 'lock' },
            '当前对话还没接入这个宇宙。先从上面的「＋ 会话接入」把它接进来，宇宙会多出它自己的星系；之后可以点开这里任意一个星系看详情。'),
        ]) : null,
        entries.length > 0
          ? h('div', {
              className: 'dshuniv-stage' + (selectedId ? ' has-selected' : ''),
              key: 'stage', role: 'group', 'aria-label': '宇宙星图画布',
              onDoubleClick: onCanvasDoubleClick,
            }, [
              h('div', { className: 'dshuniv-stageHead', key: 'stage-head' }, [
                h('span', { className: 'dshuniv-stageKicker', key: 'kicker' }, selectedId ? '一个宇宙 · 靠近看' : '一个宇宙 · 星系的全景'),
                h('span', { className: 'dshuniv-stageHint', key: 'hint' }, selectedId ? '双击空处，返回宇宙总览' : '点一下星系，放大并在下面看它的详情'),
              ]),
              h('div', { className: 'dshuniv-stageSky', key: 'sky', 'aria-hidden': 'true' },
                specks.map((speck, index) => h('i', {
                  key: 'speck' + index,
                  style: { left: speck[0] + '%', top: speck[1] + '%', '--speck-size': speck[2] + 'px', '--speck-delay': (index % 5) * 0.7 + 's' },
                }))),
              h('div', { className: 'dshuniv-worlds' + (selectedId ? ' is-focus' : ''), key: 'worlds', role: 'list', 'aria-label': '星系列表' },
                worlds.map((world, index) => h('div', { className: 'dshuniv-worldSlot', key: entries[index].galaxy.id, role: 'listitem' }, world))),
            ])
          : h('div', { className: 'dshuniv-empty', key: 'empty' },
              '宇宙里还没有星系。从「＋ 会话接入」接入一个对话，它就会带进自己的那一个。'),
        !selectedId ? h('div', { className: 'dshuniv-note', key: 'note' },
          '这里只读星系的记忆。接入和撤出在上面的「＋ 会话接入」里；撤出只是把星系收起来，账本还留着。') : null,
      ].filter(Boolean));
    }
    function selectCurrentSessionId(state) {
      const byId = state && state.byId
      if (!byId || typeof byId !== 'object') return ''
      const sessions = Array.isArray(byId) ? byId : Object.values(byId)
      const current = sessions.find((session) => session && (session.retainedBy?.mainView ?? 0) > 0)
      return current ? String(current.id ?? current.sessionId ?? '') : ''
    }

    function useNoSessions(selector) {
      return selector({ byId: {} })
    }

    function OrbitPage(props) {
      const readSessions = props && typeof props.useSessions === 'function' ? props.useSessions : useNoSessions
      const sessionId = readSessions(selectCurrentSessionId) || ''
      const sessionsJson = readSessions(selectSessionChoices) || '[]'
      const knownSessions = useMemo(() => {
        try {
          const parsed = JSON.parse(sessionsJson)
          return Array.isArray(parsed) ? parsed : []
        } catch {
          return []
        }
      }, [sessionsJson])
      const [universe, setUniverse] = useState(null);
      const [universePhase, setUniversePhase] = useState('idle');
      const [universeError, setUniverseError] = useState('');
      const [selectedGalaxyId, setSelectedGalaxyId] = useState(null);
      const [detailTab, setDetailTab] = useState('orbit');
      const [snapshot, setSnapshot] = useState(null);
      const [phase, setPhase] = useState('loading');
      const [errorText, setErrorText] = useState('');
      const [fetchedAt, setFetchedAt] = useState(0);
      const [now, setNow] = useState(() => Date.now());
      const [reloadToken, setReloadToken] = useState(0);
      const [, setLocaleRevision] = useState(0);
      const [skyData, setSkyData] = useState({ sid: '', target: '', libs: null, stars: null });
      const [search, setSearch] = useState('');
      const inFlight = useRef(false);
      const loadedScope = useRef('');

      useEffect(() => subscribeLocale(() => setLocaleRevision((revision) => revision + 1)), []);

      // Countdowns tick once a second; the data itself is only re-read on the
      // refresh interval (and on the manual button).
      useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
      }, []);

      useEffect(() => {
        loadedScope.current = '';
        setUniverse(null);
        setUniversePhase('idle');
        setUniverseError('');
        setSelectedGalaxyId(null);
        setSnapshot(null);
        setErrorText('');
        setFetchedAt(0);
        setPhase('loading');
        setSkyData({ sid: '', target: '', libs: null, stars: null });
        setSearch('');
      }, [sessionId]);

      // 宇宙总览独立于某一本账读取：它只认识已接入的星系名和对话映射，
      // 不读取任何星系里的记忆内容。
      useEffect(() => {
        let active = true;
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        if (!sessionId) {
          setUniverse(null);
          setUniversePhase('idle');
          setUniverseError('');
          return () => {
            active = false;
            if (controller) controller.abort();
          };
        }
        setUniversePhase((previous) => (previous === 'ready' ? previous : 'loading'));
        setUniverseError('');
        fetch(accessUrl(), {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { accept: 'application/json' },
          signal: controller ? controller.signal : undefined,
        })
          .then((response) => response.json().catch(() => null).then((body) => ({ status: response.status, body })))
          .then((result) => {
            if (!active) return;
            const body = result.body;
            if (!body || typeof body !== 'object' || body.ok !== true) {
              setUniversePhase('error');
              setUniverseError(body && typeof body.message === 'string' && body.message !== ''
                ? body.message
                : 'HTTP ' + result.status);
              return;
            }
            setUniverse({ ...body, _sessionId: sessionId });
            setUniversePhase('ready');
            setUniverseError('');
            setFetchedAt(Date.now());
          })
          .catch((error) => {
            if (!active || (error && error.name === 'AbortError')) return;
            setUniversePhase('error');
            setUniverseError(error instanceof Error ? error.message : String(error));
          });
        return () => {
          active = false;
          if (controller) controller.abort();
        };
      }, [reloadToken, sessionId]);

      useEffect(() => {
        const timer = window.setInterval(() => setReloadToken((token) => token + 1), REFRESH_MS);
        return () => window.clearInterval(timer);
      }, []);

      const sessionUniverse = universe && universe._sessionId === sessionId ? universe : null;
      const accessReady = Boolean(sessionUniverse && sessionUniverse.ok === true);
      const accessEnabled = accessReady && sessionUniverse.enabled !== false;
      const accessGalaxies = accessReady && Array.isArray(sessionUniverse.galaxies) ? sessionUniverse.galaxies : [];
      const accessBindings = accessReady && sessionUniverse.bindings && typeof sessionUniverse.bindings === 'object'
        ? sessionUniverse.bindings
        : {};
      const currentGalaxyId = accessBindings[sessionId] || '';
      const selectedGalaxy = accessEnabled && selectedGalaxyId
        ? accessGalaxies.find((galaxy) => galaxy.id === selectedGalaxyId) || null
        : null;
      const legacySelected = accessReady && sessionUniverse.enabled === false;
      const ledgerTarget = legacySelected
        ? 'legacy'
        : (accessEnabled && selectedGalaxy && currentGalaxyId ? selectedGalaxy.id : '');
      const universeMode = accessEnabled && ledgerTarget === '';
      const detailMode = ledgerTarget !== '';
      const galaxyIds = accessGalaxies.map((galaxy) => galaxy.id).join('|');

      // 选中的星系被撤出，或当前对话自己撤出了宇宙，就退回总览。
      useEffect(() => {
        if (!accessReady || !accessEnabled || selectedGalaxyId === null) return;
        if (!currentGalaxyId || !accessGalaxies.some((galaxy) => galaxy.id === selectedGalaxyId)) {
          setSelectedGalaxyId(null);
        }
      }, [accessReady, accessEnabled, selectedGalaxyId, currentGalaxyId, galaxyIds]);

      useEffect(() => {
        setSearch('');
        setDetailTab('orbit');
      }, [ledgerTarget]);

      // 只有进入某个星系的详情才读它的轨道账本。总览本身不请求 orbits/sky/map。
      useEffect(() => {
        let active = true;
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        if (!sessionId || !ledgerTarget) {
          loadedScope.current = '';
          inFlight.current = false;
          return () => {
            active = false;
            if (controller) controller.abort();
          };
        }
        const scopeKey = sessionId + '\u0000' + ledgerTarget;
        const changed = loadedScope.current !== scopeKey;
        if (changed) {
          loadedScope.current = scopeKey;
          setSnapshot(null);
          setErrorText('');
          setFetchedAt(0);
          setPhase('loading');
        }
        inFlight.current = true;

        fetch(bridgeUrl(sessionId, ledgerTarget === 'legacy' ? '' : ledgerTarget), {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { accept: 'application/json' },
          signal: controller ? controller.signal : undefined,
        })
          .then((response) => response.json().catch(() => null).then((body) => ({ status: response.status, body })))
          .then((result) => {
            if (!active) return;
            const body = result.body;
            if (!body || typeof body !== 'object') {
              setPhase('error');
              setErrorText('HTTP ' + result.status);
              return;
            }
            if (body.ok !== true) {
              setPhase('error');
              setErrorText(typeof body.message === 'string' && body.message !== '' ? body.message : 'HTTP ' + result.status);
              return;
            }
            setSnapshot({ ...body, _sessionId: sessionId, _targetId: ledgerTarget });
            setErrorText('');
            setPhase('ready');
            setFetchedAt(Date.now());
          })
          .catch((error) => {
            if (!active) return;
            if (error && error.name === 'AbortError') return;
            setPhase('error');
            setErrorText(error instanceof Error ? error.message : String(error));
          })
          .finally(() => {
            if (active) inFlight.current = false;
          });

        return () => {
          active = false;
          if (controller) controller.abort();
        };
      }, [reloadToken, sessionId, ledgerTarget]);

      // The sky is a second, independent read: a failure here must not break
      // the list below it, so it is fetched on its own and silently dropped.
      useEffect(() => {
        if (!sessionId || !ledgerTarget) {
          setSkyData({ sid: '', target: '', libs: null, stars: null });
          return undefined;
        }
        let active = true;
        let url;
        const target = withSessionQuery(SKY_PATH, sessionId, ledgerTarget === 'legacy' ? '' : ledgerTarget);
        try {
          url = new URL(target, document.baseURI).toString();
        } catch {
          url = '/' + target;
        }
        fetch(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
          .then((response) => response.json().catch(() => null))
          .then((body) => {
            if (!active || !body || body.ok !== true || !Array.isArray(body.libs)) return;
            const nextStars = Array.isArray(body.stars) ? body.stars : [];
            setSkyData((prev) => (
              prev.sid === sessionId
                && prev.target === ledgerTarget
                && prev.libs !== null
                && JSON.stringify(prev.libs) === JSON.stringify(body.libs)
                && JSON.stringify(prev.stars) === JSON.stringify(nextStars)
                ? prev
                : { sid: sessionId, target: ledgerTarget, libs: body.libs, stars: nextStars }
            ));
          })
          .catch(() => undefined);
        return () => {
          active = false;
        };
      }, [reloadToken, sessionId, ledgerTarget]);

      const refresh = useCallback(() => setReloadToken((token) => token + 1), []);
      const busy = !accessReady
        ? universePhase === 'loading' || universePhase === 'idle'
        : detailMode && phase === 'loading';
      const sessionSnapshot = snapshot && snapshot._sessionId === sessionId && snapshot._targetId === ledgerTarget
        ? snapshot
        : null;
      const skyLibs = skyData.sid === sessionId && skyData.target === ledgerTarget ? skyData.libs : null;
      const skyStars = skyData.sid === sessionId && skyData.target === ledgerTarget ? skyData.stars : null;

      const counts = sessionSnapshot && sessionSnapshot.ok === true && !sessionSnapshot.missing ? sessionSnapshot.counts : null;
      const items = sessionSnapshot && sessionSnapshot.ok === true && Array.isArray(sessionSnapshot.items) ? sessionSnapshot.items : [];
      const rawMainStars = sessionSnapshot && sessionSnapshot.ok === true && Array.isArray(sessionSnapshot.mainStars) ? sessionSnapshot.mainStars : [];
      const query = search.trim().toLowerCase();
      const matchingItems = query ? items.filter((item) => {
        const hay = [
          '#' + item.id, item.text || '', item.nebula?.why || '',
          ...(Array.isArray(item.evidence) ? item.evidence.map((ev) => (ev?.quote || '') + ' ' + (ev?.ref || '')) : []),
        ].join(' ').toLowerCase();
        return hay.includes(query);
      }) : items;
      const matchingMain = query ? rawMainStars.filter((star) => [
        '#' + (star?.id ?? ''), star?.kind || '', star?.text || '', star?.emo || '', star?.via || '',
      ].join(' ').toLowerCase().includes(query)) : [];
      const missing = Boolean(sessionSnapshot && sessionSnapshot.ok === true && sessionSnapshot.missing);
      const unbound = Boolean(sessionSnapshot && sessionSnapshot.ok === true && sessionSnapshot.unbound);
      const boundLedger = Boolean(sessionSnapshot && sessionSnapshot.ok === true && sessionSnapshot.bound === true);
      const galaxyEmpty = detailMode && ledgerTarget !== 'legacy' && boundLedger && missing && items.length === 0;
      const ownerSessionId = ledgerTarget === 'legacy'
        ? sessionId
        : (Object.keys(accessBindings).find((sid) => accessBindings[sid] === ledgerTarget) || (sessionSnapshot && sessionSnapshot.ownerSessionId) || '');
      const ownerSessionInfo = knownSessions.find((session) => session.id === ownerSessionId) || null;
      const sessionLabel = (ownerSessionInfo && ownerSessionInfo.title)
        || (ownerSessionId ? '对话 ' + String(ownerSessionId).slice(0, 8) : '当前对话');
      const locale = hostLocale();
      const file = sessionSnapshot && typeof sessionSnapshot.file === 'string' ? sessionSnapshot.file : '';

      const updatedText = fetchedAt > 0 ? t('updatedAt', { time: formatClock(fetchedAt) }) : '';

      const header = h('div', { className: 'dshorb-head', key: 'head' }, [
        h('div', { className: 'dshorb-headRow', key: 'row' }, [
          h('h1', { className: 'dshorb-title', key: 'title' }, t('title')),
          h('div', { className: 'dshorb-actions', key: 'actions' }, [
            updatedText === '' ? null : h('span', { className: 'dshorb-updated', key: 'updated' }, updatedText),
            h('button', {
              key: 'refresh',
              className: 'dshorb-refresh',
              type: 'button',
              onClick: refresh,
              disabled: busy,
            }, busy ? t('refreshing') : t('refresh')),
          ]),
        ]),
        h('div', { className: 'dshorb-sub', key: 'sub' }, [
          h('span', { key: 'readonly' }, t('readOnly')),
          h('span', { key: 'dot1', className: 'dshorb-dot' }, '·'),
          h('span', { key: 'auto' }, t('autoRefresh')),
          h('span', { key: 'dot2', className: 'dshorb-dot' }, '·'),
          h('span', { key: 'legendReturn' }, t('legendReturn')),
          h('span', { key: 'dot3', className: 'dshorb-dot' }, '·'),
          h('span', { key: 'legendEscape' }, t('legendEscape')),
        ]),
        file === ''
          ? null
          : h('div', { className: 'dshorb-path', key: 'path', title: file }, t('source') + ': ' + file),
      ]);

      const chips = counts
        ? h('div', { className: 'dshorb-chips', key: 'chips' }, [
            h('span', { className: 'dshorb-chip', key: 'total' }, t('countsTotal', { count: counts.total })),
            h('span', { className: 'dshorb-chip dshorb-chipOrbit', key: 'orbit' }, t('statusOrbit') + ' ' + counts.orbit),
            counts.nebula > 0
              ? h('span', { className: 'dshorb-chip dshorb-chipNebula', key: 'nebula' }, t('statusNebula') + ' ' + counts.nebula)
              : null,
            counts.terrain > 0
              ? h('span', { className: 'dshorb-chip', key: 'terrain' }, t('statusTerrain') + ' ' + counts.terrain)
              : null,
            counts.gone > 0
              ? h('span', { className: 'dshorb-chip dshorb-chipGone', key: 'gone' }, t('statusGone') + ' ' + counts.gone)
              : null,
            h('span', { className: 'dshorb-chip', key: 'dueLegend' }, t('legendDue')),
          ])
        : null;

      const searchBar = h('div', { className: 'dshorb-searchWrap', key: 'search' }, [
        h('input', {
          className: 'dshorb-searchInput',
          key: 'input',
          type: 'search',
          value: search,
          onChange: (e) => setSearch(e.target.value),
          placeholder: t('searchPlaceholder'),
          'aria-label': t('searchPlaceholder'),
        }),
        query
          ? h('span', { className: 'dshorb-searchCount', key: 'count' },
              t('searchCount', { orbit: matchingItems.length, main: matchingMain.length }))
          : null,
      ]);

      const bannerText = universeError || (detailMode && phase === 'error' ? errorText : '');
      const banner = bannerText !== ''
        ? h('div', { className: 'dshorb-banner dshorb-bannerError', key: 'banner', role: 'alert' }, [
            h('div', { className: 'dshorb-bannerMain', key: 'main' }, [
              h('div', { key: 'title' }, t('errorTitle')),
              h('div', { className: 'dshorb-bannerDetail', key: 'detail' }, bannerText),
            ]),
            h('button', { key: 'retry', className: 'dshorb-refresh', type: 'button', onClick: refresh }, t('retry')),
          ])
        : null;

      let content;
      if (unbound) {
        content = h('div', { className: 'dshorb-empty', key: 'unbound' }, [
          h('div', { className: 'dshorb-emptyTitle', key: 'title' }, '这个会话还没接入星系'),
          h('div', { className: 'dshorb-emptyHint', key: 'hint' },
            '从上面的「＋ 会话接入」里把它接进来；接入后宇宙多一个星系，它带进自己的那本账。接入之前，这里不会去读别的对话的账。'),
        ]);
      } else if (query) {
        if (matchingItems.length > 0 || matchingMain.length > 0) {
          content = h('div', { className: 'dshorb-searchResults', key: 'searchResults' }, [
            matchingItems.length > 0
              ? h('ul', { className: 'dshorb-list', key: 'list' },
                  matchingItems.map((item) => h(OrbitItem, { key: item.id, item, now, sessionLabel })))
              : null,
            matchingMain.length > 0
              ? h('div', { className: 'dshorb-mainSection', key: 'main' }, [
                  h('div', { className: 'dshorb-mainTitle', key: 'title' },
                    t('mainStarSection') + ' · ' + matchingMain.length),
                  h('ul', { className: 'dshorb-mainList', key: 'list' },
                    matchingMain.map((star) => h(MainStarItem, { key: star.uid || ('m' + star.id), star }))),
                ])
              : null,
          ]);
        } else {
          content = h('div', { className: 'dshorb-empty', key: 'empty' }, [
            h('div', { className: 'dshorb-emptyTitle', key: 'title' }, t('searchEmpty')),
          ]);
        }
      } else if (items.length > 0) {
        content = h('ul', { className: 'dshorb-list', key: 'list' },
          items.map((item) => h(OrbitItem, { key: item.id, item, now, sessionLabel })));
      } else if (galaxyEmpty) {
        content = h('div', { className: 'dshorb-empty', key: 'empty' }, [
          h('div', { className: 'dshorb-emptyTitle', key: 'title' }, '这个星系还没有自己的记忆'),
          h('div', { className: 'dshorb-emptyHint', key: 'hint' }, '它的账本是空的。不借别的星系，也不把全屋共享的日记、认识、笔记、相册铺进来。'),
        ]);
      } else if (missing) {
        content = h(EmptyState, { key: 'empty', kind: 'missing' });
      } else if (sessionSnapshot && sessionSnapshot.ok === true) {
        content = h(EmptyState, { key: 'empty', kind: 'empty' });
      } else if (phase === 'loading') {
        content = h('div', { className: 'dshorb-empty', key: 'loading' }, [
          h('div', { className: 'dshorb-emptyTitle', key: 'title' }, t('loading')),
        ]);
      } else {
        content = null;
      }

      // `locale` is part of the dependency set through the locale revision
      // re-render; keep it read so future formatting changes stay in sync.
      void locale;

      // 星图详情要能看到牵连到地形/飞走的目标与证据原文，所以把所有条目都传进去；
      // 只有这些字段真变了才重建星图，避免每 15 秒刷新闪一下。
      const skyEvents = sessionSnapshot && sessionSnapshot.ok === true && Array.isArray(sessionSnapshot.events)
        ? sessionSnapshot.events
        : [];
      const skyEventsSig = JSON.stringify(skyEvents);
      const skyEventsStable = useMemo(() => skyEvents, [skyEventsSig]);
      const skyMainStars = rawMainStars;
      const skyMainSig = JSON.stringify(skyMainStars);
      const skyMainStable = useMemo(() => skyMainStars, [skyMainSig]);
      const skySig = JSON.stringify(items) + '|' + skyEventsSig + '|' + skyMainSig;
      const skyOrbits = useMemo(
        () => items,
        [skySig],
      );

      const skyStarsSafe = skyStars === null ? NO_STARS : skyStars;
      const skyBlock = skyLibs === null || unbound || !boundLedger || galaxyEmpty ? null : h(Sky, {
        key: 'sky',
        libs: skyLibs,
        orbits: skyOrbits,
        stars: skyStarsSafe,
        events: skyEventsStable,
        mainStars: skyMainStable,
      });

      const galaxyBar = (universeMode || legacySelected) && accessReady
        ? h(GalaxyAccessPanel, {
            key: 'galaxy:' + sessionId,
            access: sessionUniverse,
            sessions: knownSessions,
            sessionId,
            onChanged: refresh,
          })
        : null;
      const detailGalaxy = detailMode && selectedGalaxy && selectedGalaxy.id === ledgerTarget ? selectedGalaxy : null;
      // 画布一直留在详情上方：点一个星系，它在原处放大，下面展开详情；
      // 双击空处（或点返回）收起详情，回到整个宇宙。
      const universeStage = accessReady && accessEnabled && (universeMode || (detailMode && detailGalaxy))
        ? h(UniverseOverview, {
            key: 'universe:' + sessionId,
            access: sessionUniverse,
            sessions: knownSessions,
            sessionId,
            selectedId: detailMode && detailGalaxy ? detailGalaxy.id : null,
            canEnter: Boolean(currentGalaxyId),
            onOpen: (galaxyId) => {
              setSearch('');
              setSelectedGalaxyId(galaxyId);
            },
            onBack: () => {
              setSelectedGalaxyId(null);
              setSearch('');
            },
          })
        : null;
      const waiting = !accessReady && bannerText === ''
        ? h('div', { className: 'dshorb-empty', key: 'universe-loading' }, [
            h('div', { className: 'dshorb-emptyTitle', key: 'title' }, t('loading')),
          ])
        : null;
      const detailBar = detailMode
        ? h('div', { className: 'dshuniv-detailBar', key: 'detail-nav' }, [
            h('button', {
              key: 'back', type: 'button', className: 'dshuniv-back',
              onClick: () => setSelectedGalaxyId(null),
            }, '← 返回宇宙'),
            h('span', { className: 'dshuniv-crumb', key: 'crumb' },
              '宇宙 / ' + (detailGalaxy ? detailGalaxy.modeLabel + '「' + detailGalaxy.name + '」' : '当前对话的旧账本')),
          ])
        : null;
      const detailHead = detailGalaxy
        ? h('div', { className: 'dshuniv-detailHead', key: 'detail-head' }, [
            h('div', {
              className: 'dshuniv-sigil dshuniv-sigil-' + detailGalaxy.mode, key: 'sigil', 'aria-hidden': 'true',
            }, detailGalaxy.stars.slice(0, 7).map((star, index) => h('span', { className: 'dshuniv-sigilStar', key: star.id || index }))),
            h('div', { className: 'dshuniv-detailInfo', key: 'info' }, [
              h('div', { className: 'dshuniv-detailKicker', key: 'kicker' },
                detailGalaxy.modeLabel + ' · ' + detailGalaxy.id + (detailGalaxy.id === currentGalaxyId ? ' · 当前对话的星系' : '')),
              h('div', { className: 'dshuniv-detailName', key: 'name' }, detailGalaxy.name),
              h('div', { className: 'dshuniv-detailStars', key: 'stars' },
                detailGalaxy.stars.map((star) => h('span', { className: 'dshuniv-starPill', key: star.id || star.name }, star.name))),
              h('div', { className: 'dshuniv-detailMeta', key: 'meta' },
                '这个星系属于对话「' + sessionLabel + '」' + (detailGalaxy.id === currentGalaxyId ? ' · 当前对话' : ' · 只读查看')),
            ]),
          ])
        : null;
      const ownDetailGalaxy = Boolean(detailGalaxy && detailGalaxy.id === currentGalaxyId);
      const letterPanel = accessReady && accessEnabled && ownDetailGalaxy
        ? h(StarTalkPanel, { key: 'talk:' + sessionId + ':' + currentGalaxyId, sessionId, tick: reloadToken, onChanged: refresh, visible: detailTab === 'talk' })
        : null;
      const mapBlock = boundLedger && detailMode && !galaxyEmpty
        ? h(AbstractMapPanel, {
            key: 'map:' + sessionId + ':' + ledgerTarget,
            tick: reloadToken,
            sessionId,
            galaxyId: ledgerTarget === 'legacy' ? undefined : ledgerTarget,
          })
        : null;
      const detailTabs = detailGalaxy ? [
        { id: 'orbit', icon: '✦', label: '轨道记忆', hint: '星图 · 条目 · 地图' },
        { id: 'world', icon: '❖', label: '世界', hint: ownDetailGalaxy ? '天气 · 季节 · 小屋控制台' : '天气 · 季节' },
        ownDetailGalaxy ? { id: 'talk', icon: '✉', label: '星间信使', hint: '公开 · 朋友圈 · 一对一' } : null,
      ].filter(Boolean) : [];
      const activeDetailTab = detailTabs.some((tab) => tab.id === detailTab) ? detailTab : 'orbit';

      const worldPanel = detailGalaxy
        ? h(WorldPanel, {
            key: 'world-panel:' + sessionId + ':' + detailGalaxy.id,
            sessionId, galaxyId: detailGalaxy.id, galaxyName: detailGalaxy.name,
            tick: reloadToken, active: activeDetailTab === 'world',
          })
        : null;

      const orbitPane = h('div', {
        className: 'dshdeck-pane', key: 'pane-orbit', role: 'tabpanel', 'aria-label': '轨道记忆',
        hidden: activeDetailTab !== 'orbit',
      }, [skyBlock, chips, searchBar, content, mapBlock].filter(Boolean));
      const worldPane = detailGalaxy ? h('div', {
        className: 'dshdeck-pane dshdeck-paneWorld', key: 'pane-world', role: 'tabpanel', 'aria-label': '星系世界',
        hidden: activeDetailTab !== 'world',
      }, worldPanel) : null;
      const talkPane = letterPanel ? h('div', {
        className: 'dshdeck-pane dshdeck-paneTalk', key: 'pane-talk', role: 'tabpanel', 'aria-label': '星间信使',
        hidden: activeDetailTab !== 'talk',
      }, letterPanel) : null;

      const galaxyDeck = detailGalaxy ? h('section', { className: 'dshdeck', key: 'galaxy-deck:' + detailGalaxy.id, 'aria-label': '星系工作台' }, [
        detailHead,
        h('div', { className: 'dshdeck-tabs', key: 'tabs', role: 'tablist', 'aria-label': '星系内容' },
          detailTabs.map((tab) => h('button', {
            key: tab.id, type: 'button', role: 'tab',
            className: 'dshdeck-tab' + (activeDetailTab === tab.id ? ' is-active' : ''),
            'aria-selected': activeDetailTab === tab.id,
            onClick: () => setDetailTab(tab.id),
          }, [
            h('span', { className: 'dshdeck-tabIcon', key: 'icon', 'aria-hidden': 'true' }, tab.icon),
            h('span', { className: 'dshdeck-tabText', key: 'text' }, [
              h('b', { key: 'label' }, tab.label),
              h('small', { key: 'hint' }, tab.hint),
            ]),
          ]))),
        h('div', { className: 'dshdeck-body', key: 'body' }, [orbitPane, worldPane, talkPane].filter(Boolean)),
      ].filter(Boolean)) : null;
      const legacyStack = legacySelected && accessReady ? h('div', { className: 'dshdeck dshdeck--legacy', key: 'legacy-deck' }, [
        h('div', { className: 'dshdeck-pane', key: 'legacy-pane' }, [chips, searchBar, content, mapBlock].filter(Boolean)),
      ]) : null;
      return h('div', { className: 'dshorb-page' }, [
        h('style', { key: 'css' }, CSS),
        h('div', { className: 'dshorb-inner', key: 'inner' }, [
          header,
          galaxyBar,
          universeMode ? banner : null,
          universeStage,
          universeMode ? null : (accessReady ? detailBar : null),
          universeMode ? null : galaxyDeck,
          universeMode ? null : legacyStack,
          universeMode ? waiting : banner,
        ].filter(Boolean)),
      ]);
    }

    // ---------- plugin ----------

    const inject = ['slots'];

    function apply(ctx) {
      ctx.inject(['locale'], (sctx) => {
        sctx.effect(() => {
          const face = sctx.get('locale');
          localeFace = face;
          const unsubscribe = typeof face?.subscribe === 'function'
            ? face.subscribe(notifyLocale)
            : sctx.on('locale/change', notifyLocale);
          notifyLocale();
          return () => {
            if (typeof unsubscribe === 'function') unsubscribe();
            if (localeFace === face) {
              localeFace = null;
              notifyLocale();
            }
          };
        }, 'orbit view: UI locale');
      });

      let sidebarSeat = false;
      let sidebarDispose = null;
      let sidebarLabel = null;
      const syncSidebarEntry = () => {
        if (!sidebarSeat) return;
        const nextLabel = t('panelLabel');
        if (sidebarDispose !== null && sidebarLabel === nextLabel) return;
        if (sidebarDispose !== null) {
          sidebarDispose();
          sidebarDispose = null;
        }
        sidebarDispose = ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 40,
          label: () => t('panelLabel'),
        }, OrbitIcon);
        sidebarLabel = nextLabel;
      };

      ctx.slots.inject('sidebar.panellist', () => {
        sidebarSeat = true;
        syncSidebarEntry();
        const unsubscribe = subscribeLocale(syncSidebarEntry);
        return () => {
          unsubscribe();
          sidebarSeat = false;
          sidebarLabel = null;
          if (sidebarDispose !== null) {
            sidebarDispose();
            sidebarDispose = null;
          }
        };
      });

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
      }, OrbitPage));
    }

    return { inject, apply };
  },
});
