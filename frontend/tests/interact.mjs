// Interaction test: does every page work when someone actually uses it?
// Runs against a static server for frontend/public (BASE, default http://localhost:8124) with /api answered from
// recorded live data (fixtures.mjs). Fails on any uncaught page error, sideways scrolling, or broken text
// ("undefined", "NaN", "[object Object]") and on any of these not working:
//   1. Click everything: every visible, safe button and tab on every page, desktop and phone
//   2. Flows: search, command menu, stock tabs, watchlist, a paper trade, chart ranges, types, indicators, layouts and
//      drawing, news story options, settings, valuation inputs, lesson quiz
//   3. Slow API: pages show a loading state, then their content
//   4. Failed API: pages show a message instead of breaking
//   5. Phone: the bottom navigation and key buttons work with taps
import { chromium } from 'playwright';
import { useFixtures, STORIES, answer } from './fixtures.mjs';
import { readFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8124';
const ONLY = process.env.ONLY || ''; // e.g. ONLY=flows to run one part while debugging
const ROUTES = ['', 'markets', 'world', 'news', 'stocks', 'screener', 'compare', 'ipos', 'asset/AAPL', 'trade/AAPL', 'plan',
  'portfolio', 'planner', 'learn', 'glossary', 'ai', 'macro', 'calendar', 'about', 'settings', 'settings/appearance', 'settings/charts', 'settings/help', 'options', 'valuation/AAPL',
  'asset/AAPL/research', 'lesson/pe', 'report', 'report/AAPL', 'private', 'leaderboard', 'insights', 'research', 'research/nvidia-q2-fy2027-earnings-reaction', 'challenge'];
// Buttons that leave the page, ask the browser for something, download, or delete data are not clicked blindly.
const SKIP = /delete|log ?out|sign ?out|reset|clear all|remove all|leave the leaderboard|full ?screen|save chart image|share|notify me|download|export|print|install|continue with google|enable alerts|turn on alerts/i;
const BROKEN = /\b(undefined|NaN)\b|\[object Object\]/;
const failures = [];
const fail = (where, what) => { failures.push(`${where}: ${what}`); };

async function newPage(browser, size, mode = 'ok') {
  const phone = size === 'phone';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_ga', '"no"'); localStorage.setItem('q_priv', '"all"'); } catch (e) {} });
  const page = await ctx.newPage();
  await useFixtures(page, mode);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.dismiss().catch(() => {}));
  return { ctx, page, errors };
}

async function checks(page, errors, where, w) {
  for (const e of errors.splice(0)) fail(where, `page error: ${e}`);
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, text: (document.getElementById('m') || document.body).innerText }));
  if (r.sw > r.cw + 1) fail(where, `page is ${r.sw}px wide on a ${r.cw}px screen`);
  const bad = BROKEN.exec(r.text);
  if (bad) { const i = r.text.indexOf(bad[0]); fail(where, `broken text "${r.text.slice(Math.max(0, i - 40), i + 30).replace(/\s+/g, ' ')}"`); }
  return r;
}
const go = async (page, route) => { await page.evaluate(r => { location.hash = '#/' + r; }, route); await page.waitForTimeout(1400); };

