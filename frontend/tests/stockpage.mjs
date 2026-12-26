// The stock page (roadmap step 5): price, chart and key figures on one desktop screen; price, chart, then figures on a
// phone; the last big move split and sourced, or an honest "none"; today's share count filled in. Recorded or made-up data.
import { chromium } from 'playwright';
import { answer } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124';
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const br = await chromium.launch(), J = b => ({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
const EVENT = { symbol: 'NVDA', name: 'NVDA', day0: '2026-11-24', move: -5.86, market: -0.97, abnormal: -4.89, typicalDay: 2.13, sigmas: -2.3, volumeVsAverage: 1.8, recovery: { sessionsChecked: 19, recoveredAfter: null, nowVsBefore: -14.69 } };
const LAST = { symbol: 'NVDA', event: EVENT, headlines: [{ title: 'Nvidia <b>falls</b> after chip rules', url: 'https://news.test/a?x=1&y=2', source: 'Test Wire' }], rule: 'A big day is a move of at least 2%.' };
async function open(path, { w = 1440, h = 900, last = LAST, early = false } = {}) {
  const phone = w < 800, c = await br.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, serviceWorkers: 'block' }), p = await c.newPage();
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('q_ga', '"no"'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); });
  await p.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill(J([])));
  await p.route('**/api/**', async r => {
    const u = new URL(r.request().url()); let a = answer(r.request().url(), r.request().method());
    if (u.pathname === '/api/reaction/last') a = last ? J(last) : { status: 502, contentType: 'application/json', body: '{"error":"down"}' };
    if (early && u.pathname === '/api/asset' && a.status === 200) { // the server leaves out the latest day's early share count
      const b = JSON.parse(a.body), l = b.parts?.history?.bars?.at(-1); if (l) { l.v = null; p.day = String(l.t).slice(0, 10); if (b.parts.quote) b.parts.quote.asOf = p.day; }
      a = J(b);
    }
    try { await r.fulfill(a); } catch { /* navigated away */ }
  });
  await p.goto(BASE + '/' + path); await p.waitForSelector('#kna', { timeout: 20000 }); await p.waitForTimeout(1500);
  p.box = s => p.evaluate(q => { const e = [...document.querySelectorAll('#m ' + q)].find(x => x.offsetWidth); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, r: b.right, t: b.top + scrollY, b: b.bottom + scrollY }; }, s);
  p.over = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  return p;
}
const sharp = p => p.evaluate(() => [...document.querySelectorAll('#m canvas#tc')].every(c => !c.clientWidth || Math.abs(c.width - c.clientWidth * devicePixelRatio) <= 2));
const jobs = [
  async function desktop() {
    const p = await open('#/asset/NVDA'); await p.waitForSelector('#qlb');
    const [price, chart, range, figs, more, tease, story] = await Promise.all(['.big', 'canvas', '#trg', '.kn', '.knr', '#qlb1', '#qlb'].map(p.box));
    for (const [n, b] of Object.entries({ price, chart, range, figs, more, tease })) ok(b && b.b <= 900, `desktop: ${n} is on the first screen (${b && Math.round(b.b)})`);
    ok(figs.x >= chart.r && Math.abs(figs.t - chart.t) < 200, 'desktop: the figures sit beside the chart'); ok(story.t > chart.b && story.t < 1250, 'desktop: the last big move comes right after the chart: ' + Math.round(story.t));
    const cut = await p.evaluate(() => { const t = document.querySelector('.tvt'); return t.scrollWidth - t.clientWidth; }); ok(cut <= 1, `desktop: every chart button shows (${cut}px cut off)`);
    ok(await sharp(p), 'the chart is drawn at its real width, not stretched');
    const t = await p.locator('#qlb').innerText();
    ok(/NVDA fell 5\.9% on November 24, 2026/.test(t) && /market explains about −1\.0%/.test(t) && /−4\.9% was the company: 2\.3 times/.test(t), 'the move is split into market and company: ' + t.slice(0, 160));
    ok(/still 14\.7% below where it started/.test(t) && /1\.8 times the usual number of shares/.test(t), 'what happened next, and the shares traded'); ok(/not proof of the cause/.test(t), 'it never claims a cause');
    ok(await p.locator('#qlb li a').getAttribute('href') === 'https://news.test/a?x=1&y=2' && !(await p.locator('#qlb li b').count()) && /Test Wire/.test(t), 'the headline links to its source, as plain text');
    ok(await p.locator('#qsrc').isVisible() && /In simple terms/.test(await p.locator('#m').innerText()), 'source labels and the plain-English summary stay');
    ok(await p.locator('#m .qrx-st').count() === 0 && (await p.locator('#m').innerText()).split('Quantera research on NVDA').length <= 2, 'nothing is shown twice');
    await p.evaluate(() => scrollTo(0, 0)); await p.click('#qlb1'); await p.waitForTimeout(900); ok(await p.evaluate(() => { const b = document.getElementById('qlb').getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0 && scrollY > 0; }), 'the short line scrolls to the full story');
    await p.getByRole('button', { name: '2 charts' }).click(); await p.waitForTimeout(1500); const [two, below] = await Promise.all(['#cg', '.kn'].map(p.box));
    ok(two.r - two.x > 1000 && below.t > two.b && await p.over() <= 1, 'two charts take the full width, figures under them'); ok(await sharp(p), 'two charts: redrawn at their new width, not stretched'); await p.getByRole('button', { name: '1 chart' }).click(); await p.waitForTimeout(600);
    await p.evaluate(() => KTGO('fin', 1)); await p.waitForTimeout(700); ok(await p.over() <= 1 && !(await p.locator('#qlb').isVisible()), 'the Financials tab shows financials only');
    ok(!p.errs.length, 'desktop errors: ' + p.errs.join(' | ')); await p.context().close();
  },
  async function phone() {
    const p = await open('#/asset/NVDA', { w: 390, h: 844 }); await p.waitForSelector('#qlb');
    const [price, chart, figs, story] = await Promise.all(['.big', 'canvas', '.kn', '#qlb'].map(p.box));
    ok(price.b < chart.t && chart.t < 700 && chart.b < figs.t && figs.b < story.t, `phone: price, chart, figures, last big move (${[price.t, chart.t, figs.t, story.t].map(Math.round)})`); ok(await p.over() <= 1, 'phone: no sideways scrolling');
    ok(!p.errs.length, 'phone errors: ' + p.errs.join(' | ')); await p.context().close();
  },
  async function layout() { // one plain heading, price before the buttons on a phone, a header nothing shows through, tables that fit
    const fits = (p, w) => p.evaluate(q => { const e = document.querySelector(q), t = e?.querySelector('table'); return t ? t.scrollWidth - e.clientWidth : 999; }, w);
    const solid = p => p.evaluate(() => { const c = getComputedStyle(document.querySelector('header'), '::before'), m = /^rgba?\(([^)]+)\)/.exec(c.backgroundColor)?.[1].split(/[, /]+/) || []; return c.backgroundImage === 'none' && m.length >= 3 && (m.length === 3 || +m[3] === 1); });
    const p = await open('#/asset/NVDA', { w: 375, h: 812 }); await p.waitForSelector('#qfbtn');
    ok(await p.evaluate(() => [...document.querySelectorAll('h1')].map(e => e.innerText.trim()).join('|')) === 'NVIDIA (NVDA)', 'one main heading: NVIDIA (NVDA)');
    const [name, price, act] = await Promise.all(['.asttl h1', '.big', '.asact'].map(p.box));
    ok(price.t - name.b < 12 && act.t >= price.b && act.t - price.b < 70, `phone: name, price, then the buttons (${[name.b, price.t, price.b, act.t].map(Math.round)})`);
    ok(await p.evaluate(() => ['Share', 'Watch', 'Add to folder', 'Practice trade'].every(w => document.querySelector('.asact').innerText.includes(w))), 'phone: all four buttons are there');
    for (const w of [375, 768, 1000, 1131, 1440]) {
      await p.setViewportSize({ width: w, height: 900 });
      await p.evaluate(() => { location.hash = '#/markets'; }); await p.waitForSelector('.mkx tbody tr'); await p.waitForTimeout(500); ok(await fits(p, '.mkt-w') <= 1, `Markets fits at ${w}: ${await fits(p, '.mkt-w')}px over`);
      await p.evaluate(() => { location.hash = '#/private'; }); await p.waitForSelector('.pvtt tr.r'); await p.waitForTimeout(500); ok(await fits(p, '#pvb') <= 1, `Private companies fits at ${w}: ${await fits(p, '#pvb')}px over`);
      const row = await p.locator('.pvtt tr.r').first().innerText(); ok((row.match(/\$/g) || []).length >= 3 && /20\d\d/.test(row), `Private companies at ${w} keeps the value, share price, money raised and last round: ${row.slice(0, 160)}`);
      ok(/estimate/i.test(await p.locator('.pvtt tr').first().innerText()) && await solid(p), `at ${w}: estimates stay labelled and the header is solid`);
    }
    await p.evaluate(() => { location.hash = '#/'; }); await p.waitForTimeout(1200); ok(await solid(p), 'home: the header is solid'); await p.evaluate(() => scrollTo(0, 420)); await p.waitForFunction(() => document.documentElement.classList.contains('qcondensed')); await p.waitForTimeout(500); ok(await solid(p), 'home, scrolled: the header is solid'); await p.evaluate(() => setTheme_('dark')); await p.waitForTimeout(300); ok(await solid(p), 'home, dark: the header is solid');
    ok(!p.errs.length, 'layout errors: ' + p.errs.join(' | ')); await p.context().close();
  },
  async function quiet() {
    const p = await open('#/asset/NVDA', { last: { ...LAST, event: null, headlines: [] } }); await p.waitForSelector('#qlb');
    ok(/hasn’t had a big day/.test(await p.locator('#qlb').innerText()) && !(await p.locator('#qlb1').count()), 'no big day: said plainly, with no short line'); await p.context().close();
    const q = await open('#/asset/NVDA', { last: { ...LAST, headlines: [] } }); await q.waitForSelector('#qlb');
    ok(/no headline naming NVDA/.test(await q.locator('#qlb').innerText()), 'no headline: said plainly'); await q.context().close();
  },
  async function down() {
    const p = await open('#/asset/NVDA', { last: null, early: true });
    ok(!(await p.locator('#qlb').count()) && await p.locator('#m .kn').first().isVisible() && await p.locator('#m canvas').first().isVisible(), 'the page still works when the move can’t be loaded'); ok(!p.errs.length, 'down errors: ' + p.errs.join(' | '));
    const v = await p.evaluate(() => ({ v: QLIVE.ohlc.NVDA?.at(-1)?.v, on: String(QLIVE.quote.NVDA?.asOf || '').slice(0, 10) }));
    ok(p.day, 'the recorded page has daily bars'); ok(v.on === p.day && v.v > 0, 'the latest day’s missing share count is filled in: ' + JSON.stringify(v));
    await p.context().close();
  },
];
for (let i = 0; i < jobs.length; i += 2) await Promise.all(jobs.slice(i, i + 2).map(f => f().catch(e => fails.push(f.name + ': ' + e.message.split('\n')[0]))));
await br.close();
if (fails.length) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('OK: price, chart and figures on one screen, phone order, last big move split and sourced, honest when unknown, the latest volume filled.');
