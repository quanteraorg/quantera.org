// Hostile-text check: every name, title, summary and source the API returns (and a few saved values in the browser)
// is replaced with markup that would run script if any page put it into the page unescaped. Pages are opened and
// clicked through; nothing may run and no injected element may appear. Recorded data only: no network.
import { chromium } from 'playwright';
import { answer } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124';
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const P = n => `Acme<img src=x id=pwn${n} onerror="window.__pwned='${n}'">"><svg id=pws${n} onload="window.__pwned='s${n}'"></svg>'"\``;
const KEYS = /^(name|title|headline|summary|description|desc|snippet|source|label|company|companyName|longName|shortName|industry|sector|text|nickname|exchange)$/;
let k = 0;
const poison = v => Array.isArray(v) ? v.map(poison) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, typeof b === 'string' && KEYS.test(a) ? P(++k % 97) : poison(b)])) : v;
const br = await chromium.launch();
const PAGES = ['#/markets', '#/news', '#/asset/AAPL', '#/asset/AAPL/research', '#/trade/AAPL', '#/dashboard', '#/compare', '#/stocks', '#/screener', '#/me', '#/progress', '#/leaderboard', '#/challenge', '#/research'];
for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  const ctx = await br.newContext({ viewport: size, serviceWorkers: 'block' }), page = await ctx.newPage();
  page.on('dialog', d => d.dismiss());
  await page.route('**/api/**', async r => {
    const a = answer(r.request().url(), r.request().method());
    let body = a.body; try { if (/json/.test(a.contentType || '')) body = JSON.stringify(poison(JSON.parse(a.body))); } catch { /* not JSON */ }
    try { await r.fulfill({ ...a, body }); } catch { /* navigated away */ }
  });
  await page.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.addInitScript(p => {
    if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); localStorage.setItem('q_cc', '"1"'); localStorage.setItem('q_ga', '"no"');
    localStorage.setItem('q_wl', JSON.stringify(['AAPL', 'MSFT']));
    localStorage.setItem('q_lb', JSON.stringify({ on: true, nick: p }));
    localStorage.setItem('q_rs', JSON.stringify({ AAPL: { note: p, at: Date.now() } }));
    localStorage.setItem('q_name', JSON.stringify(p));
  }, P('ls'));
  // note where injected markup first appears, even if the page replaces it a moment later
  await page.addInitScript(() => { window.__where = ''; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) { const e = n.nodeType === 1 && (n.matches('[id^=pwn],[id^=pws]') ? n : n.querySelector('[id^=pwn],[id^=pws]')); if (e && !window.__where) window.__where = (e.parentElement ? (e.parentElement.closest('[id],[class]') || e.parentElement).outerHTML : e.outerHTML).slice(0, 220).replace(/\s+/g, ' '); } }).observe(document, { childList: true, subtree: true }); });
  await page.goto(BASE + '/'); await page.waitForTimeout(1500);
  for (const h of PAGES) {
    await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(1300);
    // open what a visitor would: tabs, more buttons, the search box with a hostile query
    for (const b of (await page.locator('#m button:visible, #m [role=tab]:visible').all()).slice(0, 6)) await b.click({ timeout: 800, trial: false }).catch(() => {});
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const e = document.querySelector('[id^=pwn],[id^=pws]'), w = window.__pwned || null; window.__pwned = null; const where = e ? (e.parentElement.closest('[id],[class]') || e.parentElement).outerHTML.slice(0, 160).replace(/\s+/g, ' ') : window.__where; window.__where = ''; document.querySelectorAll('[id^=pwn],[id^=pws]').forEach(x => x.remove()); return { pwned: w, el: !!e, where }; });
    ok(!r.pwned && !r.el, `${size.width}px ${h}: injected markup ${r.pwned ? 'ran' : 'became an element'} in ${r.where || '(removed already)'}`);
  }
  const box = page.locator('input[type=search], #q, #gs').first();
  if (await box.count()) { await box.fill(P('q')).catch(() => {}); await page.waitForTimeout(900); }
  ok(!(await page.evaluate(() => window.__pwned || document.querySelector('[id^=pwn],[id^=pws]'))), `${size.width}px search: a hostile search query was put into the page unescaped`);
  await ctx.close();
}
await br.close();
if (fails.length) { console.log(fails.length + ' problem(s):\n  - ' + [...new Set(fails)].join('\n  - ')); process.exit(1); }
console.log(`OK: ${PAGES.length} pages on desktop and phone with hostile names, titles, summaries, nickname, notes and search: nothing ran.`);