// ---------- 1. click everything ----------
async function clickEverything(browser, size) {
  const { ctx, page, errors } = await newPage(browser, size);
  await page.goto(BASE + '/'); await page.waitForTimeout(2000);
  // Homepage: the movers and the research cards draw (home.mjs checks the details)
  if (!(await page.waitForSelector('#hmv .hm-mv a', { timeout: 8000 }).catch(() => null)) || !(await page.locator('.qh-desk .qh-card').count()))
    fail(`${size} homepage`, 'the movers or the research cards are missing');
  // Visual Learning Lab: lesson calculators draw a labelled picture and link to a real company's sourced figures
  await go(page, 'lesson/pe');
  const lab = await page.evaluate(() => ({ svg: document.querySelector('#wo .qlab svg[role=img]')?.getAttribute('aria-label') || '', real: !!document.querySelector('.qcase a[href^="#/"]') }));
  if (!lab.svg) fail(`${size} #/lesson/pe`, 'the visual lab picture (with a text alternative) is missing');
  if (!lab.real) fail(`${size} #/lesson/pe`, 'the "Try it on a real company" link is missing');
  await checks(page, errors, `${size} #/lesson/pe`);
  let clicked = 0;
  for (const route of ROUTES) {
    await go(page, route);
    const where = `${size} #/${route}`;
    await checks(page, errors, where);
    // one design system: page title at the shared size, buttons and chips on one line at the shared heights
    const ds = await page.evaluate(() => {
      const m = document.getElementById('m'), out = [];
      const t = m.querySelector('h1') || m.querySelector('h2.qpt');
      if (t && !m.querySelector('.hm') && Math.abs(parseFloat(getComputedStyle(t).fontSize) - parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--q-title') || '0')) > 0.5 && window.__qTitle && Math.abs(parseFloat(getComputedStyle(t).fontSize) - window.__qTitle) > 0.5) out.push(`title is ${getComputedStyle(t).fontSize}`);
      window.__qTitle ||= t && !m.querySelector('.hm') ? parseFloat(getComputedStyle(t).fontSize) : 0;
      for (const b of m.querySelectorAll('.btn, .chip')) {
        if (!b.offsetParent || b.closest('.addrow, .tvp, .tvbar')) continue;
        const h = b.getBoundingClientRect().height, max = b.classList.contains('chip') ? 40 : 50;
        if (h > max) { out.push(`"${b.textContent.trim().slice(0, 24)}" is ${Math.round(h)}px tall (wrapped or stretched)`); if (out.length > 3) break; }
      }
      return out;
    });
    for (const d of ds) fail(where, d);
    const n = await page.evaluate(sel => {
      const els = [...document.querySelectorAll('#m button, #m [role=tab], #sub a')].filter(e => e.offsetParent && !e.disabled);
      els.forEach((e, i) => e.setAttribute('data-qt', String(i)));
      return els.length;
    });
    for (let i = 0; i < Math.min(n, 45); i++) {
      const el = page.locator(`[data-qt="${i}"]`).first();
      if (!(await el.count())) continue;
      const label = ((await el.textContent().catch(() => '')) || '').trim() + ' ' + ((await el.getAttribute('title').catch(() => '')) || '') + ' ' + ((await el.getAttribute('aria-label').catch(() => '')) || '');
      if (SKIP.test(label) || !(await el.isVisible().catch(() => false))) continue;
      try { await el.click({ timeout: 1500, trial: false }); clicked++; } catch { continue; }
      await page.waitForTimeout(220);
      await checks(page, errors, `${where} after clicking "${label.trim().slice(0, 40)}"`);
      await page.keyboard.press('Escape').catch(() => {});
      if (!(await page.evaluate(r => location.hash === '#/' + r || (r === '' && (location.hash === '' || location.hash === '#/')), route))) await go(page, route);
    }
  }
  await ctx.close();
  return clicked;
}

// ---------- 2. flows ----------
async function flows(browser, size) {
  const { ctx, page, errors } = await newPage(browser, size);
  const W = (s) => `${size} flow: ${s}`;
  page.setDefaultTimeout(6000);
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(W(name), 'stopped: ' + String(e.message || e).split('\n')[0]); await page.keyboard.press('Escape').catch(() => {}); } };
  await page.goto(BASE + '/'); await page.waitForTimeout(2000);
  const ok = async (cond, where, what) => { if (!(await cond)) fail(where, what); await checks(page, errors, where); };

  // search
  await step('search', async () => {
    await go(page, 'markets');
    const q = page.locator('#q');
    if (await q.isVisible()) {
      await q.click(); await q.fill('apple'); await page.waitForTimeout(1200);
      const first = page.locator('#res a, #res [data-s], #res .it').first();
      if (await first.count()) { await first.click(); await page.waitForTimeout(1500); }
      await ok(page.evaluate(() => /#\/asset\//.test(location.hash)), W('search'), `picking a search result didn't open a stock (at ${await page.evaluate(() => location.hash)})`);
    }
  });
  // command menu (desktop keyboard)
  await step('command menu', async () => {
    if (size === 'desktop') {
      await go(page, 'markets');
      await page.keyboard.press('Control+k'); await page.waitForTimeout(400);
      // the command menu is QCP (.qcp, role=dialog); Ctrl+K used to open the old palette (.cp) behind it as well
      const open = await page.evaluate(() => !!document.querySelector('.qcp input'));
      await ok(page.evaluate(() => !document.querySelector('.cp')), W('command menu'), 'Ctrl+K opened a second, old command palette (.cp) behind the menu');
      await ok(Promise.resolve(open), W('command menu'), 'Ctrl+K did not open the command menu');
      if (open) { await page.keyboard.type('news'); await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
        await ok(page.evaluate(() => /#\/news/.test(location.hash)), W('command menu'), 'choosing "news" in the command menu did not open News');
        if (await page.evaluate(() => [...document.querySelectorAll('.cp, .qcp')].some(c => c.offsetParent !== null && getComputedStyle(c).display !== 'none'))) fail(W('command menu'), 'the command menu stayed open after choosing a page');
        await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
    }
  });
  // filings browser: SEC filings across companies, filtered by kind, each linking to sec.gov
  await step('filings browser', async () => {
    await go(page, 'filings'); await page.waitForTimeout(1500);
    const f = await page.evaluate(() => ({ rows: document.querySelectorAll('.qfl tbody tr').length, sec: document.querySelectorAll('.qfl tbody a[href^="https://www.sec.gov/"]').length, src: /SEC EDGAR/.test(document.querySelector('.qfl')?.textContent || '') }));
    if (f.rows < 5 || f.sec < 5 || !f.src) fail(W('filings'), `filings browser: ${f.rows} rows, ${f.sec} sec.gov links, source shown ${f.src}`);
    await page.locator('#qfl-kinds [data-k="annual"]').click(); await page.waitForTimeout(200);
    const bad = await page.evaluate(() => [...document.querySelectorAll('.qfl tbody .fm')].filter(e => !/^(10-K|20-F|40-F)/.test(e.textContent || '')).length);
    if (bad) fail(W('filings'), `the Annual reports filter shows ${bad} other forms`);
  });
  // terminal preview: hidden until turned on; presets, layouts and commands work, every panel names its source
  await step('terminal preview', async () => {
    await go(page, 'terminal'); await page.waitForTimeout(600);
    if (await page.locator('.qtm').count()) fail(W('terminal'), 'the Terminal opened without the preview being turned on');
    await go(page, 'terminal/preview'); await page.waitForTimeout(2500);
    const t = await page.evaluate(() => ({ p: document.querySelectorAll('.qtm-p').length, s: document.querySelectorAll('.qtm-src').length, bad: [...document.querySelectorAll('.qtm-b')].filter(b => /Could not load/.test(b.textContent || '')).length, note: !!document.querySelector('.qtm-pv') }));
    if (!t.note || t.p < 2 || t.s < t.p || t.bad) fail(W('terminal'), `terminal: ${t.p} panels, ${t.s} sources, ${t.bad} failed, preview note ${t.note}`);
    await page.fill('#qtm-in0', 'equity msft'); await page.press('#qtm-in0', 'Enter'); await page.waitForTimeout(1500);
    if (!/EQUITY MSFT/.test(await page.locator('#qtm-h0').textContent() || '')) fail(W('terminal'), 'the command EQUITY MSFT did not change the panel');
    // linked crosshair: arrowing through one equity line moves every linked line to the same date
    const lk = page.locator('.qtm-lk');
    if (await lk.count()) {
      await lk.first().focus(); await page.keyboard.press('End'); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(100);
      const xr = await page.locator('.qtm-xr').allInnerTexts();
      if (!xr.length || xr.some(t => !/^\d{4}-\d\d-\d\d close /.test(t))) fail(W('terminal'), `linked crosshair readouts: ${JSON.stringify(xr)}`);
      await page.keyboard.press('Escape');
    }
    await page.locator('[data-a="off"]').click(); await page.waitForTimeout(600);
  });
  // compare: leaving the page, or changing the range, while prices are still loading must not write to a page that is gone
  await step('compare, left while loading', async () => {
    const slow = async r => { await new Promise(f => setTimeout(f, 900)); await r.fallback().catch(() => {}); };
    const seen = []; const on = e => seen.push(e.message); page.on('pageerror', on);
    await page.route('**/api/**', slow);
    await page.evaluate(() => { for (const k in CMPF) delete CMPF[k]; for (const s of ['NVDA', 'AMD', 'AVGO']) { delete QLIVE.ohlc[s]; delete QLIVE.quote[s]; } location.hash = '#/compare'; });
    await page.waitForSelector('#cmc'); await page.locator('#m [data-r="6M"]').click(); await page.evaluate(() => { location.hash = '#/learn'; });
    await page.waitForTimeout(3500); page.off('pageerror', on); await page.unroute('**/api/**', slow);
    if (seen.length) fail(W('compare'), 'leaving the page while prices load: ' + seen.join('; '));
  });
  // compare: one batched /api/compare request instead of five per stock, and the page still fills in
  await step('compare batch', async () => {
    const part = (u, s) => { const r = answer('http://x' + u, 'GET'); return r.status === 200 ? JSON.parse(r.body) : null; };
    const H = async r => {
      const syms = new URL(r.request().url()).searchParams.get('symbols').split(','), items = {};
      for (const s of syms) items[s] = { parts: { quote: part('/api/quote?symbol=' + s), overview: part('/api/overview?symbol=' + s), history: part('/api/history?symbol=' + s + '&full=1'), fundamentals: part('/api/fundamentals?symbol=' + s), statements: part('/api/statements?symbol=' + s) }, errors: {}, codes: {} };
      await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ symbols: syms, items }) });
    };
    await page.route('**/api/compare?*', H);
    await page.evaluate(() => { for (const k of ['NVDA', 'AMD', 'AVGO']) { delete QLIVE.ohlc[k]; } });
    const reqs = []; const on = r => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) reqs.push(u.pathname + u.search); };
    page.on('request', on);
    await page.evaluate(() => localStorage.setItem('q_cmp', JSON.stringify(['NVDA', 'AMD', 'AVGO'])));
    await go(page, 'compare'); await page.waitForTimeout(3000);
    page.off('request', on); await page.unroute('**/api/compare?*', H);
    const batch = reqs.filter(u => u.startsWith('/api/compare')).length, single = reqs.filter(u => /^\/api\/(quote|overview|fundamentals|statements|history)\?symbol=(NVDA|AMD|AVGO)/.test(u));
    const ok = await page.evaluate(() => ({ svg: !!document.querySelector('#cmc svg'), rows: document.querySelectorAll('#cmt tr').length }));
    if (batch > 1 || single.length) fail(W('compare'), `${batch} /api/compare requests and ${single.length} per-stock requests: ${single.slice(0, 5).join(', ')}`);
    if (!ok.svg || ok.rows < 5) fail(W('compare'), `compare page did not fill in from the batch: chart ${ok.svg}, ${ok.rows} table rows`);
  });
  // earnings calendar: each row links to the company, and the table names its source
  await step('calendar sources', async () => {
    await go(page, 'calendar'); await page.waitForTimeout(1500);
    const c = await page.evaluate(() => ({ links: document.querySelectorAll('#cb tr.l a[href^="#/asset/"]').length, cap: document.querySelector('#cb caption')?.textContent || '' }));
    if (c.links < 5) fail(W('calendar'), `only ${c.links} company links in the earnings calendar`);
    if (!/Source:/.test(c.cap) || !/forecast/.test(c.cap)) fail(W('calendar'), 'the earnings calendar does not name its source or say estimates are forecasts');
  });
  // stock tabs and watchlist
  await step('stock tabs', async () => {
    await go(page, 'asset/AAPL'); await page.waitForTimeout(1500);
    // chart table view: real daily bars in an accessible table
    const ct = page.locator('#m details.qctd > summary').first();
    if (!(await ct.count())) fail(W('chart table'), 'no "View prices as a table" option under the chart');
    else { await ct.click(); await page.waitForTimeout(300);
      const r = await page.evaluate(() => ({ rows: document.querySelectorAll('.qct tbody tr').length, cap: !!document.querySelector('.qct caption'), sc: document.querySelectorAll('.qct th[scope]').length }));
      if (r.rows < 5 || !r.cap || r.sc < 7) fail(W('chart table'), `table has ${r.rows} rows, caption ${r.cap}, ${r.sc} headers`);
      await ct.click(); }
    for (const tab of ['Financials', 'Analysts & earnings', 'Research', 'My notes', 'Overview']) {
      const t = page.locator('#m button', { hasText: tab }).first();
      if (!(await t.count())) { fail(W('stock tabs'), `no "${tab}" tab`); continue; }
      await t.click(); await page.waitForTimeout(700);
      await ok(page.evaluate(() => (document.getElementById('m').innerText || '').length > 200), W(`stock tab ${tab}`), 'tab content is empty');
    }
    // research depth: earnings, valuation in context and timeline on the Research tab
    await step('research depth', async () => {
      await page.locator('#m button', { hasText: /^Research$/ }).first().click(); await page.waitForTimeout(3500);
      const d = await page.evaluate(() => ({ e: document.querySelectorAll('#qdpe tr').length - 1, v: document.querySelectorAll('#qdpv .vrow').length, t: document.querySelectorAll('#qdpt .ev').length, f: document.querySelectorAll('#qdpt [data-f]').length }));
      if (d.e < 4) fail(W('research depth'), `the earnings table has ${d.e} rows`);
      if (d.v < 1) fail(W('research depth'), 'valuation in context shows no multiples');
      if (d.t < 3) fail(W('research depth'), `the timeline has ${d.t} events`);
      const f = page.locator('#qdpt [data-f="earn"]').first();
      if (await f.count()) { await f.click(); await page.waitForTimeout(200); const hidden = await page.evaluate(() => [...document.querySelectorAll('#qdpt .ev')].filter(e => e.style.display !== 'none').every(e => e.dataset.ty === 'earn')); if (!hidden) fail(W('research depth'), 'the Earnings filter on the timeline shows other events too'); }
      await checks(page, errors, W('research depth'));
      await page.locator('#m button', { hasText: /^Overview$/ }).first().click(); await page.waitForTimeout(500);
    });
    const star = page.locator('#m button', { hasText: /Watch/ }).first();
    if (await star.count()) await step('watchlist', async () => {
      const t0 = (await star.textContent()).trim();
      await star.click(); await page.waitForTimeout(400);
      const t1 = (await star.textContent()).trim();
      const wl = await page.evaluate(() => localStorage.getItem('q_wl'));
      if (t0 === t1 || !wl) fail(W('watchlist'), `the Watch button didn't toggle (${t0} → ${t1})`);
      await star.click(); await page.waitForTimeout(300); // put it back
    });
  });
  // chart: ranges, types, indicators, layouts, drawing
  await step('chart', async () => {
    for (const r of ['1M', '6M', '1Y', '5Y']) { const b = page.locator('#m .tvbtn', { hasText: new RegExp(`^${r}$`) }).first(); if (await b.count()) { await b.click(); await page.waitForTimeout(250); } }
    const typeSel = page.locator('#m select.tvsel').first();
    if (await typeSel.count()) for (const v of await typeSel.evaluate(s => [...s.options].map(o => o.value).slice(0, 10))) { await typeSel.selectOption(v); await page.waitForTimeout(150); }
    await checks(page, errors, W('chart ranges and types'));
    const ind = page.locator('#m .tvbtn', { hasText: 'Indicators' }).first();
    if (await ind.count()) {
      await ind.click(); await page.waitForTimeout(400);
      const chips = page.locator('button[data-g="in"]:visible, button[data-g="pn"]:visible');
      const nb = Math.min(await chips.count(), 30);
      let toggled = 0;
      for (let i = 0; i < nb; i++) {
        const c = chips.nth(i), on0 = /\bon\b/.test((await c.getAttribute('class')) || '');
        await c.click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(90);
        if (/\bon\b/.test((await c.getAttribute('class').catch(() => '')) || '') !== on0) toggled++;
      }
      if (!nb) fail(W('indicators'), 'the Indicators menu showed no indicators to switch on');
      else if (toggled < nb * 0.8) fail(W('indicators'), `only ${toggled} of ${nb} indicators switched when clicked`);
      await page.keyboard.press('Escape');
      await checks(page, errors, W('indicators on'));
    }
    if (size === 'desktop') {
      for (const l of ['2 charts', '4 charts', '1 chart']) { const b = page.locator('#m .chip', { hasText: l }).first(); if (await b.count()) { await b.click(); await page.waitForTimeout(500); await checks(page, errors, W(`layout ${l}`)); } }
      const tl = page.locator('#m .tvtool[title^="Trend line"]:visible').first();
      const cvi = await page.evaluate(() => { const cs = [...document.querySelectorAll('#m canvas')]; let best = 0, bi = 0; cs.forEach((c, i) => { const r = c.getBoundingClientRect(); if (r.width * r.height > best) { best = r.width * r.height; bi = i; } }); return bi; });
        const cv = page.locator('#m canvas').nth(cvi);
      if (await tl.count() && await cv.count()) {
        await tl.scrollIntoViewIfNeeded(); await tl.click(); await cv.scrollIntoViewIfNeeded(); const bb = await cv.boundingBox();
        if (bb) {
          const before = await page.evaluate(() => localStorage.getItem('q_dr') || '');
          // draw inside the part of the chart that is on screen (with many indicators the chart is taller than the window)
          const vh = await page.evaluate(() => innerHeight), top = Math.max(bb.y, 0), bot = Math.min(bb.y + bb.height, vh) - 20;
          await page.mouse.move(bb.x + bb.width * 0.3, top + (bot - top) * 0.3); await page.mouse.down();
          await page.mouse.move(bb.x + bb.width * 0.6, top + (bot - top) * 0.6, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(1000); // drawings save 0.5s after the last change
          const after = await page.evaluate(() => localStorage.getItem('q_dr') || '');
          if (after === before) fail(W('drawing'), 'drawing a trend line on the chart did not save a drawing');
          await checks(page, errors, W('drawing'));
        }
      }
    }
  });
  // chart extras: indicator search, ADX, Fibonacci extension, named templates
  if (size === 'desktop') await step('chart extras', async () => {
    await go(page, 'trade/AAPL'); await page.waitForTimeout(1500);
    await page.locator('#m .tvbtn', { hasText: 'Indicators' }).first().click(); await page.waitForTimeout(300);
    await page.fill('.qcs', 'volatility'); await page.waitForTimeout(150);
    const shown = await page.evaluate(() => [...document.querySelectorAll('#m .tvp button[data-g="in"]')].filter(b => b.style.display !== 'none').map(b => b.dataset.v).sort().join(','));
    if (shown !== 'atr,bb,kc') fail(W('indicator search'), `"volatility" showed ${shown || 'nothing'}`);
    // an earlier step may have left ADX switched on (Professional view remembers chart indicators), so check that the click flips it
    const adxOn = () => page.evaluate(() => !!document.querySelector('#m .tvp button[data-v="adx"]')?.classList.contains('on'));
    await page.fill('.qcs', 'adx'); if (await adxOn()) { await page.locator('#m .tvp button[data-v="adx"]').click(); await page.waitForTimeout(300); if (await adxOn()) fail(W('ADX'), 'clicking ADX after searching did not switch it off'); await page.fill('.qcs', 'adx'); }
    await page.locator('#m .tvp button[data-v="adx"]').click(); await page.waitForTimeout(300);
    if (!(await adxOn())) fail(W('ADX'), 'clicking ADX after searching did not switch it on');
    await page.fill('.qcs', ''); await page.keyboard.press('Escape');
    const fe = page.locator('#m .tvtool[title^="Fibonacci extension"]').first();
    if (!(await fe.count())) fail(W('Fibonacci extension'), 'tool missing');
    else {
      await fe.scrollIntoViewIfNeeded(); await fe.click(); const cv = page.locator('#m canvas').first(); await cv.scrollIntoViewIfNeeded(); const bb = await cv.boundingBox();
      for (const [fx, fy] of [[0.3, 0.5], [0.5, 0.25], [0.62, 0.4]]) { await page.mouse.click(bb.x + bb.width * fx, bb.y + Math.min(bb.height, 600) * fy); await page.waitForTimeout(200); }
      await page.waitForTimeout(900);
      if (!(await page.evaluate(() => (JSON.parse(localStorage.getItem('q_dr') || '{}').AAPL || []).some(d => d.t === 'fe' && d.a && d.b && d.c)))) fail(W('Fibonacci extension'), 'three clicks did not save an extension');
    }
    await page.locator('#m .tvbtn[title="Chart settings"]').first().click(); await page.waitForTimeout(300);
    await page.fill('.qtpn', 'Test set-up'); await page.click('.qtps'); await page.waitForTimeout(300);
    const names = await page.evaluate(() => JSON.parse(localStorage.getItem('q_tpls') || '[]').map(t => t.name));
    if (!names.includes('Test set-up')) fail(W('templates'), `saving a template did not store it (${names.join(', ')})`);
    await checks(page, errors, W('chart extras'));
  });
  // paper trade
  await step('paper trade', async () => {
    await go(page, 'trade/AAPL'); await page.waitForTimeout(1500);
    const buy = page.locator('#wqb');
    if (await buy.count()) {
      await page.locator('#wq').fill('3').catch(() => {});
      await buy.click(); await page.waitForTimeout(800);
      const confirm = page.locator('button:visible', { hasText: /^(Buy AAPL|Confirm|Place order)$/ }).last();
      if (await confirm.count() && await confirm.isVisible()) { await confirm.click(); await page.waitForTimeout(800); }
      const held = await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('q_pt') || 'null'); return a && a.pos && a.pos.AAPL ? a.pos.AAPL.q : 0; });
      if (!(held > 0)) fail(W('paper trade'), 'buying 3 AAPL did not add a position');
      await checks(page, errors, W('paper trade'));
      await go(page, 'portfolio'); await page.waitForTimeout(1500);
      if (await page.evaluate(() => !!document.querySelector('body > .qm'))) fail(W('paper trade'), 'the order receipt stayed on screen after moving to another page');
      await ok(page.evaluate(() => /AAPL/.test(document.getElementById('m').innerText)), W('portfolio'), 'the new AAPL position is not shown on Portfolio');
    } else fail(W('paper trade'), 'no Buy button on the trade page');
  });
  // news story options
  await step('news story', async () => {
    if (STORIES[0]) {
      await go(page, 'news'); await page.waitForTimeout(800);
      await go(page, 'story/' + encodeURIComponent(STORIES[0])); await page.waitForTimeout(2500);
      await ok(page.evaluate(() => !!document.querySelector('.qnx .one')), W('story'), 'the story breakdown did not appear');
      for (const o of ['pf', 'dr']) {
        const b = page.locator(`button[data-o=${o}]`).first();
        if (!(await b.count())) { fail(W('story'), `option ${o} missing`); continue; }
        await b.click(); await page.waitForTimeout(2500);
        await ok(page.evaluate(o => !!document.querySelector(o === 'pf' ? '.qpi' : '.qdr'), o), W(`story option ${o}`), 'clicking the option showed nothing');
      }
    }
  });
  // settings: theme, privacy switch
  await step('settings', async () => {
    // every choice must really save. In Nov–Dec 2026 these buttons looked fine and did nothing: the layout had cut them off from their handlers
    for (const [pane, sel, key, want] of [['appearance', '[data-s=theme][data-v=dark]', 'q_theme', '"dark"'], ['appearance', '[data-s=theme][data-v=light]', 'q_theme', '"light"'],
      ['experience', '[data-s=mode][data-v=simple]', 'q_mode', '"simple"'], ['experience', '[data-s=mode][data-v=pro]', 'q_mode', '"pro"'],
      ['charts', '[data-s=review][data-v="0"]', 'q_review', '0'], ['charts', '[data-s=review][data-v="1"]', 'q_review', '1']]) {
      await go(page, 'settings/' + pane);
      await page.locator('.qs ' + sel).first().click(); await page.waitForTimeout(400);
      const got = await page.evaluate(k => localStorage.getItem(k), key);
      if (got !== want) fail(W('settings'), `${pane}: ${sel} saved ${got}, expected ${want}`);
      if (!(await page.locator('#qs-' + pane).isVisible())) fail(W('settings'), `${pane}: changing a setting left the section`);
    }
    // the menu: opens a section, updates the address, and Back returns
    await go(page, 'settings'); await page.locator('.qs-nav a[data-qs=security]').click(); await page.waitForTimeout(300);
    if (!(await page.locator('#qs-security').isVisible()) || (await page.evaluate(() => location.hash)) !== '#/settings/security') fail(W('settings'), 'the menu did not open Security');
    if (size === 'phone') { await page.locator('#qs-security .qs-back').click(); await page.waitForTimeout(300); if (!(await page.locator('.qs-nav').isVisible())) fail(W('settings'), '"All settings" did not return to the list'); }
    await go(page, 'settings/data'); await page.waitForTimeout(800);
    const priv = page.locator('#qpvs');
    if (await priv.count()) { await priv.uncheck(); await page.waitForTimeout(200); if ((await page.evaluate(() => localStorage.getItem('q_priv'))) !== '"essential"') fail(W('settings'), 'the privacy switch did not save'); await priv.check(); }
    else fail(W('settings'), 'no privacy switch in Settings');
  });
  // valuation inputs
  await step('valuation', async () => {
    await go(page, 'valuation/AAPL'); await page.waitForTimeout(2000);
    const big = async () => page.evaluate(() => (document.querySelector('.qv-big') || {}).textContent || '');
    const v0 = await big(); const num = page.locator('.qv-in input[type=number]').first();
    if (await num.count()) { await num.fill('30'); await num.dispatchEvent('input'); await num.dispatchEvent('change'); await page.waitForTimeout(400); if ((await big()) === v0) fail(W('valuation'), 'changing an assumption did not change the value'); }
    await checks(page, errors, W('valuation'));
  });
  // lesson quiz
  await step('lesson quiz', async () => {
    await go(page, 'lesson/pe'); await page.waitForTimeout(1000);
    const quizTab = page.locator('#m button, #m .chip', { hasText: /Quiz/ }).first();
    if (await quizTab.count()) { await quizTab.click(); await page.waitForTimeout(400); const opt = page.locator('#m .op').first(); if (await opt.count()) { await opt.click(); await page.waitForTimeout(400); } }
    await checks(page, errors, W('lesson quiz'));

  });  await ctx.close();
}

