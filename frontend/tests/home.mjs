// The homepage and the design rules. The owner chose the classic homepage (Dec 2026): the QUANTERA wordmark, "Same news.
// Different world.", live figures and a drawn background, then research, markets, tools, stories, the 3D map and questions.
// Also: contents and key figures beside a study, a chart on every study card, Trade's percentages on one row, the 3D map
// on Markets, and no purple or blue text on gold buttons. Recorded or made-up data only.
import { chromium } from 'playwright';
import { answer } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124';
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const br = await chromium.launch(), J = b => ({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
const D = n => new Date(Date.UTC(2026, 11, 22 - n, 12)).toISOString().slice(0, 10);
const row = (symbol, day0, sigmas, o = {}) => ({ headline: `${symbol} story`, day0, symbol, market_cap: 5e10, move_pct: -4, abnormal_pct: -6, typical_day: 2, sigmas, named: true, ...o });
const RECENT = [row('AAA', D(0), 1.2), row('AMAT', D(1), -3), row('SMALL', D(1), 9, { market_cap: 2e9 }), row('ROUND', D(1), 8, { named: false }), row('OLD', D(9), 7), row('AAPL', D(3), 2)];
const BARS = Array.from({ length: 60 }, (_, i) => ({ t: D(59 - i), o: 100, h: 101, l: 99, c: 100 + i / 2, v: 1 }));
async function open(path, { phone, down, dead, size } = {}) {
  const c = await br.newContext({ viewport: size || (phone ? { width: 390, height: 844 } : { width: 1280, height: 850 }), isMobile: !!phone, hasTouch: !!phone, serviceWorkers: 'block' }), p = await c.newPage();
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('q_ga', '"no"'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); });
  await p.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill(J([])));
  await p.route('**/api/**', async r => {
    const u = new URL(r.request().url()); let a = answer(r.request().url(), r.request().method());
    if (dead && /^\/api\/(markets|quotes?|news)$/.test(u.pathname)) a = { status: 503, contentType: 'application/json', body: '{}' };
    if (u.pathname === '/api/reaction/tracker') a = down ? { status: 500, contentType: 'application/json', body: '{}' } : J({ recent: RECENT });
    if (u.pathname === '/api/history' && u.searchParams.get('symbol') === 'AMAT') a = J({ symbol: 'AMAT', source: 'Test', bars: BARS });
    if (u.pathname === '/api/overview' && u.searchParams.get('symbol') === 'AMAT') a = J({ symbol: 'AMAT', name: 'Applied Materials, Inc.' });
    try { await r.fulfill(a); } catch { /* navigated away */ }
  });
  await p.goto(BASE + '/' + path); await p.waitForFunction(() => document.getElementById('qmenus-css'), null, { timeout: 20000 });
  p.see = s => p.waitForSelector(s, { timeout: 12000 }).then(() => true, () => false);
  return p;
}
const jobs = [
  async function firstPaint() {
    // The home page is in index.html: the whole opening screen shows before any script arrives, and then don't move.
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); let go;
    const wait = new Promise(r => { go = r; }); await p.route('**/assets/*.js', async r => { await wait; await r.continue(); }); await p.route('**/api/**', r => r.fulfill(J({ ok: true, market: true })));
    await p.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill(J([])));
    await p.goto(BASE + '/', { waitUntil: 'commit' }); await p.waitForSelector('#m .hm h1'); await p.waitForFunction(() => document.querySelector('link[href="/fonts/fonts.css"]')?.media === 'all', null, { timeout: 20000 }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500); // the font stylesheet loads late: measured before it, the text would move because of the font, not the scripts
    const at = () => p.evaluate(() => ['.qh-brand', '.qh-h1', '.hm .lead', '.hm .cta>.btn', '.qh-alt', '.hm .fine', '.hm-facts'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); }).join(' '));
    const a = await at(); await p.evaluate(() => { document.querySelector('.qh-h1').dataset.first = '1'; }); go(); await p.waitForFunction(() => document.getElementById('qmenus-css'), null, { timeout: 20000 }); await p.waitForTimeout(1500);
    ok(await p.locator('.qh-h1[data-first]').count() === 1, 'the opening screen is kept, not drawn again'); ok(a === await at(), `the first paint moves when scripts arrive: ${a} -> ${await at()}`);
    await p.evaluate(() => { location.hash = '#/stocks'; }); await p.waitForTimeout(900); await p.evaluate(() => { location.hash = '#/'; }); await p.waitForTimeout(900); ok(await p.locator('#m .hm h1').count() === 1, 'the homepage comes back after visiting another page');
    const q = await c.newPage(); await q.goto(BASE + '/#/learn', { waitUntil: 'commit' }); await q.waitForSelector('#m', { state: 'attached' }); await q.waitForTimeout(600); ok(!(await q.locator('#m .hm').count()), 'another address never shows the homepage first');
  },
  async function effects() { // the background moves on every device, whatever the device asks for, and stops only with "Reduce motion" in Settings
    const look = async (w, off) => {
      const c = await br.newContext({ viewport: { width: w, height: 844 }, isMobile: w < 700, hasTouch: w < 700, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await c.newPage();
      await p.addInitScript(o => { localStorage.setItem('q_ga', '"no"'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); if (o) localStorage.setItem('q_rmo', '1'); window.__f = 0; window.__raf = 0; const P = CanvasRenderingContext2D.prototype, d = P.clearRect; P.clearRect = function (...x) { if (this.canvas.id === 'tr') __f++; return d.apply(this, x); }; const r = requestAnimationFrame; window.requestAnimationFrame = f => { __raf++; return r(f); }; }, off);
      await p.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill(J([]))); await p.route('**/api/**', r => r.fulfill(answer(r.request().url(), r.request().method())).catch(() => {}));
      await p.goto(BASE + '/'); await p.waitForFunction(() => document.getElementById('qmenus-css'), null, { timeout: 20000 }); await p.waitForTimeout(4000);
      const at = () => p.evaluate(() => ({ x: Math.round(document.getElementById('tr').getBoundingClientRect().left * 10), f: __f, raf: __raf, wide: document.documentElement.scrollWidth - innerWidth })), a = await at(); await p.waitForTimeout(2000); const b = await at(); await c.close(); return { slid: a.x !== b.x, drawn: b.f - a.f, raf: b.raf - a.raf, wide: b.wide };
    };
    const [phone, desk, phoneOff, deskOff] = await Promise.all([look(390), look(1440), look(390, true), look(1440, true)]);
    ok(phone.slid && phone.wide <= 0, 'phone: the background moves, with no sideways scrolling: ' + JSON.stringify(phone)); ok(phone.raf < 20, `phone: nothing wakes the page every frame (${phone.raf} in 2 s)`);
    ok(desk.drawn > 5, 'computer: the background moves: ' + JSON.stringify(desk)); ok(!phoneOff.slid && !deskOff.slid && deskOff.drawn < 2 && phoneOff.drawn < 2, '"Reduce motion" in Settings stops it: ' + JSON.stringify([phoneOff, deskOff]));
  },
  async function homepage() {
    const p = await open(''); ok(await p.see('.qh-desk #qhst[href*="#/research/"]'), 'the latest study is shown'); ok(await p.see('.hl a .p') && await p.see('.hmv a .nm'), 'markets and movers are filled'); ok(await p.see('.qh3-t b'), 'live figures beside the headline');
    await p.waitForTimeout(700); const r = await p.evaluate(() => { const box = e => e.getBoundingClientRect(), $ = s => document.querySelector(s); return {
      h1: [...document.querySelectorAll('h1')].map(e => e.innerText.replace(/\s+/g, ' ')), order: [...document.querySelectorAll('.hm > section')].map(e => e.id || (e.classList.contains('hm-open') ? 'open' : e.classList.contains('qh-desk') ? 'desk' : e.querySelector('.hm-do') ? 'tools' : e.querySelector('.qh-nl') ? 'email' : 'start')).join(),
      gold: [...document.querySelectorAll('.hm-open .btn')].map(b => b.innerText + (b.classList.contains('p') ? '*' : '')).join(), email: !!$('.qh-nl input[type=email]'), drawn: getComputedStyle($('#tr')).display !== 'none' || !!$('.qh3-cv'), bg: getComputedStyle(document.body).backgroundColor,
      nav: box($('#nav')).right, acct: box($('#acct')).left, wide: document.documentElement.scrollWidth - innerWidth }; });
    ok(r.h1.join() === 'Same news. Different world.', 'one headline: ' + r.h1); ok(r.order === 'open,desk,hm-now,tools,hmn,city,email,faq,qdhome,start', 'sections in order: ' + r.order); ok(r.gold === 'Read the research*,Compare reactions to the news', 'main buttons: ' + r.gold);
    ok(r.email, 'email sign-up'); ok(r.drawn, 'the drawn background'); ok(r.bg === 'rgb(247, 245, 240)', 'ivory page: ' + r.bg); ok(r.acct > r.nav, 'Sign in is not under the menu'); ok(r.wide <= 0, 'no sideways scrolling');
    await p.evaluate(() => document.getElementById('city').scrollIntoView()); ok(await p.see('#city canvas') && await p.waitForFunction(() => /are up today|rose in the last session/.test(document.querySelector('#cpn')?.innerText || ''), null, { timeout: 12000 }).then(() => true, () => false), 'the 3D map draws when reached');
    await p.evaluate(() => scrollTo(0, 1e6)); await p.waitForTimeout(400); ok(await p.locator('#sf a').first().isVisible(), 'the footer is visible');
    await p.evaluate(() => { location.hash = '#/learn'; }); await p.waitForTimeout(700); ok(await p.evaluate(() => getComputedStyle(document.getElementById('tr')).display === 'none' && getComputedStyle(document.getElementById('trv')).display === 'none' && !document.querySelector('.qh3-cv')?.isConnected), 'the background is only on the homepage'); ok(!p.errs.length, 'homepage errors: ' + p.errs.join('; ')); await p.context().close();
  },
  async function phoneAndOutage() {
    // With every price source down, the page still stands and says so
    const p = await open('', { phone: 1, dead: 1 }); ok(await p.waitForFunction(() => /unavailable right now/.test(document.querySelector('#hml')?.innerText || ''), null, { timeout: 12000 }).then(() => true, () => false), 'an outage is said plainly');
    ok(await p.locator('.qh-h1').isVisible() && await p.locator('.hm-open .btn.p').isVisible(), 'the opening screen survives an outage'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling on a phone'); ok(!(await p.locator('.qh3-cv').count()), 'no 3D on phones'); ok(!p.errs.length, 'outage errors: ' + p.errs.join('; ')); await p.context().close();
  },
  async function study() {
    const p = await open('#/research/tesla-q3-2026-cars-ai-and-valuation'); ok(await p.see('.qra .side dl'), 'key figures beside the study');
    const r = await p.evaluate(() => { const b = s => document.querySelector(s).getBoundingClientRect(); return { right: b('.qra .side').left >= b('.qra .bd').right, toc: document.querySelectorAll('.qra .side .toc li').length, bar: document.querySelectorAll('.qra .rxb .qrx-seg').length }; });
    ok(r.right && r.toc > 4 && r.bar === 2, 'contents and figures on the right, reaction bar in the text: ' + JSON.stringify(r));
    await p.evaluate(() => { location.hash = '#/research'; }); await p.see('.qrl-card'); ok(await p.evaluate(() => document.querySelectorAll('.qrl-card').length === document.querySelectorAll('.qrl-card .qmc svg').length), 'every study card has a chart');
    // drawn again while it is open, the article never goes back to "loading"; and a late answer never lands on another page
    await p.evaluate(() => { location.hash = '#/research/tesla-q3-2026-cars-ai-and-valuation'; }); await p.see('article.qra .side dl');
    const again = await p.evaluate(async () => { let empty = 0; const o = new MutationObserver(() => { if (!document.querySelector('article.qra .bd')) empty++; }); o.observe(document.getElementById('m'), { childList: true }); route(); route(); route(); await new Promise(f => setTimeout(f, 1500)); o.disconnect(); return { empty, there: document.querySelectorAll('article.qra .side dl').length, question: document.querySelectorAll('article.qra .qp-rq button[data-i]').length }; });
    ok(again.empty === 0 && again.there === 1 && again.question === 3, 'the study stays on screen while it is drawn again: ' + JSON.stringify(again));
    await p.route('**/research/*.html', async r => { await new Promise(f => setTimeout(f, 700)); await r.continue().catch(() => {}); }); await p.evaluate(() => { route(); location.hash = '#/learn'; }); await p.waitForTimeout(1600); ok(!(await p.locator('article.qra').count()), 'a study that arrives late does not cover the page you moved to');
    ok(!p.errs.length, 'study errors: ' + p.errs.join('; '));
  },
  async function tradeAndMap() {
    const p = await open('#/trade/AAPL'); ok(await p.see('.wsp button'), 'percentage buttons');
    const y = await p.evaluate(() => [...document.querySelectorAll('.wsp button')].map(b => [b.innerText, Math.round(b.getBoundingClientRect().top)])); ok(y.map(x => x[0]).join() === '25%,50%,75%,100%' && new Set(y.map(x => x[1])).size === 1, '25/50/75/100% on one row: ' + JSON.stringify(y));
    for (const h of ['#/trade/AAPL', '#/', '#/learn', '#/markets', '#/dashboard']) {
      await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(1300);
      const bad = await p.evaluate(() => { const rgb = c => (c.match(/[\d.]+/g) || []).map(Number), out = []; for (const e of document.querySelectorAll('body *')) { if (!e.offsetParent) continue; const c = getComputedStyle(e), t = rgb(c.color), b = rgb(c.backgroundColor), blue = ([r, g, x]) => x > r + 60 && x > g + 60, purple = ([r, g, x, a]) => a !== 0 && r > g + 45 && x > r + 25;
        if (e.matches('.btn.p') && blue(t)) out.push('blue on gold: ' + e.innerText); if (e.innerText && purple(t) || purple(b)) out.push('purple: ' + e.tagName + '.' + e.className); } return [...new Set(out)].slice(0, 4); });
      ok(!bad.length, h + ' ' + bad.join(', '));
    }
    await p.evaluate(() => { location.hash = '#/markets'; }); await p.waitForTimeout(1200); await p.locator('.qtabs button', { hasText: 'Breadth' }).click(); await p.evaluate(() => document.getElementById('city').scrollIntoView()); ok(await p.see('#city .q3w canvas'), 'the 3D map is on Markets'); ok(!p.errs.length, 'trade and map errors: ' + p.errs.join('; '));
  },
  async function newsBeforeHealth() {
    // First visit: until the site knows whether news is on it says "loading", and only a real failure says "unavailable"
    for (const up of [true, false]) {
      const p = await (await br.newContext()).newPage(); await p.addInitScript(() => localStorage.setItem('q_ga', '"no"'));
      let go; const wait = new Promise(r => { go = r; });
      await p.route('**/api/**', r => r.fulfill(J({}))); await p.route('**/api/news**', r => r.fulfill(J({ articles: [{ id: 'fh2', title: 'First headline', summary: '', url: 'https://news.test/2', source: 'Test', publishedAt: new Date().toISOString(), symbols: [] }] })));
      await p.route('**/api/health', async r => { await wait; return up ? r.fulfill(J({ ok: true, market: true, news: true })) : r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }); });
      await p.goto(BASE + '/#/news'); await p.waitForFunction(() => document.getElementById('nl')?.innerText.trim());
      ok(/^Loading/.test(await p.evaluate(() => document.getElementById('nl').innerText.trim())), 'news: not called unavailable before the first answer'); go();
      ok(await p.waitForFunction(x => new RegExp(x).test(document.getElementById('nl')?.innerText || ''), up ? 'First headline' : 'temporarily unavailable', { timeout: 8000 }).then(() => true, () => false), 'news: after the first answer, ' + (up ? 'stories' : 'a plain outage message'));
      await p.context().close();
    }
  },
  async function newsSearch() {
    // Searching the news for a person: stories, a plain "none found", and a busy provider each say something true
    const p = await open('#/markets'); const asked = [], art = { id: 'fh1', title: 'Elon Musk speaks', summary: '', url: 'https://news.test/1', source: 'Test', publishedAt: new Date().toISOString(), symbols: [] };
    await p.route('**/api/news**', r => { const u = new URL(r.request().url()), q = u.searchParams.get('q') || '', s = u.searchParams.get('symbols') || ''; asked.push(q ? 'q=' + q : 's=' + s);
      return r.fulfill(/busy/i.test(q) ? { status: 429, contentType: 'application/json', body: '{"error":"limit"}' } : J({ articles: /musk/i.test(q) ? [art] : [] })); });
    await p.route('**/api/search**', r => { const q = new URL(r.request().url()).searchParams.get('q'); return r.fulfill(J({ results: q === 'NVDA' ? [{ symbol: 'NVDA', name: 'NVIDIA CORP' }] : [{ symbol: q + '.L', name: 'Something else' }] })); });
    const at = async (h, re) => { await p.evaluate(x => { location.hash = x; }, h); return p.waitForFunction(x => new RegExp(x).test(document.getElementById('nl')?.innerText || ''), re, { timeout: 8000 }).then(() => true, () => false); };
    ok(await at('#/news/Elon%20Musk', 'Elon Musk speaks'), 'news: a person search shows stories'); ok(await at('#/news/MUSK', 'Elon Musk speaks') && asked.includes('q=MUSK') && !asked.includes('s=MUSK'), 'news: a name in capitals is searched as words, not as a ticker');
    asked.length = 0; await at('#/news/NVDA', 'NVDA'); await p.waitForTimeout(600); ok(asked.includes('s=NVDA') && asked.filter(x => x === 's=NVDA').length === 1, 'news: a real ticker is asked for once, by symbol: ' + asked);
    ok(await at('#/news/Nobody%20Atall', 'No recent business stories mention “Nobody Atall”'), 'news: nothing found is said plainly'); ok(await at('#/news/Busy%20Person', 'couldn’t search for “Busy Person”'), 'news: a failed search is not called an outage');
    ok(!p.errs.length, 'news errors: ' + p.errs.join('; ')); await p.context().close();
  },
];
for (let i = 0; i < jobs.length; i += 2) await Promise.all(jobs.slice(i, i + 2).map(f => f().catch(e => fails.push(f.name + ': ' + e.message.split('\n')[0]))));
await br.close();
if (fails.length) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('OK: the classic homepage in order, its opening screen shown before any script, charts on studies, figures beside studies, one-row percentages, map on Markets, no purple.');
