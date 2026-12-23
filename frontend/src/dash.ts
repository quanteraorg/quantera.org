// Dashboard (Remap Phase 3), built from the Phase 2 design-system components.
// Six bento blocks: practice portfolio value, practice day change, watchlist, market overview (soft bars with a
// 1D/1W/1M toggle), practice summary, and news with the stocks each story mentions. Student shows them simply;
// Professional shows the same data with more columns and detail, and makes no extra claims.
// Rules: every figure shows its source and time; missing data is said to be missing, never filled in; no buy/sell
// verdicts or "recommended" wording; practice figures are always labelled "Practice" (virtual money, on this device).
import {
  BarChartSoft, BentoCard, GradientStatCard, Headline, ListRows, MonoLabel, PillToggle, StatusChip,
  ensureDsCss, signed, wireDs,
} from './ds/components';
import { dashTop, personalizeNote, wireDashTop, updatesCard } from './progress';

declare function PTL(): { cash: number; pos: Record<string, { q: number; cost: number; ccy?: string }>; hist: unknown[]; start: number };
declare const WL: Set<string> | undefined;
declare const MockProvider: { universe: (string | number)[][] } | undefined;
/** Company name for a symbol from the app's own list, or '' when it isn't known (then only the symbol is shown). */
const nameOf = (sym: string): string => {
  try { const r = typeof MockProvider !== 'undefined' && MockProvider ? MockProvider.universe.find(u => u[0] === sym) : undefined; return r ? String(r[1]).replace(/\s*\((small|mid|large) cap\)$/i, '') : ''; } catch { return ''; }
};

export type View = 'student' | 'professional';
export interface DashCtx { seg: string; more?: (host: HTMLElement) => void; /** Fills the plain-English note under the market chart. */ mktNote?: (el: HTMLElement) => void; lessons: { done: number; total: number; next?: { id: string; title: string } } }

interface Quote { symbol: string; name?: string; price: number | null; change?: number | null; changePct?: number | null; asOf?: string; time?: string; source?: string; currency?: string }
interface Bar { t: string; c: number }
interface Story { id?: string; title: string; source?: string; url?: string; publishedAt?: string; symbols?: { symbol: string }[] }