// ---------- 3 and 4. slow and failed API ----------
async function apiStates(browser, mode) {
  const { ctx, page, errors } = await newPage(browser, 'desktop', mode);
  await page.goto(BASE + '/'); await page.waitForTimeout(1500);
  for (const route of ['markets', 'news', 'asset/AAPL', 'trade/AAPL', 'portfolio', 'calendar', 'screener', 'valuation/AAPL', 'report/AAPL', 'macro', 'private']) {
    await page.evaluate(r => { location.hash = '#/' + r; }, route);
    const where = `${mode} API #/${route}`;
    if (mode === 'slow') {
      await page.waitForTimeout(500);
      const early = await page.evaluate(() => { const m = document.getElementById('m'); const t = (m.innerText || '').trim(); const sk = m.querySelector('[class*="sk"], [class*="load"], [aria-busy="true"], .qdr-sk, .qnx-sk, .qst-load'); return { len: t.length, loading: !!sk || /loading|fetching|…/i.test(t) }; });
      if (early.len < 20 && !early.loading) fail(where, 'blank page while data loads (no loading state)');
      await page.waitForTimeout(3500);
    } else await page.waitForTimeout(2000);
    const r = await checks(page, errors, where);
    if ((r.text || '').trim().length < 40) fail(where, 'page is blank instead of showing a message');
  }
  await ctx.close();
}

