// Number typography, loading skeletons, and honest error and freshness states.
// Moved out of public/app.js (layer v51) as the first TypeScript module; behavior is unchanged.

const CSS = `
body,.big,.k,h1,h2,h3,td,th,.p,.sv,.pill,#tape,.hl,.hmv,.cmpt{font-variant-numeric:tabular-nums lining-nums}.hmk{font-variant-numeric:normal}
.qld{position:relative;color:transparent!important;min-width:160px}
.qld::before{content:"";position:absolute;left:0;top:50%;transform:translateY(-50%);height:12px;width:min(260px,100%);border-radius:7px;background:linear-gradient(90deg,var(--s1),var(--s2),var(--s1));background-size:200% 100%;animation:skl 1.3s ease-in-out infinite}
.qld::after{content:attr(data-l);position:absolute;left:0;top:calc(50% + 12px);font-size:11.5px;color:var(--mu);white-space:nowrap}
@media(prefers-reduced-motion:reduce){.qld::before{animation:none}}
.qfresh{flex:none;display:flex;align-items:center;gap:6px;padding:0 10px;font-size:11.5px;color:var(--mu);white-space:nowrap;border-left:1px solid var(--ln)}
.qfresh i{width:6px;height:6px;border-radius:50%;background:var(--up);display:inline-block}.qfresh.stale i{background:#e8a07a}
@media(max-width:800px){.qfresh{display:none}}
.qbanner{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:8px 16px;font-size:13.5px;background:rgba(232,160,122,.12);color:var(--tx);border-bottom:1px solid rgba(232,160,122,.35);text-align:center}
.qbanner button{margin:0;padding:4px 12px;font-size:13px}
.qcpk{min-height:24px;min-width:24px;display:inline-flex;align-items:center;justify-content:center}
@media(min-width:801px){.sw:has(.qcpk) input{padding-right:58px!important}}
@media(max-width:800px){.qcpk{display:none!important}}
#m table th[scope=row]>a{text-decoration:underline;text-underline-offset:2px} /* row-name links in tables (e.g. Bitcoin on phone Markets) must not rely on colour alone */
#m .big .pill{padding:5px 12px;line-height:1.35;margin-left:6px;vertical-align:middle}.unit button{min-height:24px;min-width:24px}
.qh1{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.qstalenote{display:flex;align-items:center;gap:6px;margin:4px 0 10px;font-size:12.5px;color:var(--mu)}.qstalenote i{width:6px;height:6px;border-radius:50%;background:#e8a07a;display:inline-block}`;

