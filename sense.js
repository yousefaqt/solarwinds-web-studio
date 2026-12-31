// Editor intelligence: works out where the caret is in a SWQL query, what may be written there, and what each word means.
// Works on tokens, not on the parser, so it also understands half-written queries.
const SENSE = (() => {
const S = SWQL.schema, low = s => s.toLowerCase(), short = QB.short, id = n => /^[A-Za-z_]\w*$/.test(n) && !SWQL.KW.has(low(n)) ? n : '[' + n.replace(/[\[\]]/g, '') + ']', bare = s => s.replace(/^\[|\]$/g, '');
const key = (o, k) => k in o ? k : Object.keys(o).find(x => low(x) === low(k)), FNL = new Map([...SWQL.FN, ...SWQL.AGG].map(f => [low(f), f])), AGL = new Set(SWQL.AGG.map(low));
const isW = t => t && (t.t === 'id' || t.t === 'br'), kw = (t, ...k) => !!t && t.t === 'kw' && k.includes(low(t.v)), end = t => t.p + t.v.length, CMP = new Set(['=', '<>', '!=', '<', '>', '<=', '>=']);
const CL = new Set(['select', 'from', 'join', 'on', 'where', 'group', 'having', 'order', 'with']);
const UNITS = ['minute', 'hour', 'day', 'week', 'month', 'quarter', 'year'], UF = new Set(['datetrunc', 'adddate']);
const SIG = { count: ['column'], sum: ['number'], avg: ['number'], min: ['column'], max: ['column'], string_agg: ['text', 'separator'], isnull: ['column', 'fallback'], abs: ['number'], ceiling: ['number'], floor: ['number'], round: ['number', 'digits'], datetime: ['text'], getdate: [], getutcdate: [], tolocal: ['date'], toutc: ['date'], datetrunc: ['unit', 'date'], adddate: ['unit', 'amount', 'date'], concat: ['text', 'text', '…'], length: ['text'], charindex: ['find', 'text'], substring: ['text', 'start', 'length'], replace: ['text', 'find', 'with'], tolower: ['text'], toupper: ['text'], tostring: ['column'], escapeswisurivalue: ['text'], uriequals: ['uri', 'uri'], splitstringtoarray: ['text'], arraylength: ['array'], arrayvalueat: ['array', 'index'], arraycontains: ['array', 'value'], downsample: ['date', 'interval'] };
const sig = f => { const l = low(f); return SIG[l] || (/^add/.test(l) ? ['amount', 'date'] : /diff$/.test(l) ? ['from', 'to'] : ['date']); };

/* ---------- structure of the query ---------- */
function scan(q) {
  const T = SWQL.lex(q).filter(t => t.t !== 'ws' && t.t !== 'com'), all = [], open = (p, up) => { const s = { id: p, up, src: [], has: new Set(), T: [] }; all.push(s); return s; };
  let sc = open(-1, null), cl = '', st = [];
  T.forEach((t, i) => {
    t.i = i; const n = T[i + 1];
    if (kw(t, 'select') && sc.id < 0) sc.id = t.p;
    t.sc = sc; t.d = st.length; t.fr = st.at(-1); sc.T.push(t);
    if (t.t === 'kw' && (!st.at(-1) || st.at(-1).sub)) { const k = low(t.v); if (k === 'union') { sc = open(-1, sc.up); cl = ''; } else if (CL.has(k) && (!st.at(-1) || st.at(-1).sub)) { cl = k; sc.has.add(k); } }
    t.cl = cl;
    if (t.v === '(' && t.t === 'op') { const b = T[i - 1], f = { p: t.p, fn: isW(b) ? b.v : null, list: kw(b, 'in') && !kw(n, 'select'), arg: 0, cl, sc, sub: kw(n, 'select') }; st.push(f); if (f.sub) { sc = open(n.p, sc); cl = ''; } }
    else if (t.v === ',' && st.length) { st.at(-1).arg++; t.arg = st.at(-1).arg; }
    else if (t.v === ')' && st.length) { const f = st.pop(); sc = f.sc; cl = f.cl; t.sc = sc; t.open = f; t.d = st.length; t.cl = cl; }
  });
  for (const s of all) sources(s, T, q);
  return { T, all, sc, cl, st };
}
function sources(s, T, q) {
  for (const t of s.T) {
    if (!kw(t, 'from', 'join')) continue; let i = t.i + 1, x = { p: t.p, join: kw(t, 'join') };
    if (T[i]?.v === '(') { const o = T[i]; while (T[++i] && T[i].open?.p !== o.p); if (!T[i]) continue; try { x.cols = SWQL.parse(q.slice(end(o), T[i].p)).cols.map(SWQL.colName); } catch { x.cols = []; } i++; }
    else { const a = []; x.p0 = T[i]?.p; while (isW(T[i]) || a.length && T[i]?.t === 'kw' && T[i - 1].v === '.') { a.push(bare(T[i].v)); x.p1 = end(T[i]); if (T[i + 1]?.v !== '.' ) { i++; break; } i += 2; } if (!a.length) continue; x.n = a.join('.'); x.e = key(S, x.n); }
    if (kw(T[i], 'as')) i++; if (isW(T[i])) { x.a = bare(T[i].v); x.ap = T[i].p; x.al = true; } else x.a = x.n ? short(x.n) : ''; x.after = i; s.src.push(x);
  }
}
const vis = s => { const o = []; for (; s; s = s.up) o.push(...s.src); return o; };
// parts of a.b.c -> { src, e, c, t } for a column, { src, e, nav } for a related entity
function resolve(src, P) {
  const go = (x, R) => { if (x.cols) { const c = R.length === 1 && x.cols.find(c => low(c) === low(R[0])); return c ? { src: x, c, t: '' } : null; } let e = x.e; if (!e) return null; for (let i = 0; i < R.length; i++) { const c = i === R.length - 1 && key(S[e].p, R[i]); if (c) return { src: x, e, c, t: S[e].p[c] }; const n = key(S[e].n, R[i]); if (!n) return null; e = S[e].n[n][0]; } return { src: x, e, nav: R.at(-1) }; };
  const a = src.find(x => low(x.a) === low(P[0])); if (a) { if (P.length === 1) return { src: a, e: a.e, alias: a.a }; const r = go(a, P.slice(1)); if (r) return r; }
  for (const x of src) { const r = go(x, P); if (r) return r; } return null;
}
// the dotted name that ends at token i
function chain(T, i) { const a = [i]; while (T[a[0] - 1]?.v === '.' && T[a[0] - 1].p === T[a[0]].p - 1 && T[a[0] - 2] && end(T[a[0] - 2]) === T[a[0] - 1].p) a.unshift(a[0] - 2); return a; }
const names = (T, a) => a.map(i => bare(T[i].v));
const fam = t => !t ? '' : QB.isDate(t) ? 'date' : QB.isBool(t) ? 'bool' : QB.isNum(t) ? 'num' : 'text';
const need = f => (SWQL.ARITY?.[low(f)] || [1])[0] || 1;
const isStatus = r => !!r?.c && !!SWQL.vals(r.e, r.c);
// left side of the comparison that token i (an operator, IN, LIKE …) belongs to
function lhs(T, i, src) { let j = i - 1; while (kw(T[j], 'not', 'is')) j--; if (T[j]?.v === ')') { const f = T[j].open; if (!f) return null; const k = T.findIndex(t => t.p === f.p); return f.fn ? { fn: f.fn, t: /^(count|sum|avg|round|length|abs|floor|ceiling)$|diff$/i.test(f.fn) ? 'Int32' : /^(add|date|get|to(local|utc))/i.test(f.fn) ? 'DateTime' : '', i: k - 1 } : null; } return isW(T[j]) || T[j]?.t === 'kw' && T[j - 1]?.v === '.' ? resolve(src, names(T, chain(T, j))) : null; }

// items of a comma-separated clause: [{ a, b, T }]
function itemsOf(s, k) {
  const i0 = s.T.findIndex(t => kw(t, k)); if (i0 < 0) return []; const d = s.T[i0].d; let i = i0 + 1; if (kw(s.T[i], 'by', 'distinct')) i++; if (kw(s.T[i], 'top')) i += 2; const R = [[]];
  for (; i < s.T.length; i++) { const t = s.T[i]; if (t.d === d && t.t === 'kw' && (CL.has(low(t.v)) || kw(t, 'union', 'inner', 'left', 'right', 'full'))) break; if (t.d < d) break; if (t.v === ',' && t.d === d) R.push([]); else R.at(-1).push(t); }
  return R.filter(x => x.length).map(x => ({ a: x[0].p, b: end(x.at(-1)), T: x }));
}
const pkey = (src, P) => { const r = resolve(src, P); return r?.c ? r.src.p + '|' + low((P.length > 1 && low(P[0]) === low(r.src.a) ? P.slice(1) : P).join('.')) : null; };
function plainKey(x, src) { let T = x.T.slice(); if (kw(T.at(-1), 'asc', 'desc')) T.pop(); const k = T.findIndex(t => kw(t, 'as')); if (k > 0) T = T.slice(0, k); else if (T.length > 1 && isW(T.at(-1)) && T.at(-2).v !== '.') T.pop(); return T.every((t, i) => i % 2 ? t.v === '.' : isW(t) || t.t === 'kw') && T.length % 2 ? pkey(src, T.filter((t, i) => !(i % 2)).map(t => bare(t.v))) : null; }

// other places in the same SELECT that repeat the expression holding the text at p: [tokens here, tokens there, index of the text]
function twinsOf(s, p) {
  const cut = x => { let T = x.T.slice(); if (kw(T.at(-1), 'asc', 'desc')) T.pop(); let d = 0; const k = T.findIndex(t => { if (kw(t, 'case')) d++; if (kw(t, 'end')) d--; return !d && kw(t, 'as') && t.d === T[0].d; }); if (k > 0) return T.slice(0, k); if (T.length > 1 && isW(T.at(-1)) && T.at(-2).v !== '.') T.pop(); return T; };
  const I = ['select', 'group', 'order'].flatMap(k => itemsOf(s, k).map(cut)), M = I.find(T => T.some(t => t.p === p)); if (!M || M.length < 3) return []; const i = M.findIndex(t => t.p === p);
  return I.filter(U => U !== M && U.length === M.length && U.every((t, k) => k === i ? t.t === 'str' : low(t.v) === low(M[k].v))).map(U => [M, U, i]);
}
/* ---------- texts a column may hold ---------- */
const ARS = { Up: 'يعمل', Down: 'متوقف', Warning: 'تحذير', Critical: 'حرج', Unknown: 'غير معروف', Unmanaged: 'خارج المراقبة', Unreachable: 'لا يمكن الوصول إليه', Serious: 'خطير', Information: 'معلومة', Notice: 'ملاحظة', Disabled: 'معطّل', Active: 'نشط', Inactive: 'غير نشط' };
const LBL = { 'Orion.Nodes': 'العقدة: ', 'Orion.NPM.Interfaces': 'وسيط الربط: ', 'Orion.Volumes': 'القرص: ' };
const NET = [['N', 'عقدة'], ['I', 'وسيط ربط'], ['V', 'قرص'], ['AA', 'تطبيق'], ['AM', 'مكوّن تطبيق']];
const KNOWN = [[/^ObjectSubType$/i, [['SNMP'], ['WMI'], ['ICMP'], ['Agent']]], [/^VolumeType$/i, ['Fixed Disk', 'RAM', 'Virtual Memory', 'Network Disk', 'Removable Disk', 'Compact Disk', 'RAM Disk', 'Flash Memory', 'Other'].map(x => [x])], [/^NetObjectType$/i, NET], [/^OrionIdPrefix$/i, NET.map(([a, b]) => [a + ':', b])], [/^StatusLED$/i, ['Up', 'Down', 'Warning', 'Critical', 'Unknown', 'Unmanaged', 'Unreachable'].map(x => [x + '.gif', ARS[x]])], [/^(TypeName|InterfaceTypeName)$/i, [['ethernetCsmacd', 'Ethernet'], ['ieee8023adLag', 'LAG / Port-channel'], ['propVirtual', 'VLAN / SVI'], ['l2vlan', 'VLAN'], ['softwareLoopback', 'Loopback'], ['tunnel', 'Tunnel']], /Interface/], [/^ConfigType$/i, [['Running'], ['Startup']]], [/^MsrcSeverity$/i, [['Critical'], ['Important'], ['Moderate'], ['Low']]], [/CountryCode$/i, [['SA', 'السعودية'], ['AE', 'الإمارات'], ['KW', 'الكويت'], ['QA', 'قطر'], ['BH', 'البحرين'], ['OM', 'عُمان'], ['EG', 'مصر'], ['US', 'الولايات المتحدة'], ['GB', 'بريطانيا'], ['DE', 'ألمانيا'], ['CN', 'الصين']]], [/^ProtocolName$/i, [['BGP'], ['OSPF'], ['EIGRP'], ['RIP'], ['ISIS']], /Rout/i]];
let ENTS; const known = (c, e) => { if (/^(EntityType|InstanceType|EntityName|ObjectType)$/i.test(c)) return ENTS ||= [...['Orion.Nodes', 'Orion.NPM.Interfaces', 'Orion.Volumes', 'Orion.APM.Application', 'Orion.APM.Component', 'Orion.Groups'].filter(x => S[x])].map(x => [x, 'اسم الكيان كما يُخزَّن']); const k = KNOWN.find(([r, , w]) => r.test(c) && (!w || w.test(e))); return k ? k[1] : []; };
// values that the reference itself names in the column's description
const DV = new Map(), docVals = (e, c) => { const k = e + '|' + c; if (!DV.has(k)) { const x = S[e]?.x?.[c] || '', L = fam(S[e]?.p[c]) !== 'text' || x.length > 600 || /console|alias|e\.g\. 'IGNITE|true\(1\)|format:/i.test(x) ? [] : [...x.matchAll(/(["'])([\p{L}][\w \/-]{0,40})\1/gu)].map(z => z[2]); DV.set(k, L.length > 1 ? [...new Set(L)] : []); } return DV.get(k); };
// distinct texts of the preview data, most frequent first; numbered fillers such as "Component-03" are not worth offering
const SV = new Map(), samples = (k, e, c, num) => { if (!SV.has(k)) { const n = new Map(); let T = []; try { T = SWQL.table(e); } catch { } for (const r of T) { const v = r[c]; if (v == null || v === '' || typeof v === 'object') continue; const s = String(v), g = s.match(/^([A-Za-z]+)[ -]\d+$/); if (g && (low(g[1]) === low(c) || low(e).includes(low(g[1]))) || s.length > 90) continue; n.set(s, (n.get(s) || 0) + 1); } SV.set(k, [...n].sort((a, b) => b[1] - a[1]).slice(0, 60).map(x => x[0])); } return SV.get(k); };
// the real column behind an output of a subquery in FROM
const derived = (q, x, c) => { try { const i = q.indexOf('(', x.p), T = SWQL.lex(q.slice(i)); let d = 0, e = 0; for (const t of T) { if (t.v === '(') d++; else if (t.v === ')' && !--d) { e = t.p; break; } } const o = SWQL.origin(q.slice(i + 1, i + e)), k = key(o, c); return k in o ? o[k] : null; } catch { return null; } };