// ---------- 5. phone taps ----------
async function phoneTaps(browser) {
  const { ctx, page, errors } = await newPage(browser, 'phone');
  await page.goto(BASE + '/#/markets'); await page.waitForTimeout(2000);
  const links = await page.evaluate(() => [...document.querySelectorAll('#nav > a[data-r]')].filter(a => a.offsetParent).map(a => a.dataset.r));
  if (!links.length) fail('phone', 'no bottom navigation links');
  for (const r of links) {
    await page.locator(`#nav > a[data-r="${r}"]`).first().tap().catch(() => {});
    await page.waitForTimeout(900);
    const h = await page.evaluate(() => location.hash);
    if (!h.includes(r)) fail('phone tap', `tapping "${r}" in the bottom navigation went to ${h}`);
    await checks(page, errors, `phone tap ${r}`);
  }
  await page.evaluate(() => { location.hash = '#/asset/AAPL'; }); await page.waitForTimeout(2000);
  for (const t of ['Financials', 'Research', 'Overview']) { const b = page.locator('#m button', { hasText: t }).first(); if (await b.count()) { await b.tap().catch(() => {}); await page.waitForTimeout(500); await checks(page, errors, `phone tap tab ${t}`); } }
  const r1 = page.locator('#m .tvbtn', { hasText: /^1Y$/ }).first(); if (await r1.count()) { await r1.tap(); await page.waitForTimeout(300); await checks(page, errors, 'phone tap chart range'); }
  // touch gestures on the chart: one finger sideways pans it, a vertical swipe still scrolls the page
  await page.evaluate(() => { location.hash = '#/trade/AAPL'; }); await page.waitForTimeout(2500);
  const cv = page.locator('#m canvas').first();
  if (await cv.count()) {
    await cv.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
    const bb = await cv.boundingBox(), cdp = await ctx.newCDPSession(page);
    const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    const cx = bb.x + bb.width / 2, cy = bb.y + Math.min(bb.height, 500) * 0.4;
    const img0 = (await cv.screenshot()).toString('base64'), y0 = await page.evaluate(() => scrollY);
    await T('touchStart', [[cx, cy]]); for (let i = 1; i <= 8; i++) await T('touchMove', [[cx + i * 15, cy + i]]); await T('touchEnd', []); await page.waitForTimeout(300);
    if ((await cv.screenshot()).toString('base64') === img0) fail('phone chart', 'a sideways swipe did not pan the chart');
    if ((await page.evaluate(() => scrollY)) !== y0) fail('phone chart', 'a sideways swipe on the chart scrolled the page');
    const y1 = await page.evaluate(() => scrollY);
    await T('touchStart', [[cx, cy]]); for (let i = 1; i <= 8; i++) await T('touchMove', [[cx, cy - i * 25]]); await T('touchEnd', []); await page.waitForTimeout(500);
    if ((await page.evaluate(() => scrollY)) === y1) fail('phone chart', 'a vertical swipe on the chart no longer scrolls the page');
    await checks(page, errors, 'phone chart gestures');
  }
  await ctx.close();
}

