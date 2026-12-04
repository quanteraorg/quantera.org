// Visual Learning Lab (redesign Phase 2, Dec 2026). The Academy's lesson calculators (WD in public/app.js) answer with
// numbers; this adds a picture of the same calculation to the beginner ones, so the idea is seen, not only read.
// Every chart is drawn from the slider values only (hypothetical numbers, labelled as such), has a text alternative,
// and uses the colour roles: amber = learning, sapphire = research/reference, emerald/crimson = gains/losses with a sign.
// Each of these lessons also gets a "Try it on a real company" link to a page with real, sourced figures.

type Widget = { s: [string, string, number, number, number, number][]; f: (S: Record<string, number>) => string };
declare const WD: Record<string, Widget>;

const CSS = `
.qlab{margin:0 0 14px}.qlab svg{display:block;width:100%;height:auto;overflow:visible}
.qlab figcaption{font-size:12.5px;color:var(--mu);margin-top:6px;line-height:1.5}
.qlab .t{font:600 11.5px Manrope,system-ui,sans-serif;fill:var(--mu)}.qlab .tb{font:700 12px Manrope,system-ui,sans-serif;fill:var(--tx)}
.qlab-tag{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--amb);border:1px solid currentColor;border-radius:999px;padding:2px 8px;margin-bottom:8px}
.qcase{margin-top:12px;padding-top:12px;border-top:1px solid var(--ln)}.qcase b{display:block;font-size:14px;margin-bottom:4px}
.qcase p{margin:0 0 8px;color:var(--mu);font-size:13.5px;line-height:1.55}
/* Academy in the learning colour (amber) */
.qlv small,.qch .ev small{color:var(--amb)}.qlv a{border-top:3px solid var(--ambf)}.qch-card{border-top:3px solid var(--ambf)}`;

const W = 600;
const n0 = (v: number) => fmt(v, 0);
const sgn = (v: number, d = 0) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), d);
// svg is "<height>|<svg body>"
const fig = (label: string, svg: string, cap: string) => {
  const i = svg.indexOf('|');
  return `<figure class="qlab"><span class="qlab-tag">Visual lab · example numbers</span><svg viewBox="0 0 ${W} ${svg.slice(0, i)}" role="img" aria-label="${esc(label)}">${svg.slice(i + 1)}</svg><figcaption>${cap}</figcaption></figure>`;
};

// horizontal bar with a label on the left and the value on the right
const hbar = (y: number, label: string, frac: number, color: string, value: string, x0 = 150, w = 330) =>
  `<text class="t" x="0" y="${y + 13}">${esc(label)}</text><rect x="${x0}" y="${y}" width="${w}" height="18" rx="4" fill="var(--s2)"/>` +
  `<rect x="${x0}" y="${y}" width="${Math.max(2, Math.min(1, frac) * w).toFixed(1)}" height="18" rx="4" fill="${color}"/><text class="tb" x="${x0 + w + 10}" y="${y + 13}">${esc(value)}</text>`;

