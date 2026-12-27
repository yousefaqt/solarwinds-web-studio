// Widget properties as SolarWinds names them: palette, defaults, and how each one is read from and written to a dashboard definition.
// Property paths follow the converters in SolarWinds Nova (Apache 2.0).
const PROPS = (() => {
const isO = o => o && typeof o === 'object', clone = o => JSON.parse(JSON.stringify(o));
const each = (o, f) => { if (!isO(o)) return; f(o); for (const k of Object.keys(o)) each(o[k], f); };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hx = a => '#' + a.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
const mix = (h, w, f) => hx(rgb(h).map(x => x * (1 - f) + w * f)), V = k => `var(--nui-color-${k})`;
const PAL = [];
for (const [k, h, a] of [['one', '#0097eb', 'أزرق'], ['two', '#ff00a3', 'وردي'], ['three', '#00bba1', 'أخضر بحري'], ['four', '#9954d4', 'بنفسجي'], ['five', '#bcbd22', 'أخضر ليموني'], ['six', '#ff7300', 'برتقالي'], ['seven', '#6666c0', 'لازوردي'], ['eight', '#9e5048', 'خمري'], ['nine', '#bc8d30', 'ترابي'], ['ten', '#707070', 'فحمي']])
  PAL.push([V('chart-' + k), h, a], [V(`chart-${k}-light`), mix(h, 255, .6), a + ' فاتح'], [V(`chart-${k}-dark`), mix(h, 0, .4), a + ' داكن']);
for (const [k, h] of [['down', '#950000'], ['critical', '#dd2c00'], ['warning', '#fec405'], ['unknown', '#999999'], ['ok', '#00a753'], ['info', '#1c8eb1']])
  PAL.push([V('semantic-' + k), h, 'حالة ' + k[0].toUpperCase() + k.slice(1)], [V(`semantic-${k}-bg`), mix(h, 255, .9), `حالة ${k[0].toUpperCase() + k.slice(1)} فاتح`]);
const DEF = V('chart-one'), TILE = V('bg-secondary'), OLD = { '#1a62b8': DEF, '#007a1f': V('semantic-ok'), '#5b3fd0': V('chart-four'), '#46565f': V('chart-ten') };
PAL.unshift([TILE, '#e9edef', 'اللون الافتراضي']);
const HEX = Object.fromEntries(PAL), tok = c => OLD[c] || (HEX[c] || /^#[0-9a-f]{6}$/i.test(c) ? c : DEF), hex = c => HEX[tok(c)] || tok(c);
const dark = h => { const [r, g, b] = rgb(h); return (r * 299 + g * 587 + b * 114) / 1000 > 150; };
const CMP = { '>': (a, b) => a > b, '<': (a, b) => a < b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '==': (a, b) => a == b };

// KPI tiles: the first one lives on the widget itself, the rest in o.tiles.
const TK = ['lab', 'value', 'units', 'color', 'rules', 'thOn', 'warn', 'crit', 'rev', 'nid', 'orig'];
const tiles = w => [Object.assign({ swql: w.swql }, ...TK.filter(k => k in w.o).map(k => ({ [k]: w.o[k] }))), ...(w.type === 'kpi' && Array.isArray(w.o.tiles) ? w.o.tiles.filter(t => t && typeof t === 'object').map(t => typeof t.swql === 'string' ? t : Object.assign(t, { swql: w.swql })) : [])];
const setTiles = (w, a) => { TK.forEach(k => delete w.o[k]); const { swql, ...r } = a[0]; w.swql = swql; Object.assign(w.o, r); if (a.length > 1) w.o.tiles = a.slice(1); else delete w.o.tiles; };
const thOn = t => t.thOn ?? (t.warn != null || t.crit != null);
const level = (x, t) => { if (typeof x !== 'number' || !thOn(t)) return ''; const o = l => l != null && (t.rev ? x <= l : x >= l); return o(t.crit) ? 'bad' : o(t.warn) ? 'warn' : ''; };
function bg(x, t) { const l = level(x, t); if (l) return hex(V(l === 'bad' ? 'semantic-critical' : 'semantic-warning')); const r = (t.rules || []).find(r => CMP[r.c] && r.v !== '' && r.v != null && x != null && CMP[r.c](x, r.v)); return hex(r ? r.k : t.color || DEF); }

// Table columns: what was edited, followed by query columns that have no settings yet.
function cols(o, names, num = () => false) {
  const had = (Array.isArray(o.cols) ? o.cols : []).filter(c => names.includes(c.f)), gone = o.gone || [];
  const mk = f => /status$/i.test(f) && num(f) ? { f, fmt: 'status' } : num(f) && /percent|util|load/i.test(f) && (o.warn != null || o.crit != null) ? { f, fmt: 'thr', warn: o.warn, crit: o.crit, rev: o.rev, unit: '%' } : { f, fmt: 'raw' };
  return [...had, ...names.filter(n => !had.some(c => c.f === n) && !gone.includes(n)).map(mk)];
}
function sort(o, names, q = '') {
  if (o.sortBy && names.includes(o.sortBy)) return { f: o.sortBy, d: !!o.sortDesc, own: 1 };
  const m = q.match(/ORDER\s+BY\s+([\w.]+)(?:\s*\([^)]*\))?(?:\s+(ASC|DESC))?/i), f = m && names.find(n => n.toLowerCase() === m[1].split('.').pop().toLowerCase());
  return f ? { f, d: /desc/i.test(m[2] || '') } : null;
}

/* ---------- dashboard definition ---------- */
const C = 'FormatterComponent', CH = { donut: 'DonutChart', pie: 'PieChart', vbar: 'VerticalBarChart', hbar: 'HorizontalBarChart' }, HC = Object.fromEntries(Object.entries(CH).map(([a, b]) => [b, a]));
const FMT = c => /link/i.test(c) ? 'link' : /entity/i.test(c) ? 'entity' : /thresh/i.test(c) ? 'thr' : /status/i.test(c) ? 'status' : /si-?units|number/i.test(c) ? 'num' : /icon/i.test(c) ? 'icon' : /raw/i.test(c) ? 'raw' : 'orig';
const node = (cfg, k) => (((cfg[k] ||= {}).properties ||= {}).configuration ||= {});
const refr = cfg => { let r = cfg['/']?.providers?.refresher; if (!r) each(cfg, o => { if (!r && isO(o.refresher)) r = o.refresher; }); return r; };
const urlH = cfg => { let u; each(cfg, o => { if (!u && o.providerId === 'NOVA_URL_INTERACTION_HANDLER' && isO(o.properties)) u = o.properties; }); return u; };
const adp = n => { let a; each(n, o => { if (!a && o.providerId === 'NOVA_KPI_DATASOURCE_ADAPTER' && isO(o.properties)) a = o.properties; }); return a; };
const colr = n => { let a; each(n, o => { if (!a && o.providerId === 'NOVA_KPI_COLOR_PRIORITIZER') a = o; }); return a?.properties; };
const tnode = cfg => { let t; if (cfg.table?.properties?.configuration) return cfg.table.properties.configuration; each(cfg, o => { if (!t && Array.isArray(o.columns) && o.columns.some(c => c?.formatter)) t = o; }); return t; };
const cnode = cfg => { let t; if (cfg.chart?.properties?.configuration) return cfg.chart.properties.configuration; each(cfg, o => { if (!t && isO(o.chartOptions)) t = o; }); return t; };
const sq = n => { let s; each(n, o => { if (s == null && typeof o.swql === 'string') s = o.swql; }); return s; };

function get(cfg, type) {
  const o = {}, h = cfg.header?.properties || {}, r = refr(cfg)?.properties, put = (k, x) => { if (x != null && x !== '') o[k] = x; };
  put('url', h.url); put('desc', h.description); if (h.collapsible) o.hide = true;
  if (r) { if (r.enabled === false) o.rOff = true; if (r.overrideDefaultSettings && r.interval) o.refresh = +r.interval; }
  const u = urlH(cfg); if (u) { put('link', u.url); if (u.newWindow === false) o.same = true; }
  if (type === 'kpi') {
    const T = (cfg.tiles?.properties?.nodes || []).filter(id => isO(cfg[id]) && sq(cfg[id])).map(id => {
      const n = cfg[id], d = n.properties?.widgetData || {}, a = adp(n) || {}, t = { swql: sq(n), nid: id, orig: sq(n), lab: d.label || '', color: tok(d.backgroundColor || TILE) };
      if (d.units) t.units = String(d.units); if (typeof a.dataFields?.value === 'string') t.value = a.dataFields.value;
      const th = a.thresholds; if (th) { t.thOn = th.showThresholds !== false; if (Number.isFinite(th.warningThresholdValue)) t.warn = th.warningThresholdValue; if (Number.isFinite(th.criticalThresholdValue) && Math.abs(th.criticalThresholdValue) < 1e9) t.crit = th.criticalThresholdValue; if (th.reversedThresholds) t.rev = true; }
      const R = colr(n)?.rules; if (R?.length) t.rules = R.map(x => ({ c: x.comparisonType, v: x.value, k: tok(x.color) })); return t; });
    if (T.length) { o.T = T; }
    each(cfg, x => { if (Array.isArray(x.scaleSyncConfig)) o.sync = x.scaleSyncConfig.map(s => s.id).filter(s => /^(value|label|units)$/.test(s)); });
  }
  if (type === 'risk') { const id = (cfg.tiles?.properties?.nodes || []).find(id => isO(cfg[id])), n = cfg[id], d = n?.properties?.widgetData || {}, a = n && adp(n) || {}; put('lab', d.label); put('min', d.minValue); put('max', d.maxValue); if (d.useStaticLabel) o.fl = true; put('flt', d.staticLabel); put('rd', d.description); if (typeof a.dataFields?.value === 'string') o.value = a.dataFields.value; }
  if (type === 'prop') { const c = cnode(cfg)?.chartOptions; if (c) { put('chart', HC[c.type]); put('legend', c.legendPlacement); put('lfmt', c.legendFormatter?.componentType); const d = c.donutContentConfig; put('dagg', d?.aggregator?.aggregatorType); put('dmet', d?.aggregator?.properties?.activeMetricId); put('dfmt', d?.formatter?.componentType || c.contentFormatter?.componentType); } }
  if (type === 'table') { const t = tnode(cfg); if (t) {
    if (Array.isArray(t.columns)) o.cols = t.columns.map(c => { const p = c.formatter?.properties || {}, d = p.dataFieldIds || {}, L = Object.values(d).filter(x => typeof x === 'string'), k = { f: d.value || d.label || L[0], cid: c.id, label: c.label, fmt: FMT(c.formatter?.componentType || '') }; if (c.width) k.w = c.width; if (c.isActive === false) k.hide = true; if (d.link || d.url) k.lnk = d.link || d.url; if (d.status) k.st = d.status; if (d.icon) k.ic = d.icon; return k; }).filter(c => c.f);
    const s = t.sorterConfiguration; if (s?.sortBy) { put('sortBy', o.cols?.find(c => c.cid === s.sortBy)?.f || s.sortBy); if (s.descendantSorting) o.sortDesc = true; } if (t.searchConfiguration?.enabled) o.search = true;
    put('scroll', t.scrollType || (t.hasVirtualScroll === false ? 'default' : '')); put('sizes', t.paginatorConfiguration?.pageSizeSet); put('size', t.paginatorConfiguration?.pageSize); } }
  if (type === 'line') { const c = cnode(cfg) || cfg.chart?.properties?.configuration; if (c) { put('legend', c.legendPlacement); put('units', c.leftAxisLabel); put('preset', c.preset); } put('span', cfg.timeframeSelection?.properties?.timeframe?.selectedPresetId); }
  return o;
}

// Formatters found in the user's own export. Only Raw, Link, Icon, SI units and status-with-icon are public in Nova; the rest must come from there.
function formatters(tpl) { const F = {}; each(tpl, o => { if (isO(o.formatter) && typeof o.formatter.componentType === 'string') { const k = FMT(o.formatter.componentType); if (k !== 'orig') F[k] ||= o.formatter; } }); return F; }
const formatter = (c, F, lost) => {
  let b = F[c.fmt]; if (!b && c.fmt === 'link') b = { componentType: 'Link' + C, properties: { dataFieldIds: { value: '', link: '' } } }; if (!b && c.fmt === 'icon' && /modernicon$/i.test(c.f)) b = { componentType: 'Icon' + C, properties: { dataFieldIds: { value: '' } } }; if (!b && c.fmt === 'num') b = { componentType: 'SiUnits' + C, properties: { dataFieldIds: { value: '' } } };
  if (!b) { if (c.fmt !== 'raw') lost.push(`تنسيق العمود ${c.label || c.f}`); b = F.raw || { componentType: 'Raw' + C, properties: { dataFieldIds: { value: '' } } }; }
  const f = clone(b), p = f.properties ||= {}, d = p.dataFieldIds ||= { value: '' }; for (const k of Object.keys(d)) d[k] = /^(link|url|.*url)$/i.test(k) ? c.lnk || '' : /status/i.test(k) ? c.st || c.f : /icon/i.test(k) ? c.ic || c.st || c.f : c.f;
  return f;
};
const thr = t => ({ ...(t.warn != null ? { warningThresholdValue: t.warn } : {}), criticalThresholdValue: t.crit ?? (t.rev ? -1e9 : 1e12), showThresholds: thOn(t), reversedThresholds: !!t.rev });
function setTile(n, t, title) {
  const d = (n.properties ||= {}).widgetData ||= {}; d.label = t.lab ?? title; d.units = t.units || ''; d.backgroundColor = tok(t.color || DEF);
  const a = adp(n); if (a) { if (thOn(t) || a.thresholds) a.thresholds = thr(t); if (t.value && isO(a.dataFields) && !Array.isArray(a.dataFields)) a.dataFields.value = t.value; }
  const R = (t.rules || []).filter(r => CMP[r.c] && r.v !== '' && r.v != null).map(r => ({ comparisonType: r.c, value: r.v, color: tok(r.k) })), c = colr(n); if (c) c.rules = R; else if (R.length) (n.providers ||= {}).kpiColorPrioritizer = { providerId: 'NOVA_KPI_COLOR_PRIORITIZER', properties: { rules: R } };
}
// has(k): whether property k should be written. An imported widget only gets what was changed here.
function set(cfg, w, has, F, mkTile) {
  const o = w.o, lost = [], H = (cfg.header ||= {}).properties ||= {}; H.title = w.title; H.subtitle = w.sub || '';
  if (has('url')) H.url = o.url || ''; if (has('desc')) H.description = o.desc || ''; if (has('hide')) H.collapsible = !!o.hide;
  if (has('rOff') || has('refresh')) { const r = refr(cfg) || (((cfg['/'] ||= {}).providers ||= {}).refresher = {}); r.properties = { ...r.properties, enabled: !o.rOff, interval: o.refresh || r.properties?.interval || 45, overrideDefaultSettings: !!o.refresh }; }
  if (w.type === 'kpi') {
    if (has('link') || has('same')) { const u = urlH(cfg); if (u) { u.url = o.link || ''; u.newWindow = !o.same; } else if (o.link) ((cfg['/'] ||= {}).providers ||= {}).interactionHandler = { providerId: 'NOVA_URL_INTERACTION_HANDLER', properties: { url: o.link, newWindow: !o.same } }; }
    const N = cfg.tiles?.properties?.nodes; if (N && has('T')) { const keep = []; tiles(w).forEach((t, i) => { let id = t.nid && cfg[t.nid] ? t.nid : null; if (!id && !w.o0 && i === 0 && N.length === 1) id = N[0]; if (!id) { const m = mkTile(t, w.tf?.[i] || []); id = m.id; cfg[id] = m; } else if (t.orig != null && t.swql !== t.orig) each(cfg[id], x => { if (typeof x.swql === 'string') { x.swql = t.swql; if (Array.isArray(x.dataFields)) x.dataFields = clone(w.tf?.[i] || []); } }); setTile(cfg[id], t, w.title); if (o.link && isO(cfg[id].properties)) (cfg[id].properties.configuration ||= {}).interactive = true; keep.push(id); }); N.filter(id => !keep.includes(id)).forEach(id => delete cfg[id]); cfg.tiles.properties.nodes = keep; }
    if (has('sync')) { let b; each(cfg, x => { if (Array.isArray(x.scaleSyncConfig)) b = x; }); const S = (o.sync || []).map(id => ({ id })); if (b) b.scaleSyncConfig = S; else if (S.length) ((cfg.tiles ||= {}).providers ||= {}).kpiScaleSyncBroker = { providerId: 'NOVA_KPI_SCALE_SYNC_BROKER', properties: { scaleSyncConfig: S } }; }
  }
  if (w.type === 'risk') { const id = (cfg.tiles?.properties?.nodes || []).find(id => isO(cfg[id])), n = cfg[id]; if (n) { const d = ((n.properties ||= {}).widgetData ||= {}); if (has('lab')) d.label = o.lab ?? w.title; if (has('min')) d.minValue = +(o.min ?? 0); if (has('max')) d.maxValue = +(o.max ?? 10); if (has('fl')) d.useStaticLabel = !!o.fl; if (has('flt')) d.staticLabel = o.flt || ''; if (has('rd')) d.description = o.rd || ''; const a = adp(n); if (a && has('value') && o.value) a.dataFields = { ...a.dataFields, value: o.value }; } }
  if (w.type === 'map' && !w.o0) lost.push('الخريطة المختارة');
  if (w.type === 'prop' && ['chart', 'legend', 'lfmt', 'dagg', 'dmet', 'dfmt'].some(has)) {
    const c = (cnode(cfg) || node(cfg, 'chart')), q = c.chartOptions ||= {}; q.type = CH[o.chart] || 'PieChart'; q.legendPlacement = o.legend || 'Right';
    if (has('lfmt')) q.legendFormatter = { componentType: o.lfmt || '', properties: { ...q.legendFormatter?.properties } };
    if (q.type === 'DonutChart') { const g = o.dagg || 'sumAggregator', f = o.dfmt || 'RawFormatterComponent'; q.donutContentConfig = { ...q.donutContentConfig, aggregator: { ...q.donutContentConfig?.aggregator, aggregatorType: g, properties: { ...q.donutContentConfig?.aggregator?.properties, ...(g === 'percentageAggregator' ? { base100: f !== 'PercentageFormatterComponent', ...(o.dmet ? { activeMetricId: o.dmet } : {}) } : {}) } }, formatter: { ...q.donutContentConfig?.formatter, componentType: f } }; }
  }
  if (w.type === 'prop' && has('dcol') && o.dcol) lost.push('عمود اللون');
  if (w.type === 'table') {
    const t = tnode(cfg) || node(cfg, 'table'), names = w.fields.map(f => f.id), num = f => /int|double|single|decimal|float/i.test(w.fields.find(x => x.id === f)?.dataType || ''), L = cols(o, names, num);
    const old = t.columns || [], was = w.o0?.cols || []; let n = 0; const nid = () => { do n++; while (L.some(c => c.cid === 'column' + n)); return 'column' + n; };
    if (has('cols') || has('gone') || has('swql')) t.columns = L.map(c => { const b = c.cid && old.find(x => x.id === c.cid), z = b && was.find(x => x.cid === c.cid), r = b ? clone(b) : {}; r.id = c.cid = c.cid || nid(); r.label = c.label ?? c.f; r.isActive = !c.hide; if (c.w) r.width = c.w; else delete r.width; if (!b || !z || ['f', 'fmt', 'lnk', 'st', 'ic'].some(k => c[k] !== z[k])) r.formatter = formatter(c, F, lost); if (c.fmt === 'thr' && (c.warn != null || c.crit != null) && (!z || ['warn', 'crit', 'unit', 'bar', 'rev'].some(k => c[k] !== z[k]))) lost.push(`حدود العمود ${c.label || c.f}`); return r; });
    const s = sort(o, names, w.o0 ? '' : w.swql); if (has('sortBy') || has('sortDesc')) { const c = s && L.find(c => c.f === s.f); if (c) t.sorterConfiguration = { ...t.sorterConfiguration, sortBy: c.cid, descendantSorting: s.d }; }
    if (has('search')) t.searchConfiguration = { ...t.searchConfiguration, enabled: !!o.search };
    if (has('scroll') || has('size') || has('sizes')) { t.scrollType = o.scroll || 'virtual'; t.hasVirtualScroll = t.scrollType === 'virtual'; if (t.scrollType === 'paginator') t.paginatorConfiguration = { ...t.paginatorConfiguration, pageSizeSet: o.sizes || [10, 20, 50], pageSize: o.size || 10 }; }
  }
  if (w.type === 'line') { const c = node(cfg, 'chart'); if (has('legend')) c.legendPlacement = o.legend || 'Right'; if (has('units')) c.leftAxisLabel = o.units || ''; if (has('preset')) c.preset = o.preset || 'line'; if (has('span') && cfg.timeframeSelection?.properties) cfg.timeframeSelection.properties.timeframe = { selectedPresetId: o.span }; }
  return lost;
}
const changed = w => { const T = x => JSON.stringify(x), a = w.o0 || {}, b = w.o, s = new Set([...Object.keys(a), ...Object.keys(b)].filter(k => T(a[k]) !== T(b[k]))); if (TK.concat('tiles').some(k => s.has(k)) || tiles(w).some(t => t.orig != null && t.orig !== t.swql)) s.add('T'); if (w.swql !== w.orig) s.add('swql'); return s; };
return { PAL, DEF, TILE, tok, hex, dark, CMP, tiles, setTiles, thOn, level, bg, cols, sort, get, set, formatters, changed, thr, setTile };
})();
if (typeof module !== 'undefined') module.exports = PROPS;
