// Phase 3 (Pro): a filings browser across companies. It merges the recent SEC EDGAR filings of the
// companies on the watchlist (or ones typed in), newest first, with filters by kind of filing.
// Every row links to the original document on sec.gov. Data comes only from /api/filings (SEC EDGAR).

type Filing = { form: string; label: string; date: string; period?: string | null; description?: string | null; url: string };
type Res = { sym: string; name?: string; filings: Filing[]; all?: string; err?: boolean };

const KINDS: [string, string, RegExp][] = [
  ['all', 'All', /./],
  ['annual', 'Annual reports', /^(10-K|20-F|40-F)/],
  ['quarterly', 'Quarterly reports', /^10-Q/],
  ['events', 'Company events', /^(8-K|6-K)$/],
  ['insider', 'Insider trades', /^4$/],
  ['owners', 'Big shareholders', /13[DG]$/],
  ['proxy', 'Proxy', /^DEF 14A$/],
  ['deals', 'IPOs & mergers', /^(S-1|424B4|S-4)/],
];
const MAX = 8;
const SYM = /^[A-Z][A-Z0-9.\-]{0,9}$/;

let syms: string[] = [];
let kind = 'all';
let q = '';
let data: Res[] = [];
let token = 0;

const CSS = `.qfl h2{margin:0 0 4px}.qfl .sub{margin:0 0 14px}
.qfl-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 10px}
.qfl-sym{display:inline-flex;align-items:center;gap:4px;padding:4px 6px 4px 10px;border:1px solid var(--ln);border-radius:999px;font-size:13px}
.qfl-sym button{background:none;border:0;color:var(--mu);cursor:pointer;font-size:14px;line-height:1;padding:2px 4px;border-radius:6px}
.qfl-add{display:flex;gap:6px}.qfl-add input#qfl-in{width:170px}
.qfl-tw{position:relative;overflow-x:auto;border:1px solid var(--ln);border-radius:12px}
.qfl table{width:100%;border-collapse:collapse;font-size:13px}
.qfl th,.qfl td{padding:8px 10px;border-top:1px solid var(--ln);text-align:left;vertical-align:top}
.qfl thead th{border-top:0;color:var(--mu);font-weight:600;background:var(--s1)}
.qfl td.d{white-space:nowrap;font-variant-numeric:tabular-nums}
.qfl .fm{display:inline-block;min-width:44px;padding:1px 6px;border-radius:6px;border:1px solid var(--ln);font-weight:600;font-size:12px;text-align:center}
.qfl td a.src{color:var(--sap,var(--ac));white-space:nowrap}
.qfl .note{font-size:12px;color:var(--mu);margin:10px 0 0}`;

function start(): string[] {
  const wl = LS<string[]>('q_wl', ['NVDA', 'AAPL', 'MSFT', 'TSLA']);
  const s = (Array.isArray(wl) ? wl : []).map(x => String(x).toUpperCase()).filter(x => SYM.test(x) && !x.includes('-USD'));
  return [...new Set(s)].slice(0, MAX);
}

function rows(): string {
  const re = (KINDS.find(k => k[0] === kind) || KINDS[0])[2];
  const all: (Filing & { sym: string; name?: string })[] = [];
  for (const r of data) for (const f of r.filings) if (re.test(f.form)) all.push({ ...f, sym: r.sym, name: r.name });
  const ql = q.toLowerCase();
  const list = all
    .filter(f => !ql || (f.sym + ' ' + (f.name || '') + ' ' + f.form + ' ' + f.label + ' ' + (f.description || '')).toLowerCase().includes(ql))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.sym.localeCompare(b.sym)))
    .slice(0, 200);
  if (!list.length) return `<p class="mu">${data.length ? 'No filings of this kind for these companies.' : 'Add a company to see its filings.'}</p>`;
  return `<div class="qfl-tw" tabindex="0" role="region" aria-label="SEC filings"><table>
<caption class="vh">Recent SEC filings, newest first</caption>
<thead><tr><th scope="col">Filed</th><th scope="col">Company</th><th scope="col">Form</th><th scope="col">What it is</th><th scope="col">Period</th><th scope="col"><span class="vh">Document</span></th></tr></thead>
<tbody>${list
    .map(
      f => `<tr><td class="d">${esc(f.date)}</td><td><a href="#/asset/${encodeURIComponent(f.sym)}"><b>${esc(f.sym)}</b></a></td><td><span class="fm">${esc(f.form)}</span></td><td>${esc(f.label)}${f.description && f.description !== f.form ? `<div class="mu">${esc(f.description)}</div>` : ''}</td><td class="d">${esc(f.period || '—')}</td><td><a class="src" href="${esc(safeHref(f.url))}" target="_blank" rel="noopener noreferrer">Open on SEC ↗<span class="vh"> (${esc(f.sym)} ${esc(f.form)}, ${esc(f.date)})</span></a></td></tr>`,
    )
    .join('')}</tbody></table></div>`;
}