const e = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const usd = (v: number | null | undefined, d = 2): string => v == null || !isFinite(v) ? '—' : (v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (v: number | null | undefined, d = 2): string => v == null || !isFinite(v) ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/** "18 Dec, 4:00 PM ET" in New York time; a bare date ("2026-12-18") stays a date. */
export const etTime = (iso?: string): string => {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const d = new Date(iso); if (isNaN(+d)) return '';
  return d.toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET';
};
const srcLine = (q: Quote[]): string => {
  const src = [...new Set(q.map(x => x.source).filter(Boolean))].join(', ') || 'Market data';
  const t = q.map(x => x.time || x.asOf || '').filter(Boolean).sort().pop();
  return `${src}${t ? ' · as of ' + etTime(t) : ''} · may be delayed up to 15 min`;
};
async function getJSON<T>(u: string): Promise<T | null> {
  try { const r = await fetch(u, { headers: { accept: 'application/json' } }); return r.ok ? await r.json() as T : null; } catch { return null; }
}
const quotes = async (syms: string[]): Promise<{ quotes: Quote[]; missing?: string[] } | null> =>
  syms.length ? getJSON('/api/quotes?symbols=' + encodeURIComponent(syms.join(','))) : { quotes: [] };

const INDICES: [string, string][] = [['^GSPC', 'S&P 500'], ['^NDX', 'Nasdaq 100'], ['^DJI', 'Dow Jones'], ['^RUT', 'Russell 2000']];
const MORE: [string, string][] = [['GC=F', 'Gold'], ['CL=F', 'Crude oil'], ['BTC-USD', 'Bitcoin']];
const SHORT: Record<string, string> = { '^GSPC': 'S&P', '^NDX': 'NDX', '^DJI': 'Dow', '^RUT': 'R2K', 'GC=F': 'Gold', 'CL=F': 'Oil', 'BTC-USD': 'BTC' };
const RANGE: Record<string, number> = { '1W': 5, '1M': 21 };

const set = (root: HTMLElement, id: string, html: string): void => { const el = root.querySelector<HTMLElement>('#' + id); if (el) { el.outerHTML = html; } };

/** Practice account, read from this device (or the account it syncs to). Never market data. */
function practice(): ReturnType<typeof PTL> | null { try { return PTL(); } catch { return null; } }

export function renderDashboard(m: HTMLElement, view: View, ctx: DashCtx): void {
  ensureDsCss();
  if (!document.getElementById('qd-css')) document.head.insertAdjacentHTML('beforeend', `<style id="qd-css">${CSS}</style>`);
  const pro = view === 'professional';
  const A = practice(), wl = typeof WL !== 'undefined' && WL ? [...WL] : [];
  const nHold = A ? Object.keys(A.pos).length : 0;
  // Student: streak, goal and practice figures first. Professional: markets, watchlist and news first, no streaks or XP
  // (those stay on the Progress page).
  const practiceRow = `<div id="qd-val">${GradientStatCard({ label: 'Practice portfolio', state: 'loading' })}</div>
        <div id="qd-day">${GradientStatCard({ label: 'Practice day change', state: 'loading' })}</div>
        <div id="qd-sum" class="qd-cell">${BentoCard({ label: 'Practice', title: 'Practice summary', state: 'loading', what: 'practice summary' })}</div>`;
  const markets = `<div id="qd-mkt" class="qd-cell qds-span-2">${BentoCard({ label: 'Markets', title: 'Market overview', state: 'loading', what: 'market data' })}</div>
        <div id="qd-wl" class="qd-cell">${BentoCard({ label: 'Watchlist', title: 'Your watchlist', state: 'loading', what: 'watchlist prices' })}</div>`;
  const news = `<div id="qd-news" class="qd-cell qds-span-2">${BentoCard({ label: 'News', title: wl.length ? 'News about your watchlist' : 'Market news', state: 'loading', what: 'news' })}</div>`;
  m.innerHTML = `<div class="qd qds${pro ? ' qds-dense' : ''}">
    <div class="qd-main">
      <div class="qd-top">
        <div><p class="qd-crumb">${MonoLabel('Quantera')} <span aria-hidden="true">/</span> ${MonoLabel('Dashboard')} <span aria-hidden="true">/</span> ${MonoLabel(pro ? 'Professional' : 'Student', 'brand')}</p>
        ${Headline(pro ? 'Research desk.' : 'Your dashboard.', { level: 1, italic: pro ? 'What moved, and why.' : 'Learn by doing.' })}</div>
        ${ctx.seg}
      </div>
      <ul class="qd-counts" aria-label="Your numbers">
        <li><a href="#/trade"><span class="qd-cn">${wl.length}</span> on your watchlist</a></li>
        <li><a href="#/portfolio"><span class="qd-cn">${nHold}</span> practice holding${nHold === 1 ? '' : 's'}</a></li>
        ${pro ? '<li><a href="#/research">Research library →</a></li><li><a href="#/insights">Compare reactions →</a></li>' : `<li><a href="#/learn"><span class="qd-cn">${ctx.lessons.done}</span> of ${ctx.lessons.total} lessons done</a></li>
        <li><a href="#/progress">Your progress →</a></li>`}
      </ul>
      ${pro ? '' : `<h2 class="qds-sr">Today: your streak and daily goal</h2>${dashTop()}`}
      <h2 class="qds-sr">${pro ? 'Markets, watchlist, news, practice figures and updates' : 'Your practice figures, markets, watchlist, news and updates'}</h2>
      <div class="qds-grid qd-grid">
        ${pro ? markets + news + updatesCard() + practiceRow : practiceRow + markets + news + updatesCard()}
      </div>
      ${pro ? personalizeNote() : ''}
      ${ctx.more ? '<h2 class="qds-sr">More for you</h2><div class="qds-grid qd-grid qd-more"></div>' : ''}
      <p class="qd-foot">Practice figures use virtual money and are saved ${typeof QAUTH !== 'undefined' && QAUTH && (QAUTH as { user?: unknown }).user ? 'to your account' : 'on this device'}; nothing real is bought or sold. Prices may be delayed up to 15 minutes. For education, not investment advice.</p>
    </div></div>`;
  const root = m.querySelector<HTMLElement>('.qd')!;
  wireDs(root);
  root.addEventListener('click', ev => { if ((ev.target as HTMLElement).closest('[data-qds-retry]')) route(); });
  void practiceBlocks(root, A, pro, ctx);
  void marketBlock(root, pro, ctx);
  void watchBlock(root, wl, pro);
  void newsBlock(root, wl, pro);
  const more = root.querySelector<HTMLElement>('.qd-more');
  if (more && ctx.more) { try { ctx.more(more); } catch { more.innerHTML = BentoCard({ label: 'More', title: 'More for you', state: 'error', what: 'these blocks', retry: 'route' }); } }
  wireDashTop(root); // after the lower cards exist: it fills the research card's study list
}

async function practiceBlocks(root: HTMLElement, A: ReturnType<typeof PTL> | null, pro: boolean, ctx: DashCtx): Promise<void> {
  if (!A) {
    set(root, 'qd-val', GradientStatCard({ label: 'Practice portfolio', state: 'error' }));
    set(root, 'qd-day', GradientStatCard({ label: 'Practice day change', state: 'error' }));
    set(root, 'qd-sum', BentoCard({ label: 'Practice', title: 'Practice summary', state: 'error', what: 'practice account', retry: 'route' }));
    return;
  }
  const syms = Object.keys(A.pos);
  const d = await quotes(syms);
  const Q = new Map((d?.quotes || []).filter(q => q.price != null).map(q => [q.symbol, q]));
  const priced = syms.every(s => Q.has(s));
  const value = A.cash + syms.reduce((t, s) => t + A.pos[s].q * (Q.get(s)?.price ?? A.pos[s].cost), 0);
  const since = (value / A.start - 1) * 100;
  const src = syms.length ? srcLine([...Q.values()]) : 'Your practice cash';
  set(root, 'qd-val', GradientStatCard({
    label: 'Practice portfolio', value: usd(value), change: since,
    note: `Since you started with ${usd(A.start, 0)}. ${priced ? src : syms.length ? 'Some prices are missing, so held shares are valued at what you paid. ' + src : src}`,
  }));
  // Day change: today's price change of each holding, times the shares held. Needs a quote with a change for every holding.
  if (!syms.length) {
    set(root, 'qd-day', GradientStatCard({ label: 'Practice day change', value: '$0.00', tone: 'neutral', note: 'No holdings yet, so nothing moved. Place a practice trade to see this.' }));
  } else {
    const ok = syms.every(s => Q.get(s)?.change != null);
    if (!ok || !d) set(root, 'qd-day', GradientStatCard({ label: 'Practice day change', value: 'Not available', tone: 'neutral', note: 'Today’s price change isn’t available for every holding, so this isn’t shown.' }));
    else {
      const ch = syms.reduce((t, s) => t + A.pos[s].q * (Q.get(s)!.change as number), 0);
      const base = value - ch, p = base ? ch / base * 100 : 0;
      set(root, 'qd-day', GradientStatCard({ label: 'Practice day change', value: (ch > 0 ? '+' : '') + usd(ch), change: p, note: src }));
    }
  }
  const rows = syms.map(s => {
    const q = Q.get(s), px = q?.price ?? null, pos = A.pos[s];
    const gain = px == null ? null : (px / pos.cost - 1) * 100;
    return { title: s, mono: s.slice(0, 3), href: '#/asset/' + encodeURIComponent(s), sub: `${num(pos.q, pos.q % 1 ? 4 : 0)} shares · paid ${usd(pos.cost)}`, value: px == null ? 'Price not available' : usd(px * pos.q), change: gain ?? undefined };
  });
  const L = ctx.lessons;
  const body = `<p><b>${usd(A.cash)}</b> practice cash · <b>${syms.length}</b> holding${syms.length === 1 ? '' : 's'} · <b>${A.hist.length}</b> practice trade${A.hist.length === 1 ? '' : 's'}</p>
    ${pro ? ListRows(rows, { what: 'holdings', label: 'Practice holdings' }) + (rows.length ? '<p class="qd-src">Change per holding is against what you paid. ' + e(src) + '</p>' : '') : ''}
    ${pro ? '' : `<p>${StatusChip(`${L.done} of ${L.total} lessons`, 'brand')}</p>${L.next ? `<p><a href="#/lesson/${e(L.next.id)}">Next lesson: ${e(L.next.title)} →</a></p>` : ''}
      <p class="qd-src">Your return compares the portfolio with the ${usd(A.start, 0)} you started with, including cash you haven’t invested.</p>`}
    <p><a href="#/portfolio">Open practice portfolio →</a> · <a href="#/trade">Practice trade →</a></p>`;
  set(root, 'qd-sum', BentoCard({ label: 'Practice', title: 'Practice summary', body }));
}

async function marketBlock(root: HTMLElement, pro: boolean, ctx: DashCtx): Promise<void> {
  const list = pro ? [...INDICES, ...MORE] : INDICES, names = Object.fromEntries(list);
  const d = await quotes(list.map(x => x[0]));
  const q = (d?.quotes || []).filter(x => x.price != null && x.changePct != null);
  if (!d || !q.length) { set(root, 'qd-mkt', `<div id="qd-mkt" class="qd-cell qds-span-2">${BentoCard({ label: 'Markets', title: 'Market overview', state: 'error', what: 'market data', retry: 'route' })}</div>`); return; }
  const order = list.map(x => x[0]); q.sort((a, b) => order.indexOf(a.symbol) - order.indexOf(b.symbol));
  const hist: Record<string, Bar[] | null> = {};
  const paint = async (range: string): Promise<void> => {
    const host = root.querySelector<HTMLElement>('#qd-mkt-body'); if (!host) return;
    let bars: { label: string; value: number }[] = [], note = '', missing: string[] = [];
    if (range === '1D') {
      bars = q.map(x => ({ label: SHORT[x.symbol] || x.symbol, value: x.changePct as number }));
      note = `Latest session. ${srcLine(q)}`;
    } else {
      host.innerHTML = BarChartSoft({ title: `Change over ${range === '1W' ? '1 week' : '1 month'}`, bars: [], state: 'loading' });
      const n = RANGE[range];
      await Promise.all(q.map(async x => { if (!(x.symbol in hist)) { const h = await getJSON<{ bars: Bar[] }>('/api/history?symbol=' + encodeURIComponent(x.symbol)); hist[x.symbol] = h && h.bars && h.bars.length ? h.bars : null; } }));
      let last = '';
      for (const x of q) {
        const b = hist[x.symbol];
        if (!b || b.length <= n) { missing.push(names[x.symbol] || x.symbol); continue; }
        const a = b[b.length - 1 - n].c, z = b[b.length - 1].c;
        bars.push({ label: SHORT[x.symbol] || x.symbol, value: (z / a - 1) * 100 }); if (b[b.length - 1].t > last) last = b[b.length - 1].t;
      }
      note = `Daily closes, ${n} trading days${last ? ' to ' + etTime(last) : ''}. Yahoo Finance via Quantera.${missing.length ? ' Not available: ' + missing.join(', ') + '.' : ''}`;
    }
    const title = range === '1D' ? 'Change in the latest session' : `Change over ${range === '1W' ? '1 week' : '1 month'}`;
    const table = pro ? `<table class="qd-t"><caption class="qds-sr">${e(title)}</caption><thead><tr><th scope="col">Market</th><th scope="col" class="r">Last</th><th scope="col" class="r">${range}</th></tr></thead><tbody>${q.map(x => {
      const b = bars.find(y => y.label === (SHORT[x.symbol] || x.symbol));
      return `<tr><th scope="row"><a href="#/asset/${encodeURIComponent(x.symbol)}">${e(names[x.symbol] || x.symbol)}</a></th><td class="r">${num(x.price)}</td><td class="r">${b ? signed(b.value) : 'Not available'}</td></tr>`;
    }).join('')}</tbody></table>` : '';
    host.innerHTML = (bars.length ? BarChartSoft({ title, bars, unit: '%', signedColours: true }) : BarChartSoft({ title, bars: [], state: 'error' })) + table + `<p class="qd-src">${e(note)}</p>`;
  };
  set(root, 'qd-mkt', `<div id="qd-mkt" class="qd-cell qds-span-2">${BentoCard({ label: 'Markets', title: 'Market overview', body: `<div class="qd-row">${PillToggle({ label: 'Time range', options: ['1D', '1W', '1M'], value: '1D', name: 'qd-range' })}<a href="#/markets">All markets →</a></div><div id="qd-mkt-body"></div>${ctx.mktNote ? '<details class="qd-what"><summary>What does this mean?</summary><div id="qd-mkn"></div></details>' : ''}` })}</div>`);
  const mkn = root.querySelector<HTMLElement>('#qd-mkn'); if (mkn && ctx.mktNote) ctx.mktNote(mkn);
  wireDs(root, (g, v) => { if (g === 'qd-range') { track('dash_range_' + v); void paint(v); } });
  await paint('1D');
}

async function watchBlock(root: HTMLElement, wl: string[], pro: boolean): Promise<void> {
  const title = 'Your watchlist';
  if (!wl.length) { set(root, 'qd-wl', `<div id="qd-wl" class="qd-cell">${BentoCard({ label: 'Watchlist', title, body: `${ListRows([], { what: 'companies on your watchlist' })}<p><a href="#/stocks">Find a company to watch →</a></p>` })}</div>`); return; }
  const syms = wl.slice(0, pro ? 12 : 5), d = await quotes(syms);
  if (!d) { set(root, 'qd-wl', `<div id="qd-wl" class="qd-cell">${BentoCard({ label: 'Watchlist', title, state: 'error', what: 'watchlist prices', retry: 'route' })}</div>`); return; }
  const Q = new Map(d.quotes.map(q => [q.symbol, q]));
  const rows = syms.map(s => { const q = Q.get(s); return { title: s, href: '#/asset/' + encodeURIComponent(s), sub: q ? (pro ? [q.name || nameOf(s), etTime(q.time || q.asOf)].filter(Boolean).join(' · ') : (q.name || nameOf(s) || undefined)) : 'Price not available', value: q && q.price != null ? usd(q.price) : undefined, change: q && q.changePct != null ? q.changePct : undefined }; });
  const miss = d.missing && d.missing.length ? ` · not available: ${d.missing.join(', ')}` : '';
  set(root, 'qd-wl', `<div id="qd-wl" class="qd-cell">${BentoCard({ label: 'Watchlist', title, body: `${ListRows(rows, { label: 'Watchlist prices' })}<p class="qd-src">${e(srcLine(d.quotes) + miss)}${wl.length > syms.length ? ` · showing ${syms.length} of ${wl.length}` : ''}</p><p><a href="#/trade">Edit watchlist →</a></p>` })}</div>`);
}

async function newsBlock(root: HTMLElement, wl: string[], pro: boolean): Promise<void> {
  const title = wl.length ? 'News about your watchlist' : 'Market news';
  const d = await getJSON<{ articles: Story[] }>('/api/news?limit=' + (pro ? 6 : 5) + (wl.length ? '&symbols=' + encodeURIComponent(wl.slice(0, 8).join(',')) : ''));
  const wrap = (html: string) => `<div id="qd-news" class="qd-cell qds-span-2">${html}</div>`;
  if (!d || !d.articles) { set(root, 'qd-news', wrap(BentoCard({ label: 'News', title, state: 'error', what: 'news', retry: 'route' }))); return; }
  if (!d.articles.length) { set(root, 'qd-news', wrap(BentoCard({ label: 'News', title, state: 'empty', what: 'recent stories' }))); return; }
  const items = d.articles.slice(0, pro ? 6 : 4).map(a => {
    const href = a.id ? '#/story/' + encodeURIComponent(a.id) : (a.url || '#');
    const ext = a.id ? '' : ' target="_blank" rel="noopener noreferrer"';
    const syms = (a.symbols || []).slice(0, pro ? 5 : 3).map(s => `<a class="qd-tk" href="#/asset/${encodeURIComponent(s.symbol)}">${e(s.symbol)}</a>`).join('');
    return `<li><a class="qd-nt" href="${e(href)}"${ext}>${e(a.title)}${ext ? '<span class="qds-sr"> (opens the publisher’s site)</span>' : ''}</a><span class="qd-nm">${e(a.source || 'Source not given')}${a.publishedAt ? ' · ' + e(etTime(a.publishedAt)) : ''}${syms ? ` · <span class="qds-sr">Mentions </span>${syms}` : ''}</span></li>`;
  }).join('');
  set(root, 'qd-news', wrap(BentoCard({ label: 'News', title, body: `<ul class="qd-news">${items}</ul><p class="qd-src">External reporting, linked to the original publisher. Headlines aren’t Quantera research.</p><p><a href="#/news">All news →</a></p>` })));
}

declare const QAUTH: unknown;
declare function route(): void;

const CSS = `
.qd{padding:8px 0 40px}
.qd-counts{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.qd-counts a{display:inline-flex;align-items:baseline;gap:6px;padding:7px 14px;border-radius:999px;background:var(--q-raised);border:1px solid var(--q-hairline);color:var(--q-ink-2);text-decoration:none;font-size:13.5px}
.qd-counts a:hover{color:var(--q-ink);border-color:var(--q-ink-2)}
.qd-counts a:focus-visible{outline:2px solid var(--q-link);outline-offset:2px}
.qd-cn{font:600 15px/1 var(--q-font-mono);color:var(--q-ink)}
.qd-main{display:grid;gap:20px;min-width:0;background:var(--q-canvas);border-radius:var(--q-r-card-lg);padding:clamp(16px,2.4vw,28px)}
.qd-top{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}
.qd-crumb{margin:0 0 6px;display:flex;gap:6px;align-items:center;color:var(--q-ink-2)}
.qd-grid{align-items:start}
.qd-what{margin-top:10px;font-size:14px;line-height:1.55}.qd-what summary{cursor:pointer;color:var(--q-link);font-weight:600;min-height:24px;display:inline-flex;align-items:center}.qd-what summary:focus-visible{outline:2px solid var(--q-link);outline-offset:2px}.qd-what>div{margin-top:6px}.qd-what p{margin:6px 0}
.qd-grid>div{display:grid}
.qd-more .qds-card h4{margin:0}
.qd-main>*,.qd-grid>*,.qd-grid .qds-card,.qd-grid .qds-card>*{min-width:0}
.qd-more .qx-tw{overflow-x:auto;max-width:100%}
.qd-more .qds-card a:not(.btn){text-decoration:underline;text-underline-offset:2px}
.qd-more .qx-ls a,.qd-more .qx-t a{text-decoration:none}
.qd-more a.lnk{display:inline-block;min-height:24px;padding:4px 0;line-height:16px}
.qd-row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.qd-src{font-size:12px;color:var(--q-ink-2);margin:0}
.qd-foot{font-size:12.5px;color:var(--q-ink-2);margin:0}
.qd-t{width:100%;border-collapse:collapse;font-size:13px;margin-top:4px}
.qd-t th,.qd-t td{padding:7px 6px;border-bottom:1px solid var(--q-hairline);text-align:left;font-weight:500}
.qd-t thead th{font:500 11px/1 var(--q-font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--q-ink-2)}
.qd-t .r{text-align:right}
.qd-t a{color:var(--q-ink)}
.qd-news{list-style:none;margin:0;padding:0;display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}
.qds-dense .qd-news{grid-template-columns:repeat(3,minmax(0,1fr))}
.qd-news li{display:grid;gap:4px;padding:12px 14px;border-radius:18px;background:var(--q-raised);border:1px solid var(--q-hairline)}
.qd-nt{color:var(--q-ink);font-weight:700;text-decoration:none;line-height:1.35}
.qd-nt:hover{text-decoration:underline}
.qd-nm{font-size:12px;color:var(--q-ink-2);display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.qd-tk{font:500 11px/1 var(--q-font-mono);padding:3px 7px;border-radius:999px;background:var(--q-info-soft);color:var(--q-info-ink);text-decoration:none}
.qd .qds-card a:not(.qds-btn):not(.btn),.qd .qd-src a{color:var(--q-link)}
@media(max-width:1000px){.qds-dense .qd-news{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:640px){.qd-news,.qds-dense .qd-news{grid-template-columns:1fr}}
`;