/* ---------- bytes and bits ---------- */
// Which numeric columns hold a size or a rate, from the reference's own words, the column's name, or a well-known column. 'sure' is false where only the name hints at it.
const UB = { bits: [['Kbps', '1000.0'], ['Mbps', '1000000.0'], ['Gbps', '1000000000.0'], ['Tbps', '1000000000000.0']], bytes: [['KB', '1024.0'], ['MB', '1048576.0'], ['GB', '1073741824.0'], ['TB', '1099511627776.0']] };
const UK = /^(Orion\.Volumes|Orion\.RealTime\.Volumes\.Statistics|Cortex\.Orion\.Volume\.CapacityMetrics)\|(Size|(Min|Max|Avg)?Volume(Size|SpaceUsed|SpaceAvailable))$|^Orion\.Nodes\|(TotalMemory|MemoryUsed|MemoryAvailable)$|^Orion\.CPULoad\|((Min|Max|Avg)MemoryUsed|TotalMemory)$|^Orion\.VolumeUsageHistory\|(DiskSize|(Min|Max|Avg)DiskUsed)$/;
const unitOf = (e, c) => { const t = S[e]?.p[c]; if (fam(t) !== 'num' || SWQL.vals(e, c)) return null; const d = S[e].x?.[c] || ''; if (/^io|percent|util|status|thresh|queue|slope|offset|latency|iops|pkt|packet|count|unit|level|rate per|[a-z](ID|Id)$|^id$|(MB|KB|GB|TB)$|[mkg]bps|ki?lo?bi?bytes|kibi|mebi|gibi|type$/i.test(c) || /percent|packet|array of bytes|byte value|(kilo|mega|giga|kibi|mebi)byte|\b[KMG]B\b/i.test(d)) return null;
  if (/bits per second/i.test(d) || /bps/i.test(c) && !/bytesps/i.test(c)) return { u: 'bits', sure: true }; if (/byte|octets/i.test(c) || /\bbytes\b/i.test(d) || UK.test(e + '|' + c)) return { u: 'bytes', sure: true };
  return /^Orion\.(SRM|VIM|APM)\./.test(e) && /(capacity|space|size|memoryused|memorysize|storage)/i.test(c) && !/index|ratio|days|time|number/i.test(c) ? { u: 'bytes', sure: false } : null; };
const unitName = (c, u, k) => { const n = k === 'bits' ? /bps/i.test(c) ? c.replace(/bps/i, u) : c + u : c.replace(/^Bytes(?=[A-Z])|(In)?Bytes(?=$|PerSecond$|Per)|Bytes$/g, '') + u; return n === u ? (k === 'bits' ? 'Traffic' : 'Size') + u : n; };
const byUnit = (x, [u, d]) => `Round(${x} / ${d}, ${u[0] === 'T' ? 4 : 2})`; // tera keeps four decimals, or most values would round to zero
// Plain or aggregated size columns of the first SELECT, each with the text that would replace it.
function sizes(q) {
  let s, src; try { const f = scan(q); if (f.all.length && /\bunion\b/i.test(q)) return []; s = f.all[0]; src = s && vis(s); } catch { return []; } if (!s || !src) return [];
  const I = itemsOf(s, 'select'), out = []; for (const x of I) { let T = x.T.slice(), al = ''; while (T.length && kw(T[0], 'distinct', 'top', 'all')) T.splice(0, kw(T[0], 'top') ? 2 : 1); if (!T.length) continue; const k = T.findIndex(t => kw(t, 'as')); if (k > 0) { al = T[k + 1] ? bare(T[k + 1].v) : ''; T = T.slice(0, k); } else if (T.length > 1 && isW(T.at(-1)) && T.at(-2).v !== '.') { al = bare(T.at(-1).v); T = T.slice(0, -1); }
    let C = T, fn = ''; if (T.length > 3 && /^(avg|sum|min|max)$/i.test(T[0].v) && T[1].v === '(' && T.at(-1).v === ')') { fn = low(T[0].v); C = T.slice(2, -1); if (C.length > 2 && C.at(-2).v === '*' && C.at(-1).v === '1.0') C = C.slice(0, -2); } if (C.length % 2 === 0 || !C.every((t, i) => i % 2 ? t.v === '.' : isW(t) || t.t === 'kw')) continue;
    let r = resolve(src, C.filter((t, i) => !(i % 2)).map(t => bare(t.v))); if (r && !r.e && r.src?.cols) { const z = derived(q, r.src, r.c); r = z && { e: z[0], c: z[1] }; } const u = r?.e && unitOf(r.e, r.c); if (!u) continue; const a = T[0].p, b = end(T.at(-1)); out.push({ a, b, z: x.b, x: q.slice(a, b), e: r.e, c: r.c, al, fn, ...u }); }
  return out;
}
const convs = (x, c, z, fn = '') => UB[z.u].map(u => ({ t: byUnit(x, u) + ' AS ' + id((fn ? fn[0].toUpperCase() + fn.slice(1) : '') + unitName(c, u[0], z.u)), l: c + ' → ' + u[0], k: 'conv', d: (z.u === 'bits' ? 'من بت في الثانية، ' : z.sure ? 'من بايت، ' : 'إذا كانت القيمة بالبايت، ') + (u[0][0] === 'T' ? 'مقرّبًا إلى 4 خانات' : 'مقرّبًا إلى خانتين') }));
function toUnit(q, L, k) { // L: entries of sizes(q); k: unit name for each kind
  const used = new Set(itemsOf(scan(q).all[0], 'select').map(x => low(bare(x.T.at(-1).v)))); let o = q; const E = [], s0 = scan(q).all[0], ds = kw(itemsOf(s0, 'select')[0]?.T[0], 'distinct') || /^\s*select\s+distinct\b/i.test(q), ord = ds ? itemsOf(s0, 'order') : [], sq = t => low(t.replace(/\s+/g, '')); for (const x of L) { const U = UB[x.u].find(z => z[0] === k[x.u]); if (!U) continue; let n = ''; if (!x.al) { const b = n = (x.fn ? x.fn[0].toUpperCase() + x.fn.slice(1) : '') + unitName(x.c, U[0], x.u); let i = 2; while (used.has(low(n))) n = b + i++; used.add(low(n)); } E.push([x.a, x.b, byUnit(x.x, U) + (n ? ' AS ' + id(n) : '')]);
    // with DISTINCT the server sorts only by what is selected, so the sort follows the converted column
    for (const y of ord) { const T = y.T.filter(t => !kw(t, 'asc', 'desc')); if (T.length && sq(q.slice(T[0].p, end(T.at(-1)))) === sq(x.x)) E.push([T[0].p, end(T.at(-1)), id(n || x.al)]); } }
  for (const [a, b, t] of E.sort((x, y) => y[0] - x[0])) o = o.slice(0, a) + t + o.slice(b); return o; }

