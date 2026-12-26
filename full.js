/* A widget for every property of every entity in the SWIS catalog, written on demand from the catalog itself. */
const FULL = (() => {
  // Columns that hold secrets never go on a dashboard; binary columns have nothing to show.
  const SECRET = /password(?!expir|hist)|passphrase|community|secret|accesstoken|privatekey|^(enablepassword|snmpauthpass|snmpencryptpass|.*(auth|priv|encrypt)\w*(pass|key))$|credential.*(key|value)|licensekey/i;
  const BIN = /Byte\[\]|PropertyBag|Binary/, NUM = /^(Int16|Int32|Int64|int|UInt32|Byte|Single|Double|Decimal)$/, DT = /^DateTime$/;
  const LONG = /name$|caption|title|url|uri|link|path|message|description|text|comment|note|address|mac$|ip$|^ip|config$|definition|summary|query|log$|xml|json|hash|serial|guid|uuid|dn$|command|details/i;
  const CODE = /(id|index|type|kind|status|state|port|code|version|vlan|mode|level|severity|priority|led|class|protocol|role|flag|reason|number)$/i, BASE = new Set(['DisplayName', 'Description', 'InstanceType', 'Uri', 'InstanceSiteId']);
  const LAB = ['Caption', 'Name', 'FullName', 'HostName', 'Hostname', 'ServerName', 'NodeName', 'NodeCaption', 'ShortName', 'Title', 'FriendlyName', 'Label'], KW = SWQL.KW || new Set();
  const b = c => KW.has(c.toLowerCase()) || /^(table|index|key|default|group|order|desc|value|type|level|user|size|date|time)$/i.test(c) && KW.has(c.toLowerCase()) ? `[${c}]` : c;
  const ok = (c, t) => !BIN.test(t) && !(t === 'String' && SECRET.test(c));
  let list = [], skipped = {};
  class W {
    constructor(e, m, k, c, i, n) { this.e = e; this.g = m; this.k = k; this.c = c; this.i = i; this.n = n; }
    get type() { return { count: 'kpi', cols: 'table', top: 'prop', dist: 'prop', new: 'table', text: 'table', avg: 'line', rec: 'line' }[this.k]; }
    // Official names of the numbers in this column, unless they are the platform's general statuses.
    get cv() { const V = this.k === 'dist' && SWQL.vals(this.e, this.c); return V && V.ref && !V.L.every(([n, t]) => SWQL.STATUS[n] === t) ? V : null; }
    get S() { return SWQL.schema[this.e]; }
    get id() { return this.e + '|' + this.k + '|' + (this.i || '') + (this.k === 'cols' ? '' : this.c || ''); }
    get lab() { return info(this.e).lab; }
    title(en) { const s = this.e.split('.').slice(/^(Orion|Cortex)\./.test(this.e) ? 1 : 0).join('.'), c = this.c, w = Array.isArray(c) ? '' : en ? c : AR.name(c || '') || c, p = this.n > 1 ? ` (${this.i}/${this.n})` : '';
      return (en ? { count: 'Record count', cols: 'All columns' + p, top: 'Top 10 by ' + w, dist: 'Breakdown by ' + w, new: 'Latest by ' + w, text: w + ' of each record', avg: 'Average ' + w + ', 24 hours', rec: 'Records per hour, 24 hours' } : { count: 'عدد السجلات', cols: 'كل الأعمدة' + p, top: 'أعلى 10: ' + w, dist: 'التوزيع: ' + w, new: 'الأحدث: ' + w, text: w + ' لكل سجل', avg: 'المتوسط خلال 24 ساعة: ' + w, rec: 'السجلات كل ساعة خلال 24 ساعة' })[this.k] + ' · ' + s; }
    get t() { return this.title(false); } get te() { return this.title(true); }
    get o() { const c = this.c, u = /percent|pctg?$/i.test(c || '') ? { units: '%' } : {}; switch (this.k) { case 'count': return { value: 'Total' }; case 'top': return { label: this.lab[1], value: c, chart: 'hbar', ...u }; case 'dist': return { label: this.cv ? c + 'Name' : c, value: 'Total', chart: this.S.p[c] === 'Boolean' || /status$/i.test(c) ? 'donut' : this.cv || /(severity|priority|level|mode|class)$/i.test(c) ? 'vbar' : 'hbar' }; case 'avg': return { label: 'HourUtc', value: 'Average', ...u, ...(u.units ? {} : { units: '' }) }; case 'rec': return { label: 'HourUtc', value: 'Records', units: '' }; default: return {}; } }
    get q() { const I = info(this.e), c = this.c, F = '\nFROM ' + this.e + (I.lab[0].startsWith('A.') && this.k !== 'cols' ? ' A' : ''), a = I.lab[0].startsWith('A.') && this.k !== 'cols' ? 'A.' : '', x = c && this.k !== 'cols' ? a + b(c) : '', l = I.lab[0] + (I.lab[0].endsWith('.' + I.lab[1]) || I.lab[0] === b(I.lab[1]) ? '' : ' AS ' + I.lab[1]), same = !a && typeof c === 'string' && I.lab[1].toLowerCase() === c.toLowerCase(), H = I.time ? (n => `\nWHERE ${a}${I.time} > AddHour(-${n}, GetUtcDate())`) : () => '';
      switch (this.k) {
        case 'count': return `SELECT COUNT(${a}${b(I.first)}) AS Total${F}${H(24)}`;
        case 'cols': return `SELECT TOP 25 ${this.c.map(b).join(', ')}${F}${H(24)}${I.time ? `\nORDER BY ${I.time} DESC` : ''}`;
        case 'top': return `SELECT TOP 10 ${same ? '' : l + ', '}${x}${F}\nWHERE ${x} IS NOT NULL\nORDER BY ${x} DESC`;
        case 'dist': { const V = this.cv; const N = V && `CASE ${x}${V.L.map(([n, t]) => `\n    WHEN ${n} THEN '${t.replace(/'/g, "''")}'`).join('')}\n    ELSE 'Other' END`; if (V) return `SELECT ${N} AS ${c}Name, COUNT(${a}${b(I.first)}) AS Total${F}${H(24)}\nGROUP BY ${N}\nORDER BY Total DESC`; }
          return `SELECT TOP 10 ${x}, COUNT(${a}${b(I.first)}) AS Total${F}${H(24)}\nGROUP BY ${x}\nORDER BY Total DESC`;
        case 'new': return `SELECT TOP 25 ${same ? '' : l + ', '}${x}${F}\nWHERE ${x} IS NOT NULL\nORDER BY ${x} DESC`;
        case 'text': return `SELECT TOP 25 ${same ? '' : l + ', '}${x}${F}${H(24)}`;
        case 'avg': return `SELECT DateTrunc('hour', ${a}${I.time}) AS HourUtc, AVG(${x}${/^(Int|Byte|UInt)/i.test(this.S.p[c]) ? ' * 1.0' : ''}) AS Average${F}${H(24)}\nGROUP BY DateTrunc('hour', ${a}${I.time})\nORDER BY HourUtc`;
        case 'rec': return `SELECT DateTrunc('hour', ${a}${I.time}) AS HourUtc, COUNT(${a}${b(I.first)}) AS Records${F}${H(24)}\nGROUP BY DateTrunc('hour', ${a}${I.time})\nORDER BY HourUtc`; } }
    get hay() { return this._h ??= (this.e + ' ' + (Array.isArray(this.c) ? this.c.join(' ') : (this.c || '') + ' ' + (AR.name(this.c || '') || '')) + ' ' + this.t).toLowerCase(); }
  }
  const memo = new Map();
  function info(k) { let r = memo.get(k); if (r) return r; const e = SWQL.schema[k], P = Object.keys(e.p).filter(c => ok(c, e.p[c]) && !e.mine?.[c]).filter((c, i, A) => A.findIndex(x => x.toLowerCase() === c.toLowerCase()) === i), own = P.filter(c => !BASE.has(c)), time = P.includes('ObservationTimestamp') && DT.test(e.p.ObservationTimestamp) ? 'ObservationTimestamp' : '', nm = LAB.find(c => own.includes(c) && e.p[c] === 'String'), nd = !nm && Object.entries(e.n).find(([n, v]) => v[3] && v[0] === 'Orion.Nodes' && /^(Node|Nodes)$/.test(n));
    const first = own.find(c => /id$/i.test(c)) || own[0] || P[0], lab = nm ? [b(nm), nm] : nd ? ['A.' + nd[0] + '.Caption', 'NodeName'] : e.p.DisplayName && !time ? ['DisplayName', 'DisplayName'] : [b(first || ''), first]; r = { P, own, time, first, lab }; memo.set(k, r); return r; }
  function make() { list = []; memo.clear(); skipped = { events: 0, empty: 0, secret: 0, binary: 0 }; let props = 0, ents = 0;
    for (const k of Object.keys(SWQL.schema)) { const e = SWQL.schema[k], m = HELP.mod(k); if (!e.off) continue; if ((e.inh || []).some(a => /Indication/.test(a)) || /Indication$/.test(k)) { skipped.events++; continue; }
      for (const c in e.p) if (BIN.test(e.p[c])) skipped.binary++; else if (!ok(c, e.p[c])) skipped.secret++;
      const I = info(k); if (!I.P.length) { skipped.empty++; continue; } ents++; props += I.P.length; const add = (t, c, i, n) => list.push(new W(k, m, t, c, i, n)); add('count');
      const C = [], all = I.own.concat(I.P.filter(c => BASE.has(c))); for (let i = 0; i < all.length; i += 8) C.push(all.slice(i, i + 8)); if (C.length > 1 && C.at(-1).length < 3) { const z = C.pop(); C.at(-1).push(...z); } C.forEach((x, i) => add('cols', x, i + 1, C.length));
      for (const c of I.own) { const t = e.p[c]; if (c === I.time) add('rec', c); else if (DT.test(t)) add('new', c); else if (NUM.test(t) && !CODE.test(c)) add(I.time ? 'avg' : 'top', c); else if (/\[\]/.test(t) || t !== 'Boolean' && !NUM.test(t) && LONG.test(c)) add('text', c); else add('dist', c); } }
    return Object.assign(list, { ents, props, skipped }); }
  return { make, get list() { return list; } };
})();
if (typeof module !== 'undefined') module.exports = FULL;
