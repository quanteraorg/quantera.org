// The homepage (Dec 2026 roadmap, step 4): five sections. app.js draws the page at once (PAGES.home, so the headline and
// the search are there before any data); this fills in the search suggestions, the move of the week, the latest three
// studies with a small chart each, and the email sign-up.
import { library } from './library';
import { newsletterForm } from './home';
import { bars } from './reaction';
import { lineChart } from './minichart';

interface Bar { t: string; c: number }
interface Move { headline: string; day0: string; symbol: string; market_cap: number | null; move_pct: number; abnormal_pct: number | null; typical_day: number | null; sigmas: number | null; named: boolean }
const json = async <T>(u: string): Promise<T> => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<T>; };
const day = (s: string, o: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' }): string => new Date(s + 'T12:00:00').toLocaleDateString('en-US', o);
const pct = (v: number): string => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';

// ---------- stock search: the page's main action ----------
function search(root: HTMLElement): void {
  const f = root.querySelector<HTMLFormElement>('.qhm-s'); if (!f || f.dataset.on) return; f.dataset.on = '1';
  const inp = f.querySelector('input') as HTMLInputElement, box = f.querySelector('.qhm-sg') as HTMLElement;
  let tm = 0, seq = 0, at = -1, hits: { symbol: string; name?: string }[] = [];
  const open = (s: string) => { track('home_search'); location.hash = '#/asset/' + encodeURIComponent(s); };
  const close = () => { box.hidden = true; at = -1; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
  const mark = () => { [...box.children].forEach((e, i) => e.setAttribute('aria-selected', String(i === at))); at >= 0 ? inp.setAttribute('aria-activedescendant', 'qhm-o' + at) : inp.removeAttribute('aria-activedescendant'); };
  const find = async (): Promise<void> => {
    const q = inp.value.trim(), my = ++seq; if (!q) { hits = []; close(); return; }
    try { hits = (await json<{ results?: typeof hits }>('/api/search?q=' + encodeURIComponent(q))).results?.slice(0, 6) || []; } catch { hits = []; }
    if (my !== seq) return;
    at = -1; box.innerHTML = hits.length ? hits.map((h, i) => `<div role="option" id="qhm-o${i}" data-s="${esc(h.symbol)}" aria-selected="false"><b>${esc(h.symbol)}</b><span>${esc(h.name || '')}</span></div>`).join('') : `<div role="option" aria-disabled="true" aria-selected="false"><span>No match for “${esc(q)}”. Try a company name or ticker.</span></div>`;
    box.hidden = document.activeElement !== inp; inp.setAttribute('aria-expanded', String(!box.hidden));
  };
  inp.oninput = () => { clearTimeout(tm); tm = window.setTimeout(() => void find(), 200); };
  inp.onkeydown = e => {
    if (e.key === 'Escape') { close(); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !box.hidden && hits.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : hits.length + (at < 0 ? 0 : -1))) % hits.length; mark(); }
  };
  inp.onblur = () => setTimeout(close, 150);
  box.onmousedown = e => { const o = (e.target as HTMLElement).closest<HTMLElement>('[data-s]'); if (o) { e.preventDefault(); open(o.dataset.s!); } };
  f.onsubmit = async e => { e.preventDefault(); if (!inp.value.trim()) { inp.focus(); return; } clearTimeout(tm); if (at < 0) await find(); const h = hits[Math.max(0, at)]; if (h) open(h.symbol); };
}