/* ---------- completion ---------- */
const SNIP = [['قائمة العُقد وحالتها', 'SELECT N.Caption, N.IPAddress, N.Status¦\nFROM Orion.Nodes N\nORDER BY N.Caption'], ['عدد العُقد المتوقفة', 'SELECT COUNT(N.NodeID) AS DownNodes¦\nFROM Orion.Nodes N\nWHERE N.Status = 2'], ['العدد حسب كل حالة', 'SELECT N.Status, COUNT(N.NodeID) AS Total¦\nFROM Orion.Nodes N\nGROUP BY N.Status\nORDER BY Total DESC'], ['أعلى 10 عُقد في المعالج', 'SELECT TOP 10 N.Caption, N.CPULoad¦\nFROM Orion.Nodes N\nWHERE N.CPULoad >= 0\nORDER BY N.CPULoad DESC'], ['متوسط المعالج لكل ساعة خلال 24 ساعة', "SELECT DateTrunc('hour', C.ObservationTimestamp) AS HourUtc, AVG(C.AvgLoad) AS AvgCPU¦\nFROM Orion.CPULoad C\nWHERE C.ObservationTimestamp > AddHour(-24, GetUtcDate())\nGROUP BY DateTrunc('hour', C.ObservationTimestamp)\nORDER BY HourUtc"], ['أيقونة الحالة والشركة بجانب الاسم (Custom Query)', "SELECT TOP 20 N.Caption AS Node, '/Orion/images/StatusIcons/Small-' + N.StatusLED AS [_IconFor_Node], N.DetailsUrl AS [_LinkFor_Node],\n  N.Vendor, '/NetPerfMon/images/Vendors/' + N.VendorIcon AS [_IconFor_Vendor]¦\nFROM Orion.Nodes N\nORDER BY N.Caption"], ['التنبيهات النشطة مع أسمائها', 'SELECT AC.Name, AO.EntityCaption, AA.TriggeredDateTime¦\nFROM Orion.AlertActive AA\nINNER JOIN Orion.AlertObjects AO ON AO.AlertObjectID = AA.AlertObjectID\nINNER JOIN Orion.AlertConfigurations AC ON AC.AlertID = AO.AlertID\nORDER BY AA.TriggeredDateTime DESC']];
const AR_ = /[\u0600-\u06ff]/, initials = s => low((s.match(/[A-Z]+(?![a-z])|[A-Z]|^[a-z]|\d+/g) || []).join(''));
function score(name, p, desc) {
  if (!p) return 0; const l = low(name), s = low(short(name)); if (l.startsWith(p)) return 0; if (s.startsWith(p)) return .5; if (p.length > 1 && initials(short(name)).startsWith(p)) return 2; const i = s.indexOf(p); if (p.length > 1 && i > 0) return /[A-Z_]/.test(short(name)[i]) ? 2.5 : 3; if (p.length > 2 && l.includes(p)) return 3.5;
  if (p.length > 2 && desc && low(desc()).includes(p)) return 4; return null;
}
// opt: { ent(e), col(e, c, t) } one-line descriptions; known(e|c) whether it is a common one
function complete(q, pos, opt = {}) {
  // Standing on the first parts of a.b.c means the whole name.
  if (!opt.fresh) { const m = q.slice(pos).match(/^[\p{L}\p{N}_]*(\.[\p{L}_][\p{L}\p{N}_]*)+/u); if (m && /[\p{L}\p{N}_.]$/u.test(q.slice(0, pos))) pos += m[0].length; }
  const D = { ent: () => '', col: () => '', know: () => false, top: [], ...opt }, none = { items: [], from: pos, to: pos }, A = SWQL.lex(q.slice(0, pos)), last = A.at(-1), right = q.slice(pos);
  if (last?.t === 'com' && (last.v.startsWith('--') || !/\*\/$/.test(last.v))) return none;
  const inStr = last?.t === 'str' && (last.v.length < 2 || (last.v.match(/'/g).length % 2)), full = scan(q);
  let base = [], part = '', from = pos, to = pos, cut = A.length, cs = pos;
  if (inStr) { part = last.v.slice(1); from = last.p; cut--; const m = right.match(/^[^'\n]*'/); to = pos + (m ? m[0].length : 0); }
  else if (last && (last.t === 'num' || last.t === 'bad')) return none;
  else if (last && last.t !== 'ws') {
    let i = A.length - 1; const nm = t => t && (isW(t) || t.t === 'kw'); if (nm(last)) { part = last.v; from = cs = last.p; i--; cut--; }
    if (A[i]?.v === '.' && nm(A[i - 1])) while (A[i]?.v === '.' && nm(A[i - 1])) { base.unshift(bare(A[i - 1].v)); cs = A[i - 1].p; i -= 2; cut = i + 1; }
    if (part || base.length) to = pos + right.match(/^[\p{L}\p{N}_]*\]?/u)[0].length; if (/^\[/.test(part)) part = part.slice(1);
  }
  // Typed right against a name that was already there: leave that name alone.
  let glued = false; if (opt.fresh && !inStr) { const m = right.match(/^[\p{L}_][\p{L}\p{N}_]*(\.[\p{L}_][\p{L}\p{N}_]*)+/u), z = m && full.T.find(t => t.p + t.v.length === pos + m[0].length); if (m && resolve(vis(z?.sc || full.all[0]), m[0].split('.'))?.c) { to = pos; glued = true; } }
  const typed = q.slice(from, to), L = scan(q.slice(0, cut < A.length ? A[cut].p : pos)), T = L.T, P = T.at(-1), prev = T.at(-2), fs = full.all.find(s => s.id >= 0 && s.id === L.sc.id) || (L.sc.id < 0 ? full.all[0] : L.sc), src = vis(fs), own = fs.src, p = low(part), next = full.T.find(t => t.p >= to), fr = L.st.at(-1), cl = L.cl;
  /* type: finish the word being typed · replace: the whole word is selected · beside: standing on a finished word, so add next to it */
  const whole = q.slice(cs, to), wp = whole.split('.').map(bare), tk = full.T.find(t => t.p === from), inEnt = kw(P, 'from', 'join'); let mode = 'type';
  if (opt.sel && !inStr) mode = opt.sel[1] === to && (opt.sel[0] === from || opt.sel[0] === cs) && typed ? 'replace' : 'beside';
  else if (!opt.fresh && typed) mode = inStr ? 'type' : inEnt ? key(S, whole) ? 'beside' : 'type' : !base.length && (tk?.t === 'kw' || FNL.has(low(typed)) && right.slice(to - pos).trimStart()[0] === '(') ? 'lock' : resolve(src, wp)?.c || !base.length && cl === 'order' && outs(fs).some(n => low(n) === low(typed)) ? 'beside' : 'type';
  if (mode === 'lock') return { ...none, mode, word: from, info: { cl, at: 'lock' } };
  const lc = ['select', 'group', 'order'].includes(cl), its = lc ? itemsOf(fs, cl) : [], mine = its.find(x => cs >= x.a && cs <= x.b), exists = new Set(), soft = mode === 'beside', skip = [];
  if (lc && (soft || !fr || fr.sub)) { let cz = 0; for (const t of T) if (t.sc === L.sc) cz += kw(t, 'case') ? 1 : kw(t, 'end') ? -1 : 0; if (soft || !cz) for (const x of its) if (mode !== 'type' || x !== mine) { const k = plainKey(x, src); if (k) exists.add(k); } }
  const dup = (P2, n) => { if (!exists.size || !exists.has(pkey(src, P2))) return false; if (!p || low(n).includes(p)) skip.push(n); return true; };
  let comma = 0; const out = [], seen = new Set(), add = (t, l, k, o = {}) => { if (seen.has(t)) return; let s = o.s ?? score(o.n || l, mode === 'replace' ? '' : p, o.ds || (o.d ? () => o.d : null)); if (s == null && soft) s = 8; if (s == null || soft && !['col', 'out', 'ent', 'join'].includes(k)) return; seen.add(t); out.push({ t, l, k, r: s + (o.r || 0), d: o.d || '', h: o.h, go: o.go, from: o.from ?? from, to: o.to ?? to, end: o.end, ds: o.ds, ref: o.ref, al: o.al, e: o.e, c: o.c }); };
  const rk = c => prime(c) >= 0 ? prime(c) / 100 : D.know(c) ? .32 : .5;
  const done = info => { out.sort((a, b) => a.r - b.r); const it = out.slice(0, 80); it.forEach(x => { if (!x.d && x.ds) x.d = x.ds(); delete x.ds; }); if (comma) it.forEach(x => { if (/^(col|nav|fn|agg|conv)$/.test(x.k) || /^CASE /.test(x.t)) x.pre = end(P); });
    // The same expression repeated in GROUP BY or ORDER BY has to change with it.
    if (inStr) { const W = twinsOf(fs, last.p); if (W.length) it.forEach(x => { const A2 = W.map(([M, U, i]) => { const k = M.findIndex(t => t.p === x.from); return k < 0 ? null : { from: U[k].p, to: end(U[i]) }; }).filter(Boolean); if (A2.length) x.also = A2; }); }
    // After a column or a value in a condition the next step follows at once: operator, then value, then AND / THEN.
    if (mode === 'type' && flow()) it.forEach(x => { if ((x.k === 'col' || x.k === 'val') && !x.t.includes('¦') && !x.suf && !/\s$/.test(x.t)) { x.t += ' '; x.go = 1; } });
    if (lc && glued) it.forEach(x => { if (x.k === 'col') x.suf = 1; }); else if (lc && mode === 'type' && (!fr || fr.sub) && next && next.p > to && next.sc === fs && isW(next) && (/^\s+$/.test(q.slice(to, next.p)) || !typed && next.p === to) && full.T[next.i + 1]?.v === '.') it.forEach(x => { if (x.k === 'col') x.suf = 1; });
    // A size or rate column also comes ready converted.
    if (cl === 'select' && mode === 'type' && part.length > 1 && !inStr && (!fr || fr.sub) && !(kw(P, 'as') || P && /^[-+*\/%=<>]/.test(P.v)) && !T.some(t => t.sc === L.sc && kw(t, 'case')) && (!next || next.v === ',' || next.v === ')' || kw(next, 'from'))) for (const x of it.filter(x => x.k === 'col' && x.e && !x.suf).slice(0, 5)) { const at = x === it.find(y => y.k === 'col') || low(x.c) === p ? it.indexOf(x) + 1 : it.findLastIndex(y => y.k === 'col' || y.k === 'conv') + 1; const z = unitOf(x.e, x.c); if (!z) continue; const p0 = x.from - (q.slice(0, x.from).match(/((\w+|\[[^\]]+\])\s*\.\s*)+$/)?.[0].length || 0), ex = q.slice(p0, x.from) + x.t.trim(); if (!/^[\w.[\]\s]+$/.test(ex)) continue; it.splice(at, 0, ...convs(ex, x.c, z).map(o => ({ ...x, ...o, from: p0, go: 0, ref: undefined }))); }
    return { mode, whole, clause: inEnt ? 'from' : cl, at: mine?.b, one: !!(fs.up && full.T.some(t => t.v === '(' && full.T[t.i + 1]?.p === fs.id && kw(full.T[t.i - 1], 'in'))), top: !fs.up && !full.T.some(t => kw(t, 'union')), skip: skip[0], items: it, from: inEnt ? cs : from, to, part: mode === 'replace' ? '' : part, typed, exact: mode === 'type' && !!part && it.some(x => low(x.l) === low(typed) || low(x.t) === low(typed) || x.l.endsWith('.' + typed)), info: { cl, fn: fr?.fn && FNL.get(low(fr.fn)), arg: fr?.arg, ...info } }; };
  // Is the caret where a condition wants its next column or value, with nothing written after it yet?
  const flow = () => { if (!P || fr && !fr.sub && (fr.fn || fr.list)) return false; const nx = next; if (nx && (CMP.has(nx.v) || kw(nx, 'in', 'like', 'is', 'between', 'not') || nx.v === '.')) return false; let k = P; if (CMP.has(P.v) || kw(P, 'between')) { let j = T.length - 2; for (; j >= 0 && !kw(T[j], 'where', 'on', 'having', 'when', 'and', 'or', 'select', 'by'); j--); k = T[j]; return !!k && !kw(k, 'select', 'by'); } if (kw(k, 'where', 'on', 'having', 'when', 'not')) return true; if (!kw(k, 'and', 'or')) return false; return ['where', 'on', 'having'].includes(cl) || T.findLastIndex(t => kw(t, 'when')) > T.findLastIndex(t => kw(t, 'then', 'end')); };
  const K = (t, d, r = 0, o) => add(t, t.replace(/[¦\n]/g, '').trim(), 'kw', { h: 'kw:' + low(t.trim().split(/[\s(]/)[0]), r, d, go: 1, ...o });
  const alias = e => QB.put({ t: src.filter(x => x.a).map(x => ({ e: x.e, a: x.a })) }, e, '', null).a;
  const cols = (r = 0, want) => { if (base.length) return; const qual = own.length > 1 || src.some(x => x.al); for (const x of src) for (const c of x.cols || Object.keys(S[x.e]?.p || {})) { const t = x.e ? S[x.e].p[c] : '', ref = (qual ? id(x.a) + '.' : '') + id(c); if (dup([x.a, c], c)) continue; add(ref, ref, 'col', { ref, al: x.a, e: x.e, c, n: c, h: x.e && `col:${x.e}|${c}`, ds: x.e ? () => D.col(x.e, c, t) : null, r: r + (own.includes(x) ? 0 : 1) + rk(c) + (want && x.e ? fam(t) === want ? 0 : 1.2 : 0) }); } for (const x of src) if (x.e && own.includes(x)) custs(x.e, qual ? id(x.a) + '.' : '', x.a, r + .2); };
  // the user's own custom properties come straight from the main entity: N.CustomProperties.City
  const mineOf = e => { const v = S[e]?.n.CustomProperties?.[0], M = v && S[v]?.cust; return M ? Object.keys(M).map(c => [v, c]) : []; };
  const custs = (e, pre, al, r) => mineOf(e).forEach(([v, c]) => { const ref = pre + 'CustomProperties.' + id(c); if (!seen.has(ref)) add(ref, 'CustomProperties.' + c, 'col', { ref: (al && !pre ? id(al) + '.' : '') + ref, al, e: v, c, n: c, h: `col:${v}|${c}`, ds: () => 'خاصية مخصصة من خادمك', r }); });
  const aliases = (r = .1) => src.forEach(x => x.al && p && add(id(x.a) + '.', x.a, 'alias', { h: x.e && 'ent:' + x.e, d: x.n || '', r, go: 1 }));
  const fns = (r, agg, want) => { for (const [l, f] of FNL) { const a = AGL.has(l); if (a && !agg) continue; const s = sig(l), par = next && next.v === '(' && next.p === to; add(par ? f : f + (!s.length ? '()' : s[0] === 'unit' ? s.length === 3 ? "('day', -¦7, GetUtcDate())" : "('hour', ¦)" : '(¦)'), f, a ? 'agg' : 'fn', { h: 'fn:' + f, d: D.fn?.(f) || '', r: r + (a ? -.3 : 0) + (want === 'date' && /^(add|get|datet)/i.test(f) ? -.6 : 0), go: s.length ? 1 : 0 }); } };
  const expr = (r = 0, agg = true, want) => { cols(r, want); aliases(); const rf = mode === 'replace' && FNL.has(low(typed)); if (p || !src.length || rf) fns(r + (rf ? -3 : src.length ? 1.4 : 0), agg, want); else { if (agg) [['Count', 'COUNT'], ['Sum', 'SUM'], ['Avg', 'AVG'], ['Min', 'MIN'], ['Max', 'MAX']].forEach(([f, n], i) => add(n + '(¦)', n, 'agg', { h: 'fn:' + f, d: D.fn?.(f) || '', r: r + .31 + i / 1000, go: 1 })); if (want !== 'date') add('CASE WHEN ¦ THEN  END', 'CASE', 'kw', { h: 'kw:case', d: 'يختار قيمة بحسب الشرط', r: r + .316, go: 1 }); fns(r + 2.6, false, want); } };
  const dates = r => [['GetUtcDate()', 'الآن'], ['AddHour(-1, GetUtcDate())', 'قبل ساعة'], ['AddHour(-24, GetUtcDate())', 'قبل 24 ساعة'], ['AddDay(-7, GetUtcDate())', 'قبل 7 أيام'], ['AddDay(-30, GetUtcDate())', 'قبل 30 يومًا'], ["DateTrunc('day', GetUtcDate())", 'بداية اليوم'], ["DateTrunc('week', GetUtcDate())", 'بداية هذا الأسبوع'], ["DateTrunc('month', GetUtcDate())", 'بداية هذا الشهر'], ["DateTime('¦')", 'تاريخ تكتبه أنت']].forEach(([t, d], i) => add(t, t.replace('¦', '2026-01-31'), 'val', { d, r: r + i / 50, h: 'fn:' + t.split('(')[0] }));
  const status = (r, x) => SWQL.vals(x.e, x.c).L.map(([n, s]) => [String(n), s]).forEach(([n, s], i) => add(n, `${n}`, 'val', { n: s, s: score(s, p) ?? score(n, p) ?? undefined, d: s, r: r + (n === '1' || n === '2' ? 0 : .2) + i / 50, h: `st:${x.e}|${x.c}|${n}` }));
  const bools = r => ['TRUE', 'FALSE'].forEach((b, i) => add(`'${b}'`, `'${b}'`, 'val', { n: b, d: b === 'TRUE' ? 'نعم' : 'لا', r: r + i / 50 }));

  // Every way to match a text, written from the operator on, so "contains" can become "does not start with" in one pick.
  const PATS = (w, from, now, rank = 0) => { const n = kw(prev, 'not') ? low('not like ' + now) : low(P.v + ' ' + now), W = w || '…'; [['يبدأ بـ', 'LIKE', '', '%'], ['يحتوي على', 'LIKE', '%', '%'], ['ينتهي بـ', 'LIKE', '%', ''], ['يساوي تمامًا', '=', '', ''], ['لا يبدأ بـ', 'NOT LIKE', '', '%'], ['لا يحتوي على', 'NOT LIKE', '%', '%'], ['لا ينتهي بـ', 'NOT LIKE', '%', ''], ['لا يساوي', '<>', '', ''], ['يبدأ به ثم رقم', 'LIKE', '', '[0-9]%'], ['يبدأ به ثم حرف واحد فقط', 'LIKE', '', '_']].forEach(([l, o, a, z], i) => { const t = `${o} '${a}${w || '¦'}${z}'`, cur = low(t) === n; add(t + (w ? ' ' : ''), `${l} «${W}»`, 'like', { from, s: (cur && w ? -1 : 0) + rank + i / 50, d: `${o} '${a}${w || 'Riy'}${z}'`, go: 1 }); }); if (!w && kw(P, 'like')) { add('IS NULL ', 'القيمة فارغة', 'like', { from, s: rank + .4, d: 'IS NULL', go: 1 }); add('IS NOT NULL ', 'القيمة غير فارغة', 'like', { from, s: rank + .41, d: 'IS NOT NULL', go: 1 }); } };
  let cas = 0, lk = ''; for (const t of T) { if (t.sc !== P?.sc) continue; if (kw(t, 'case')) cas++; if (kw(t, 'end')) cas--; if (kw(t, 'case', 'when', 'then', 'else', 'end')) lk = low(t.v); }
  // CASE column WHEN value: here WHEN takes a value of that column, not a condition
  const simple = () => { if (cas <= 0) return null; let d = 0, i = T.length - 1; for (; i >= 0; i--) { if (T[i].sc !== P.sc) continue; if (kw(T[i], 'end')) d++; else if (kw(T[i], 'case') && !d--) break; } if (i < 0) return null; const w = T.findIndex((t, j) => j > i && kw(t, 'when')); return w > i + 1 ? { r: lhs(T, w, src) } : null; };
  /* ---------- inside quotes: what this text may be, judged by its place ---------- */
  if (inStr) {
    const q0 = last.p, raw = typed.replace(/^'/, '').replace(/'$/, ''), w0 = opt.fresh && !opt.sel ? low(raw) : '', like = kw(P, 'like'), w = like ? w0.replace(/^%+|[%_]+$/g, '') : w0, today = new Date(), day = n => { const d = new Date(today); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const inL = !!fr?.list && (P.v === '(' || P.v === ','), inF = fr?.fn && !fr.sub && (P.v === '(' || P.v === ','), used = new Set(full.T.filter(t => inL && t.t === 'str' && t.p !== q0 && t.fr?.p === fr.p).map(t => t.v)), nx = next?.v, qs = v => `'${v.replace(/'/g, "''")}'`, m = s => { s = low(s); return !w || s.startsWith(w) ? 0 : s.includes(w) ? 1 : null; };
    // o.t replaces the quotes as well (a number, a date function, a column); otherwise the text goes between them
    const put = (v, d, r = 0, o = {}) => { const t = o.t || qs(v); if (used.has(t) || !opt.fresh && t === typed) return; let s = m(v); if (o.n) { const s2 = m(o.n); if (s2 != null && (s == null || s2 < s)) s = s2; } if (s == null) return; const L = o.l || t; add(t, L.length > 64 ? L.slice(0, 62) + '…' : L, 'val', { s: s * 4 + r + out.length / 1000, d, h: o.h }); };
    const put1 = (L, d, r, o) => L.forEach(v => put(v, d, r, o));
    const nav1 = (x, r) => { if (!x?.e) return; const k = `${x.e}|${x.c}`, real = D.seen?.(x.e, x.c) || []; put1(real.slice(0, 60), 'من بيانات خادمك', r); put1(docVals(x.e, x.c), 'من مرجع SolarWinds', r + .1); known(x.c, x.e).forEach(([v, d]) => put(v, d || 'قيمة معروفة', r + .2)); if (!real.length) put1(samples(k, x.e, x.c), 'مثال من البيانات التجريبية', r + .3); };
    const peers = (r, f, d = 'مستخدم في هذا الاستعلام') => { const S1 = new Set(full.T.filter((t, i) => t.t === 'str' && t.p !== q0 && t.v.length > 2 && f(t, full.T[i - 1])).map(t => t.v.slice(1, -1).replace(/''/g, "'"))); put1([...S1], d, r); };
    const dateTxt = r => [[day(0), 'اليوم'], [day(-1), 'أمس'], [day(-7), 'قبل 7 أيام'], [day(-30), 'قبل 30 يومًا'], [day(0).slice(0, 8) + '01', 'أول هذا الشهر'], [day(0).slice(0, 4) + '-01-01', 'أول هذه السنة'], [day(0) + ' 08:00:00', 'تاريخ مع الوقت']].forEach(([v, d], i) => put(v, d, r + i / 50));
    const dateFn = r => [['GetUtcDate()', 'الآن'], ['AddHour(-1, GetUtcDate())', 'قبل ساعة'], ['AddHour(-24, GetUtcDate())', 'قبل 24 ساعة'], ['AddDay(-7, GetUtcDate())', 'قبل 7 أيام'], ['AddDay(-30, GetUtcDate())', 'قبل 30 يومًا'], ["DateTrunc('day', GetUtcDate())", 'بداية اليوم'], ["DateTrunc('month', GetUtcDate())", 'بداية هذا الشهر']].forEach(([t, d], i) => put(t, d, r + i / 50, { t, n: d, h: 'fn:' + t.split('(')[0] }));
    const numTxt = (x, r) => { if (/^-?\d+(\.\d+)?$/.test(raw)) put(raw, 'رقم، فيُكتب بلا علامتي اقتباس', r - 1, { t: raw }); if (x?.e && /id$/i.test(x.c)) samples(`${x.e}|${x.c}`, x.e, x.c, 1).slice(0, 12).forEach(v => put(v, 'رقم، فيُكتب بلا علامتي اقتباس', r + .3, { t: v })); else ['0', '1', '10', '50', '80', '90', '100'].forEach(v => put(v, 'رقم، فيُكتب بلا علامتي اقتباس', r + .3, { t: v })); };
    // the column on the other side, also through ToLower(…) or a subquery
    const side = i => { let x = lhs(T, i, src), cs2 = null; if (x?.fn) { const j = T.findLastIndex((t, k) => k < i && t.v === ')'), g = low(x.fn), a = T[j].open.p, i0 = T.findIndex(t => t.p === a) + 1, ch = chain(T, j - 1), inner = isW(T[j - 1]) ? resolve(src, names(T, ch)) : null; if (/^to(lower|upper)$/.test(g)) return inner ? { ...inner, cs: g } : { t: '' }; if (/^(min|max)$/.test(g) && inner) return inner; if (g === 'isnull' && isW(T[i0])) { let e = i0; while (T[e + 1]?.v === '.') e += 2; return resolve(src, names(T, chain(T, e))) || x; } if (/^(concat|substring|replace|tostring)$/.test(g)) return { t: '' }; return x; } if (x && !x.e && x.src?.cols) { const z = derived(q, x.src, x.c); if (z) return { ...x, e: z[0], c: z[1], t: S[z[0]]?.p[z[1]] || '' }; } return x; };
    const against = (x, r = 0) => { const f = fam(x?.t); if (isStatus(x)) { SWQL.vals(x.e, x.c).L.forEach(([n, s], i) => put(String(n), s, r + (n === 1 || n === 2 ? 0 : .2), { t: String(n), n: s, l: String(n), h: `st:${x.e}|${x.c}|${n}` })); return 'num'; } if (f === 'bool') { put('TRUE', 'نعم', r); put('FALSE', 'لا', r); return f; } if (f === 'date') { dateTxt(r); dateFn(r + .3); return f; } if (f === 'num') { numTxt(x, r); return f; } if (x?.cs) { const k = out.length, c = x.cs === 'tolower' ? low : s => s.toUpperCase(), o2 = put; samplesOf(x).forEach(([v, d]) => o2(c(v), d, r)); } else nav1(x, r); peers(r + .35, (t, b) => CMP.has(b?.v) || t.fr?.list); return 'text'; };
    const samplesOf = x => { const real = D.seen?.(x.e, x.c) || []; return [...real.map(v => [v, 'من بيانات خادمك']), ...known(x.c, x.e).map(([v, d]) => [v, d || 'قيمة معروفة']), ...(real.length ? [] : samples(`${x.e}|${x.c}`, x.e, x.c).map(v => [v, 'مثال من البيانات التجريبية']))]; };
    // the result column this text ends up in
    const nameOf = () => { const it = itemsOf(fs, 'select').find(x => q0 >= x.a && q0 <= x.b), z = it?.T; return z && z.length > 1 && isW(z.at(-1)) && z.at(-2).v !== '.' ? bare(z.at(-1).v) : ''; }, nm = cl === 'select' ? nameOf() : '';
    const paths = r => { if (/^_iconfor_/i.test(nm)) { if (nx !== '+') ['Up', 'Down', 'Warning', 'Critical', 'Unknown', 'Unmanaged', 'Unreachable'].forEach((s, i) => put(`/Orion/images/StatusIcons/Small-${s}.gif`, 'أيقونة حالة', r + i / 50)); put('/Orion/images/StatusIcons/Small-', 'بداية مسار أيقونة الحالة، ثم + StatusLED', r + (nx === '+' ? 0 : .3)); put('/NetPerfMon/images/Vendors/', 'بداية مسار أيقونة الشركة، ثم + VendorIcon', r + .1); }
      if (/^_linkfor_/i.test(nm)) [['/Orion/View.aspx?NetObject=N:', 'صفحة العقدة، ثم + ToString(NodeID)'], ['/Orion/View.aspx?NetObject=I:', 'صفحة وسيط الربط، ثم + ToString(InterfaceID)'], ['/Orion/View.aspx?NetObject=V:', 'صفحة القرص، ثم + ToString(VolumeID)'], ['/Orion/View.aspx?NetObject=AA:', 'صفحة التطبيق، ثم + ToString(ApplicationID)']].forEach(([v, d], i) => put(v, d, r + i / 50 - (new RegExp('^[^,]*' + ['Node', 'Interface', 'Volume', 'Application'][i] + 'ID', 'i').test(q.slice(to)) ? .5 : 0))); return /^_(icon|link)for_/i.test(nm); };
    // text joined to a column: the unit that fits it, then separators
    const glue = r => { const i = T.indexOf(P), back = P.v === '+' || P.v === ',' ? (T[i - 1]?.v === ')' ? T[i - 2] : T[i - 1]) : null, k = isW(back) ? low(bare(back.v)) : ''; const U = !k ? [] : /percent|util|availab|loss|cpuload|avgload|memoryused$/.test(k) ? ['%'] : /respons|latency|jitter|rtt/.test(k) ? [' ms'] : /bps|bandwidth|speed/.test(k) ? [' bps', ' Mbps'] : /temp/.test(k) ? ['°C'] : /size|space|memory|bytes|capacity/.test(k) ? [' GB', ' MB', ' B'] : /uptime|duration|seconds/.test(k) ? [' s', ' min'] : []; put1(U, 'وحدة تناسب العمود الذي قبلها', r); [[' - ', 'شرطة بين نصين'], [' ', 'مسافة'], [' | ', 'خط فاصل'], [' / ', 'شرطة مائلة'], [': ', 'نقطتان بعد العنوان'], [', ', 'فاصلة'], [' (', 'فتح قوس'], [')', 'إغلاق قوس']].forEach(([v, d], j) => put(v, d, r + .1 + j / 50)); if (!U.length) put1(['%', ' ms', ' GB', ' Mbps'], 'وحدة قياس', r + .5); };
    const words = r => { [['Critical', 'حرج'], ['Warning', 'تحذير'], ['OK', 'سليم'], ['Up', 'يعمل'], ['Down', 'متوقف'], ['High', 'مرتفع'], ['Medium', 'متوسط'], ['Low', 'منخفض'], ['Yes', 'نعم'], ['No', 'لا'], ['Other', 'أخرى'], ['Unknown', 'غير معروف'], ['N/A', 'لا ينطبق']].forEach(([a, b], i) => { put(a, b === 'متوسط' ? 'متوسط المستوى' : b, r + i / 50, { n: b }); put(b, a, r + .3 + i / 50, { n: a }); }); };
    const go1 = () => out.forEach(x => { if (!x.t.includes('¦') && !/\s$/.test(x.t)) { x.t += ' '; x.go = 1; } }), D1 = at => done({ str: true, at });
    if (!P) return D1('');

    // CASE … WHEN condition THEN '' : named after the condition itself
    if (kw(P, 'then', 'else')) {
      peersThen: { if (kw(P, 'else')) { ['Other', 'أخرى', 'Unknown', 'غير معروف', 'N/A', '-'].forEach((v, i) => put(v, 'لكل ما لم تشمله الشروط', .1 + i / 50)); break peersThen; }
        const j = T.findLastIndex(t => kw(t, 'when')), sm = simple(), o = sm ? -1 : T.findIndex((t, i) => i > j && (CMP.has(t.v) || kw(t, 'like', 'is'))), v = sm ? T[j + 1] : T[o + 1], x = sm ? sm.r : o > 0 ? side(o) : null, f = fam(x?.t), t0 = v?.t === 'str' ? v.v.slice(1, -1).replace(/''/g, "'") : v?.v || ''; if (!v || !sm && o < 0) break peersThen; const op = sm ? '=' : low(T[o].v), neg = op === '<>' || op === '!=' || kw(T[o - 1], 'not');
        if (isStatus(x) && !neg) { const s = SWQL.vals(x.e, x.c).m.get(+t0); if (s) { put(s, 'اسم هذه الحالة', 0); if (ARS[s]) put(ARS[s], 'اسم هذه الحالة', .01, { n: s }); } }
        else if (f === 'bool') { const y = /true|1/i.test(t0) !== neg; put(y ? 'Yes' : 'No', 'معنى الشرط', 0); put(y ? 'نعم' : 'لا', 'معنى الشرط', .01); }
        else if (op === 'is') { const y = kw(T[o + 1], 'not'); put1(y ? ['Set', 'موجود'] : ['Empty', 'فارغ', 'N/A'], 'معنى الشرط', 0); }
        else if (/^[<>]/.test(op) && op !== '<>' && v.t === 'num') { const u = /percent|util|availab|loss|load$/i.test(x?.c || '') ? '%' : /respons|latency/i.test(x?.c || '') ? ' ms' : ''; put(`${op.replace('>=', '≥').replace('<=', '≤')} ${t0}${u}`, 'معنى الشرط', 0); put1(op[0] === '>' ? +t0 >= 80 || !u ? ['Critical', 'High', 'حرج', 'مرتفع'] : ['Warning', 'Medium', 'تحذير', 'متوسط'] : ['Low', 'OK', 'منخفض', 'سليم'], 'وصف يناسب الشرط', .05); }
        else if (v.t === 'str' && t0.replace(/%/g, '') && !neg) put(t0.replace(/^%+|%+$/g, ''), 'النص الذي في الشرط', 0); }
      const pth = paths(-.5); if (!pth) words(.4); peers(.3, (t, b) => kw(b, 'then', 'else')); go1(); return D1('then');
    }
    if (inF) {
      const g = low(fr.fn), a = sig(fr.fn), k = a[Math.min(fr.arg, a.length - 1)], par = T.findIndex(t => t.p === fr.p);
      if (UF.has(g) && fr.arg === 0) { UNITS.forEach((u, i) => put(u, UN[u], i / 50)); return D1('arg'); }
      if (g === 'isnull' && fr.arg === 1) { const x = lhs(T, T.indexOf(P), src), f = fam(x?.t); if (isStatus(x) || f === 'num') ['0', '-1'].forEach((v, i) => put(v, 'رقم بديل، فيُكتب بلا علامتي اقتباس', i / 50, { t: v })); else if (f === 'date') dateFn(0); else if (f === 'bool') { put('FALSE', 'لا', 0); put('TRUE', 'نعم', .1); } else ['-', 'N/A', 'Unknown', 'غير معروف', 'غير محدد', 'None', 'لا يوجد'].forEach((v, i) => put(v, 'يظهر بدل القيمة الفارغة', i / 50)); return D1('arg'); }
      if (g === 'datetime') { dateTxt(0); return D1('arg'); }
      if (k === 'separator') { [[', ', 'فاصلة'], [' | ', 'خط فاصل'], [' / ', 'شرطة مائلة'], ['; ', 'فاصلة منقوطة'], [' - ', 'شرطة']].forEach(([v, d], i) => put(v, d, i / 50)); return D1('arg'); }
      if (k === 'find') { ['.', '-', '_', '/', ':', ' ', ',', '@'].forEach((v, i) => put(v, 'رمز شائع للبحث عنه', i / 50)); if (g === 'replace') { const x = lhs(T, T.indexOf(P), src); if (x?.c && fam(x.t) === 'text') nav1(x, .5); } return D1('arg'); }
      if (k === 'with') { [['', 'يحذف النص'], [' ', 'مسافة'], ['-', 'شرطة'], ['_', 'شرطة سفلية'], ['.', 'نقطة']].forEach(([v, d], i) => put(v, d, i / 50)); return D1('arg'); }
      if (g === 'concat' || k === '…') { if (!paths(-.5)) glue(0); return D1('arg'); }
      if (k === 'date') { dateFn(0); cols(.5, 'date'); return D1('arg'); }
      if (k === 'amount' || k === 'digits' || k === 'start' || k === 'length' || k === 'index') { (k === 'amount' ? ['-1', '-7', '-24', '-30'] : ['0', '1', '2', '3', '10']).forEach((v, i) => put(v, 'رقم، فيُكتب بلا علامتي اقتباس', i / 50, { t: v })); return D1('arg'); }
      if (k === 'column' || k === 'number' || k === 'text') { cols(0, k === 'number' ? 'num' : 'text'); return D1('arg'); }
      return D1('arg');
    }
    let ot = CMP.has(P.v) || like || kw(P, 'between') ? P : inL ? T[T.findIndex(t => t.p === fr.p) - 1] : null; if (kw(P, 'and')) { const j = T.findLastIndex((t, i) => i < P.i && kw(t, 'and', 'or', 'where', 'on', 'having', 'when', 'between')); if (kw(T[j], 'between')) ot = T[j]; }
    const pats = (x, r) => { const w2 = raw.replace(/^%+/, '').replace(/(\[0-9\]%|[%_])$/, '').replace(/%+$/, ''); if (w2 || like && !(raw && opt.fresh)) PATS(w2, kw(prev, 'not') ? prev.p : P.p, `'${raw}'`, r); };
    if (ot) {
      const x = side(T.indexOf(ot));
      if (like) {
        pats(x, 0); const [, a, , z] = raw.match(/^(%*)(.*?)(%*)$/s), A1 = raw ? a : '', Z1 = raw && (a || z) ? z : '%', es = v => v.replace(/[%_[]/g, '[$&]'), pl = (v, d, r) => { if (m(v) != null) add(qs(A1 + es(v) + Z1), qs(A1 + es(v) + Z1), 'val', { s: m(v) * 2 + r + out.length / 1000, d }); };
        if (x?.e && fam(x.t) === 'text') { const R = D.seen?.(x.e, x.c), V = R?.length ? R : samples(`${x.e}|${x.c}`, x.e, x.c), dd = R?.length ? 'من بيانات خادمك' : 'مثال من البيانات التجريبية', C1 = {}, long = V.length && V.reduce((s, v) => s + v.length, 0) / V.length > 24; V.forEach(v => (long ? new Set(v.match(/[\p{L}]{4,}/gu) || []) : [v.match(/^[^-_./:\s]+[-_./:\s]/)?.[0]].filter(Boolean)).forEach(b => C1[b] = (C1[b] || 0) + 1)); Object.entries(C1).filter(b => b[1] > 1).sort((b, c) => c[1] - b[1]).slice(0, 12).forEach(([v]) => long ? m(v) != null && add(qs(`%${es(v)}%`), qs(`%${es(v)}%`), 'val', { s: 1 + m(v) + out.length / 1000, d: 'كلمة متكررة في هذا العمود' }) : pl(v, 'بداية مشتركة بين عدة قيم', 1)); docVals(x.e, x.c).forEach(v => pl(v, 'من مرجع SolarWinds', 1.3)); known(x.c, x.e).forEach(([v, d]) => pl(v, d || 'قيمة معروفة', 1.4)); if (!long) V.slice(0, 40).forEach(v => pl(v, dd, 1.6)); }
        if (!raw || /search/.test(w)) add("'%${SEARCH_STRING}%'", "'%${SEARCH_STRING}%'", 'val', { s: 3, d: 'النص الذي يكتبه المستخدم في مربع بحث الـ Widget' }); return D1('like');
      }
      const f = against(x); if (f === 'text' && /^(=|<>|!=)$/.test(P.v) && raw) pats(x, 2); return done({ str: true, at: f === 'text' ? 'txt' : 'val', lhs: x, f });
    }
    { const sm = kw(P, 'when') && simple(); if (sm) { against(sm.r); go1(); return D1('val'); } }
    // The text comes first: 'Cisco' = N.Vendor
    if (kw(P, 'where', 'and', 'or', 'on', 'having', 'when', 'not')) { const i = next ? full.T.indexOf(next) : -1; if (i >= 0 && CMP.has(nx) && isW(full.T[i + 1])) { let e = i + 1; while (full.T[e + 1]?.v === '.') e += 2; against(resolve(src, names(full.T, chain(full.T, e)))); } else if (!nx || !CMP.has(nx)) cols(0); return D1('val'); }
    if (kw(P, 'as') || cl === 'select' && (isW(P) || P.v === ')')) { if (raw) put(raw, 'اسم العمود يُكتب بين [ ] لا بين علامتي اقتباس', 0, { t: id(raw), l: id(raw) }); return D1('name'); }
    if (kw(P, 'is')) { K('NULL', 'فارغ'); K('NOT NULL', 'غير فارغ'); out.forEach(x => { x.r = 0; }); return D1('val'); }
    if (P.v === '+' || nx === '+') { if (!paths(-.5)) { if (P.v !== '+') own.slice(0, 1).forEach(s => s.e && put(LBL[s.e] || short(s.e) + ': ', 'عنوان قبل القيمة', 0)); glue(P.v === '+' ? 0 : .2); } return D1('glue'); }
    if (kw(P, 'by')) { cols(0); return D1(''); }
    if (cl === 'select' && (P.v === ',' || kw(P, 'select', 'distinct', 'all') || kw(prev, 'top'))) { if (!paths(-.5)) { const L1 = { 'Orion.Nodes': ['Node', 'عقدة'], 'Orion.NPM.Interfaces': ['Interface', 'وسيط ربط'], 'Orion.Volumes': ['Volume', 'قرص'], 'Orion.APM.Application': ['Application', 'تطبيق'], 'Orion.AlertActive': ['Alert', 'تنبيه'], 'Orion.Events': ['Event', 'حدث'] }; for (const s of own) if (s.e) put1(L1[s.e] || [short(s.e)], 'نوع الصف، ومفيد مع UNION', 0); peers(.2, (t, b) => t.cl === 'select' && !t.fr && (kw(b, 'select') || b?.v === ',')); words(.4); } return D1('lit'); }
    return D1('');
  }
  if (!P) { if (!part) SNIP.forEach(([d, t], i) => add(t, d, 'snip', { r: i / 50 + 1, d: t.replace('¦', '').split('\n')[0] })); else SNIP.forEach(([d, t]) => { const s = low(d).includes(p) ? 2 : p === 'select'.slice(0, p.length) ? 3 : null; if (s != null) add(t, d, 'snip', { s, d: t.replace('¦', '').split('\n')[0] }); }); K('SELECT ', 'الأعمدة التي تريد عرضها'); return done({ at: 'start' }); }

  /* entity after FROM or JOIN */
  if (kw(P, 'from', 'join')) {
    from = cs; const w = low([...base, part].join('.')), has = isW(next) || kw(next, 'as', 'on') || next?.v === '.', before = own.filter(x => x.p < P.p), join = kw(P, 'join') && before.length, pp = p;
    for (const e of Object.keys(S)) {
      if (join && before.some(x => x.e === e) || soft && own.some(x => x.e === e)) { continue; } let s = score(e, mode === 'replace' ? '' : w, () => D.ent(e)); if (s == null && soft) s = 8; if (s == null) continue; const rk = s + (D.know(e) ? 0 : .45) + (/^(System|Metadata|Cortex)\./.test(e) ? 1 : 0), top = D.top.indexOf(e);
      if (join) { let hit; for (const x of before) { const r = x.e && x.e !== e && QB.relate(x.e, e); if (r && r.a && (!hit || hit.r.weak && !r.weak)) hit = { x, r }; } if (hit) { const a = alias(e); add(has ? e : `${e} ${a} ON ${QB.onOf(hit.r, id(hit.x.a), a)}`, e, 'join', { s: rk - 2 + (hit.r.weak || hit.r.inf ? .8 : 0), h: 'ent:' + e, ...(hit.r.inf ? { d: 'مفتاح الربط مستنتج من الأسماء، فتأكد منه' } : { ds: () => D.ent(e) }), from: cs }); continue; } }
      // a group and its members meet through a table between them, so both joins are offered together
      if (join && !has && (/^Orion\.(Container|Groups)$/.test(e) || before.some(x => /^Orion\.(Container|Groups)$/.test(x.e || '')) && D.know(e))) { const L = before.filter(x => x.e), p = L.length && QB.search(L.map(x => x.e), e); if (p?.length === 3) { const x = L.find(x => x.e === p[0]), r1 = QB.strong(p[0], p[1]), r2 = QB.strong(p[1], p[2]), m = alias(p[1]); let a = alias(e); if (a === m) a += '2'; if (r1.a && r2.a && !r1.inf && !r2.inf) { add(`${p[1]} ${m} ON ${QB.onOf(r1, id(x.a), m)}\nLEFT JOIN ${e} ${a} ON ${QB.onOf(r2, m, a)}`, e, 'join', { s: rk - 1.5, d: 'عبر ' + p[1], h: 'ent:' + e, from: cs }); continue; } } }
      if (join) { let g; for (const x of before) if (x.e && !g) { const z = QB.guess(x.e, e)[0]; if (z) g = [x, z]; } if (g) { const a = alias(e); add(has ? e : `${e} ${a} ON ${a}.${id(g[1].b)} = ${id(g[0].a)}.${id(g[1].a)}`, e, 'join', { s: rk - .6, d: 'ربط مقترح من تشابه الأعمدة، فتأكد منه', h: 'ent:' + e, from: cs }); continue; } }
      add(has ? e : `${e} ${alias(e)}`, e, 'ent', { s: rk + (top < 0 ? .4 : top / 200), h: 'ent:' + e, ds: () => D.ent(e), from: cs });
    }
    return done({ at: join ? 'join' : 'from' });
  }
  if (base.length) {
    const r = resolve(src, base), e = r && !r.c && r.e; if (r?.src?.cols && r.alias) r.src.cols.forEach(c => add(id(c), c, 'col'));
    if (e && r.src.p != null) { const af = prev && lc && (!fr || fr.sub) && (isW(P) && !kw(P) || P.v === ')') && P.p > (T.findLast(t => kw(t, cl))?.p ?? -1); if (af && mode === 'type') comma = 1; }
    if (e) { for (const c of Object.keys(S[e].p)) if (!dup([...base, c], c)) add(id(c), c, 'col', { ref: base.map(id).join('.') + '.' + id(c), al: src.some(x => low(x.a) === low(base[0])) ? base[0] : '', e, c, h: `col:${e}|${c}`, ds: () => D.col(e, c, S[e].p[c]), r: S[e].mine?.[c] ? -.2 : rk(c) }); if (base.length === 1) custs(e, '', base[0], .3); for (const n of Object.keys(S[e].n)) add(id(n) + '.', n, 'nav', { h: 'ent:' + S[e].n[n][0], ds: () => S[e].n[n][0], r: 1.1, go: 1 }); }
    return done({ at: 'dot', ent: e, alias: base.join('.') });
  }
  if (kw(P, 'order', 'group')) { K('BY ', kw(P, 'order') ? 'رتّب النتائج بعمود' : 'اجمع الصفوف حسب عمود'); return done({}); }
  if (kw(P, 'left', 'right', 'full', 'inner', 'outer')) { K('JOIN ', 'يربط كيانًا آخر عبر عمود مشترك'); if (kw(P, 'left', 'right', 'full')) K('OUTER JOIN ', 'مثل JOIN بعد LEFT أو RIGHT أو FULL تمامًا', 1); return done({}); }
  if (kw(P, 'top')) { ['5', '10', '20', '50', '100'].forEach((n, i) => add(n + ' ', n, 'val', { r: i / 50, d: 'صف', go: 1 })); return done({ at: 'top' }); }
  if (kw(P, 'not') && kw(prev, 'is')) { K('NULL', 'غير فارغ'); return done({}); }
  if (kw(P, 'is')) { K('NULL', 'فارغ'); K('NOT NULL', 'غير فارغ'); return done({}); }
  if (kw(P, 'with')) { K('ROWS 1 TO 50', 'أول 50 صفًا من النتيجة'); K('TOTALROWS', 'يعيد أيضًا العدد الكلي للصفوف'); K('NOLOCK', 'يقرأ دون انتظار أقفال قاعدة البيانات'); K('QUERYSTATS', 'يعيد مع النتيجة إحصاءات تنفيذ الاستعلام'); return done({}); }
  if (kw(P, 'union')) { K('ALL ', 'يُبقي الصفوف المكررة، وهو أسرع'); K('(SELECT ¦)', 'استعلام آخر بعدد الأعمدة نفسه', .5, { h: 'kw:select' }); return done({}); }
  if (kw(P, 'as')) return done({ at: 'name' });

  const topN = P.t === 'num' && kw(prev, 'top'), operand = topN || P.t === 'op' && P.v !== ')' && !(P.v === '*' && fr?.fn) || P.t === 'kw' && !kw(P, 'null', 'true', 'false', 'end', 'asc', 'desc', 'all', 'rows', 'to', 'totalrows');
  // back to the start of the current condition
  const cond = () => { let j = T.length - 1, c = null, d = 0, tw = false; for (; j >= 0; j--) { const t = T[j]; if (t.v === ')') { j = T.findIndex(x => x.p === t.open?.p); if (j < 0) break; continue; } if (t.v === '(') break; if (CMP.has(t.v) || kw(t, 'like', 'in', 'null')) c = t; if (kw(t, 'between')) return tw ? 'done' : 'between'; if (kw(t, 'and') && !c && !tw) { let i = j - 1; while (i >= 0 && !kw(T[i], 'and', 'or', 'where', 'on', 'having', 'when') && !kw(T[i], 'between')) i--; if (kw(T[i], 'between')) { tw = true; continue; } } if (kw(t, 'and', 'or', 'where', 'on', 'having', 'when', 'not')) break; } return c ? 'done' : 'open'; };

  if (operand) {
    const sc = kw(P, 'when') && simple(); if (sc) { const r = sc.r, f = fam(r?.t); if (isStatus(r)) status(0, r); else if (f === 'bool') bools(0); else if (f !== 'num') add("'¦'", "'نص'", 'val', { d: 'نص بين علامتي اقتباس', n: "'" }); if (p) cols(2, f); if (!p) out.forEach(x => { if (!x.t.includes('¦')) { x.t += ' '; x.go = 1; } }); return done({ at: 'val', lhs: r, f }); }
    if (fr?.fn && P.v === '(' && UF.has(low(fr.fn))) { UNITS.forEach((u, i) => add(`'${u}'`, `'${u}'`, 'val', { n: u, r: i / 50, d: UN[u] })); return done({ at: 'arg' }); }
    let opT = CMP.has(P.v) || kw(P, 'like', 'between') ? P : fr?.list && (P.v === '(' || P.v === ',') ? T.find(t => t.p === fr.p && 1) : null; if (fr?.list && opT) opT = T[T.indexOf(opT) - 1];
    if (kw(P, 'and')) { const j = T.findLastIndex((t, i) => i < P.i && kw(t, 'and', 'or', 'where', 'on', 'having', 'when', 'between')); if (kw(T[j], 'between')) opT = T[j]; }
    if (opT) {
      const r = lhs(T, T.indexOf(opT), src), f = fam(r?.t), jn = cl === 'on' && !fr;
      if (kw(P, 'like')) { PATS('', kw(prev, 'not') ? prev.p : P.p, "''"); return done({ at: 'like', lhs: r, f: 'text' }); }
      if (isStatus(r) && !jn) status(0, r); else if (f === 'bool') bools(0); else if (f === 'date') dates(0); else if (f === 'text' && !jn) add("'¦'", "'نص'", 'val', { d: 'نص بين علامتي اقتباس', n: "'" });
      if (P.v === '(' && fr?.list) K('SELECT ', 'قائمة القيم من استعلام آخر', 1); if (jn || p) { cols(jn ? 0 : 2, f); aliases(); if (p) fns(2.5, cl === 'having', f); } else if (f === 'num' && !isStatus(r)) cols(1, f);
      return done({ at: 'val', lhs: r, f });
    }
    if (kw(P, 'on')) { const x = own.filter(s => s.p < P.p).at(-1); own.filter(s => s !== x && s.p < (x?.p ?? 0)).forEach((o, i) => { const r = x?.e && o.e && QB.relate(o.e, x.e); if (r?.a) { for (const z of r.alt ? [r, { ...r, [o.e === 'Orion.Dependencies' ? 'a' : 'b']: r.alt }] : [r]) { const t = QB.onOf(z, id(o.a), id(x.a)); add(t, t, 'join', { r: -1 + i / 50 + (r.weak || r.inf ? .3 : 0), d: r.inf ? 'مفتاح الربط مستنتج من الأسماء، فتأكد منه' : 'الربط المعروف بين الكيانين' }); } } else if (x?.e && o.e) QB.guess(o.e, x.e).forEach((g, j) => { const t = `${id(x.a)}.${id(g.b)} = ${id(o.a)}.${id(g.a)}`; add(t, t, 'join', { r: -.6 + j / 50, d: 'ربط مقترح من تشابه الأعمدة، فتأكد منه' }); }); }); }
    if (kw(P, 'case')) { K('WHEN ', 'أول حالة', -1); expr(1, false); return done({}); }
    if (cl === 'select' && (!fr || fr.sub) && !src.length) {
      if (kw(P, 'select')) { K('TOP 10 ', 'يكتفي بأول 10 صفوف', 2); K('DISTINCT ', 'يحذف الصفوف المكررة', 2.1); }
      if (!own.length && !fs.has.has('from')) D.top.slice(0, part ? 40 : 14).forEach((e, i) => { const a = alias(e); if (!p) add(`¦\nFROM ${e} ${a}`, `FROM ${e} ${a}`, 'ent', { h: 'ent:' + e, ds: () => D.ent(e), r: i / 50, go: 1 }); else for (const c of Object.keys(S[e]?.p || {})) if (score(c, p, () => i < 14 ? D.col(e, c, S[e].p[c]) : '') != null) add(`${a}.${id(c)}`, `${c}`, 'col', { h: `col:${e}|${c}`, ds: () => e, r: i / 20 + (D.know(c) ? 0 : 1), end: `\nFROM ${e} ${a}` }); });
      if (p) fns(1.5, true); K("CASE WHEN ¦ THEN  END", 'يختار قيمة بحسب الشرط', p ? 1 : 2); return done({ at: 'nofrom' });
    }
    if (kw(P, 'by') && cl === 'group') { const g = plain(fs, q).filter(x => !/^\s*$/.test(x) && !itemsOf(fs, 'group').some(y => (mode !== 'type' || y !== mine) && low(q.slice(y.a, y.b)) === low(x))); if (g.length) add(g.join(', '), g.join(', '), 'grp', { s: p ? score(g[0], p) ?? undefined : -2, d: 'كل أعمدة SELECT غير المجمّعة', h: 'kw:group' }); }
    if (cl === 'order' && !fr) outs(fs).filter(n => !itemsOf(fs, 'order').some(x => (mode !== 'type' || x !== mine) && low(bare(x.T[0].v)) === low(n) && x.T[1]?.v !== '.')).forEach((n, i) => add(id(n), n, 'out', { ref: id(n), r: -1 + i / 50, d: 'اسم من نتيجة SELECT' }));
    if (kw(P, 'select')) { K('TOP 10 ', 'يكتفي بأول 10 صفوف', p ? 1.2 : .317); K('DISTINCT ', 'يحذف الصفوف المكررة', p ? 1.3 : .318); } if (kw(P, 'distinct')) K('TOP 10 ', 'يكتفي بأول 10 صفوف', p ? 1.2 : .317);
    const agOk = ['select', 'having', 'order'].includes(cl) && !(fr?.fn && (AGL.has(low(fr.fn)) || sig(fr.fn)[fr.arg] === 'date'));
    if (P.v === '(' && fr?.fn && AGL.has(low(fr.fn))) K('DISTINCT ', 'يعدّ أو يحسب القيم المختلفة فقط', p ? .5 : .319, { h: 'kw:distinct' });
    const fw = fr?.fn && sig(fr.fn)[Math.min(fr.arg, sig(fr.fn).length - 1)]; if (fw === 'date') { add('GetUtcDate()', 'GetUtcDate()', 'fn', { h: 'fn:GetUtcDate', r: -.2, d: D.fn?.('GetUtcDate') }); }
    expr(0, agOk, fw === 'date' || fw === 'number' ? fw === 'date' ? 'date' : 'num' : '');
    if (kw(P, 'then', 'else')) add("'¦'", "'نص'", 'val', { d: 'نص بين علامتي اقتباس', n: "'", r: -.4 }); if (p && (['select', 'group', 'order'].includes(cl) || kw(P, 'then', 'else'))) K('CASE WHEN ¦ THEN  END', 'يختار قيمة بحسب الشرط', 1.2); if (['where', 'having', 'on'].includes(cl) && !kw(P, 'not') && !fr?.fn) { K('NOT ', 'ينفي الشرط الذي بعده', p ? 1 : 2.4); K('EXISTS (SELECT ¦)', 'يتحقق من وجود صف في استعلام آخر', p ? 1.1 : 2.41); if (p) K('CASE WHEN ¦ THEN  END', 'يختار قيمة بحسب الشرط', 1.2); }
    if (kw(P, 'not') && !kw(prev, 'and', 'or', 'where', 'on', 'having', 'when')) { out.length = 0; seen.clear(); K('LIKE ', 'لا يطابق النص'); K('IN (¦)', 'ليست واحدة من هذه القيم'); K('BETWEEN ', 'خارج هذا المدى'); }
    return done({ at: 'expr' });
  }

  /* after a finished word: operators and the next clause */
  const ops = () => {
    const r = lhs(T, T.length, src), f = fam(r?.t), O = (t, d, i) => add(t, t.replace('¦', /LIKE/.test(t) ? '…' : '').trim(), 'op', { d, r: i / 50, h: /^\w/.test(t) ? 'kw:' + low(t.split(' ')[0]) : 'op:' + t.trim(), go: 1 });
    const st = isStatus(r); let L1 = st ? [['= ', 'يساوي'], ['IN (¦)', 'واحدة من عدة حالات'], ['<> ', 'لا يساوي']] : f === 'date' ? [['> ', 'بعد هذا الوقت'], ['>= ', 'من هذا الوقت وبعده'], ['< ', 'قبل هذا الوقت'], ['BETWEEN ', 'بين وقتين']] : f === 'bool' ? [['= ', 'يساوي'], ['<> ', 'لا يساوي']] : f === 'text' ? [['= ', 'يطابق النص تمامًا'], ["LIKE '¦%'", 'يبدأ بـ'], ["LIKE '%¦%'", 'يحتوي على'], ["LIKE '%¦'", 'ينتهي بـ'], ["NOT LIKE '¦%'", 'لا يبدأ بـ'], ["NOT LIKE '%¦%'", 'لا يحتوي على'], ['IN (¦)', 'واحدة من عدة قيم'], ['<> ', 'لا يساوي']] : [['> ', 'أكبر من'], ['>= ', 'أكبر من أو يساوي'], ['< ', 'أصغر من'], ['<= ', 'أصغر من أو يساوي'], ['= ', 'يساوي'], ['BETWEEN ', 'بين قيمتين'], ['IN (¦)', 'واحدة من عدة قيم'], ['<> ', 'لا يساوي'], ...(f ? [] : [["LIKE '%¦%'", 'يحتوي على النص']])];
    [...L1, ['IS NULL', 'القيمة فارغة'], ['IS NOT NULL', 'القيمة غير فارغة'], ['NOT IN (¦)', 'ليست واحدة من هذه القيم']].forEach((x, i) => O(x[0], x[1], i)); return done({ at: 'op', lhs: r, f });
  };
  // Inside a function or a list: the next argument, or the closing bracket.
  const close = () => { if (!fr || fr.sub) return; const s1 = fr.fn ? sig(fr.fn) : null, more = fr.list || s1 && (s1.at(-1) === '…' || fr.arg < s1.length - 1), nx = next?.v; if (more && nx !== ',') K(', ', fr.list ? 'قيمة أخرى' : 'القيمة التالية في الدالة', 0, { h: '' }); if (nx !== ')' && (!fr.fn || fr.arg >= need(fr.fn) - 1)) K(') ', fr.fn ? 'نهاية الدالة' : 'نهاية القائمة', .1, { h: '' }); };
  if (cas > 0 && !((fr?.fn || fr?.list) && fr.p > (T.findLast(t => kw(t, 'case'))?.p ?? 0))) { const c = lk === 'when' ? simple() ? 'one' : cond() : ''; if (c === 'one') { if (!kw(next, 'then')) K('THEN ', 'القيمة عند تحقق الشرط'); return done({}); } if (lk === 'when' && c === 'done') { if (!kw(next, 'then')) K('THEN ', 'القيمة عند تحقق الشرط'); K('AND ', 'ويجب أن يتحقق أيضًا', .05); K('OR ', 'أو يكفي أن يتحقق', .06); } if (lk === 'then') { if (!kw(next, 'else')) K('ELSE ', 'القيمة عند عدم تحقق أي شرط'); K('WHEN ', 'حالة أخرى', .1); if (!kw(next, 'end', 'else', 'when')) K('END', 'نهاية CASE', .2); } if (lk === 'else' && !kw(next, 'end')) K('END', 'نهاية CASE'); if (lk === 'case') K('WHEN ', 'أول حالة'); if (lk === 'when' && c === 'between') { K('AND ', 'نهاية المدى'); return done({}); } if (lk === 'when' && c === 'open') return ops(); return done({}); }
  if (fr && !fr.sub && !(['where', 'having', 'on'].includes(cl) && !fr.fn && !fr.list) ) { close(); return done({ at: 'arg' }); }
  const has = k => fs.has.has(k) && fs.T.some(t => kw(t, k)), after = k => fs.T.some(t => kw(t, k) && t.p < from), tail = (r = 0) => {
    if (fr && !fr.sub) return; const from1 = after('from'); if (!has('from')) return K('FROM ', 'الكيان الذي تأخذ منه البيانات', r); if (!from1) return;
    if (!after('where') && !after('group') && !after('order')) { K('INNER JOIN ', 'المتطابق في الطرفين فقط', r + .2); K('LEFT JOIN ', 'كل صفوف الأول ولو بلا تطابق', r + .21); K('RIGHT JOIN ', 'كل صفوف الثاني ولو بلا تطابق', r + .9); }
    if (!has('where') && !after('group') && !after('order')) K('WHERE ', 'صفِّ الصفوف بشرط', r + .1); if (!has('group') && !after('order')) K('GROUP BY ', 'اجمع الصفوف المتشابهة', r + .3); if (after('group') && !has('having') && !after('order')) K('HAVING ', 'شرط على ناتج التجميع', r + .05); if (!has('order')) K('ORDER BY ', 'رتّب النتائج', r + .4); if (!after('order')) K('UNION ALL (SELECT ¦)', 'أضف نتيجة استعلام آخر تحتها', r + 1.2);
  };
  if (cl === 'select') { const n = P.v === ')' && P.open?.fn && low(P.open.fn), g = { count: 'Total', avg: 'Average', sum: 'Sum', min: 'Lowest', max: 'Highest' }[n]; if (g) K('AS ' + g, 'اسم العمود في النتيجة', 0, { go: 0 }); if (!typed && (!fr || fr.sub) && !L.sc.up) { const z = sizes(q).find(z => !z.al && z.b === end(P)); if (z) convs(z.x, z.c, z, z.fn).forEach((o, i) => add(o.t, o.l, 'conv', { d: o.d, from: z.a, s: -.5 + i / 50 })); } if ((!isW(prev) || prev.v === '.' || P.v === ')') && !kw(prev, 'as')) K('AS ', 'اسم العمود في النتيجة', .1); K(', ', 'عمود آخر', .12, { h: '' }); tail(.05); if (part && mode === 'type' && (!fr || fr.sub) && src.length) { comma = 1; cols(.6); aliases(.7); fns(1.2, true); K('CASE WHEN ¦ THEN  END', 'يختار قيمة بحسب الشرط', .55); } return done({ at: 'afterCol' }); }
  if (cl === 'from' || cl === 'join') { const x = L.sc.src.at(-1), bareE = x && !x.al && x.e; if (bareE) { const m = { t: src.filter(s => s.p !== x.p).map(s => ({ e: s.e, a: s.a })) }, a = QB.put(m, x.e, '', null).a; add(a, a, 'alias', { r: -.1, d: 'اسم مختصر للكيان' }); } if (cl === 'join' && x) { const o = own.filter(s => s.p < x.p); let any = 0; o.forEach((y, i) => { const r = x.e && y.e && QB.relate(y.e, x.e); if (r?.a) { any = 1; K(`ON ${id(x.a)}.${r.b} = ${id(y.a)}.${r.a}`, 'الربط المعروف بين الكيانين', i / 50, { go: 0 }); } else if (x.e && y.e) QB.guess(y.e, x.e).forEach((g, j) => { any = 1; K(`ON ${id(x.a)}.${id(g.b)} = ${id(y.a)}.${id(g.a)}`, 'ربط مقترح من تشابه الأعمدة، فتأكد منه', .3 + j / 50, { go: 0 }); }); }); if (!any) K('ON ', 'العمود الذي يتطابق به الطرفان'); return done({ at: 'needOn' }); } tail(); return done({ at: 'afterFrom' }); }
  if (['where', 'on', 'having'].includes(cl)) {
    const c = cond(); if (c === 'between') { K('AND ', 'نهاية المدى'); return done({}); } if (c === 'done') { K('AND ', 'ويجب أن يتحقق أيضًا'); K('OR ', 'أو يكفي أن يتحقق', .02); tail(.1); return done({ at: 'afterCond' }); }
    return ops();
  }
  if (cl === 'order' || cl === 'group' && !kw(P, 'by')) K(', ', cl === 'order' ? 'رتّب بعمود آخر أيضًا' : 'اجمع حسب عمود آخر أيضًا', .5, { h: '' });
  if (cl === 'order') { if (!kw(P, 'asc', 'desc')) { K('DESC', 'من الأكبر إلى الأصغر', 0, { go: 0 }); K('ASC', 'من الأصغر إلى الأكبر', .1, { go: 0 });
      const it = itemsOf(L.sc, 'order').at(-1), r = it && it.T.every((t, i) => i % 2 ? t.v === '.' : isW(t)) && resolve(src, it.T.filter((t, i) => !(i % 2)).map(t => bare(t.v))), x = it && q.slice(it.a, it.b);
      // Matching rows first, then the usual order. DISTINCT and UNION accept only selected columns here.
      if (r?.c && fam(r.t) === 'text' && !fs.T.some(t => kw(t, 'distinct')) && !full.T.some(t => kw(t, 'union'))) [['ما يبدأ بحرف أو كلمة أولًا', "'¦%'"], ['ما يحتوي على كلمة أولًا', "'%¦%'"]].forEach(([l, y], i) => add(`CASE WHEN ${x} LIKE ${y} THEN 0 ELSE 1 END, ${x}`, l, 'snip', { from: it.a, r: .3 + i / 50, d: 'اكتب الحرف أو الكلمة، ثم يأتي الباقي مرتبًا' })); } K('WITH ROWS 1 TO 50', 'أول 50 صفًا من النتيجة', 1, { go: 0 }); return done({ at: 'dir' }); }
  tail(); return done({});
}
const UN = { minute: 'الدقيقة', hour: 'الساعة', day: 'اليوم', week: 'الأسبوع', month: 'الشهر', quarter: 'ربع السنة', year: 'السنة' };
// SELECT expressions split at the top-level commas
function list(s) { const T = s.T, a = T.findIndex(t => kw(t, 'select')); if (a < 0) return []; let i = a + 1; if (kw(T[i], 'distinct')) i++; if (kw(T[i], 'top')) i += 2; const d = T[a].d, R = [[]]; for (; i < T.length && !(kw(T[i], 'from') && T[i].d === d); i++) { if (T[i].v === ',' && T[i].d === d) R.push([]); else R.at(-1).push(T[i]); } return R.filter(x => x.length); }
const asAt = x => x.findLastIndex(t => kw(t, 'as'));
function outs(s) { return list(s).map(x => { const k = asAt(x); return k >= 0 ? x[k + 1] && bare(x[k + 1].v) : x.length > 1 && isW(x.at(-1)) && x.at(-2).v !== '.' ? bare(x.at(-1).v) : ''; }).filter(Boolean); }
function plain(s, q) { return list(s).filter(x => !x.some((t, i) => isW(t) && AGL.has(low(t.v)) && x[i + 1]?.v === '(') && !x.every(t => t.t === 'num' || t.t === 'str')).map(x => { const k = asAt(x); let y = k >= 0 ? x.slice(0, k) : x.length > 1 && isW(x.at(-1)) && x.at(-2).v !== '.' ? x.slice(0, -1) : x; return y.length ? q.slice(y[0].p, end(y.at(-1))) : ''; }); }

/* ---------- meaning of one word, with alternatives ---------- */
function info(q, pos) {
  const F = scan(q), T = F.T, i = T.findIndex(t => pos >= t.p && pos < end(t)); if (i < 0) return null; const t = T[i], src = vis(t.sc), I = { p: t.p, n: t.v.length, v: t.v, i, T, src, F };
  if (t.t === 'kw' && T[i - 1]?.v !== '.') { I.k = 'kw'; if (kw(t, 'by')) I.v = T[i - 1]?.v || 'by'; return I; }
  if (t.t === 'op') { if (CMP.has(t.v) || /^(\|\||[-+*\/%])$/.test(t.v)) { I.k = 'op'; I.lhs = CMP.has(t.v) ? lhs(T, i, src) : null; return I; } return null; }
  if (t.t === 'num' || t.t === 'str') {
    I.k = t.t; if (kw(T[i - 1], 'top')) I.as = 'top'; const f = t.fr, l = f?.list ? T.findIndex(x => x.p === f.p) - 1 : CMP.has(T[i - 1]?.v) || kw(T[i - 1], 'like') ? i - 1 : -1; if (l >= 0) { I.lhs = lhs(T, l, src); I.like = kw(T[i - 1], 'like'); } if (f?.fn) { I.fn = FNL.get(low(f.fn)); I.arg = 0; for (let j = T.findIndex(x => x.p === f.p) + 1; j < i; j++) if (T[j].v === ',' && T[j].fr === f) I.arg++; } I.status = isStatus(I.lhs); return I;
  }
  if (!isW(t) && t.t !== 'kw') return null;
  if (T[i + 1]?.v === '(' && FNL.has(low(t.v))) { I.k = 'fn'; I.f = FNL.get(low(t.v)); return I; }
  for (const s of t.sc.src) { if (s.p0 != null && t.p >= s.p0 && t.p < s.p1) { I.k = 'ent'; I.s = s; I.e = s.e; I.p = s.p0; I.n = s.p1 - s.p0; I.v = s.n; return I; } if (s.ap === t.p) { I.k = 'alias'; I.s = s; I.e = s.e; return I; } }
  if (kw(T[i - 1], 'as') || t.cl === 'select' && T[i - 1] && T[i - 1].v !== '.' && (isW(T[i - 1]) || T[i - 1].v === ')')) { I.k = 'out'; return I; }
  let a = chain(T, i); I.at = a; const r = resolve(src, names(T, a)); if (!r) { if (outs(t.sc).some(n => low(n) === low(t.v))) I.k = 'out'; else I.k = 'unk'; return I; }
  if (r.alias) { const o = T[i + 1]?.v === '.'; I.k = 'alias'; I.s = r.src; I.e = r.e; if (!o && outs(t.sc).some(n => low(n) === low(t.v))) I.k = 'out'; return I; }
  if (r.nav) { I.k = 'nav'; I.e = r.e; return I; } if (!r.e) { I.k = 'out'; return I; } I.k = 'col'; Object.assign(I, { e: r.e, c: r.c, ty: r.t, s: r.src }); return I;
}
const FA = [['Count', 'Sum', 'Avg', 'Min', 'Max'], ['AddMinute', 'AddHour', 'AddDay', 'AddWeek', 'AddMonth', 'AddYear'], ['MinuteDiff', 'HourDiff', 'DayDiff', 'WeekDiff', 'MonthDiff'], ['GetUtcDate', 'GetDate'], ['ToLocal', 'ToUtc'], ['ToUpper', 'ToLower'], ['Round', 'Floor', 'Ceiling', 'Abs'], ['Year', 'QuarterOfYear', 'Month', 'Week', 'Day', 'WeekDay', 'Hour', 'Minute']];
const PRIME = 'caption name displayname status ipaddress vendor machinetype cpuload percentmemoryused percentused responsetime percentloss observationtimestamp eventtime triggereddatetime message severity location dns sysname lastboot entitycaption nodeid interfacename interfacealias inpercentutil outpercentutil volumepercentused volumesize'.split(' '), prime = c => PRIME.indexOf(low(c));
const words = c => (c.match(/[A-Z]{2,}(?![a-z])|[A-Z]?[a-z]+|\d+/g) || [c]).map(low);
const bad = q => SWQL.lint(q).filter(x => x.l !== 'info').length;
// Alternatives are offered only when the query stays at least as correct with them.
function alts(q, I, opt = {}) {
  const know = opt.know || (() => false), base = bad(q), put = (t, p = I.p, n = I.n) => q.slice(0, p) + t + q.slice(p + n), R = [], T = I.T, t = T[I.i];
  const add = (x, o = {}) => { if (R.length >= (o.max || 6)) return; let y = put(x.t, x.p, x.n); if (o.chk !== false && bad(y) > base) { y = null; if (I.at) { const w = low(q.slice(T[I.at[0]].p, end(T[I.at.at(-1)]))), hits = T.filter((z, i) => { if (low(z.v) !== low(I.v) || z.sc !== t.sc) return false; const c = chain(T, i); return low(q.slice(T[c[0]].p, end(T[c.at(-1)]))) === w; }); if (hits.length > 1) { y = q; for (const h of hits.slice().reverse()) y = y.slice(0, h.p) + x.t + y.slice(end(h)); if (bad(y) > base) y = null; } } } if (y) R.push({ l: x.l || x.t, h: x.h, d: x.d || '', q: y, c: (x.p ?? I.p) + x.t.length }); };
  if (I.k === 'col') { const st = /status$/i.test(I.c), W = words(I.c).filter(w => w !== 'id'), f = fam(I.ty), key_ = /id$/i.test(I.c); Object.entries(S[I.e].p).filter(([c, y]) => c !== I.c && fam(y) === f && /id$/i.test(c) === key_).map(([c]) => [c, words(c).filter(w => W.includes(w)).length * 2 + (prime(c) >= 0 && !key_ && !st ? 1.5 : 0)]).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(([c]) => add({ t: id(c), l: c, h: `col:${I.e}|${c}` })); }
  if (I.k === 'fn') (FA.find(a => a.includes(I.f)) || []).filter(f => f !== I.f).forEach(f => add({ t: f, h: 'fn:' + f }));
  if (I.k === 'ent' && I.e) { const use = new Set(); T.forEach((z, i) => { if (!isW(z) || T[i + 1]?.v === '.' ) return; const r = resolve(I.src, names(T, chain(T, i))); if (r?.src === I.s && r.c && r.e === I.e) use.add(r.c); }); const m = I.e.split('.').slice(0, -1).join('.'), W = words(short(I.e)); Object.keys(S).filter(e => e !== I.e && use.size && [...use].every(c => key(S[e].p, c))).map(e => [e, (know(e) ? 3 : 0) + (e.startsWith(m + '.') ? 1 : 0) + (words(short(e)).filter(w => W.includes(w)).length * 1.5 || -9) + (/^(System|Metadata|Cortex)/.test(e) ? -4 : 0)]).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([e]) => { if (I.s.al) add({ t: e, h: 'ent:' + e }, { max: 5 }); }); }
  if (I.k === 'kw') {
    const v = low(t.v), n = T[I.i + 1], b = T[I.i - 1], J = ['INNER', 'LEFT', 'RIGHT'];
    if (['inner', 'left', 'right', 'full'].includes(v)) J.filter(x => low(x) !== v).forEach(x => add({ t: x, l: x + ' JOIN', h: 'kw:' + low(x), ...(kw(n, 'outer') && x === 'INNER' ? { n: end(n) - I.p } : {}) }));
    if (v === 'join' && kw(b, 'inner', 'left', 'right')) J.filter(x => low(x) !== low(b.v)).forEach(x => add({ t: x, l: x + ' JOIN', p: b.p, n: b.v.length, h: 'kw:' + low(x) })); else if (v === 'join' && !kw(b, 'outer', 'full')) ['LEFT', 'RIGHT'].forEach(x => add({ t: x + ' JOIN', h: 'kw:' + low(x) }));
    if (v === 'and' && !T.slice(Math.max(0, I.i - 4), I.i).some(x => kw(x, 'between'))) add({ t: 'OR', h: 'kw:or' }); if (v === 'or') add({ t: 'AND', h: 'kw:and' }); if (v === 'asc') add({ t: 'DESC', h: 'kw:desc' }); if (v === 'desc') add({ t: 'ASC', h: 'kw:asc' }); if (v === 'union') kw(n, 'all') ? add({ t: 'UNION', n: end(n) - I.p, h: 'kw:union' }) : add({ t: 'UNION ALL', h: 'kw:all' }); if (v === 'distinct') add({ t: '', l: 'بدون DISTINCT', n: I.n + 1 });
    if (v === 'select' && !kw(n, 'top', 'distinct')) { add({ t: 'SELECT TOP 10', h: 'kw:top' }); add({ t: 'SELECT DISTINCT', h: 'kw:distinct' }); }
  }
  if (I.k === 'op' && CMP.has(t.v)) { const f = fam(I.lhs?.t), L = f === 'bool' || f === 'text' ? ['=', '<>'] : isStatus(I.lhs) || t.cl === 'on' ? ['=', '<>'] : ['=', '<>', '>', '>=', '<', '<=']; L.filter(x => x !== t.v && !(t.v === '!=' && x === '<>')).forEach(x => add({ t: x, h: 'op:' + x })); }
  if (I.k === 'num') { const L = I.as === 'top' ? [5, 10, 20, 50, 100] : I.status ? SWQL.vals(I.lhs.e, I.lhs.c).L.map(x => x[0]) : /^Add/.test(I.fn || '') && I.arg === (I.fn === 'AddDate' ? 1 : 0) ? { AddHour: [1, 6, 12, 24, 72], AddMinute: [5, 15, 30, 60] }[I.fn] || (I.fn === 'AddDay' ? [1, 7, 14, 30, 90] : [1, 2, 3, 6, 12]) : []; L.filter(x => x !== +t.v).forEach(x => add({ t: String(x), l: I.status ? `${x} ${SWQL.vals(I.lhs.e, I.lhs.c).m.get(x)}` : String(x), h: I.status ? `st:${I.lhs.e}|${I.lhs.c}|${x}` : '' })); }
  if (I.k === 'str') { const u = I.fn && UF.has(low(I.fn)) && I.arg === 0; if (u) UNITS.filter(x => x !== low(t.v.slice(1, -1))).forEach(x => add({ t: `'${x}'`, l: x, d: UN[x] }));
    if (/^'(true|false)'$/i.test(t.v)) { const x = /true/i.test(t.v) ? "'FALSE'" : "'TRUE'"; add({ t: x }); }
    if (I.like && t.v.length > 2) { const c = t.v.slice(1, -1).replace(/^%|%$/g, ''); if (c) [[`'%${c}%'`, 'يحتوي على النص'], [`'${c}%'`, 'يبدأ بالنص'], [`'%${c}'`, 'ينتهي بالنص']].filter(x => x[0] !== t.v).forEach(([x, d]) => add({ t: x, d })); } }
  return R;
}
return { srcs: q => { const s = scan(q).all[0]; return s ? vis(s) : []; }, sizes, toUnit, unitOf, complete, info, alts, sig, scan, UN, fam, plains: q => plain(scan(q).all[0], q), cells: q => itemsOf(scan(q).all[0], 'select') };
})();
if (typeof module !== 'undefined') module.exports = SENSE;
