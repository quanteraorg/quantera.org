// Phase 3: an accessible table view for the candle chart (asset and trade pages).
// It lists only real daily bars loaded from the market-data API (QLIVE.ohlc).
// Demo data is never shown as a table.
type Bar = { t: Date; o: number; h: number; l: number; c: number; v: number };

const ROWS = 30;

function symFromHash(): string {
  const p = location.hash.split('/');
  if ((p[1] === 'asset' || p[1] === 'trade') && p[2]) return decodeURIComponent(p[2]).toUpperCase();
  return '';
}

function bars(sym: string): Bar[] | null {
  const o = (QLIVE as unknown as { ohlc?: Record<string, Bar[]> }).ohlc;
  const b = o && o[sym];
  return Array.isArray(b) && b.length ? b : null;
}

function srcLine(sym: string): string {
  const h = (QLIVE as unknown as { hsrc?: Record<string, { src?: string; adj?: boolean }> }).hsrc?.[sym];
  const who = h && typeof h.src === 'string' && h.src ? esc(h.src) : 'the market-data provider';
  const adj = h && h.adj === false ? ' Prices are not adjusted for splits or dividends.' : '';
  return `Source: ${who}, daily bars.${adj} Change is close to close.`;
}

function table(sym: string, b: Bar[]): string {
  const rows = b.slice(-ROWS).reverse();
  const n = (x: number) => (Number.isFinite(x) ? fmt(x, Math.abs(x) < 10 ? 4 : 2) : '—');
  const d = (t: Date) => (t instanceof Date && !isNaN(+t) ? t.toISOString().slice(0, 10) : '—');
  return `<div class="qctw" tabindex="0" role="region" aria-label="${esc(sym)} daily prices"><table class="qct">
<caption>${esc(sym)}: last ${rows.length} trading days, newest first. Volume in thousands of shares.</caption>
<thead><tr><th scope="col">Date</th><th scope="col">Open</th><th scope="col">High</th><th scope="col">Low</th><th scope="col">Close</th><th scope="col">Change</th><th scope="col">Volume (k)</th></tr></thead>
<tbody>${rows
    .map((r, i) => {
      const prev = rows[i + 1];
      const ch = prev && prev.c ? (r.c / prev.c - 1) * 100 : NaN;
      const cls = Number.isFinite(ch) ? (ch > 0 ? 'up' : ch < 0 ? 'dn' : '') : '';
      const chs = Number.isFinite(ch) ? (ch > 0 ? '+' : ch < 0 ? '−' : '') + Math.abs(ch).toFixed(2) + '%' : '—';
      return `<tr><th scope="row">${d(r.t)}</th><td>${n(r.o)}</td><td>${n(r.h)}</td><td>${n(r.l)}</td><td>${n(r.c)}</td><td class="${cls}">${chs}</td><td>${Number.isFinite(r.v) ? fmt(r.v, 0) : '—'}</td></tr>`;
    })
    .join('')}</tbody></table></div>
<p class="mu qcts">${srcLine(sym)}</p>`;
}

function attach(w: Element): void {
  if (w.nextElementSibling && w.nextElementSibling.classList.contains('qctd')) return;
  const sym = symFromHash();
  if (!sym) return;
  const b = bars(sym);
  if (!b) return;
  const d = document.createElement('details');
  d.className = 'qctd';
  d.innerHTML = `<summary>View prices as a table</summary>`;
  d.addEventListener('toggle', () => {
    if (!d.open) return;
    const cur = bars(sym);
    d.querySelector('.qctb')?.remove();
    const box = document.createElement('div');
    box.className = 'qctb';
    box.innerHTML = cur ? table(sym, cur) : '<p class="mu">Price data is not available right now.</p>';
    d.appendChild(box);
    track('chart_table');
  });
  w.insertAdjacentElement('afterend', d);
}

export function initChartTable(): void {
  document.head.insertAdjacentHTML(
    'beforeend',
    `<style id="qct-css">.qctd{margin:10px 0 4px}.qctd>summary{cursor:pointer;color:var(--sap,var(--ac));font-size:13px;width:max-content}
.qctw{position:relative;overflow-x:auto;max-height:420px;overflow-y:auto;border:1px solid var(--ln);border-radius:10px;margin-top:8px}
.qct{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
.qct caption{text-align:left;padding:8px 10px;color:var(--mu);font-size:12px}
.qct th,.qct td{padding:6px 10px;text-align:right;border-top:1px solid var(--ln);white-space:nowrap}
.qct thead th{position:sticky;top:0;background:var(--s1);color:var(--mu);font-weight:600}
.qct th[scope=row],.qct thead th:first-child{text-align:left;font-weight:500}
.qct .up{color:var(--up)}.qct .dn{color:var(--dn)}.qcts{font-size:12px;margin:6px 0 0}</style>`,
  );
  let q = 0;
  const scan = () => {
    if (q) return;
    q = requestAnimationFrame(() => {
      q = 0;
      document.querySelectorAll('#m .tvw').forEach(attach);
    });
  };
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  addEventListener('hashchange', () => setTimeout(scan, 0));
}
