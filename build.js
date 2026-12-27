// Turns studio widgets into a Modern Dashboard definition by reusing the structure of a real export.
const BUILD = (() => {
const PR = typeof PROPS !== 'undefined' ? PROPS : require('./props.js');
const clone = o => JSON.parse(JSON.stringify(o)), isO = o => o && typeof o === 'object';
const guid = () => (globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));
const each = (o, f, par, key) => { if (!isO(o)) return; f(o, par, key); for (const k of Object.keys(o)) each(o[k], f, o, k); };
const KIND = t => /kpi/i.test(t) ? 'kpi' : /prop/i.test(t) ? 'prop' : /risk/i.test(t) ? 'risk' : /table/i.test(t) ? 'table' : /time/i.test(t) ? 'line' : /\bmap|map\b|maps?-?widget/i.test(t) ? 'map' : 'other';
const wk = o => 'width' in o ? 'width' : 'cols' in o ? 'cols' : 'w' in o ? 'w' : null, hk = o => 'height' in o ? 'height' : 'rows' in o ? 'rows' : 'h' in o ? 'h' : null;
const DT = t => ({ number: 'System.Int32', float: 'System.Double', date: 'System.DateTime', boolean: 'System.Boolean' }[t] || 'System.String');

// Locate widget definitions and their grid positions without assuming where the export keeps them.
function scan(tpl) {
  const defs = [], pos = [];
  each(tpl, (o, par) => { if (typeof o.type === 'string' && isO(o.configuration)) defs.push({ o, arr: Array.isArray(par) ? par : null }); });
  const inCfg = new Set(); defs.forEach(d => each(d.o.configuration, x => inCfg.add(x)));
  each(tpl, (o, par) => { if (!inCfg.has(o) && typeof o.x === 'number' && typeof o.y === 'number' && wk(o) && hk(o)) { const own = o.unique_key !== undefined || o.widget_unique_key !== undefined ? o : par; pos.push({ o, own, arr: null }); } });
  pos.forEach(p => each(tpl, o => { if (Array.isArray(o) && o.includes(p.own)) p.arr = o; }));
  for (const d of defs) d.pos = pos.find(p => p.own === d.o || Object.values(p.own).includes(d.o.unique_key)) || null;
  return { defs, pos };
}
const swqls = cfg => { const s = []; each(cfg, o => { if (typeof o.swql === 'string' && !s.includes(o.swql)) s.push(o.swql); }); return s; };
const header = cfg => cfg.header?.properties || {};

function read(tpl) {
  if (!Array.isArray(tpl?.dashboards)) throw Error('الملف لا يحتوي على dashboards، وليس تصديرًا من Orion.Dashboards.Instances');
  const { defs } = scan(tpl); if (!defs.length) throw Error('لم أجد أي Widget داخل الملف');
  let y = 0;
  return { name: tpl.dashboards[0]?.name || 'Dashboard', widgets: defs.map(({ o, pos }) => {
    const h = header(o.configuration), s = swqls(o.configuration), p = pos?.o, w = { key: o.unique_key, src: KIND(o.type), type: KIND(o.type), title: h.title || o.name || o.type, sub: h.subtitle || '', swql: s[0] || '', multi: s.length, orig: s[0] || '', o: PR.get(o.configuration, KIND(o.type)) };
    if (w.o.T) { const T = w.o.T; delete w.o.T; w.orig = T[0].swql; PR.setTiles(w, T); w.multi = 1; }
    if (p) Object.assign(w, { x: p.x, y: p.y, w: p[wk(p)], h: p[hk(p)] }); else { Object.assign(w, { x: 0, y, w: 4, h: 5 }); y += 5; }
    return w;
  }) };
}

// KPI tile layout as published on THWACK (KpiSwqlDatasourceService + NOVA_KPI_DATASOURCE_ADAPTER).
function tile(t, fields) {
  const id = 'kpi_' + guid(), p = { swql: t.swql, dataFields: fields, type: 'hand-edit' }, adapter = { componentId: id, propertyPath: 'widgetData', dataSource: { properties: clone(p) } }; if (t.value) adapter.dataFields = { value: t.value };
  return { id, providers: { dataSource: { providerId: 'KpiSwqlDatasourceService', properties: p }, adapter: { providerId: 'NOVA_KPI_DATASOURCE_ADAPTER', properties: adapter }, kpiColorPrioritizer: { providerId: 'NOVA_KPI_COLOR_PRIORITIZER', properties: { rules: [] } } }, properties: { configuration: { interactive: false }, widgetData: {} } };
}
function kpi() { return { header: { properties: { title: '', subtitle: '', url: '', description: '', collapsible: false } }, tiles: { properties: { nodes: [] } }, '/': { providers: { refresher: { properties: { enabled: true, interval: 45, overrideDefaultSettings: false } } } } }; }
const remap = (cfg, map) => each(cfg, o => { for (const k of Object.keys(o)) if (typeof o[k] === 'string' && map[o[k]] && !/^(id|label|title|type|swql)$/.test(k)) o[k] = map[o[k]]; });

function patch(cfg, w, fields) {
  if (w.type === 'map') return cfg; const old = []; each(cfg, o => { if (Array.isArray(o.dataFields)) o.dataFields.forEach(f => f?.id && !old.some(x => x.id === f.id) && old.push(f)); });
  const isNum = f => /int|double|single|decimal|float/i.test(f.dataType || ''), map = {};
  if (/^(kpi|risk)$/.test(w.type) && old.length) { const v = old.find(isNum) || old[0]; map[v.id] = w.o.value; }
  if (w.type === 'prop' && old.length) { const v = old.find(isNum) || old[1] || old[0], l = old.find(f => f !== v); if (v) map[v.id] = w.o.value; if (l) map[l.id] = w.o.label; }
  each(cfg, o => { for (const k of Object.keys(o)) { if (k === 'swql') o[k] = w.swql; else if (k === 'dataFields' && Array.isArray(o[k])) o[k] = clone(fields); else if (typeof o[k] === 'string' && map[o[k]] && !/^(id|label|title|type)$/.test(k)) o[k] = map[o[k]]; } });
  if (w.type === 'table') each(cfg, o => { if (!Array.isArray(o.columns) || !o.columns[0]?.formatter) return; const c = o.columns, plain = c.find(x => Object.keys(x.formatter?.properties?.dataFieldIds || {}).join() === 'value') || c[0]; o.columns = fields.map((f, i) => { const n = clone(plain); n.id = 'column' + (i + 1); n.label = f.label; const d = n.formatter?.properties?.dataFieldIds; if (d) for (const k in d) d[k] = f.id; return n; }); });
  return cfg;
}

// Ids of the dashboard a widget came from mean nothing in another one.
const clean = o => { const c = clone(o); for (const t of [c, ...(c.tiles || [])]) { delete t.nid; delete t.orig; } (c.cols || []).forEach(x => { delete x.cid; if (x.fmt === 'orig') x.fmt = 'raw'; }); return c; };
// ws: studio widgets with o.*, fields: [{id,label,dataType}] ; fresh: give everything new keys.
function build(tpl, name, ws, fresh) {
  const F = PR.formatters(tpl), notes = [], all = () => true;
  const t = clone(tpl), { defs, pos } = scan(t), skipped = [], dash = t.dashboards[0]; dash.name = name;
  const defArr = defs[0].arr, posArr = pos.find(p => p.arr)?.arr, base0 = clone(defs), outD = [], outP = [], posProto = pos[0] && clone(pos[0].own), nested = pos[0] && pos[0].own !== pos[0].o;
  const nestKey = nested ? Object.keys(pos[0].own).find(k => pos[0].own[k] === pos[0].o) : null, samePD = pos[0] && defs.some(d => d.o === pos[0].own);
  if (!defArr) throw Error('بنية القالب غير متوقعة: قائمة الـ Widgets ليست مصفوفة');
  for (const w of ws) {
    const own = w.key && base0.find(d => d.o.unique_key === w.key), same = own && (w.type === w.src || w.src === 'other' && w.type === 'table');
    let d;
    let lost;
    if (same) {
      d = clone(own.o); const ch = PR.changed(w), T = w.type === 'kpi' && w.o.nid;
      if (!T && w.swql !== w.orig) { each(d.configuration, o => { if (o.swql === w.orig) o.swql = w.swql; }); each(d.configuration, o => { if (o.swql === w.swql && Array.isArray(o.dataFields)) o.dataFields = clone(w.fields); }); }
      if (w.type === 'prop' && w.o0) { const m = {}; for (const k of ['value', 'label']) if (w.o0[k] && w.o[k] && w.o0[k] !== w.o[k]) m[w.o0[k]] = w.o[k]; if (Object.keys(m).length) remap(d.configuration, m); }
      lost = PR.set(d.configuration, w.src === 'other' ? { ...w, type: 'other' } : w, k => ch.has(k), F, tile);
    } else {
      const b = base0.find(x => KIND(x.o.type) === w.type); if (!b || w.type === 'line') { skipped.push(w); continue; } d = clone(b.o); d.unique_key = guid();
      const one = w.type === 'kpi' && PR.tiles(w).length === 1 && swqls(b.o.configuration).length === 1 && b.o.configuration.tiles?.properties?.nodes?.length === 1; d.configuration = w.type === 'kpi' && !one ? kpi() : patch(d.configuration, w, w.fields);
      lost = PR.set(d.configuration, { ...w, o0: null, o: clean(w.o) }, all, F, tile);
    }
    if (lost.length) notes.push({ w, lost });
    if ('name' in d) d.name = w.title;
    outD.push(d);
    if (posProto) { let p, oldKey; if (samePD) p = d; else { const src = same && own.pos ? own.pos.own : posProto; p = clone(src); const ks = base0.map(x => x.o.unique_key); for (const k of Object.keys(p)) if (ks.includes(p[k])) p[k] = d.unique_key; outP.push(p); } const g = nested ? p[nestKey] : p; if (g) { g.x = w.x; g.y = w.y; g[wk(g)] = w.w; g[hk(g)] = w.h; } }
  }
  defArr.splice(0, defArr.length, ...outD); if (posArr && !samePD) posArr.splice(0, posArr.length, ...outP);
  let s = JSON.stringify(t); if (fresh) for (const k of new Set([dash.unique_key, ...outD.map(d => d.unique_key)].filter(Boolean))) s = s.split(JSON.stringify(k)).join(JSON.stringify(guid()));
  return { json: JSON.parse(s), skipped, notes, count: outD.length };
}
return { read, build, scan, DT, tile };
})();
if (typeof module !== 'undefined') module.exports = BUILD;