const VIS: Record<string, (S: Record<string, number>) => string> = {
  // P/E: how many years of profits add up to the share price
  pe: S => {
    const yrs: number[] = []; let c = 0, e = S.e, y = 0;
    while (y < 30) { c += e; e *= 1 + S.g / 100; y++; yrs.push(c); if (c >= S.p && yrs.length >= 3) break; }
    const paid = c >= S.p, top = Math.max(S.p, yrs[yrs.length - 1]) * 1.08, H = 200, bw = Math.min(40, (W - 60) / yrs.length - 4);
    const yOf = (v: number) => 170 - (v / top) * 150;
    const bars = yrs.map((v, i) => `<rect x="${(40 + i * (bw + 4)).toFixed(1)}" y="${yOf(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(170 - yOf(v)).toFixed(1)}" rx="3" fill="var(--amb)" opacity="${v >= S.p ? 1 : .55}"/>`).join('');
    const svg = `${H}|${bars}<line x1="34" x2="${W}" y1="${yOf(S.p).toFixed(1)}" y2="${yOf(S.p).toFixed(1)}" stroke="var(--sap)" stroke-width="2" stroke-dasharray="6 5"/>` +
      `<text class="tb" x="${W}" y="${(yOf(S.p) - 6).toFixed(1)}" text-anchor="end" style="fill:var(--sap)">Share price $${fmt(S.p)}</text>` +
      `<line x1="34" x2="${W}" y1="170" y2="170" stroke="var(--ln)"/><text class="t" x="40" y="190">Year 1</text><text class="t" x="${40 + (yrs.length - 1) * (bw + 4)}" y="190">Year ${yrs.length}</text>`;
    return fig(`Bars show profits per share adding up year by year. ${paid ? `They reach the $${fmt(S.p)} share price in year ${yrs.length}.` : `After 30 years they reach $${fmt(c)}, still below the $${fmt(S.p)} price.`}`, svg,
      `Each bar is the total profit per share earned so far. A P/E of ${fmt(S.p / S.e, 1)} means paying ${fmt(S.p / S.e, 1)} years of today's profit; growth of ${S.g}% a year shortens the wait to ${paid ? yrs.length + ' years' : 'more than 30 years'}.`);
  },
  // what is a stock: one share is company value divided by shares
  stock: S => {
    const p = S.v / S.n, q = p * (1 + S.g / 100), top = Math.max(p, q) * 1.1, up = S.g >= 0;
    const svg = `86|${hbar(8, 'Price per share now', p / top, 'var(--sap)', '$' + fmt(p))}${hbar(48, `After a ${sgn(S.g)}% change`, q / top, up ? 'var(--up)' : 'var(--dn)', `$${fmt(q)} ${up ? '▲' : '▼'}`)}`;
    return fig(`Price per share $${fmt(p)} now, $${fmt(q)} if the company's value changes ${sgn(S.g)}%.`, svg,
      `$${fmt(S.v)} billion of company value split into ${fmt(S.n, 1)} billion shares is $${fmt(p)} a share. The share price moves by the same percentage as the company's value.`);
  },
  // free cash flow: operating cash flow minus capital spending
  cashflow: S => {
    const f = S.ocf - S.cx, top = Math.max(Math.abs(S.ocf), S.cx, Math.abs(f), 1) * 1.1;
    const svg = `126|${hbar(8, 'Operating cash flow', Math.abs(S.ocf) / top, S.ocf >= 0 ? 'var(--sap)' : 'var(--dn)', `${S.ocf >= 0 ? '+' : '−'}$${n0(Math.abs(S.ocf))}M`)}` +
      `${hbar(48, 'Capital spending', S.cx / top, 'var(--dn)', `−$${n0(S.cx)}M`)}${hbar(88, 'Free cash flow', Math.abs(f) / top, f >= 0 ? 'var(--up)' : 'var(--dn)', `${f >= 0 ? '+' : '−'}$${n0(Math.abs(f))}M ${f >= 0 ? '▲' : '▼'}`)}`;
    return fig(`Operating cash flow $${n0(S.ocf)} million minus capital spending $${n0(S.cx)} million leaves free cash flow of ${f >= 0 ? '' : 'minus '}$${n0(Math.abs(f))} million.`, svg,
      'Free cash flow is the cash left after the business pays to keep and grow itself. It is what can go to dividends, buybacks or paying down debt.');
  },
  // dividends: shares owned over time when dividends are reinvested
  dividend: S => {
    const yl = S.d / S.p, pts = Array.from({ length: S.y + 1 }, (_, i) => S.n * Math.pow(1 + yl, i)), top = pts[S.y] * 1.08, H = 200;
    const xOf = (i: number) => 40 + (i / Math.max(1, S.y)) * (W - 60), yOf = (v: number) => 170 - (v / top) * 150;
    const line = pts.map((v, i) => `${i ? 'L' : 'M'}${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`).join('');
    const svg = `${H}|<line x1="34" x2="${W}" y1="170" y2="170" stroke="var(--ln)"/>` +
      `<line x1="${xOf(0)}" x2="${xOf(S.y)}" y1="${yOf(S.n).toFixed(1)}" y2="${yOf(S.n).toFixed(1)}" stroke="var(--mu)" stroke-width="2" stroke-dasharray="5 5"/>` +
      `<path d="${line}" fill="none" stroke="var(--amb)" stroke-width="3"/><text class="tb" x="${W}" y="${(yOf(pts[S.y]) - 8).toFixed(1)}" text-anchor="end">${fmt(pts[S.y], 1)} shares reinvesting</text>` +
      `<text class="t" x="${W}" y="${(yOf(S.n) + 16).toFixed(1)}" text-anchor="end">${n0(S.n)} shares taking the cash</text><text class="t" x="40" y="190">Today</text><text class="t" x="${W}" y="190" text-anchor="end">Year ${S.y}</text>`;
    return fig(`Reinvesting a ${fmt(yl * 100, 2)}% dividend grows ${n0(S.n)} shares to ${fmt(pts[S.y], 1)} shares after ${S.y} years.`, svg,
      'The solid line buys more shares with every dividend, and those shares pay dividends too. The dashed line takes the cash instead. Assumes a flat share price.');
  },
  // ratios: three gauges against a common reference point
  ratios: S => {
    const roe = S.ni / S.eq * 100, de = S.d / S.eq, cr = S.ca / S.cl;
    const g = (y: number, label: string, v: number, max: number, mark: number, good: boolean, txt: string) =>
      hbar(y, label, Math.max(0, v) / max, good ? 'var(--sap)' : 'var(--dn)', txt) + `<line x1="${150 + mark / max * 330}" x2="${150 + mark / max * 330}" y1="${y - 4}" y2="${y + 22}" stroke="var(--tx)" stroke-width="2"/>`;
    const svg = `136|${g(10, 'Return on equity', roe, 40, 10, roe >= 10, sgn(roe, 1) + '%')}${g(54, 'Debt-to-equity', de, 4, 2, de <= 2, fmt(de, 2))}${g(98, 'Current ratio', cr, 3, 1, cr >= 1, fmt(cr, 2))}`;
    return fig(`Return on equity ${fmt(roe, 1)}%, debt-to-equity ${fmt(de, 2)}, current ratio ${fmt(cr, 2)}. Marks show common reference points: 10% return, debt twice equity, and a current ratio of 1.`, svg,
      'The upright marks are common reference points, not rules: about 10% return on equity, debt at twice equity, and a current ratio of 1. Bars in red are on the riskier side of the mark.');
  },
  // PEG: P/E divided by growth, on a scale with the usual reading zones
  peg: S => {
    const p = S.pe / S.g, max = 4, x = 40 + Math.min(p, max) / max * (W - 80), z = (a: number, b: number, c: string, t: string) =>
      `<rect x="${40 + a / max * (W - 80)}" y="24" width="${(b - a) / max * (W - 80)}" height="22" fill="${c}" opacity=".28"/><text class="t" x="${40 + (a + b) / 2 / max * (W - 80)}" y="66" text-anchor="middle">${t}</text>`;
    const svg = `86|${z(0, 1, 'var(--up)', 'Below 1: low for its growth')}${z(1, 2, 'var(--sap)', '1 to 2: in line')}${z(2, 4, 'var(--dn)', 'Above 2: expensive')}` +
      `<line x1="${x}" x2="${x}" y1="16" y2="54" stroke="var(--tx)" stroke-width="3"/><text class="tb" x="${x}" y="11" text-anchor="middle">PEG ${fmt(p, 2)}${p > max ? '+' : ''}</text>`;
    return fig(`PEG ${fmt(p, 2)}: a P/E of ${S.pe} divided by ${S.g}% expected growth.`, svg, 'PEG compares the price you pay (P/E) with how fast profits are expected to grow. The zones are a rough guide, not a verdict.');
  },
};