// ---------- 6. sector rules and honest labels ----------
// A bank's scorecard skips the checks that don't fit how banks are financed, and says so; the leaderboard says its
// returns are self-reported.
async function sectorRules(browser) {
  const { ctx, page, errors } = await newPage(browser, 'desktop');
  await page.route('**/api/overview?symbol=JPM*', async route => {
    const r = await route.fetch().catch(() => null);
    let b = {}; try { b = r ? await r.json() : {}; } catch { b = {}; }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...b, symbol: 'JPM', name: 'JPMorgan Chase & Co.', sector: 'Financial Services', industry: 'Banks - Diversified' }) });
  });
  await page.route('**/rest/v1/leaderboard*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto(BASE + '/'); await page.waitForTimeout(1500);
  await go(page, 'asset/JPM'); await page.waitForTimeout(2500);
  const where = 'desktop #/asset/JPM (bank)';
  await checks(page, errors, where);
  const r = await page.evaluate(() => {
    const note = document.querySelector('#sc .sc-skip');
    const F = { type: 'EQUITY', key: { currentRatio: 0.4, debtToEquity: 250, freeCashFlow: 5e9, cash: 1e9, debt: 2e9, ps: 3, pe: 11, profitMargin: 0.3, operatingMargin: 0.35, roe: 0.16 }, annual: [] };
    // eslint-disable-next-line no-undef
    const names = typeof SCORE === 'function' ? SCORE('JPM', F).flatMap(g => g.C.map(c => c[0])) : null;
    return { note: note ? note.textContent : '', names };
  });
  if (!/Some checks are skipped for Financial Services companies/.test(r.note)) fail(where, `no skipped-checks note on the scorecard (got "${r.note}")`);
  if (!r.names) fail(where, 'scorecard function not found');
  else if (r.names.some(n => ['Current ratio', 'Debt / equity', 'Price / sales'].includes(n))) fail(where, `scorecard still applies ${r.names.filter(n => ['Current ratio', 'Debt / equity', 'Price / sales'].includes(n)).join(', ')} to a bank`);
  await go(page, 'leaderboard'); await page.waitForTimeout(1500);
  const lb = await page.evaluate(() => (document.getElementById('m') || document.body).innerText);
  if (!/isn.t independently checked/.test(lb)) fail('desktop #/leaderboard', 'no note that XP is counted in each browser');
  if (/return on your paper account|Top paper traders|All-time\n/.test(lb)) fail('desktop #/leaderboard', 'the leaderboard still ranks or shows portfolio returns');
  await ctx.close();
  await leaderboardPrivacy(browser);
}

// Leaderboard privacy (Dec 2026 audit S2): the site reads leaderboard_public, never asks for account IDs, and marks
// your own row from is_me; the home page's player count reads the view too.
async function leaderboardPrivacy(browser) {
  const { ctx, page, errors } = await newPage(browser, 'desktop');
  const W = w => 'leaderboard privacy · ' + w, asked = [];
  await page.route('**/rest/v1/leaderboard*', route => {
    const u = new URL(route.request().url()); asked.push(u.pathname + u.search + ' ' + route.request().method());
    if (route.request().method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '0-0/3' }, body: '' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
      { nickname: 'Ada', ret_pct: 12.5, week_pct: 1.2, trades: 9, updated_at: '2026-12-16T10:00:00Z', is_me: false },
      { nickname: 'Me Myself', ret_pct: 4.1, week_pct: -0.3, trades: 3, updated_at: '2026-12-16T10:00:00Z', is_me: true },
      { nickname: 'Bo', ret_pct: -2, week_pct: null, trades: 1, updated_at: '2026-12-16T10:00:00Z', is_me: false }]) });
  });
  await page.goto(BASE + '/'); await page.waitForTimeout(1500);
  await go(page, 'leaderboard'); await page.waitForTimeout(1500);
  const reads = asked.filter(a => !/ (POST|DELETE|PATCH)$/.test(a));
  if (!reads.length) fail(W('reads'), 'the leaderboard was not requested');
  for (const a of reads) {
    if (!/^\/rest\/v1\/leaderboard_public\?/.test(a)) fail(W('reads'), `reads the table instead of leaderboard_public: ${a}`);
    if (/user_id/.test(a)) fail(W('reads'), `asks for account IDs: ${a}`);
  }
  const you = await page.evaluate(() => [...document.querySelectorAll('.lbt tr.me')].map(r => r.innerText));
  if (you.length !== 1 || !/Me Myself/.test(you[0]) || !/You/.test(you[0])) fail(W('is_me'), `your own row is not the one marked (got ${JSON.stringify(you)})`);
  await checks(page, errors, W('page'));
  await ctx.close();

  // before the owner has created the view (404), the table is read, still without user_id, and the page still works
  const b = await newPage(browser, 'desktop'), asked2 = [];
  await b.page.route('**/rest/v1/leaderboard*', route => {
    const u = new URL(route.request().url()); asked2.push(u.pathname + u.search);
    if (u.pathname.endsWith('/leaderboard_public')) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST205"}' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ nickname: 'Ada', ret_pct: 12.5, week_pct: 1.2, trades: 9, updated_at: '2026-12-16T10:00:00Z' }]) });
  });
  await b.page.goto(BASE + '/'); await b.page.waitForTimeout(1500);
  await go(b.page, 'leaderboard'); await b.page.waitForTimeout(1500);
  if (!asked2.some(a => /^\/rest\/v1\/leaderboard\?/.test(a))) fail(W('no view yet'), 'did not fall back to the table when the view is missing');
  if (asked2.some(a => /user_id/.test(a))) fail(W('no view yet'), 'the fallback asks for account IDs');
  if (!/Ada/.test(await b.page.evaluate(() => document.getElementById('m').innerText))) fail(W('no view yet'), 'the leaderboard did not render from the fallback');
  await checks(b.page, b.errors, W('no view yet'));
  await b.ctx.close();
}

