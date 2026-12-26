// The stock page's first screen (Dec 2026 roadmap, step 5): price, chart and key figures together, then the last big
// move split into market and company, with the headlines from that day. app.js and research.ts draw the parts; the
// styles here put them in order (chart beside the figures on a desktop, chart before the figures on a phone).
import { bars } from './reaction';

interface Big { day0: string; move: number; market: number; abnormal: number; typicalDay: number; sigmas: number; volumeVsAverage: number | null; recovery: { sessionsChecked: number; recoveredAfter: number | null; nowVsBefore: number } | null }
interface Last { symbol: string; event: Big | null; headlines: { title: string; url: string; source?: string }[]; rule: string }
const day = (s: string): string => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const pct = (v: number): string => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
const tone = (v: number): string => (v >= 0 ? 'up' : 'dn');

const CSS = `
#m.asp>div:has(>.big){display:grid;grid-template-columns:minmax(0,1fr);padding-top:14px!important}
#m.asp>div:has(>.big)>*{order:9;grid-column:1/-1;min-width:0}
#m.asp>div:has(>.big)>:nth-child(-n+2),#m.asp>div>.big,#m.asp>div>.big+.mu{order:0}
#m .asttl{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}#m .asact{display:flex;flex-wrap:wrap;gap:6px}#m .asact>*{margin:0!important}
@media(max-width:800px),(pointer:coarse) and (max-height:500px){
#m.asp>div:has(>.big)>.asttl{display:contents}#m.asp>div:has(>.big)>:first-child{order:-3}#m.asp .asttl>h1{order:-2;grid-column:1/-1}#m.asp>div>.big,#m.asp>div>.big+.mu{order:-1!important}#m.asp .asttl>.asact{order:0;grid-column:1/-1;margin-top:10px}
}
#m.asp #kna{display:contents}#m.asp #kna>*{grid-column:1/-1;min-width:0}
#m.asp>div>.ktabs{order:1;margin-top:6px}
#m.asp>div>.g[style*="2fr 1fr"]{order:2;margin-top:12px!important}
#m.asp>div>#knsk,#m.asp #kna>.kn{order:3;margin-top:12px}#m.asp #kna>.knr{order:4}#m.asp #kna>#qlb1{order:5}#m.asp #kna>#qlb{order:6}#m.asp #kna>#qsrc{order:7}#m.asp #kna>#qstd{order:8}
#m.asp[data-tab]:not([data-tab=overview]) :is(#qlb,#qlb1){display:none}
#m.asp>div>.big{margin:0!important;line-height:1.15}
#m.asp .g[style*="2fr 1fr"]>.pan:first-child{display:flex;flex-direction:column}#m.asp .g[style*="2fr 1fr"]>.pan:first-child>.pre{order:2;margin:10px 0 0!important}
#qlb1{display:block;border:1px solid var(--ln);border-radius:12px;padding:10px 14px;background:var(--s1);color:var(--tx);text-decoration:none;font-size:13.5px;line-height:1.45;margin:10px 0 0;text-align:left;font-family:inherit;cursor:pointer;width:100%}#qlb1:hover{border-color:var(--ac)}#qlb1 small{display:block;color:var(--mu);font-size:12.5px}
#qlb{margin:14px 0}#qlb h2{font-family:Manrope,sans-serif;font-size:17px;font-weight:600;margin:0 0 6px}#qlb .qlb-t{font-size:17px;line-height:1.5;margin:0 0 14px;max-width:72ch}
#qlb h3{font-size:14px;margin:14px 0 6px}#qlb ul{margin:0;padding:0;list-style:none}#qlb li{padding:7px 0;border-top:1px solid var(--ln);font-size:14.5px;line-height:1.45}#qlb li small{color:var(--mu)}#qlb li a,#qlb p a{color:var(--tx);text-decoration:underline;text-underline-offset:3px}#qlb p{font-size:14px;line-height:1.55;margin:10px 0 0}
@media(min-width:1180px){
#m.asp>div:has(>.big){margin-top:-22px}#m.asp #cg>:only-child .tvt{flex-wrap:wrap;overflow:visible;gap:5px 6px;padding:6px 10px}
#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk){grid-template-columns:minmax(0,1fr) 336px;column-gap:16px}
#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk)>:first-child{grid-row:1}
#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk)>:nth-child(2){grid-row:2}
#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk)>.big{grid-row:3}
#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk)>.big+.mu{grid-row:4}
#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk)>.ktabs{grid-row:5}
#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk)>.g[style*="2fr 1fr"]{grid-column:1;grid-row:6/span 4}
#m.asp:is(:not([data-tab]),[data-tab=overview])>div>#knsk,#m.asp:is(:not([data-tab]),[data-tab=overview]) #kna>.kn{grid-column:2;grid-row:6;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-content:start;margin-bottom:0}
#m.asp:is(:not([data-tab]),[data-tab=overview]) #kna>.knr{grid-column:2;grid-row:7;gap:5px 16px;font-size:13px}
#m.asp:is(:not([data-tab]),[data-tab=overview]) #kna>#qlb1{grid-column:2;grid-row:8}
#m.asp:is(:not([data-tab]),[data-tab=overview]) .kn>div{padding:9px 12px;border-radius:12px}#m.asp:is(:not([data-tab]),[data-tab=overview]) .kn .kv{font-size:21px;margin:1px 0}#m.asp:is(:not([data-tab]),[data-tab=overview]) .kn .ks{font-size:12px;line-height:1.35}#m.asp:is(:not([data-tab]),[data-tab=overview]) .kn .skt{height:84px}
/* two or four charts take the full width, with the figures in a row under them */
#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk):has(#cg>:nth-child(2))>.g[style*="2fr 1fr"],#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk):has(#cg>:nth-child(2)) #kna>:is(.kn,.knr,#qlb1){grid-column:1/-1;grid-row:auto}#m.asp:is(:not([data-tab]),[data-tab=overview])>div:has(>#kna,>#knsk):has(#cg>:nth-child(2)) #kna>.kn{grid-template-columns:repeat(6,minmax(0,1fr))}
}`;

