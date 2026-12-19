// Phase 4: Quantera Terminal (preview). A workspace of 1, 2 or 4 panels, each running one module:
// HOME, EQUITY, NEWS, COMPARE, CALENDAR or FILINGS. Layouts and panels are saved in this browser.
// Not public: it opens only after #/terminal/preview turns the preview on, until the market-data
// licensing review is done. Every number comes from Quantera's own API and names its source.

declare const QCP_PAGES: [string, string, string, string][];

type Mod = 'home' | 'equity' | 'news' | 'compare' | 'calendar' | 'filings';
type Panel = { m: Mod; s: string };
type State = { layout: 1 | 2 | 4; panels: Panel[] };

const KEY = 'q_term';
const FLAG = 'q_term_preview';
const MODS: Record<Mod, [string, string, string]> = {
  home: ['HOME', 'Markets at a glance', ''],
  equity: ['EQUITY', 'One company: price, size and valuation', 'AAPL'],
  news: ['NEWS', 'Latest headlines, for the market or a company', ''],
  compare: ['COMPARE', 'Up to 4 companies side by side', 'AAPL,MSFT'],
  calendar: ['CALENDAR', 'Upcoming earnings reports', ''],
  filings: ['FILINGS', 'Recent SEC filings for a company', 'AAPL'],
};
const PRESETS: Record<string, State> = {
  student: { layout: 2, panels: [{ m: 'home', s: '' }, { m: 'equity', s: 'AAPL' }, { m: 'news', s: '' }, { m: 'calendar', s: '' }] },
  pro: { layout: 4, panels: [{ m: 'equity', s: 'NVDA' }, { m: 'news', s: 'NVDA' }, { m: 'filings', s: 'NVDA' }, { m: 'compare', s: 'NVDA,AMD,AVGO' }] },
};
const TICK = /^\^?[A-Z0-9.=\-]{1,20}$/;

let st: State = PRESETS.pro;
const seq: number[] = [0, 0, 0, 0];

const previewOn = (): boolean => { try { return localStorage.getItem(FLAG) === '1'; } catch { return false; } };
const clone = (s: State): State => ({ layout: s.layout, panels: s.panels.map(p => ({ ...p })) });

function loadState(): State {
  const s = LS<State | null>(KEY, null);
  if (s && [1, 2, 4].includes(s.layout) && Array.isArray(s.panels) && s.panels.length === 4 && s.panels.every(p => p && p.m in MODS && typeof p.s === 'string')) return s;
  return clone(isStudent() ? PRESETS.student : PRESETS.pro);
}
declare const isSimple: undefined | (() => boolean);
function isStudent(): boolean { try { return typeof isSimple === 'function' && isSimple(); } catch { return false; } }
const save = () => SS(KEY, st);