function paint(): void {
  const m = document.getElementById('m');
  const box = document.getElementById('qfl-body');
  if (!m || !box) return;
  const errs = data.filter(r => r.err).map(r => r.sym);
  (document.getElementById('qfl-syms') as HTMLElement).innerHTML =
    syms.map(s => `<span class="qfl-sym">${esc(s)}<button type="button" data-rm="${esc(s)}" aria-label="Remove ${esc(s)}">×</button></span>`).join('') ||
    '<span class="mu">No companies yet.</span>';
  (document.getElementById('qfl-kinds') as HTMLElement).innerHTML = KINDS.map(
    k => `<button type="button" class="chip ${kind === k[0] ? 'on' : ''}" data-k="${k[0]}" aria-pressed="${kind === k[0]}">${k[1]}</button>`,
  ).join('');
  box.innerHTML =
    rows() +
    (errs.length ? `<p class="note">Could not load ${errs.map(esc).join(', ')}. SEC filings cover US-listed companies only.</p>` : '') +
    `<p class="note">Source: SEC EDGAR (sec.gov), up to 40 recent filings per company. Filings are what companies told regulators; Quantera does not check or rate them.</p>`;
}

async function load(): Promise<void> {
  const my = ++token;
  const box = document.getElementById('qfl-body');
  if (box) box.innerHTML = '<p class="mu">Loading filings from SEC EDGAR…</p>';
  const out = await Promise.all(
    syms.map(sym =>
      jf('/api/filings?symbol=' + encodeURIComponent(sym))
        .then(({ ok, b }) => (ok && b && Array.isArray(b.filings) ? { sym, name: b.name, filings: b.filings as Filing[], all: b.all } : { sym, filings: [], err: true }))
        .catch(() => ({ sym, filings: [], err: true }) as Res),
    ),
  );
  if (my !== token) return;
  data = out;
  paint();
}

function page(): void {
  const m = document.getElementById('m');
  if (!m) return;
  syms = start();
  kind = 'all';
  q = '';
  data = [];
  m.innerHTML = `<div class="pan qfl"><p class="sub mu">Annual and quarterly reports, company events, insider trades and more for up to ${MAX} companies, newest first. Starts with your watchlist.</p>
<div class="qfl-row" id="qfl-syms" aria-label="Companies"></div>
<form class="qfl-row qfl-add" id="qfl-form"><label class="vh" for="qfl-in">Add a US ticker</label><input id="qfl-in" type="text" placeholder="Add ticker, e.g. KO" autocomplete="off" maxlength="10"><button class="chip" type="submit">Add</button>
<label class="vh" for="qfl-q">Filter filings</label><input id="qfl-q" type="search" placeholder="Filter by company or form" style="flex:1;min-width:180px"></form>
<div class="qfl-row" id="qfl-kinds" role="group" aria-label="Kind of filing"></div>
<div id="qfl-body"></div></div>`;
  const root = m.querySelector('.qfl') as HTMLElement;
  root.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const rm = t.closest('[data-rm]') as HTMLElement | null;
    if (rm) { syms = syms.filter(s => s !== rm.dataset.rm); data = data.filter(r => r.sym !== rm.dataset.rm); paint(); return; }
    const k = t.closest('[data-k]') as HTMLElement | null;
    if (k) { kind = k.dataset.k || 'all'; paint(); (document.querySelector(`#qfl-kinds [data-k="${kind}"]`) as HTMLElement | null)?.focus(); }
  });
  (document.getElementById('qfl-form') as HTMLFormElement).addEventListener('submit', e => {
    e.preventDefault();
    const inp = document.getElementById('qfl-in') as HTMLInputElement;
    const s = inp.value.trim().toUpperCase();
    if (!SYM.test(s)) { qtoast('Type a US ticker, like KO or MSFT.'); return; }
    if (syms.includes(s)) { inp.value = ''; return; }
    if (syms.length >= MAX) { qtoast(`Up to ${MAX} companies at a time. Remove one first.`); return; }
    syms.push(s);
    inp.value = '';
    track('filings_add');
    load();
  });
  (document.getElementById('qfl-q') as HTMLInputElement).addEventListener('input', e => { q = (e.target as HTMLInputElement).value.trim(); paint(); });
  paint();
  if (!QLIVE.market) { (document.getElementById('qfl-body') as HTMLElement).innerHTML = '<p class="mu">Filings are unavailable right now. Check back soon.</p>'; return; }
  load();
}

export function initFilings(): void {
  document.head.insertAdjacentHTML('beforeend', `<style id="qfl-css">${CSS}</style>`);
  PAGES.filings = () => { try { track('view_filings'); } catch { /* optional */ } page(); };
  TT.filings = ['SEC filings', 'Reports and events, straight from the regulator.'];
  if (SUBT.research && !SUBT.research.some(x => x[1] === 'filings')) SUBT.research.push(['SEC filings', 'filings']);
  (HUB as Record<string, string>).filings = 'research';
}