// ---------- 7. calculator maths ----------
// The lesson calculators live inside app.js, so they are checked through the page against hand-checked answers.
async function calculators(browser) {
  const { ctx, page, errors } = await newPage(browser, 'desktop');
  await page.goto(BASE + '/'); await page.waitForTimeout(1200);
  const set = async (vals) => page.evaluate(v => {
    for (const [k, x] of Object.entries(v)) { const el = document.querySelector(`#m input[type=range][data-k="${k}"]`); if (!el) return 'missing slider ' + k; el.value = String(x); el.dispatchEvent(new Event('input', { bubbles: true })); }
    return (document.getElementById('wo') || {}).innerText || '';
  }, vals);
  // Black-Scholes: S=100, K=100, 1 year, 20% volatility, 5% rate -> call 10.45, put 5.57
  await go(page, 'lesson/bs');
  let out = await set({ S: 100, K: 100, d: 365, v: 20, r: 5 });
  if (!/Call \$10\.45\b/.test(out) || !/Put \$5\.57\b/.test(out)) fail('desktop #/lesson/bs', `Black-Scholes shows "${out.split('\n')[0]}", expected Call $10.45 · Put $5.57`);
  // Kelly: 60% win chance, even payoff -> bet 20% of capital
  await go(page, 'lesson/kelly');
  out = await set({ p: 60, b: 1 });
  if (!/Kelly fraction\s*20\.0% of capital/.test(out)) fail('desktop #/lesson/kelly', `Kelly shows "${(out.match(/Kelly fraction[^\n]*\n?[^\n]*/) || [''])[0].replace(/\s+/g, ' ')}", expected 20.0% of capital`);
  for (const e of errors.splice(0)) fail('calculators', `page error: ${e}`);
  await ctx.close();
}

// ---------- 8. privacy and safety flows ----------
// Turning alerts off clears them on the server, a partial account deletion says so, leaderboard nicknames are cleaned
// before saving, and provider text can't run as code (XSS) on the news, story, private and screener pages.
async function privacyFlows(browser) {
  const { ctx, page, errors } = await newPage(browser, 'desktop');
  const seen = [];
  await page.route('**/api/push/clear', r => { seen.push('clear'); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"removed":2}' }); });
  await page.route('**/api/account/delete', r => { seen.push('delete'); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"removed":["user_data","leaderboard","waitlist"],"failed":["feedback"]}' }); });
  await page.route('**/*.supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.goto(BASE + '/'); await page.waitForTimeout(2500);
  // alerts off -> /api/push/clear
  await page.evaluate(async () => {
    const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/test-abcdefgh', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'BPk0aXdlbnR5Y2hhcnNfX19fX18', auth: 'YXV0aHNlY3JldDEyMzQ1Ng' } }; }, unsubscribe: async () => true };
    navigator.serviceWorker.getRegistration = async () => ({ pushManager: { getSubscription: async () => sub } });
    // eslint-disable-next-line no-undef
    await PUSHOFF_();
  });
  await page.waitForTimeout(400);
  if (!seen.includes('clear')) fail('privacy', 'turning background alerts off did not ask the server to clear them (/api/push/clear)');
  // partial deletion message
  await page.evaluate(() => {
    // eslint-disable-next-line no-undef
    QAUTH.user = { id: '0a1b2c3d-1111-2222-3333-444455556666', email: 'test@example.com' }; QAUTH.sess = { access_token: 'x'.repeat(40), refresh_token: 'r', expires_at: Date.now() / 1000 + 3600 };
    // eslint-disable-next-line no-undef
    DELACCT_();
    // type DELETE and confirm in the same step (the page's own sign-in check can close the dialog if we wait)
    const i = document.querySelector('.dla #dlai'); if (!i) return;
    i.value = 'DELETE'; i.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.dla [data-x="yes"]').click();
  });
  await page.waitForTimeout(1500);
  const toast = await page.evaluate(() => document.body.innerText);
  if (!seen.includes('delete')) fail('privacy', 'the delete dialog did not call /api/account/delete');
  else if (!/couldn.t be removed automatically/.test(toast)) fail('privacy', 'a partial account deletion did not tell the person which items were left');
  // nickname cleaning
  const nick = await page.evaluate(() => {
    // eslint-disable-next-line no-undef
    const a = LBNICK('Ann<script>😀 _.-x'), r = LBCLAMP({ nickname: 'Ok name', week: '2026-W51', xp_week: 1e9, xp_total: -3 }), bad = LBCLAMP({ nickname: 'Ok name', week: 'soon', xp_week: 5 });
    return { a, r, bad };
  });
  if (nick.a !== 'Annscript _.-x') fail('privacy', `nickname not cleaned before saving (got "${nick.a}")`);
  if (!nick.r || nick.r.xp_week !== 5000 || nick.r.xp_total !== 0 || 'ret_pct' in nick.r || nick.bad !== null) fail('privacy', 'leaderboard values not kept within the table limits: ' + JSON.stringify(nick));
  for (const e of errors.splice(0)) fail('privacy', `page error: ${e}`);
  await ctx.close();

  // XSS: provider text with markup must show as text
  const X = '<img src=x onerror="window.__xss=1">';
  const REC = JSON.parse(readFileSync(new URL('./fixtures/api.json', import.meta.url), 'utf8')).responses;
  const first = path => { const k = Object.keys(REC).find(k => k.split('?')[0] === path && REC[k].status === 200); return k ? JSON.parse(REC[k].body) : null; };
  const poison = (o, keys) => { if (Array.isArray(o)) return o.map(x => poison(x, keys)); if (o && typeof o === 'object') { const c = {}; for (const [k, v] of Object.entries(o)) c[k] = keys.includes(k) && typeof v === 'string' ? X + v : poison(v, keys); return c; } return o; };
  const bodies = {
    '/api/news': poison(first('/api/news'), ['title', 'source', 'summary']),
    '/api/article': poison(first('/api/article'), ['title', 'source', 'description', 'snippet', 'text']),
    '/api/private': poison(first('/api/private'), ['name', 'sector', 'lastRound']),
    '/api/screen': poison(first('/api/screen'), ['name']),
  };
  const x = await newPage(browser, 'desktop');
  for (const [path, body] of Object.entries(bodies)) if (body) await x.page.route(`**${path}?**`, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));
  await x.page.goto(BASE + '/'); await x.page.waitForTimeout(1200);
  const story = (bodies['/api/news'] && (bodies['/api/news'].articles || []).find(a => a.id)) || null;
  for (const route of ['news', story ? 'story/' + encodeURIComponent(story.id) : 'news', 'private', 'screener']) {
    await go(x.page, route); await x.page.waitForTimeout(1200);
    if (await x.page.evaluate(() => window.__xss === 1)) fail(`xss #/${route}`, 'provider text ran as code (an unescaped HTML sink)');
    if (route === 'news' && !(await x.page.evaluate(() => (document.getElementById('m') || document.body).innerText.includes('<img src=x')))) fail('xss #/news', 'the test payload never reached the page, so the check proves nothing');
  }
  for (const e of x.errors.splice(0)) fail('xss', `page error: ${e}`);
  await x.ctx.close();
}

// ---------- 9. load: batched events, retry on busy, one request per stock page, one value per metric ----------
async function loadFlows(browser) {
  // events: 10 route changes, no /api/events until the page is hidden, then exactly one batch
  {
    const { ctx, page, errors } = await newPage(browser, 'desktop');
    const ev = [];
    page.on('request', r => { if (r.url().includes('/api/events')) ev.push(r.postData() || ''); });
    await page.goto(BASE + '/'); await page.waitForTimeout(1500);
    ev.length = 0;
    for (const r of ['markets', 'news', 'learn', 'glossary', 'about', 'ai', 'calendar', 'stocks', 'markets', 'learn']) { await page.evaluate(x => { location.hash = '#/' + x; }, r); await page.waitForTimeout(250); }
    const during = ev.length;
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(600);
    if (during !== 0) fail('events', `${during} /api/events requests during 10 page changes (expected 0 until a flush)`);
    if (ev.length !== 1) fail('events', `${ev.length} /api/events requests after the page was hidden (expected exactly 1 batch)`);
    else if (!/"names":\[/.test(ev[0])) fail('events', 'the flush did not send a batch of names');
    for (const e of errors.splice(0)) fail('events', `page error: ${e}`);
    await ctx.close();
  }
  // retry: /api/quote answers 429 once, then normally; the page ends with a price and never says unavailable
  {
    const { ctx, page, errors } = await newPage(browser, 'desktop');
    let n = 0;
    await page.route('**/api/quote?symbol=MSFT*', async r => { if (n++ === 0) return r.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"Too many requests"}' }); return r.fallback(); });
    await page.route('**/api/asset?symbol=MSFT*', r => r.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"Too many requests"}' }));
    await page.goto(BASE + '/'); await page.waitForTimeout(1500);
    await go(page, 'trade/MSFT'); await page.waitForTimeout(6500);
    const t = await page.evaluate(() => (document.getElementById('m') || document.body).innerText);
    if (n < 2) fail('retry', 'a 429 on the quote was not retried');
    if (/unavailable|couldn.t load/i.test(t)) fail('retry', 'the page said unavailable after one busy answer instead of retrying');
    for (const e of errors.splice(0)) fail('retry', `page error: ${e}`);
    await ctx.close();
  }
  // one request for the stock page, and the same numbers on asset, trade and compare
  {
    const { ctx, page, errors } = await newPage(browser, 'desktop');
    await page.goto(BASE + '/'); await page.waitForTimeout(1500);
    const reqs = [];
    page.on('request', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) reqs.push(u.pathname + u.search); });
    await go(page, 'asset/NVDA'); await page.waitForTimeout(3000);
    const assetCalls = reqs.filter(u => u.startsWith('/api/asset?symbol=NVDA')).length;
    const separate = reqs.filter(u => /^\/api\/(quote|overview|fundamentals|statements|filings)\?symbol=NVDA/.test(u) || /^\/api\/history\?symbol=NVDA.*full=1/.test(u));
    if (assetCalls !== 1) fail('asset', `${assetCalls} /api/asset requests for one stock page (expected 1)`);
    if (separate.length) fail('asset', `separate data requests besides /api/asset: ${separate.join(', ')}`);
    const grab = () => page.evaluate(() => { const t = (document.getElementById('m') || document.body).innerText; const f = re => { const m = re.exec(t); return m ? m[1] : null; }; return { div: f(/Dividend yield\s*([0-9.]+%)/i), beta: f(/Beta[^0-9\n]{0,20}([0-9]+\.[0-9]+)/) }; });
    const a = await grab();
    await go(page, 'trade/NVDA'); await page.waitForTimeout(3000);
    const tr = await grab();
    for (const k of ['div', 'beta']) if (a[k] && tr[k] && a[k] !== tr[k]) fail('one value', `NVDA ${k} is ${a[k]} on the stock page but ${tr[k]} on the trade page`);
    for (const e of errors.splice(0)) fail('asset', `page error: ${e}`);
    await ctx.close();
  }
  // javascript: links from a provider never run
  {
    const x = await newPage(browser, 'desktop');
    const REC = JSON.parse(readFileSync(new URL('./fixtures/api.json', import.meta.url), 'utf8')).responses;
    const k = Object.keys(REC).find(k => k.startsWith('/api/news') && REC[k].status === 200);
    const body = JSON.parse(REC[k].body);
    (body.articles || []).forEach(a2 => { a2.url = 'javascript:window.__xss=1'; delete a2.id; });
    await x.page.route('**/api/news?**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));
    await x.page.goto(BASE + '/'); await x.page.waitForTimeout(1200);
    await go(x.page, 'news'); await x.page.waitForTimeout(2000);
    const hrefs = await x.page.evaluate(() => [...document.querySelectorAll('#m a[href]')].map(a2 => a2.getAttribute('href')).filter(h => /^javascript:/i.test(h || '')).length);
    if (hrefs) fail('links', `${hrefs} javascript: link(s) on the news page`);
    const first = x.page.locator('#m a[href="#"]').first();
    if (await first.count()) { await first.click({ timeout: 2000 }).catch(() => {}); await x.page.waitForTimeout(300); }
    if (await x.page.evaluate(() => window.__xss === 1)) fail('links', 'a javascript: provider link ran');
    for (const e of x.errors.splice(0)) fail('links', `page error: ${e}`);
    await x.ctx.close();
  }
}

// DCF rules (Dec 2026 audit D1–D4, F6) on the real page: missing debt -> no value until entered; negative FCF -> refused;
// the share count is labelled with its year.
async function dcfRules(browser) {
  const { ctx, page, errors } = await newPage(browser, 'desktop');
  const W = w => 'dcf · ' + w;
  const P = ['FY2023', 'FY2024', 'FY2025'].map((label, i) => ({ label, end: `202${3 + i}-12-31` }));
  const st = (sym, over) => ({ symbol: sym, name: sym + ' Corp', financial: false, annual: { periods: P,
    income: [{ key: 'revenue', values: [100e9, 110e9, 121e9] }, { key: 'shares', values: [2e9, 1.9e9, 1.8e9] }],
    balance: [{ key: 'cash', values: [10e9, 11e9, 12e9] }, { key: 'shortTermInvestments', values: [1e9, 2e9, 3e9] }, { key: 'totalDebt', values: [5e9, 6e9, 7e9] }],
    cashflow: [{ key: 'freeCashFlow', values: [20e9, 22e9, 24e9] }], ...over } });
  const F = {
    DOK: st('DOK', {}),
    DNODEBT: st('DNODEBT', { balance: [{ key: 'cash', values: [10e9, 11e9, 12e9] }, { key: 'shortTermInvestments', values: [1e9, 2e9, 3e9] }] }),
    DNEG: st('DNEG', { cashflow: [{ key: 'freeCashFlow', values: [20e9, 22e9, -4e9] }] }),
  };
  await page.route('**/api/statements*', r => { const s = new URL(r.request().url()).searchParams.get('symbol'); return F[s] ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(F[s]) }) : r.fallback(); });
  await page.route('**/api/quote*', r => { const s = new URL(r.request().url()).searchParams.get('symbol'); return F[s] ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ symbol: s, price: 100 }) }) : r.fallback(); });
  await page.goto(BASE + '/'); await page.waitForTimeout(1200);
  const go = async s => { await page.evaluate(x => { location.hash = '#/valuation/' + x; }, s); await page.waitForTimeout(1500); };
  const txt = () => page.evaluate(() => document.getElementById('m').innerText);
  const big = () => page.evaluate(() => document.querySelector('.qv-big')?.textContent || '');

  await go('DOK');
  if (!/Average diluted shares, FY2025 \(billions\)/.test(await txt())) fail(W('labels'), 'shares are not labelled "Average diluted shares, FY2025"');
  if (!/\$\d/.test(await big())) fail(W('value'), 'no value for a company with every figure filed');

  await go('DNODEBT');
  let t = await txt();
  if (!/Debt not found in the filings/i.test(t)) fail(W('missing debt'), 'does not say debt was not found in the filings');
  if (/\$\d/.test(await big())) fail(W('missing debt'), 'shows a value although debt is missing (treated as zero)');
  if (!/No value yet/.test(t)) fail(W('missing debt'), 'does not say there is no value until it is entered');
  const net = page.locator('#qv-net');
  if (await net.inputValue() !== '') fail(W('missing debt'), 'net cash is pre-filled although debt is missing');
  await net.fill('5'); await net.dispatchEvent('change'); await page.waitForTimeout(500);
  if (!/\$\d/.test(await big())) fail(W('missing debt'), 'no value after net cash was entered');

  await go('DNEG');
  t = await txt();
  if (!/free cash flow was −\$4\.0B in FY2025/.test(t) || !/doesn’t run on negative cash flow/.test(t)) fail(W('negative FCF'), 'is not refused with the year, amount and reason');
  if (await page.evaluate(() => !!document.querySelector('.qv-big'))) fail(W('negative FCF'), 'still shows a model value');

  await checks(page, errors, W('page'));
  await ctx.close();
}