const NEG = /(^|[\s(])-(?=\$?\d)/;
const NEG_ALL = /(^|[\s(])-(?=\$?\d)/g;
const LOADING = /^Loading\b.{0,40}…$/;
const DATA_API = /\/api\/(markets|snapshot|quotes?|history|intraday|world|popular|news|overview|fundamentals|screen|directory|macro|calendar)\b/;
const STALE_MS = 10 * 60_000;
const NOTICE_EVERY_MS = 5 * 60_000;

/** Negative values in text get a true minus sign (−). Inputs, code and editable text are never touched. */
export function trueMinus(root: Element): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const p = n.parentElement;
      if (!p || p.closest('input,textarea,select,script,style,code,pre,[contenteditable]')) return NodeFilter.FILTER_REJECT;
      return NEG.test(n.nodeValue ?? '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
  for (const t of nodes) t.nodeValue = (t.nodeValue ?? '').replace(NEG_ALL, '$1−');
}

/** "Loading …" lines become skeletons; the words stay available to screen readers. */
export function loadingSkeletons(root: Element): void {
  root.querySelectorAll<HTMLElement>('div,span,p,td').forEach(e => {
    if (e.children.length) return;
    const t = (e.textContent ?? '').trim();
    if (LOADING.test(t)) {
      if (!e.classList.contains('qld')) { e.classList.add('qld'); e.setAttribute('role', 'status'); e.dataset.l = t; }
    } else if (e.classList.contains('qld')) {
      e.classList.remove('qld'); delete e.dataset.l;
    }
  });
}

const fresh = { last: 0, fails: 0, noticeAt: 0, staleAsOf: 0, staleSeen: 0 };
/** Symbols the server answered with an old (stale) price, and when that price was fetched. */
const staleSyms = new Map<string, number>();
const STALE_FLAG_MS = 3 * 60_000; // forget a stale answer once no new one has arrived for a few minutes

/** Which news feeds served the stories on screen (from each article's "feed"), for the credit line under the news list. */
const newsFeeds = new Set<string>();
function noteFeeds(url: string, body: unknown): void {
  if (!/\/api\/news\b/.test(url) || !body || typeof body !== 'object') return;
  for (const a of ((body as { articles?: unknown[] }).articles || []).slice(0, 200)) {
    const f = a && typeof a === 'object' ? (a as { feed?: unknown }).feed : null;
    if (typeof f === 'string' && f.length < 40) newsFeeds.add(f);
  }
}
function drawNewsCredit(): void {
  const list = document.getElementById('nl');
  const old = document.querySelector('#m .qcredit');
  if (!list || !/^#\/news/.test(location.hash) || !newsFeeds.size) { old?.remove(); return; }
  const names = [...newsFeeds].sort();
  const text = 'News from ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]) + '. Each story links to its original publisher.';
  if (old && old.textContent === text) return;
  old?.remove();
  const p = document.createElement('p');
  p.className = 'mu qcredit'; p.style.cssText = 'font-size:12.5px;margin:14px 0 0';
  p.textContent = text;
  (list.parentElement || list).appendChild(p);
}

const clock = (t: number) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

/** The server marks data it served from its fallback cache with stale:true and asOf (when it was really fetched). */
function noteStale(body: unknown): void {
  const seen: Array<{ sym?: string; at: number }> = [];
  const visit = (o: unknown, depth: number) => {
    if (!o || typeof o !== 'object' || depth > 3) return;
    if (Array.isArray(o)) { o.slice(0, 400).forEach(x => visit(x, depth + 1)); return; }
    const r = o as Record<string, unknown>;
    if (r.stale === true) {
      const at = Date.parse(String(r.asOf ?? ''));
      seen.push({ sym: typeof r.symbol === 'string' ? r.symbol.toUpperCase() : undefined, at: Number.isFinite(at) ? at : Date.now() });
    }
    for (const k of ['quotes', 'items', 'data', 'results']) if (k in r) visit(r[k], depth + 1);
  };
  visit(body, 0);
  if (!seen.length) return;
  fresh.staleSeen = Date.now();
  fresh.staleAsOf = Math.min(...seen.map(x => x.at), fresh.staleAsOf || Infinity);
  for (const x of seen) if (x.sym) staleSyms.set(x.sym, x.at);
  drawFreshness();
  drawStaleNote();
}

/**
 * Every page has exactly one main heading (h1) for screen readers and search engines. Pages whose visible title is an
 * h2 (stock, trade, research, lessons) get a visually hidden h1 with the page's name; nothing visible changes.
 */
function ensureH1(main: HTMLElement): void {
  const real = [...document.querySelectorAll('h1')].filter(e => !e.classList.contains('qh1'));
  const added = main.querySelector<HTMLElement>('h1.qh1');
  if (real.length) { added?.remove(); return; }
  const name = (main.querySelector('h2')?.textContent || document.title.split(/ [|–-] /)[0] || 'Quantera').trim().slice(0, 120);
  if (added) { if (added.textContent !== name) added.textContent = name; return; }
  const h = document.createElement('h1'); h.className = 'qh1'; h.textContent = name;
  main.prepend(h);
}

/** On a stock's page, a short note under the title when its price came from the fallback cache. */
function drawStaleNote(): void {
  const main = document.getElementById('m');
  if (!main) return;
  const m = /^#\/(?:asset|trade)\/([^/?]+)/.exec(location.hash);
  const sym = m ? decodeURIComponent(m[1]).toUpperCase() : '';
  const at = sym ? staleSyms.get(sym) : undefined;
  const live = at !== undefined && Date.now() - fresh.staleSeen < STALE_FLAG_MS;
  let e = main.querySelector<HTMLElement>('.qstalenote');
  if (!live) { e?.remove(); return; }
  const title = main.querySelector('h1');
  if (!title) return;
  if (!e) { e = document.createElement('div'); e.className = 'qstalenote'; e.setAttribute('role', 'status'); if (title.closest('.asttl')) main.prepend(e); else title.insertAdjacentElement('afterend', e); }
  const text = `Prices may be out of date · as of ${clock(at!)}`;
  if (e.textContent !== text) e.innerHTML = `<i></i>${text}`;
}

function drawFreshness(): void {
  const tape = document.getElementById('tape');
  if (!tape) return;
  let e = tape.querySelector<HTMLElement>('.qfresh');
  if (!e) {
    e = document.createElement('span');
    e.className = 'qfresh';
    e.setAttribute('aria-live', 'polite');
    const pause = tape.querySelector('#tpb');
    pause ? tape.insertBefore(e, pause) : tape.appendChild(e);
  }
  if (!fresh.last) { e.style.display = 'none'; return; }
  e.style.display = '';
  const served = fresh.staleAsOf > 0 && Date.now() - fresh.staleSeen < STALE_FLAG_MS;
  if (!served) fresh.staleAsOf = 0;
  const stale = served || Date.now() - fresh.last > STALE_MS || fresh.fails >= 3;
  e.classList.toggle('stale', stale);
  const when = new Date(fresh.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  e.innerHTML = `<i></i>${served ? 'Prices may be out of date · as of ' + clock(fresh.staleAsOf) : stale ? 'Prices may be out of date' : SHUT() ? SHUTW() : 'Prices as of ' + when}${SHUT() ? (served || stale ? ' · ' + SHUTW() : '') : ' · some delayed 15 min'}`;
}

function dataFailed(): void {
  fresh.fails++;
  drawFreshness();
  if (fresh.fails >= 3 && Date.now() - fresh.noticeAt > NOTICE_EVERY_MS) {
    fresh.noticeAt = Date.now();
    try { qtoast('Live data isn’t responding right now. Numbers on screen may be out of date; we’ll keep trying.'); } catch { /* toast is optional */ }
  }
}

/** Watches real data responses to drive the freshness label and the failure notice. */
/** Waits between retries when the server says it is busy (429) or briefly unavailable (503). */
export const RETRY_WAITS_MS = [1500, 4000];
let busyCount = 0;
function busy(on: boolean): void {
  busyCount = Math.max(0, busyCount + (on ? 1 : -1));
  let e = document.getElementById('qbusy');
  if (!busyCount) { e?.remove(); return; }
  if (!e) {
    e = document.createElement('div'); e.id = 'qbusy'; e.setAttribute('role', 'status');
    e.style.cssText = 'pointer-events:none;position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9999;padding:7px 14px;border-radius:999px;font-size:13px;background:var(--s2);color:var(--tx);border:1px solid var(--ln);box-shadow:0 6px 20px rgba(0,0,0,.25)';
    e.textContent = 'Busy, retrying…';
    document.body.appendChild(e);
  }
}

/** A stock page's parts, fetched together through /api/asset (one request instead of six). */
const ASSET_PART = /\/api\/(quote|overview|history|fundamentals|statements|filings)\?/;
const bundles = new Map<string, { at: number; p: Promise<Record<string, unknown> | null> }>();
const jsonResponse = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** On #/asset/SYM, the page's own part requests are answered from one shared /api/asset?symbol=SYM call (null = fall back). */
function fromBundle(url: string, get: (u: string) => Promise<Response>): Promise<Response> | null {
  const m = ASSET_PART.exec(url);
  if (!m) return null;
  const q = new URL(url, location.href).searchParams, sym = (q.get('symbol') || '').toUpperCase();
  const page = /^#\/asset\/([^/?]+)/.exec(location.hash);
  if (!sym || !page || decodeURIComponent(page[1]).toUpperCase() !== sym) return null;
  if (m[1] === 'history' && q.get('full') !== '1') return null;
  let b = bundles.get(sym);
  if (!b || Date.now() - b.at > 55_000) {
    b = { at: Date.now(), p: get('/api/asset?symbol=' + encodeURIComponent(sym)).then(r => (r.ok ? r.json() : null)).catch(() => null) };
    bundles.set(sym, b);
  }
  const part = m[1];
  return b.p.then(j => {
    // bundle unavailable, or for a different symbol than asked: the separate request as before
    if (!j || typeof j !== 'object' || String((j as { symbol?: unknown }).symbol || '').toUpperCase() !== sym) { bundles.delete(sym); return get(url); }
    const parts = (j as { parts?: Record<string, unknown> }).parts || {}, errs = (j as { errors?: Record<string, string> }).errors || {}, codes = (j as { codes?: Record<string, number> }).codes || {};
    return parts[part] != null ? jsonResponse(parts[part], 200) : jsonResponse({ error: errs[part] || 'Not available' }, codes[part] || 502);
  });
}

function watchFetch(): void {
  const original = window.fetch.bind(window);
  // Busy or briefly down: try again (twice, after 1.5 s and 4 s) before the page shows "unavailable". Never for POSTs.
  const withRetry = async (input: RequestInfo | URL, init?: RequestInit, retriable = true): Promise<Response> => {
    let r = await original(input, init);
    for (let i = 0; retriable && (r.status === 429 || r.status === 503) && i < RETRY_WAITS_MS.length; i++) {
      busy(true);
      try { await new Promise(res => setTimeout(res, RETRY_WAITS_MS[i])); r = await original(input, init); }
      finally { busy(false); }
    }
    return r;
  };
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const isData = DATA_API.test(url);
    const method = (init?.method || (typeof input === 'object' && 'method' in input ? (input as Request).method : 'GET')).toUpperCase();
    const retriable = method === 'GET' && /\/api\//.test(url) && !/\/api\/health\b/.test(url);
    try {
      const bundled = method === 'GET' ? fromBundle(url, u => withRetry(u)) : null;
      const r = bundled ? await bundled : await withRetry(input, init, retriable);
      if (isData) {
        if (r.ok) {
          fresh.last = Date.now(); fresh.fails = 0; drawFreshness();
          if ((r.headers.get('content-type') || '').includes('json')) r.clone().json().then(b => { noteStale(b); noteFeeds(url, b); }).catch(() => { /* not JSON after all */ });
        }
        else if (r.status >= 500) dataFailed();
      }
      return r;
    } catch (err) {
      if (isData) dataFailed();
      throw err;
    }
  };
}

/** On the deployed site, say plainly when live data never connected and sample prices are showing. */
function sampleDataBanner(): void {
  const deployed = /^https?:/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname);
  if (!deployed || QLIVE.ok || document.querySelector('.qbanner')) return;
  document.querySelector('header')?.insertAdjacentHTML('afterend',
    '<div class="qbanner" role="status"><span><b>Live data is unavailable right now.</b> Prices will appear as soon as it reconnects.</span>' +
    '<button class="btn" onclick="location.reload()">Try again</button></div>');
}

export function initStates(): void {
  document.head.insertAdjacentHTML('beforeend', `<style id="v51">${CSS}</style>`);
  const main = document.getElementById('m');
  if (main) {
    let t: number | undefined;
    const run = () => { trueMinus(main); loadingSkeletons(main); drawStaleNote(); drawNewsCredit(); ensureH1(main); };
    new MutationObserver(() => { clearTimeout(t); t = window.setTimeout(run, 60); })
      .observe(main, { childList: true, subtree: true, characterData: true });
    run();
  }
  watchFetch();
  setInterval(drawFreshness, 60_000);
  setTimeout(sampleDataBanner, 12_000);
}
