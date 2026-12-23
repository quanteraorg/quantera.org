// Background refresh check (public/app.js QPOLL): no requests while the tab is hidden, a catch-up when it is shown again,
// slower refreshes when nobody is using the page or the market is closed, identical requests shared, and no test
// question to the AI on page load. Recorded data only: no network.
import { chromium } from 'playwright';
import { useFixtures } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124';
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }), page = await ctx.newPage(), reqs = [];
page.on('pageerror', e => fails.push('page error: ' + e.message));
await useFixtures(page, 'ok', 0);
page.on('request', q => { const u = new URL(q.url()); if (u.pathname.startsWith('/api/')) reqs.push({ m: q.method(), p: u.pathname + u.search }); });
await page.addInitScript(() => { localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); localStorage.setItem('q_cc', '"1"'); localStorage.setItem('q_ga', '"no"'); });
await page.goto(BASE + '/#/markets'); await page.waitForTimeout(3000);
ok(!reqs.some(r => r.p.startsWith('/api/explain')), 'no AI request should be made on page load');

const gaps = await page.evaluate(() => {
  const keep = [QLIVE.marketOpen, QACT], g = {};
  QLIVE.marketOpen = true; QACT = Date.now(); g.open = QPGAP(60000, {});
  QACT = Date.now() - 6 * 60000; g.idle = QPGAP(60000, {});
  QLIVE.marketOpen = false; QACT = Date.now(); g.closed = QPGAP(60000, {}); g.closedAlways = QPGAP(60000, { always: true }); g.closedFast = QPGAP(15000, {});
  [QLIVE.marketOpen, QACT] = keep; return g;
});
ok(gaps.open === 60000 && gaps.idle === 300000 && gaps.closed === 180000 && gaps.closedAlways === 60000 && gaps.closedFast === 180000, 'refresh gaps should be 1 min in use, 5 min idle, 3 min with the market closed: ' + JSON.stringify(gaps));

const hidden = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), hide = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); };
  QLIVE.marketOpen = true; QACT = Date.now(); let n = 0; const id = QPOLL(() => n++, 1000);
  await sleep(2600); const shown = n; hide(true); n = 0; await sleep(3200); const whileHidden = n;
  QACT = Date.now(); hide(false); const atOnce = n; QSTOP(id); await sleep(1500); const afterStop = n - atOnce;
  return { shown, whileHidden, atOnce, afterStop };
});
ok(hidden.shown >= 2, 'a visible page in use should refresh on time: ' + JSON.stringify(hidden));
ok(hidden.whileHidden === 0, 'a hidden tab should not refresh: ' + JSON.stringify(hidden));
ok(hidden.atOnce === 1, 'showing the tab again should refresh at once: ' + JSON.stringify(hidden));
ok(hidden.afterStop === 0, 'a stopped refresh should not run again: ' + JSON.stringify(hidden));

const n0 = reqs.length;
const shared = await page.evaluate(async () => { const [a, b] = await Promise.all([jf('/api/quotes?symbols=ZZTEST'), jf('/api/quotes?symbols=ZZTEST')]); a.b.x = 1; return { same: a.b !== b.b && !('x' in b.b) }; });
ok(reqs.slice(n0).filter(r => r.p === '/api/quotes?symbols=ZZTEST').length === 1 && shared.same, 'two identical requests at once should be sent once, each caller getting its own copy');

await br.close();
if (fails.length) { console.log(fails.length + ' problem(s):\n  - ' + fails.join('\n  - ')); process.exit(1); }
console.log('OK: no requests while hidden, a catch-up when shown, slower when idle or the market is closed, shared identical requests, no AI test question on load.');