// Honest content (Dec 2026 audit, batch 1): no invented pricing or social pages, no link to a page that doesn't exist,
// news credits only the publishers shown, and private-company figures say whose estimate they are and when.
async function honestContent(browser) {
  const { ctx, page, errors } = await newPage(browser, 'desktop');
  const W = w => 'honest content · ' + w;
  const text = () => page.evaluate(() => document.getElementById('m').innerText + '\n' + (document.querySelector('h1')?.innerText || '') + '\n' + document.body.innerText);
  await page.goto(BASE + '/'); await page.waitForTimeout(1500);

  // every #/route written in the site's code opens a real page, never the "not found" stub
  const src = ['../public/app.js', '../public/assets/modules.js', '../public/index.html'].map(f => { try { return readFileSync(new URL(f, import.meta.url), 'utf8'); } catch { return ''; } }).join('\n');
  const named = [...new Set([...src.matchAll(/#\/([a-z][a-z0-9-]*)/g)].map(m => m[1]))];
  const missing = await page.evaluate(rs => rs.filter(r => typeof PAGES[r] !== 'function' || PAGES[r] === PAGES.stub), named);
  if (named.length < 30) fail(W('links'), `found only ${named.length} routes in the code; the link check is not reading the source`);
  if (missing.length) fail(W('links'), `links in the code lead to no page: ${missing.map(r => '#/' + r).join(', ')}`);

  // the removed pages show "Page not found", never "Coming soon"
  for (const r of ['pricing', 'social', 'no-such-page']) {
    await page.evaluate(x => { location.hash = '#/' + x; }, r); await page.waitForTimeout(500);
    const t = await text();
    if (!/Page not found/i.test(t)) fail(W('#/' + r), 'does not say "Page not found"');
    if (/Coming soon|We’re working on it|Pro later|\$9 \/ month|Sample post/i.test(t)) fail(W('#/' + r), 'still shows placeholder or pricing text');
  }
  // the About page links to the real Instagram account instead of #/social
  await page.evaluate(() => { location.hash = '#/about'; }); await page.waitForTimeout(600);
  if (await page.evaluate(() => !!document.querySelector('a[href="#/social"], a[href="#/pricing"]'))) fail(W('about'), 'still links to #/social or #/pricing');

  // the command menu has no Pricing entry
  await page.keyboard.press('Control+k'); await page.waitForTimeout(400);
  await page.keyboard.type('pricing'); await page.waitForTimeout(400);
  if (await page.evaluate(() => /Free now, Pro later|\bPricing\b/.test(document.querySelector('.qcp')?.innerText || ''))) fail(W('command menu'), 'still lists Pricing');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  // news: the publisher line names only publishers present in the loaded stories, never a fixed list
  await page.evaluate(() => { location.hash = '#/news'; }); await page.waitForTimeout(1800);
  if (/from Reuters, CNBC/.test(await text())) fail(W('news'), 'still shows the fixed publisher list');
  const np = await page.evaluate(() => [NPUBS([]), NPUBS([{ source: 'Barron’s' }]), NPUBS([{ source: 'A' }, { source: 'B' }, { source: 'A' }]),
    NPUBS('ABCDEFG'.split('').map(x => ({ source: 'P' + x }))), NPUBS([{ source: '<b>x</b>' }])]);
  const want = ['', ' from Barron’s', ' from A and B', ' from PA, PB, PC, PD, PE and 2 other publishers', ' from &lt;b&gt;x&lt;/b&gt;'];
  np.forEach((v, k) => { if (v !== want[k]) fail(W('news'), `publisher line ${k}: got "${v}", expected "${want[k]}"`); });

  // private list: no 52-week column or gainers sort; Forge labels with an as-of date; last round with date
  await page.evaluate(() => { location.hash = '#/private'; }); await page.waitForTimeout(1500);
  const pv = await page.evaluate(() => ({ head: document.querySelector('.pvtt tr')?.innerText || '', tabs: document.getElementById('pvtab')?.innerText || '', body: document.getElementById('pvb')?.innerText || '' }));
  if (/52-week|52 week/i.test(pv.head + pv.tabs)) fail(W('private list'), 'still has a 52-week column or sort');
  if (/gainers/i.test(pv.tabs)) fail(W('private list'), 'still has a "gainers" sort');
  if (!/Forge estimated valuation/.test(pv.head)) fail(W('private list'), 'no "Forge estimated valuation" column');
  if (!/Forge indicative share price \(estimate\)/.test(pv.head)) fail(W('private list'), 'no "Forge indicative share price (estimate)" column');
  if ((pv.head.match(/as of [A-Z][a-z]{2} \d{1,2}, \d{4}/g) || []).length < 2) fail(W('private list'), 'the Forge columns have no as-of date');
  if (!/Last funding round/.test(pv.head)) fail(W('private list'), 'no last funding round column');

  // private company page: Forge estimates, reported rounds and fund marks are separate, each dated
  await page.route('**/api/private/company*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    symbol: 'TESTCO.PVT', name: 'TestCo', price: 12.5, currency: 'USD', high52: 14, low52: 6, sector: 'Technology',
    summary: { symbol: 'TESTCO.PVT', valuation: 5e9, change52w: 40.5, funding: 9e8, lastRound: 'Series C', lastRoundDate: '2026-03-02', lastRaised: 3e8 },
    rounds: [{ date: '2026-03-02', round: 'Series C', raised: 3e8, issuePrice: 10, valuation: 4e9 }, { date: '2024-05-01', round: 'Series B', raised: 2e8, issuePrice: 5, valuation: 1.5e9 }],
    marks: [{ date: '2026-09-30', fund: 'Example Growth Fund', shareClass: 'Series C', price: 11.2, filing: null }],
    history: [{ t: '2025-12-01', c: 8.9 }, { t: '2026-06-01', c: 10 }, { t: '2026-12-08', c: 12.5 }], source: 'Yahoo Finance (Forge Global)' }) }));
  await page.evaluate(() => { location.hash = '#/pvt/TESTCO.PVT'; }); await page.waitForTimeout(1500);
  const co = await page.evaluate(() => document.getElementById('pvc')?.innerText || '');
  for (const [re, what] of [[/Forge estimated valuation/, '"Forge estimated valuation"'], [/as of Dec 8, 2026/, 'the as-of date of the Forge estimate'],
    [/Forge indicative share price \(estimate\)/, '"Forge indicative share price (estimate)"'], [/change in Forge’s price estimate, 12 months/i, 'the 12-month change described as a change in Forge’s estimate'],
    [/Funding rounds \(reported\)/, 'a reported funding rounds section'], [/Mar 2, 2026/, 'the date of the last round'], [/Fund marks/, 'a fund marks section'], [/Sep 30, 2026/, 'the date of the fund mark']])
    if (!re.test(co)) fail(W('private company'), `missing ${what}`);
  if (/52-week|past year/i.test(co)) fail(W('private company'), 'still says "52-week" or "past year"');

  for (const e of errors.splice(0)) fail(W('page'), `page error: ${e}`);
  await ctx.close();
}