const cache = new Map<string, Promise<Last | null>>();
const load = (s: string): Promise<Last | null> => {
  let p = cache.get(s);
  if (!p) { p = fetch('/api/reaction/last?symbol=' + encodeURIComponent(s)).then(r => (r.ok ? r.json() as Promise<Last> : null)).catch(() => null); cache.set(s, p); void p.then(v => { if (!v) cache.delete(s); }); }
  return p;
};

function story(s: string, l: Last): string {
  const e = l.event;
  if (!e) return `<h2>Last big move, explained</h2><p class="qlb-t">${esc(s)} hasn’t had a big day in the last year.</p><p class="mu">${esc(l.rule)}</p>`;
  const r = e.recovery, up = e.move >= 0, z = Math.abs(e.sigmas).toFixed(1);
  const since = !r || !r.sessionsChecked ? '' : r.recoveredAfter != null
    ? ` The price was back where it started ${r.recoveredAfter} trading day${r.recoveredAfter === 1 ? '' : 's'} later.`
    : ` ${r.sessionsChecked} trading day${r.sessionsChecked === 1 ? '' : 's'} later the price was still ${Math.abs(r.nowVsBefore).toFixed(1)}% ${up ? 'above' : 'below'} where it started.`;
  const vol = e.volumeVsAverage != null && e.volumeVsAverage >= 1.5 ? ` About ${e.volumeVsAverage.toFixed(1)} times the usual number of shares changed hands.` : '';
  const news = l.headlines.length
    ? `<h3>In the news that day</h3><ul>${l.headlines.map(h => `<li><a href="${esc(h.url)}" target="_blank" rel="noopener noreferrer">${esc(h.title)}</a>${h.source ? ` <small>${esc(h.source)}</small>` : ''}</li>`).join('')}</ul>`
    : `<h3>In the news that day</h3><p style="margin:0">We have no headline naming ${esc(s)} from before that day’s close, so we can’t say what was behind it.</p>`;
  return `<h2>Last big move, explained</h2>
    <p class="qlb-t">${esc(s)} ${up ? 'rose' : 'fell'} <b class="${tone(e.move)}">${Math.abs(e.move).toFixed(1)}%</b> on ${esc(day(e.day0))}. The whole market explains about ${pct(e.market)}. The other <b>${pct(e.abnormal)}</b> was the company: ${z} times the size of its normal day.</p>
    ${bars({ companies: [{ symbol: s, name: day(e.day0), day0: e.day0, prevClose: 0, close: 0, estimationDays: 120, beta: null, namedInHeadline: true, move: e.move, market: e.market, abnormal: e.abnormal, typicalDay: e.typicalDay, sigmas: e.sigmas }] })}
    <p>${(since + vol).trim()}</p>${news}
    <p class="mu">Measured by Quantera from daily closing prices. It shows what happened and what was reported, not proof of the cause. <a href="#/insights/${encodeURIComponent(s)}@${e.day0}T14:00:00Z">Compare with other stocks</a></p>`;
}

/** On a stock's page: its last big day. Companies priced in US dollars only, because the market part uses the S&P 500. */
export async function lastBigMove(s: string): Promise<void> {
  const kna = document.getElementById('kna');
  if (!kna || document.getElementById('qlb') || kna.dataset.qlb === s || !/^[A-Z]{1,5}([.-][A-Z])?$/.test(s) || !document.querySelector('#m .ktabs')) return;
  kna.dataset.qlb = s;
  const l = await load(s); if (!l || !kna.isConnected || document.getElementById('qlb')) return; // no data, or the visitor moved on
  const box = document.createElement('section'); box.id = 'qlb'; box.className = 'pan'; box.setAttribute('aria-label', 'Last big move, explained'); box.innerHTML = story(s, l); kna.appendChild(box);
  if (!l.event) return;
  const b = document.createElement('button'); b.id = 'qlb1'; b.type = 'button';
  b.innerHTML = `Last big move: <b class="${tone(l.event.move)}">${pct(l.event.move)}</b><small>${esc(day(l.event.day0))} · see what happened ↓</small>`;
  b.onclick = () => box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  box.before(b);
}

/** Daily bars leave out the latest day's share count until it is final; fill it with the figure shown beside the chart. */
function fillVolume(s: string, F: { key?: { volume?: number | null } }): void {
  const Q = QLIVE as unknown as { ohlc: Record<string, { t: Date; v: number }[]>; quote: Record<string, { asOf?: string }>; volm: Record<string, number> };
  const b = Q.ohlc[s]?.slice(-1)[0], v = F.key?.volume, on = Q.quote[s]?.asOf;
  if (!b || b.v || !v || !on) return;
  const d = `${b.t.getFullYear()}-${String(b.t.getMonth() + 1).padStart(2, '0')}-${String(b.t.getDate()).padStart(2, '0')}`;
  if (d === String(on).slice(0, 10)) { b.v = v / 1000; Q.volm[s] = v / 1e6; dispatchEvent(new Event('resize')); }
}

export function initStockPage(): void {
  const st = document.createElement('style'); st.id = 'qstock-css'; st.textContent = CSS; document.head.appendChild(st);
  const w = window as unknown as { FNHOOK?: (s: string, F: { key?: { volume?: number | null } }) => void }, was = w.FNHOOK;
  w.FNHOOK = (s, F) => { was?.(s, F); fillVolume(s, F); };
}
