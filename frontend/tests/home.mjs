// The homepage and the design rules (roadmap step 4): five sections, stock search first, one measured move with a real
// chart, a chart on every study card, contents and key figures beside a study, Trade's percentages on one row, the 3D
// map on Markets only, and no purple or blue text on gold buttons. Recorded or made-up data only.
import { chromium } from 'playwright';
import { answer } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124';
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const br = await chromium.launch(), J = b => ({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
const D = n => new Date(Date.UTC(2026, 11, 22 - n, 12)).toISOString().slice(0, 10);
const row = (symbol, day0, sigmas, o = {}) => ({ headline: `${symbol} story`, day0, symbol, market_cap: 5e10, move_pct: -4, abnormal_pct: -6, typical_day: 2, sigmas, named: true, ...o });
const RECENT = [row('AAA', D(0), 1.2), row('AMAT', D(1), -3), row('SMALL', D(1), 9, { market_cap: 2e9 }), row('ROUND', D(1), 8, { named: false }), row('OLD', D(9), 7), row('AAPL', D(3), 2)];
const BARS = Array.from({ length: 60 }, (_, i) => ({ t: D(59 - i), o: 100, h: 101, l: 99, c: 100 + i / 2, v: 1 }));
async function open(path, { phone, down, size } = {}) {
  const c = await br.newContext({ viewport: size || (phone ? { width: 390, height: 844 } : { width: 1280, height: 850 }), isMobile: !!phone, hasTouch: !!phone, serviceWorkers: 'block' }), p = await c.newPage();
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('q_ga', '"no"'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); });
  await p.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill(J([])));
  await p.route('**/api/**', async r => {
    const u = new URL(r.request().url()); let a = answer(r.request().url(), r.request().method());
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
    // The home page is in index.html: headline, search and layout show before any script arrives, and then don't move.
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); let go;
    const wait = new Promise(r => { go = r; }); await p.route('**/assets/*.js', async r => { await wait; await r.continue(); }); await p.route('**/api/**', r => r.fulfill(J({ ok: true, market: true })));
    await p.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill(J([])));
    await p.goto(BASE + '/', { waitUntil: 'commit' }); await p.waitForSelector('#m .qhm h1'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
    const at = () => p.evaluate(() => ['.qhm h1', '.qhm .lead', '#qhm-q', '.qhm-a>.btn'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); }).join(' '));
    const a = await at(); await p.fill('#qhm-q', 'nvi'); go(); await p.waitForFunction(() => document.getElementById('qmenus-css'), null, { timeout: 20000 }); await p.waitForTimeout(1500);
    ok(a === await at(), `the first paint moves when scripts arrive: ${a} -> ${await at()}`); ok(await p.inputValue('#qhm-q') === 'nvi', 'a half-typed search survives the page starting up');
    await p.evaluate(() => { location.hash = '#/stocks'; }); await p.waitForTimeout(900); await p.evaluate(() => { location.hash = '#/'; }); await p.waitForTimeout(900); ok(await p.locator('#m .qhm h1').count() === 1, 'the homepage comes back after visiting another page');
    const q = await c.newPage(); await q.goto(BASE + '/#/learn', { waitUntil: 'commit' }); await q.waitForSelector('#m', { state: 'attached' }); await q.waitForTimeout(600); ok(!(await q.locator('#m .qhm').count()), 'another address never shows the homepage first');
  },
  async function homepage() {
    const p = await open(''); ok(await p.see('.qhm-big'), 'the move of the week is shown'); ok(await p.see('.qhm-c .qmc svg'), 'study cards have charts');
    const r = await p.evaluate(() => { const box = e => e.getBoundingClientRect(), $ = s => document.querySelector(s); return {
      h1: [...document.querySelectorAll('h1')].map(e => e.innerText), sections: document.querySelectorAll('.qhm > section').length, gone: document.querySelectorAll('#qdhome,.qx-paths,#faq,#tr,#city').length,
      gold: [...document.querySelectorAll('.qhm-h .btn')].map(b => b.innerText + (b.classList.contains('p') ? '*' : '')).join(), move: $('.qhm-mt').innerText, chart: !!$('.qmc-l path.l') && !!$('.qmc-l .pt'), bar: document.querySelectorAll('.qhm-mc .qrx-seg').length,
      studies: document.querySelectorAll('#qhm-st .qhm-c').length, charts: document.querySelectorAll('#qhm-st .qmc svg').length, email: !!$('#qhm-nl input[type=email]'),
      bg: getComputedStyle(document.body).backgroundColor, card: getComputedStyle($('.qhm-m')).backgroundColor, serif: [...document.querySelectorAll('#m *')].filter(e => e.children.length === 0 && e.innerText && /Fraunces/.test(getComputedStyle(e).fontFamily)).length,
      nav: box($('#nav')).right, acct: box($('#acct')).left }; });
    ok(r.h1.join() === 'See why stocks move.', 'one headline: ' + r.h1); ok(r.sections === 5, `five sections, found ${r.sections}`); ok(!r.gone, 'old sections or background drawings are back');
    ok(r.gold === 'Search*,Try a comparison', 'search first, comparison second: ' + r.gold);
    ok(/Applied Materials\s+−4\.0%/.test(r.move) && /about \+2\.0%/.test(r.move) && /−6\.0%/.test(r.move) && /3\.0 times/.test(r.move) && /Move of the week/.test(r.move), 'the week’s most unusual large, named move, split correctly: ' + r.move);
    ok(r.chart && r.bar === 2, 'the move has a price chart with the day marked, and a reaction bar'); ok(r.studies === 3 && r.charts === 3, `three studies with charts: ${r.studies}/${r.charts}`); ok(r.email, 'email sign-up');
    ok(r.bg === 'rgb(247, 245, 240)' && r.card === 'rgb(255, 255, 255)', `ivory page, white cards: ${r.bg} ${r.card}`); ok(r.serif === 1, `only the headline is serif (${r.serif})`); ok(r.acct > r.nav, 'Sign in is not under the menu');
    await p.fill('#qhm-q', 'micro'); ok(await p.see('.qhm-sg [data-s=MSFT]'), 'suggestions appear'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); ok(await p.getAttribute('#qhm-q', 'aria-activedescendant') === 'qhm-o1', 'arrow keys choose');
    await p.keyboard.press('Enter'); await p.waitForTimeout(500); ok(await p.evaluate(() => location.hash) === '#/asset/MSFT', 'Enter opens the chosen stock'); ok(!p.errs.length, 'homepage errors: ' + p.errs.join('; '));
  },
  async function phoneAndOutage() {
    const p = await open('', { phone: 1, down: 1 }); ok(await p.see('.qhm-mt .btn'), 'without reaction data the section offers the tool'); ok(/can’t be loaded/.test(await p.innerText('#qhm-mv')), 'it says the data can’t be loaded');
    await p.fill('#qhm-q', 'apple'); await p.tap('.qhm-s .btn'); await p.waitForTimeout(1200); ok(await p.evaluate(() => location.hash) === '#/asset/AAPL', 'Search opens the first match');
    await p.goto(BASE + '/#/'); await p.waitForTimeout(1200); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: no sideways scrolling'); ok(!p.errs.length, 'phone errors: ' + p.errs.join('; '));
  },
  async function study() {
    const p = await open('#/research/tesla-q3-2026-cars-ai-and-valuation'); ok(await p.see('.qra .side dl'), 'key figures beside the study');
    const r = await p.evaluate(() => { const b = s => document.querySelector(s).getBoundingClientRect(); return { right: b('.qra .side').left >= b('.qra .bd').right, toc: document.querySelectorAll('.qra .side .toc li').length, bar: document.querySelectorAll('.qra .rxb .qrx-seg').length }; });
    ok(r.right && r.toc > 4 && r.bar === 2, 'contents and figures on the right, reaction bar in the text: ' + JSON.stringify(r));
    await p.evaluate(() => { location.hash = '#/research'; }); await p.see('.qrl-card'); ok(await p.evaluate(() => document.querySelectorAll('.qrl-card').length === document.querySelectorAll('.qrl-card .qmc svg').length), 'every study card has a chart');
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
  async function newsSearch() {
    // Searching the news for a person: stories, a plain "none found", and a busy provider each say something true
    const p = await open('#/markets'); const asked = [], art = { id: 'fh1', title: 'Elon Musk speaks', summary: '', url: 'https://news.test/1', source: 'Test', publishedAt: new Date().toISOString(), symbols: [] };
    await p.route('**/api/news**', r => { const u = new URL(r.request().url()), q = u.searchParams.get('q') || '', s = u.searchParams.get('symbols') || ''; asked.push(q ? 'q=' + q : 's=' + s);
      return r.fulfill(/busy/i.test(q) ? { status: 429, contentType: 'application/json', body: '{"error":"limit"}' } : J({ articles: /musk/i.test(q) ? [art] : [] })); });
    const at = async (h, re) => { await p.evaluate(x => { location.hash = x; }, h); return p.waitForFunction(x => new RegExp(x).test(document.getElementById('nl')?.innerText || ''), re, { timeout: 8000 }).then(() => true, () => false); };
    ok(await at('#/news/Elon%20Musk', 'Elon Musk speaks'), 'news: a person search shows stories'); ok(await at('#/news/MUSK', 'Elon Musk speaks') && asked.includes('q=MUSK'), 'news: a name in capitals is searched as words too');
    ok(await at('#/news/Nobody%20Atall', 'No recent business stories mention “Nobody Atall”'), 'news: nothing found is said plainly'); ok(await at('#/news/Busy%20Person', 'couldn’t search for “Busy Person”'), 'news: a failed search is not called an outage');
    ok(!p.errs.length, 'news errors: ' + p.errs.join('; ')); await p.context().close();
  },
];
for (let i = 0; i < jobs.length; i += 2) await Promise.all(jobs.slice(i, i + 2).map(f => f().catch(e => fails.push(f.name + ': ' + e.message.split('\n')[0]))));
await br.close();
if (fails.length) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('OK: five sections, search first, a real measured move, charts on studies, figures beside studies, one-row percentages, map on Markets, no purple.');