// lessons with a matching page of real, sourced figures
const CASE: Record<string, [string, string, string]> = {
  pe: ['#/ratios/MSFT', 'Microsoft’s P/E from its SEC filings', 'See the real price, earnings per share and P/E, with the filing each number comes from.'],
  stock: ['#/asset/AAPL', 'Apple’s market value and share count', 'Check how a real company’s value and number of shares give its share price.'],
  cashflow: ['#/statex/AAPL', 'Apple’s cash flow statement', 'Find operating cash flow and capital spending in the real SEC statement.'],
  dividend: ['#/asset/KO', 'Coca-Cola’s dividend', 'A long-time dividend payer: see its yield and payments with sources.'],
  ratios: ['#/ratios/KO', 'Coca-Cola’s ratios', 'Return on equity, debt and liquidity, calculated from SEC filings.'],
  peg: ['#/ratios/NVDA', 'Nvidia’s valuation ratios', 'A fast-growing company: compare its P/E with its growth.'],
};

function addCase(id: string): void {
  const c = CASE[id]; if (!c) return;
  const pan = [...document.querySelectorAll('#m .pan')].find(p => /Real-world example/.test(p.querySelector('h3')?.textContent || ''));
  if (!pan || pan.querySelector('.qcase')) return;
  pan.insertAdjacentHTML('beforeend', `<div class="qcase"><b>Try it on a real company</b><p>${esc(c[2])}</p><a class="btn" href="${c[0]}">${esc(c[1])} →</a></div>`);
}

export function initLabs(): void {
  if (typeof WD === 'undefined') return;
  document.head.insertAdjacentHTML('beforeend', `<style id="qlab-css">${CSS}</style>`);
  for (const [k, vis] of Object.entries(VIS)) {
    const w = WD[k]; if (!w) continue;
    const f = w.f;
    w.f = S => { let pic = ''; try { pic = vis(S); } catch { /* the numbers still show */ } return pic + f(S); };
  }
  const base = PAGES.lesson;
  PAGES.lesson = (a?: string) => {
    base(a);
    const id = a || decodeURIComponent(location.hash.split('/')[2] || '');
    addCase(id); setTimeout(() => addCase(id), 80); setTimeout(() => addCase(id), 450);
  };
}
