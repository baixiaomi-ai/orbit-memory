window.__ModuleLoader__.load({
  id: 'dsh-orbit-memory',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const PANEL_ID = 'dsh-orbit-memory';
    const BRIDGE_PATH = 'api/dsh-orbit-view/orbits';
    const SKY_PATH = 'api/dsh-orbit-view/sky';
    const MAP_PATH = 'api/dsh-orbit-view/map';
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
        readOnly: '只读视图',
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
        readOnly: 'Read-only view',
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

    function bridgeUrl() {
      try {
        return new URL(BRIDGE_PATH, document.baseURI).toString();
      } catch {
        return '/' + BRIDGE_PATH;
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
.dshorb-item { display: flex; gap: 16px; justify-content: space-between; align-items: flex-start;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2);
  border-radius: var(--dsw-radius-lg); padding: 11px 14px; }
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
.dshsky-detailLinks { display: flex; flex-wrap: wrap; gap: 4px; }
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
  .dshorb-item { flex-direction: column; gap: 8px; }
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
            line.setAttribute('class', 'dshsky-link' + (touchesNebula ? ' dshsky-linkNebula' : ''));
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
          const history = Array.isArray(item.nebulaHistory) ? item.nebulaHistory.filter(Boolean) : [];
          if (history.length > 0) {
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
          detailEl.appendChild(domNode('div', 'dshsky-detailMeta',
            t('fieldQ') + ' ' + heatText(item.q) + ' · ' + t('fieldE') + ' ' + eccentricityText(item.e) +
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
            for (const linkId of linkIds) {
              const target = itemById.get(linkId);
              const chip = domNode('span', 'dshsky-detailLink',
                '#' + linkId + (target ? ' · ' + statusLabel(target.status) : ''));
              if (target && typeof target.text === 'string') chip.title = target.text;
              wrap.appendChild(chip);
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
        restore: '恢复', forget: '放手',
      },
      en: {
        new: 'created', merge: 'merged', evidence: 'evidence', shatter: 'shattered', 'auto-shatter': 'auto-shattered',
        link: 'linked', 'reform-blocked': 're-form blocked', reform: 're-formed', revisit: 'revisited',
        'revisit-unproved': 'revisit (no proof)', settle: 'settled', rehearse: 'active recall',
        'bridge-rehearse': 'Nebula recall', 'memory-rehearse': 'main-memory recall', 'memory-writeback': 'written to main memory',
        'bind-nebula': 'bound to Nebula', 'nebula-conflict': 'conflict spotted', restore: 'restored', forget: 'let go',
      },
    };

    function traceName(type) {
      const locale = hostLocale() === 'zh' ? 'zh' : 'en';
      return (TRACE_NAMES[locale] && TRACE_NAMES[locale][type]) || TRACE_NAMES.en[type] || String(type || 'event');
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

    function OrbitItem({ item, now }) {
      const locale = hostLocale();
      const [evidenceOpen, setEvidenceOpen] = useState(false);
      const inOrbit = item.status === 'orbit' && typeof item.dueAt === 'number';
      const remaining = inOrbit ? item.dueAt - now : null;
      const farOut = inOrbit && remaining > FAR_RETURN_MS;
      const proof = proofOf(item);
      const pending = pendingProofOf(item);
      const pendingText = pending > 0 ? ' · ' + t('proofPending', { count: pending }) : '';
      const links = linkIdsOf(item);
      const evidence = evidenceOf(item);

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

      return h('li', { className: 'dshorb-item' }, [
        h('div', { className: 'dshorb-main', key: 'main' }, [
          h('div', { className: 'dshorb-itemHead', key: 'head' }, [
            h('span', { className: 'dshorb-id', key: 'id' }, '#' + item.id),
            h('span', { className: statusPillClass(item.status), key: 'pill' }, statusLabel(item.status)),
            h('span', { key: 'visits' }, t('fieldVisits', { count: item.visits })),
            h('button', {
              key: 'proof',
              type: 'button',
              className: 'dshorb-pill dshorb-proofBtn ' + (proof > 0 ? 'dshorb-proofYes' : 'dshorb-proofNo'),
              title: (evidenceOpen ? t('evidenceHide') : t('evidenceShow')),
              'aria-expanded': evidenceOpen,
              onClick: () => setEvidenceOpen((open) => !open),
            }, '✓ ' + t('proofBadge', { count: proof }) + pendingText),
            links.length > 0
              ? h('span', { key: 'links', className: 'dshorb-links' },
                  t('linksLabel', { ids: links.map((id) => '#' + id).join(' ') }))
              : null,
          ]),
          h('div', { className: 'dshorb-text', key: 'text' }, item.text === '' ? t('emptyText') : item.text),
          item.nebula && item.nebula.why
            ? h('div', { className: 'dshorb-why', key: 'why' }, '碎了：' + item.nebula.why)
            : null,
          evidenceOpen ? h(EvidenceList, { key: 'evidence', evidence }) : null,
          h('div', { className: 'dshorb-params', key: 'params' }, [
            h('span', { key: 'q' }, [t('fieldQ') + ' ', h('strong', { key: 'v' }, heatText(item.q))]),
            h('span', { key: 'e' }, [t('fieldE') + ' ', h('strong', { key: 'v' }, eccentricityText(item.e))]),
          ]),
        ]),
        h('div', { className: 'dshorb-due', key: 'due' }, [
          h('div', { className: 'dshorb-dueLabel', key: 'label' }, t('dueLabel')),
          h('div', { className: dueValueClass, key: 'value' }, dueValue),
          h('div', { className: 'dshorb-dueAt', key: 'at' }, inOrbit && !farOut ? formatDueAt(item.dueAt, locale) : '—'),
        ]),
      ]);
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

    function AbstractMapPanel({ tick }) {
      const [open, setOpen] = useState(true);
      const [focus, setFocus] = useState('');
      const [draft, setDraft] = useState('');
      const [data, setData] = useState(null);
      const [phase, setPhase] = useState('idle');
      const [error, setError] = useState('');
      const [retry, setRetry] = useState(0);
      const hadData = useRef(false);
      const loadedFocus = useRef('');

      useEffect(() => {
        if (!open) return undefined;
        let active = true;
        const changed = loadedFocus.current !== focus;
        if (changed) {
          loadedFocus.current = focus;
          hadData.current = false;
          setData(null);
        }
        if (!hadData.current) setPhase('loading');
        setError('');
        let url;
        const suffix = focus ? '?focus=' + encodeURIComponent(focus) : '';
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
      }, [open, focus, tick, retry]);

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

    function OrbitPage() {
      const [snapshot, setSnapshot] = useState(null);
      const [phase, setPhase] = useState('loading');
      const [errorText, setErrorText] = useState('');
      const [fetchedAt, setFetchedAt] = useState(0);
      const [now, setNow] = useState(() => Date.now());
      const [reloadToken, setReloadToken] = useState(0);
      const [, setLocaleRevision] = useState(0);
      const [skyLibs, setSkyLibs] = useState(null);
      const [skyStars, setSkyStars] = useState(null);
      const [search, setSearch] = useState('');
      const inFlight = useRef(false);

      useEffect(() => subscribeLocale(() => setLocaleRevision((revision) => revision + 1)), []);

      // Countdowns tick once a second; the data itself is only re-read on the
      // refresh interval (and on the manual button).
      useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
      }, []);

      useEffect(() => {
        let active = true;
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        inFlight.current = true;

        fetch(bridgeUrl(), {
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
            setSnapshot(body);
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
      }, [reloadToken]);

      useEffect(() => {
        const timer = window.setInterval(() => setReloadToken((token) => token + 1), REFRESH_MS);
        return () => window.clearInterval(timer);
      }, []);

      // The sky is a second, independent read: a failure here must not break
      // the list below it, so it is fetched on its own and silently dropped.
      useEffect(() => {
        let active = true;
        let url;
        try {
          url = new URL(SKY_PATH, document.baseURI).toString();
        } catch {
          url = '/' + SKY_PATH;
        }
        fetch(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
          .then((response) => response.json().catch(() => null))
          .then((body) => {
            if (!active || !body || body.ok !== true || !Array.isArray(body.libs)) return;
            setSkyLibs((prev) => (prev !== null && JSON.stringify(prev) === JSON.stringify(body.libs) ? prev : body.libs));
            const nextStars = Array.isArray(body.stars) ? body.stars : [];
            setSkyStars((prev) => (prev !== null && JSON.stringify(prev) === JSON.stringify(nextStars) ? prev : nextStars));
          })
          .catch(() => undefined);
        return () => {
          active = false;
        };
      }, [reloadToken]);

      const refresh = useCallback(() => setReloadToken((token) => token + 1), []);
      const busy = phase === 'loading';

      const counts = snapshot && snapshot.ok === true && !snapshot.missing ? snapshot.counts : null;
      const items = snapshot && snapshot.ok === true && Array.isArray(snapshot.items) ? snapshot.items : [];
      const rawMainStars = snapshot && snapshot.ok === true && Array.isArray(snapshot.mainStars) ? snapshot.mainStars : [];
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
      const missing = Boolean(snapshot && snapshot.ok === true && snapshot.missing);
      const locale = hostLocale();
      const file = snapshot && typeof snapshot.file === 'string' ? snapshot.file : '';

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

      const banner = phase === 'error'
        ? h('div', { className: 'dshorb-banner dshorb-bannerError', key: 'banner', role: 'alert' }, [
            h('div', { className: 'dshorb-bannerMain', key: 'main' }, [
              h('div', { key: 'title' }, t('errorTitle')),
              h('div', { className: 'dshorb-bannerDetail', key: 'detail' }, errorText),
            ]),
            h('button', { key: 'retry', className: 'dshorb-refresh', type: 'button', onClick: refresh }, t('retry')),
          ])
        : null;

      let content;
      if (query) {
        if (matchingItems.length > 0 || matchingMain.length > 0) {
          content = h('div', { className: 'dshorb-searchResults', key: 'searchResults' }, [
            matchingItems.length > 0
              ? h('ul', { className: 'dshorb-list', key: 'list' },
                  matchingItems.map((item) => h(OrbitItem, { key: item.id, item, now })))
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
          items.map((item) => h(OrbitItem, { key: item.id, item, now })));
      } else if (missing) {
        content = h(EmptyState, { key: 'empty', kind: 'missing' });
      } else if (snapshot && snapshot.ok === true) {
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
      const skyEvents = snapshot && snapshot.ok === true && Array.isArray(snapshot.events)
        ? snapshot.events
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
      const skyBlock = skyLibs === null ? null : h(Sky, {
        key: 'sky',
        libs: skyLibs,
        orbits: skyOrbits,
        stars: skyStarsSafe,
        events: skyEventsStable,
        mainStars: skyMainStable,
      });

      return h('div', { className: 'dshorb-page' }, [
        h('style', { key: 'css' }, CSS),
        h('div', { className: 'dshorb-inner', key: 'inner' }, [header, banner, skyBlock, chips, searchBar, h(AbstractMapPanel, { key: 'map', tick: reloadToken }), content].filter(Boolean)),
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