const browser = await chromium.launch();
const t0 = Date.now();
let clicks = 0;
try {
  if (!ONLY || ONLY === 'clicks') for (const size of ['desktop', 'phone']) { try { clicks += await clickEverything(browser, size); } catch (e) { fail(`${size} click-everything`, 'stopped: ' + String(e.message || e).split('\n')[0]); } }
  if (!ONLY || ONLY === 'flows') for (const size of ['desktop', 'phone']) { try { await flows(browser, size); } catch (e) { fail(`${size} flows`, 'stopped: ' + String(e.message || e).split('\n')[0]); } }
  if (!ONLY || ONLY === 'api') for (const m of ['slow', 'fail']) { try { await apiStates(browser, m); } catch (e) { fail(`${m} API`, 'stopped: ' + String(e.message || e).split('\n')[0]); } }
  if (!ONLY || ONLY === 'phone') try { await phoneTaps(browser); } catch (e) { fail('phone taps', 'stopped: ' + String(e.message || e).split('\n')[0]); }
  if (!ONLY || ONLY === 'maths') try { await calculators(browser); } catch (e) { fail('calculators', 'stopped: ' + String(e.message || e).split('\n')[0]); }
  if (!ONLY || ONLY === 'load') try { await loadFlows(browser); } catch (e) { fail('load flows', 'stopped: ' + String(e.message || e).split('\n')[0]); }
  if (!ONLY || ONLY === 'privacy') try { await privacyFlows(browser); } catch (e) { fail('privacy flows', 'stopped: ' + String(e.message || e).split('\n')[0]); }
  if (!ONLY || ONLY === 'dcf') try { await dcfRules(browser); } catch (e) { fail('dcf rules', 'stopped: ' + String(e.message || e).split('\n')[0]); }
  if (!ONLY || ONLY === 'honest') try { await honestContent(browser); } catch (e) { fail('honest content', 'stopped: ' + String(e.message || e).split('\n')[0]); }
  if (!ONLY || ONLY === 'sector') try { await sectorRules(browser); } catch (e) { fail('sector rules', 'stopped: ' + String(e.message || e).split('\n')[0]); }
} finally { await browser.close(); }
const uniq = [...new Set(failures)];
if (uniq.length) { console.error(`${uniq.length} problem(s):\n` + uniq.map(f => '  - ' + f).join('\n')); process.exit(1); }
console.log(`OK: ${clicks} buttons clicked across ${ROUTES.length} pages on desktop and phone; search, command menu, stock tabs, watchlist, chart, drawing, paper trade, news options, settings, valuation and quiz flows; slow and failed API states; phone taps. ${Math.round((Date.now() - t0) / 1000)}s.`);
