// Honest labels: "Last close" (not "Live") for US stocks when the US market is shut, crypto still live and its change
// marked as 24 hours, Ask AI hidden while the AI provider is down, shared story links open, tracker wording. Recorded data only.
import { chromium } from 'playwright';
import { answer } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124';
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const now = new Date().toISOString();
const STORY = { id: 'fh123456', title: 'Apple opens a new lab', summary: 'A short summary.', url: 'https://example.com/a', source: 'Example', publishedAt: now, symbols: [{ symbol: 'AAPL', name: 'Apple' }] };
const TRK = { rows: 90, measured: 88, events: 73, from: '2026-10-28', to: '2026-12-22', rankCorrelation: -0.06, method: 'Method.', caveat: 'Caveat.',
  buckets: ['Mega', 'Large', 'Mid', 'Small'].map((name, i) => ({ name, range: 'r', n: 22 - i, medianSigmas: 0.6, medianAbnormal: 1.2, shareOver2: 7 })) };
const br = await chromium.launch();
async function open(path, { marketOpen, ai }) {
  const c = await br.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }), p = await c.newPage(); p.api = [];
  await p.addInitScript(() => { localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_ga', '"no"'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); });
  await p.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await p.route('**/api/**', async r => {
    const u = new URL(r.request().url()), J = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) }); p.api.push(u.pathname);
    if (u.pathname === '/api/health') return J({ ok: true, market: true, news: true, ai, intraday: true, marketOpen });
    if (u.pathname === '/api/article') return u.searchParams.get('id') === STORY.id ? J(STORY) : J({ error: 'This story is no longer available here' }, 404);
    if (u.pathname === '/api/reaction/tracker') return J(TRK);
    const a = answer(r.request().url(), r.request().method());
    if (!/ohlc|candles|intraday/.test(u.pathname) && typeof a.body === 'string') a.body = a.body.replace(/"time":"\d{4}-[^"]*"/g, `"time":"${now}"`); // every price source says "just now"
    try { await r.fulfill(a); } catch { /* navigated away */ }
  });
  await p.goto(BASE + '/' + path);
  if (/asset/.test(path)) await p.waitForFunction(() => /(Live data|Last close|Last price)[^\n]* via /.test(document.getElementById('m').innerText), null, { timeout: 20000 }).catch(() => {});
  if (/insights/.test(path)) await p.waitForFunction(() => /news stories/.test(document.getElementById('m').innerText), null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(3000); p.text = () => p.evaluate(() => document.getElementById('m').innerText); return p;
}
const jobs = [
  async () => { const p = await open('#/asset/AAPL', { marketOpen: false, ai: false }), t = await p.text(); ok(/Last close/.test(t) && !/Live data/.test(t), 'closed market: AAPL should say Last close, not Live data');
    ok(await p.evaluate(() => [...document.querySelectorAll('a[href="#/ai"]')].every(a => !a.offsetParent)), 'AI down: Ask AI links are hidden');
    ok(await p.evaluate(() => LIVEWORD({ time: new Date().toISOString() }, 'BTC-USD') === 'Live data' && />Live</.test(LIVEDOT('BTC-USD'))), 'closed market: crypto stays Live');
    ok(await p.evaluate(() => /Last price/.test(LIVEDOT('7203.T'))), 'closed market: a foreign stock is not called a last close');
    await p.evaluate(() => { location.hash = '#/report/AAPL'; }); await p.waitForTimeout(2500);
    ok(!p.api.includes('/api/research') && !/offline|unavailable|AI outlook\n/.test(await p.text()), 'AI down: deep research shows no AI card or error and asks nothing'); },
  async () => { const p = await open('#/asset/AAPL', { marketOpen: true, ai: true }), t = await p.text(); ok(/Live data/.test(t) && !/Last close,/.test(t), 'open market: AAPL says Live data');
    ok(await p.evaluate(() => [...document.querySelectorAll('a[href="#/ai"]')].some(a => a.offsetParent)), 'AI working: Ask AI is shown');
    await p.evaluate(() => { location.hash = '#/markets'; }); await p.waitForTimeout(2500); ok(/last 24 hours/i.test(await p.text()), 'markets: crypto change says 24 hours'); },
  async () => { const p = await open('#/story/fh123456', { marketOpen: true, ai: true }); ok(/Apple opens a new lab/.test(await p.text()), 'a shared story link opens the story');
    await p.evaluate(() => { location.hash = '#/story/fh999'; }); await p.waitForTimeout(1500); const t = await p.text(); ok(/no longer available/.test(t) && !/Loading|No listed companies/.test(t), 'a story that is gone says so, with no endless loading'); },
  async () => { const p = await open('#/insights', { marketOpen: true, ai: true }), t = await p.text(); ok(/88 measurements from 73 news stories/.test(t) && !/88 companies/.test(t), 'tracker: measurements, not companies');
    ok(/standard deviation/.test(t) && /haven’t found a company-size effect/.test(t), 'tracker: explains a normal day and says no size effect found'); },
];
for (let i = 0; i < jobs.length; i += 2) await Promise.all(jobs.slice(i, i + 2).map(f => f()));
await br.close();
if (fails.length) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('OK: Last close when the market is shut, crypto live with 24-hour changes, Ask AI hidden while it is down, story links open, tracker wording.');