// ----- formatting
const pct = (x: unknown) => (typeof x === 'number' && isFinite(x) ? `<span class="${x > 0 ? 'up' : x < 0 ? 'dn' : ''}">${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(2)}%</span>` : '—');
const num = (x: unknown, d = 2) => (typeof x === 'number' && isFinite(x) ? fmt(x, d) : '—');
const big = (x: unknown) => {
  if (typeof x !== 'number' || !isFinite(x)) return '—';
  const a = Math.abs(x);
  return a >= 1e12 ? '$' + (x / 1e12).toFixed(2) + 'T' : a >= 1e9 ? '$' + (x / 1e9).toFixed(1) + 'B' : a >= 1e6 ? '$' + (x / 1e6).toFixed(0) + 'M' : '$' + fmt(x, 0);
};
const ratio = (x: unknown) => (typeof x === 'number' && isFinite(x) ? (x * 100).toFixed(Math.abs(x) < 0.01 ? 2 : 1) + '%' : '—');
const src = (s: unknown) => `<p class="qtm-src">Source: ${esc(s || 'Quantera API')}</p>`;
const link = (sym: string) => `<a href="#/asset/${encodeURIComponent(sym)}">${esc(sym)}</a>`;
const ago = (t: unknown) => {
  const d = typeof t === 'number' ? new Date(t > 1e12 ? t : t * 1000) : new Date(String(t || ''));
  if (isNaN(+d)) return '';
  const m = Math.round((Date.now() - +d) / 60000);
  return m < 60 ? `${Math.max(1, m)}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
function spark(v: number[], label: string, dates?: string[]): string {
  const p = v.filter(x => typeof x === 'number' && isFinite(x));
  if (p.length < 2) return '';
  if (dates && dates.length === p.length) return linked(p, dates, label);
  const lo = Math.min(...p), hi = Math.max(...p), W = 240, H = 48;
  const pts = p.map((x, i) => `${((i / (p.length - 1)) * W).toFixed(1)},${(H - 2 - ((x - lo) / (hi - lo || 1)) * (H - 4)).toFixed(1)}`).join(' ');
  return `<svg class="qtm-sp ${p[p.length - 1] >= p[0] ? 'u' : 'd'}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><polyline points="${pts}" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}

// A price line that shares a crosshair with every other linked line in the Terminal: point at (or arrow through) a
// date on one, and each shows its own close for that date. Dates and closes come from the panel's own daily history.
function linked(p: number[], d: string[], label: string): string {
  const lo = Math.min(...p), hi = Math.max(...p), W = 240, H = 48;
  const pts = p.map((x, i) => `${((i / (p.length - 1)) * W).toFixed(1)},${(H - 2 - ((x - lo) / (hi - lo || 1)) * (H - 4)).toFixed(1)}`).join(' ');
  return `<div class="qtm-spw"><svg class="qtm-sp qtm-lk ${p[p.length - 1] >= p[0] ? 'u' : 'd'}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" tabindex="0" aria-label="${esc(label)}. Use left and right arrows to read closes by date; other price lines follow." data-d="${esc(d.join(','))}" data-v="${esc(p.join(','))}"><polyline points="${pts}" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke"/><line class="qtm-x" x1="0" x2="0" y1="0" y2="${H}" vector-effect="non-scaling-stroke" visibility="hidden"/></svg><div class="qtm-xr" aria-live="polite"></div></div>`;
}
let xIdx: string | null = null;
function cross(date: string | null): void {
  xIdx = date;
  document.querySelectorAll<SVGSVGElement>('#m .qtm .qtm-lk').forEach(svg => {
    const d = (svg.dataset.d || '').split(','), v = (svg.dataset.v || '').split(',').map(Number), ln = svg.querySelector('.qtm-x'), out = svg.parentElement?.querySelector('.qtm-xr');
    let i = -1;
    if (date) for (let k = d.length - 1; k >= 0; k--) if (d[k] <= date) { i = k; break; }
    if (!ln || !out) return;
    if (i < 0) { ln.setAttribute('visibility', 'hidden'); out.textContent = date ? 'No close on or before ' + date : ''; return; }
    const x = ((i / (d.length - 1)) * 240).toFixed(1);
    ln.setAttribute('x1', x); ln.setAttribute('x2', x); ln.setAttribute('visibility', 'visible');
    out.textContent = `${d[i]} close ${num(v[i])}${d[i] !== date ? ' (last before ' + date + ')' : ''}`;
  });
}

// ----- modules: each returns HTML for the panel body
const R: Record<Mod, (s: string) => Promise<string>> = {
  async home() {
    const { ok, b } = await jf('/api/markets');
    if (!ok) throw 0;
    const ix = (b.indices || []).slice(0, 4);
    const mv = b.movers || {};
    const row = (x: any) => `<tr><th scope="row">${link(x.symbol)}</th><td>${num(x.price)}</td><td>${pct(x.changePct)}</td></tr>`;
    return `<div class="qtm-ix">${ix
      .map((x: any) => `<div><b>${esc(x.symbol)}</b><span>${num(x.price)}</span>${pct(x.changePct)}${spark(x.spark || [], `${x.symbol} closes, last 30 days`)}</div>`)
      .join('')}</div>
<div class="qtm-2"><table><caption>Top gainers · ${esc(mv.universe || '')}</caption><thead><tr><th scope="col">Symbol</th><th scope="col">Price</th><th scope="col">Day</th></tr></thead><tbody>${(mv.gainers || []).slice(0, 5).map(row).join('')}</tbody></table>
<table><caption>Top losers</caption><thead><tr><th scope="col">Symbol</th><th scope="col">Price</th><th scope="col">Day</th></tr></thead><tbody>${(mv.losers || []).slice(0, 5).map(row).join('')}</tbody></table></div>
${src(`${ix[0]?.source || 'market-data provider'}, as of ${ix[0]?.asOf || b.updated || 'latest close'}. Index funds stand in for indices.`)}`;
  },
  async equity(s) {
    const [q, o, h] = await Promise.all([
      jf('/api/quote?symbol=' + encodeURIComponent(s)),
      jf('/api/overview?symbol=' + encodeURIComponent(s)).catch(() => ({ ok: false, b: {} })),
      jf('/api/history?symbol=' + encodeURIComponent(s)).catch(() => ({ ok: false, b: {} })),
    ]);
    if (!q.ok) throw 0;
    const Q = q.b, O = o.ok ? o.b : {}, bars = h.ok && Array.isArray(h.b.bars) ? h.b.bars : [];
    const last = bars.slice(-126), c = last.map((x: any) => x.c), cd = last.map((x: any) => String(x.t || '').slice(0, 10));
    const kv: [string, string][] = [
      ['Market cap', big(O.marketCap)], ['P/E (trailing)', num(O.pe, 1)], ['Beta', num(O.beta, 2)], ['Dividend yield', ratio(O.dividendYield)],
      ['52-week high', num(O.high52)], ['52-week low', num(O.low52)], ['Revenue growth (yr)', ratio(O.revenueGrowthYoY)], ['Profit margin', ratio(O.profitMargin)],
    ];
    return `<div class="qtm-hd"><div><b>${esc(O.name || s)}</b><small>${esc([s, O.exchange, O.sector].filter(Boolean).join(' · '))}</small></div><div class="qtm-px">${num(Q.price)} ${pct(Q.changePct)}</div></div>
${spark(c, `${s} daily closes, last ${c.length} trading days`, cd.every((x: string) => /^\d{4}-\d\d-\d\d$/.test(x)) ? cd : undefined)}
<dl class="qtm-kv">${kv.map(k => `<div><dt>${k[0]}</dt><dd>${k[1]}</dd></div>`).join('')}</dl>
<p><a href="#/asset/${encodeURIComponent(s)}">Open full page with chart, financials and filings →</a></p>
${src(`price ${Q.source || '—'} (${Q.asOf || 'latest'}); profile ${O.source || 'company data provider'}; chart ${h.ok ? h.b.source || '—' : 'unavailable'}`)}`;
  },
  async news(s) {
    const { ok, b } = await jf('/api/news?limit=12' + (s ? '&symbols=' + encodeURIComponent(s) : ''));
    if (!ok) throw 0;
    const a = (b.articles || []).slice(0, 12);
    if (!a.length) return '<p class="mu">No headlines right now.</p>';
    return `<ul class="qtm-news">${a
      .map((x: any) => `<li><a href="${esc(safeHref(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><small>${esc(x.source || '')}${ago(x.time ?? x.datetime ?? x.published) ? ' · ' + ago(x.time ?? x.datetime ?? x.published) + ' ago' : ''}</small></li>`)
      .join('')}</ul>${src('each headline’s publisher, collected by Quantera. Headlines are not advice.')}`;
  },
  async compare(s) {
    const L = [...new Set(s.split(/[,\s]+/).map(x => x.trim().toUpperCase()).filter(x => TICK.test(x)))].slice(0, 4);
    if (L.length < 2) return '<p class="mu">Type 2 to 4 tickers, like <b>AAPL,MSFT</b>.</p>';
    const [q, ...ov] = await Promise.all([jf('/api/quotes?symbols=' + L.map(encodeURIComponent).join(',')), ...L.map(x => jf('/api/overview?symbol=' + encodeURIComponent(x)).catch(() => ({ ok: false, b: {} })))]);
    if (!q.ok) throw 0;
    const Q: Record<string, any> = {};
    for (const x of q.b.quotes || []) Q[x.symbol] = x;
    const O = ov.map(o => (o.ok ? o.b : {}));
    const rows: [string, (i: number) => string][] = [
      ['Price', i => num(Q[L[i]]?.price)], ['Day', i => pct(Q[L[i]]?.changePct)], ['Market cap', i => big(O[i].marketCap)], ['P/E', i => num(O[i].pe, 1)],
      ['Profit margin', i => ratio(O[i].profitMargin)], ['Revenue growth', i => ratio(O[i].revenueGrowthYoY)], ['Beta', i => num(O[i].beta, 2)],
    ];
    return `<div class="qtm-tw"><table><caption class="vh">Comparison of ${esc(L.join(', '))}</caption><thead><tr><th scope="col"><span class="vh">Measure</span></th>${L.map(x => `<th scope="col">${link(x)}</th>`).join('')}</tr></thead><tbody>${rows
      .map(r => `<tr><th scope="row">${r[0]}</th>${L.map((_, i) => `<td>${r[1](i)}</td>`).join('')}</tr>`)
      .join('')}</tbody></table></div>${src(`prices ${(q.b.quotes || [])[0]?.source || '—'}; company figures ${O.find(o => o.source)?.source || 'company data provider'}, last 12 months`)}`;
  },
  async calendar(s) {
    const { ok, b } = await jf('/api/calendar?type=earnings');
    if (!ok) throw 0;
    const f = s.toUpperCase();
    const it = (b.items || []).filter((x: any) => !f || x.symbol === f).slice(0, 14);
    if (!it.length) return `<p class="mu">${f ? `No earnings date for ${esc(f)} in the next two weeks.` : 'No upcoming reports.'}</p>`;
    return `<table><caption class="vh">Upcoming earnings</caption><thead><tr><th scope="col">Date</th><th scope="col">Company</th><th scope="col">EPS estimate</th></tr></thead><tbody>${it
      .map((x: any) => `<tr><td>${esc(x.date)}</td><th scope="row">${link(x.symbol)} <small class="mu">${esc(x.name || '')}</small></th><td>${num(x.estimate)}</td></tr>`)
      .join('')}</tbody></table>${src(`${b.source || 'market-data provider'}. Estimates are analysts’ forecasts, and dates can change.`)}`;
  },
  async filings(s) {
    const { ok, b } = await jf('/api/filings?symbol=' + encodeURIComponent(s));
    if (!ok) throw 0;
    const f = (b.filings || []).slice(0, 12);
    return `<p class="mu" style="margin:0 0 6px">${esc(b.name || s)}${b.insiderFilings90d != null ? ` · ${esc(b.insiderFilings90d)} insider filings in 90 days` : ''}</p><table><caption class="vh">Recent SEC filings for ${esc(s)}</caption><thead><tr><th scope="col">Filed</th><th scope="col">Form</th><th scope="col">What it is</th></tr></thead><tbody>${f
      .map((x: any) => `<tr><td>${esc(x.date)}</td><th scope="row"><a href="${esc(safeHref(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.form)}</a></th><td>${esc(x.label)}</td></tr>`)
      .join('')}</tbody></table>${src('SEC EDGAR (sec.gov)')}`;
  },
};

async function fill(i: number): Promise<void> {
  const body = document.getElementById('qtm-b' + i);
  if (!body) return;
  const p = st.panels[i], my = ++seq[i];
  const need = MODS[p.m][2];
  if (need && !p.s) { body.innerHTML = `<p class="mu">Type a ticker in the command box, like <b>${MODS[p.m][0]} ${need}</b>.</p>`; return; }
  if (!QLIVE.market) { body.innerHTML = '<p class="mu">Live data is unavailable right now.</p>'; return; }
  body.setAttribute('aria-busy', 'true');
  body.innerHTML = '<p class="mu">Loading…</p>';
  let h: string;
  try { h = await R[p.m](p.s); } catch { h = `<p class="mu">Could not load ${esc(MODS[p.m][0])}${p.s ? ' ' + esc(p.s) : ''}. Check the ticker or try again soon.</p>`; }
  if (my !== seq[i] || !document.getElementById('qtm-b' + i)) return;
  body.innerHTML = h;
  body.removeAttribute('aria-busy');
}

// "equity msft", "news", "compare aapl msft", or just "MSFT" (keeps the module and changes the ticker)
function parse(cmd: string, cur: Panel): Panel | null {
  const w = cmd.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return null;
  const m = (Object.keys(MODS) as Mod[]).find(k => k === w[0].toLowerCase() || MODS[k][0] === w[0].toUpperCase());
  if (m) return { m, s: w.slice(1).join(m === 'compare' ? ',' : '').toUpperCase() };
  if (cur.m === 'compare') {
    const add = w.join(',').toUpperCase().split(',').filter(x => TICK.test(x));
    if (!add.length) return null;
    // One ticker adds to the comparison (oldest drops out after 4); several replace it
    const L = add.length > 1 ? add : [...cur.s.split(',').filter(x => x && x !== add[0]), add[0]].slice(-4);
    return { m: 'compare', s: L.join(',') };
  }
  const s = w.join('').toUpperCase();
  return cur.m === 'home' || !TICK.test(s) ? null : { m: cur.m, s };
}

function panelHtml(i: number): string {
  const p = st.panels[i];
  return `<section class="qtm-p" aria-labelledby="qtm-h${i}">
<form class="qtm-c" data-i="${i}"><h3 id="qtm-h${i}"><span${p.m === 'equity' && p.s ? ' class="vh"' : ''}>${MODS[p.m][0]}</span>${p.s ? ' ' + esc(p.s) : ''}</h3>
<label class="vh" for="qtm-in${i}">Command for panel ${i + 1}</label><input id="qtm-in${i}" type="text" autocomplete="off" spellcheck="false" placeholder="Command, e.g. ${p.m === 'compare' ? 'COMPARE KO PEP' : p.m === 'home' ? 'NEWS' : `${MODS[p.m][0]} MSFT`}" aria-describedby="qtm-help">
<select data-i="${i}" aria-label="Module for panel ${i + 1}">${(Object.keys(MODS) as Mod[]).map(k => `<option value="${k}" ${k === p.m ? 'selected' : ''}>${MODS[k][0]}</option>`).join('')}</select></form>
<div class="qtm-b" id="qtm-b${i}" aria-live="polite"></div></section>`;
}

function paint(): void {
  const m = document.getElementById('m');
  if (!m) return;
  m.innerHTML = `<div class="qtm">
<div class="qtm-pv" role="note"><b>Preview.</b> The Terminal is not public yet: market-data licenses are under review. Data is delayed and for learning only, not advice. <button type="button" class="chip" data-a="off">Turn preview off</button></div>
<div class="qtm-bar"><div role="group" aria-label="Layout">${([1, 2, 4] as const).map(n => `<button type="button" class="chip ${st.layout === n ? 'on' : ''}" data-l="${n}" aria-pressed="${st.layout === n}">${n === 1 ? 'One panel' : n === 2 ? 'Two panels' : 'Four panels'}</button>`).join('')}</div>
<div role="group" aria-label="Presets"><button type="button" class="chip" data-p="student">Student preset</button><button type="button" class="chip" data-p="pro">Professional preset</button></div></div>
<p class="vh" id="qtm-help">Type a module and ticker, like EQUITY MSFT, NEWS, COMPARE AAPL MSFT, CALENDAR or FILINGS KO. A ticker alone keeps the module. Press Enter to run.</p>
<div class="qtm-g l${st.layout}">${st.panels.slice(0, st.layout).map((_, i) => panelHtml(i)).join('')}</div>
<p class="qtm-tip mu">Type <b>EQUITY MSFT</b>, <b>NEWS</b>, <b>COMPARE AAPL MSFT</b>, <b>CALENDAR</b> or <b>FILINGS KO</b> in a panel. Press <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> to jump anywhere.</p></div>`;
  for (let i = 0; i < st.layout; i++) fill(i);
}

function wire(): void {
  const m = document.getElementById('m');
  if (!m || m.dataset.qtm) return;
  m.dataset.qtm = '1';
  const on = (fn: (e: Event) => void) => (e: Event) => { if (document.querySelector('#m .qtm')) fn(e); };
  m.addEventListener('submit', on(e => {
    const f = (e.target as HTMLElement).closest('.qtm-c') as HTMLFormElement | null;
    if (!f) return;
    e.preventDefault();
    const i = +(f.dataset.i || 0), inp = f.querySelector('input') as HTMLInputElement;
    const p = parse(inp.value, st.panels[i]);
    if (!p) { qtoast('Try a command like EQUITY MSFT, NEWS or COMPARE AAPL MSFT.'); return; }
    st.panels[i] = p; save(); track('term_cmd_' + p.m);
    const sec = f.closest('.qtm-p') as HTMLElement;
    sec.outerHTML = panelHtml(i);
    fill(i);
    (document.getElementById('qtm-in' + i) as HTMLInputElement | null)?.focus();
  }));
  m.addEventListener('change', on(e => {
    const s = e.target as HTMLSelectElement;
    if (!s.matches('.qtm-c select')) return;
    const i = +(s.dataset.i || 0), mod = s.value as Mod;
    st.panels[i] = { m: mod, s: MODS[mod][2] && !st.panels[i].s ? MODS[mod][2] : mod === 'home' ? '' : st.panels[i].s };
    save();
    (s.closest('.qtm-p') as HTMLElement).outerHTML = panelHtml(i);
    fill(i);
    (document.querySelector(`.qtm-c[data-i="${i}"] select`) as HTMLElement | null)?.focus();
  }));
  const at = (svg: SVGSVGElement, i: number) => { const d = (svg.dataset.d || '').split(','); return d[Math.max(0, Math.min(d.length - 1, i))]; };
  const idxOf = (svg: SVGSVGElement) => { const d = (svg.dataset.d || '').split(','); if (!xIdx) return d.length - 1; let i = d.length - 1; while (i > 0 && d[i] > xIdx) i--; return i; };
  m.addEventListener('pointermove', on(e => {
    const svg = (e.target as Element).closest?.('.qtm-lk') as SVGSVGElement | null;
    if (!svg) return;
    const r = svg.getBoundingClientRect(), n = (svg.dataset.d || '').split(',').length, pe = e as PointerEvent;
    cross(at(svg, Math.round(((pe.clientX - r.left) / r.width) * (n - 1))));
  }));
  m.addEventListener('pointerout', on(e => { if ((e.target as Element).closest?.('.qtm-lk') && !((e as PointerEvent).relatedTarget as Element | null)?.closest?.('.qtm-lk') && !document.activeElement?.matches('.qtm-lk')) cross(null); }));
  m.addEventListener('keydown', on(e => {
    const svg = (e.target as Element).closest?.('.qtm-lk') as SVGSVGElement | null, k = (e as KeyboardEvent).key;
    if (!svg) return;
    const n = (svg.dataset.d || '').split(',').length;
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -21, PageDown: 21, Home: -n, End: n };
    if (k === 'Escape') { cross(null); return; }
    if (!(k in step)) return;
    e.preventDefault(); cross(at(svg, idxOf(svg) + step[k]));
  }));
  m.addEventListener('focusout', on(e => { if ((e.target as Element).closest?.('.qtm-lk') && !(e as FocusEvent).relatedTarget) cross(null); }));
  m.addEventListener('click', on(e => {
    const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!t) return;
    if (t.dataset.l) { st.layout = +t.dataset.l as 1 | 2 | 4; save(); paint(); (document.querySelector(`.qtm-bar [data-l="${st.layout}"]`) as HTMLElement | null)?.focus(); }
    else if (t.dataset.p) { st = clone(PRESETS[t.dataset.p]); save(); track('term_preset_' + t.dataset.p); paint(); qtoast(`${t.dataset.p === 'student' ? 'Student' : 'Professional'} preset loaded.`); }
    else if (t.dataset.a === 'off') { try { localStorage.removeItem(FLAG); } catch { /* ignore */ } go('#/markets'); }
  }));
}

function page(arg?: string): void {
  if (arg === 'preview') { try { localStorage.setItem(FLAG, '1'); } catch { /* ignore */ } addPalette(); history.replaceState(null, '', '#/terminal'); }
  else if (!previewOn()) { go('#/trade'); return; }
  st = loadState();
  track('view_terminal');
  wire();
  paint();
}

function addPalette(): void {
  if (previewOn() && Array.isArray(QCP_PAGES) && !QCP_PAGES.some(p => p[0] === 'terminal')) QCP_PAGES.push(['terminal', 'Terminal (preview)', 'Panels for prices, news, filings and earnings', '▦']);
}

const CSS = `.qtm-pv{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 14px;border:1px solid var(--ln);border-left:3px solid var(--amef,var(--ac));border-radius:10px;font-size:13px;margin:0 0 12px}
.qtm-bar{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin:0 0 12px}.qtm-bar>div{display:flex;flex-wrap:wrap;gap:6px}
.qtm-g{display:grid;gap:12px}.qtm-g.l2,.qtm-g.l4{grid-template-columns:repeat(2,minmax(0,1fr))}
@media (max-width:860px){.qtm-g.l2,.qtm-g.l4{grid-template-columns:minmax(0,1fr)}}
.qtm-p{border:1px solid var(--ln);border-radius:12px;background:var(--s1);display:flex;flex-direction:column;min-height:240px;min-width:0}
.qtm-c{display:flex;gap:6px;align-items:center;padding:8px 10px;border-bottom:1px solid var(--ln)}
.qtm-c h3{margin:0 6px 0 0;font-size:13px;font-weight:600;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:45%}.qtm-c{min-width:0}.qtm-c h3 span{color:var(--ame,var(--ac))}
.qtm-c input{flex:1;min-width:0;font-size:13px;padding:6px 8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;text-transform:uppercase}
.qtm-c select{font-size:12px;padding:5px 6px}
.qtm-b{position:relative;padding:10px 12px;overflow:auto;max-height:460px;font-size:13px}
.qtm table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.qtm caption{text-align:left;color:var(--mu);font-size:12px;padding:0 0 4px}
.qtm th,.qtm td{padding:5px 6px;border-top:1px solid var(--ln);text-align:right;font-weight:400}.qtm th[scope=row],.qtm thead th:first-child{text-align:left}
.qtm thead th{color:var(--mu);font-size:12px;border-top:0}
.qtm .up{color:var(--up)}.qtm .dn{color:var(--dn)}
.qtm-src{font-size:11px;color:var(--mu);margin:8px 0 0}
.qtm-ix{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:0 0 8px}.qtm-ix>div{display:flex;flex-direction:column;gap:2px;padding:8px;border:1px solid var(--ln);border-radius:8px}
.qtm-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.qtm-sp{width:100%;height:48px;display:block;margin:4px 0}.qtm-lk{cursor:crosshair;touch-action:pan-y}.qtm-lk:focus-visible{outline:2px solid var(--ac);outline-offset:2px}.qtm-x{stroke:var(--mu);stroke-width:1;stroke-dasharray:3 3}.qtm-xr{font-size:12px;color:var(--mu);min-height:16px;font-variant-numeric:tabular-nums}.qtm-sp.u{stroke:var(--up)}.qtm-sp.d{stroke:var(--dn)}
.qtm-hd{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.qtm-hd small{display:block;color:var(--mu)}.qtm-px{font-size:18px;font-variant-numeric:tabular-nums;white-space:nowrap}
.qtm-kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px 12px;margin:8px 0}.qtm-kv dt{color:var(--mu);font-size:11px}.qtm-kv dd{margin:0;font-variant-numeric:tabular-nums}
.qtm-news{list-style:none;margin:0;padding:0}.qtm-news li{padding:6px 0;border-top:1px solid var(--ln)}.qtm-news li:first-child{border-top:0}.qtm-news small{display:block;color:var(--mu)}
.qtm-tw{position:relative;overflow-x:auto}.qtm-tip{font-size:12px;margin:12px 0 0}.qtm a{color:var(--sap,var(--ac))}`;

export function initTerminal(): void {
  document.head.insertAdjacentHTML('beforeend', `<style id="qtm-css">${CSS}</style>`);
  PAGES.terminal = (a?: string) => page(a);
  TT.terminal = ['Terminal', 'Preview: panels for prices, news, filings and earnings.'];
  (HUB as Record<string, string>).terminal = 'trade';
  addPalette();
}