// ---------- the move of the week: the most unusual measured move of a large company in the last seven days ----------
export function pickMove(rows: Move[]): { m: Move; week: boolean } | null {
  const ok = rows.filter(r => r.named && r.sigmas != null && r.abnormal_pct != null && r.typical_day != null && (r.market_cap || 0) >= 1e10);
  if (!ok.length) return null;
  const last = ok.reduce((a, r) => (r.day0 > a ? r.day0 : a), ''), from = new Date(Date.parse(last + 'T12:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);
  const big = (l: Move[]) => l.reduce((a, r) => (Math.abs(r.sigmas!) > Math.abs(a.sigmas!) ? r : a)), wk = big(ok.filter(r => r.day0 > from));
  return Math.abs(wk.sigmas!) >= 1 ? { m: wk, week: true } : { m: big(ok), week: false };
}
async function moveOfWeek(root: HTMLElement): Promise<void> {
  const el = root.querySelector<HTMLElement>('#qhm-mv'); if (!el || el.dataset.on) return; el.dataset.on = '1';
  try {
    const p = pickMove((await json<{ recent?: Move[] }>('/api/reaction/tracker')).recent || []); if (!p) throw new Error('none');
    const { m, week } = p, s = m.symbol, [h, q] = await Promise.all([json<{ bars: Bar[]; source?: string }>('/api/history?symbol=' + encodeURIComponent(s)), json<{ name?: string }>('/api/overview?symbol=' + encodeURIComponent(s)).catch(() => ({ name: '' }))]);
    if (!el.isConnected) return;
    const i = h.bars.findIndex(b => b.t === m.day0), b = h.bars.slice(Math.max(0, i - 50)), name = (q.name || s).replace(/,? (Inc|Corp|Corporation|Co|Ltd|PLC|plc|N\.V)\.?$/, '');
    const market = m.move_pct - m.abnormal_pct!, z = Math.abs(m.sigmas!).toFixed(1);
    el.innerHTML = `<div class="qhm-mt"><h2>${week ? 'Move of the week' : 'The most unusual recent move'}</h2><p class="qhm-big">${esc(name)} <span class="${m.move_pct >= 0 ? 'up' : 'dn'}">${pct(m.move_pct)}</span></p>
      <p>${esc(day(m.day0, { weekday: 'long', month: 'long', day: 'numeric' }))}. The headline: “${esc(m.headline)}”</p>
      <p>The whole market explains about ${pct(market)}. The other <b>${pct(m.abnormal_pct!)}</b> was the company, ${z} times the size of its normal day.</p>
      <a class="btn" href="#/insights/${encodeURIComponent(s)}@${m.day0}T14:00:00Z">See the full breakdown</a></div>
      <div class="qhm-mc">${i >= 0 ? lineChart(b.map(x => ({ t: x.t, c: x.c })), m.day0, `${name}, daily closing price`) : ''}
      ${bars({ companies: [{ symbol: s, name, marketCap: m.market_cap ?? undefined, day0: m.day0, prevClose: 0, close: 0, estimationDays: 120, beta: null, namedInHeadline: true, move: m.move_pct, market, abnormal: m.abnormal_pct, typicalDay: m.typical_day, sigmas: m.sigmas }] })}
      <p class="qhm-src">Daily closes: ${esc(h.source || 'market data')}. Split: Quantera, from the stock’s usual link to the S&P 500 over the 120 trading days before. ${week ? 'The most unusual move of the last seven days' : 'The most unusual move'} among companies worth over $10 billion in our <a href="#/insights">reaction dataset</a>. It shows what happened, not proof of why.</p></div>`;
  } catch { if (el.isConnected) el.innerHTML = '<div class="qhm-mt"><h2>Move of the week</h2><p>Our reaction data can’t be loaded right now.</p><a class="btn" href="#/insights">Compare reactions yourself</a></div>'; }
}

/** On a stock's page: the last time news moved it, split into market and company. Nothing is shown when we haven't measured one. */
export async function stockMove(sym: string): Promise<void> {
  const host = document.getElementById('qsrc'); if (!host || document.querySelector('.qrx-st')) return;
  try {
    const r = ((await json<{ recent?: Move[] }>('/api/reaction/tracker')).recent || []).filter(x => x.symbol === sym && x.named && x.sigmas != null && x.abnormal_pct != null && x.typical_day != null).sort((a, b) => b.day0.localeCompare(a.day0))[0];
    if (!r || !host.isConnected || document.querySelector('.qrx-st')) return; // the visitor moved on
    const market = r.move_pct - r.abnormal_pct!, el = document.createElement('div'); el.className = 'pan qrx-st'; el.style.margin = '14px 0';
    el.innerHTML = `<h3 style="margin:0 0 4px">The last news-day move we measured: ${esc(day(r.day0))}</h3><p class="mu" style="margin:0 0 14px">“${esc(r.headline)}”</p>
      ${bars({ companies: [{ symbol: sym, name: sym, marketCap: r.market_cap ?? undefined, day0: r.day0, prevClose: 0, close: 0, estimationDays: 120, beta: null, namedInHeadline: true, move: r.move_pct, market, abnormal: r.abnormal_pct, typicalDay: r.typical_day, sigmas: r.sigmas }] })}
      <p class="mu" style="margin:0">The market explains about ${pct(market)}. The other ${pct(r.abnormal_pct!)} was the company. <a href="#/insights/${encodeURIComponent(sym)}@${r.day0}T14:00:00Z" style="text-decoration:underline">Compare with other stocks</a></p>`;
    (document.querySelector('#m .qstd') || host).insertAdjacentElement('afterend', el);
  } catch { /* no measurement, no panel */ }
}
// ---------- the latest three studies ----------
async function studies(root: HTMLElement): Promise<void> {
  const el = root.querySelector<HTMLElement>('#qhm-st'); if (!el || el.dataset.on) return; el.dataset.on = '1';
  try {
    const l = (await library()).articles.slice(0, 3); if (!el.isConnected) return;
    el.innerHTML = l.map(a => `<a class="qhm-c" href="#/research/${encodeURIComponent(a.slug)}">${a.mini || ''}<small>${esc(a.category)} · ${esc(day(a.date, { month: 'short', day: 'numeric', year: 'numeric' }))}</small><h3>${esc(a.title)}</h3><p>${esc(a.dek)}</p></a>`).join('');
  } catch { el.innerHTML = '<p>The studies could not be loaded. <a href="#/research">Open the library</a>.</p>'; }
}

export function fillHome(): void {
  const root = document.querySelector<HTMLElement>('#m .qhm'); if (!root) return;
  search(root); void moveOfWeek(root); void studies(root);
  const nl = root.querySelector<HTMLElement>('#qhm-nl'); if (nl && !nl.dataset.on) { nl.dataset.on = '1'; newsletterForm(nl, 'home'); }
}
