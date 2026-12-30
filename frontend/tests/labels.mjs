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
async function open(path, { marketOpen, ai, session = '2026-12-24', at = now }) {
  const c = await br.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }), p = await c.newPage(); p.api = [];
  await p.addInitScript(() => { localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_ga', '"no"'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); });
  await p.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await p.route('**/api/**', async r => {
    const u = new URL(r.request().url()), J = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) }); p.api.push(u.pathname);
    if (u.pathname === '/api/health') return J({ ok: true, market: true, news: true, ai, intraday: true, marketOpen, session });
    if (u.pathname === '/api/news') p.news = (p.news || []).concat(u.search);
    if (u.pathname === '/api/article') return u.searchParams.get('id') === STORY.id ? J(STORY) : J({ error: 'This story is no longer available here' }, 404);
    if (u.pathname === '/api/reaction/tracker') return J(TRK);
    if (u.pathname === '/api/calendar' && u.searchParams.get('type') === 'economic') return J({ type: 'economic', items: [], note: 'FRED, our source, has not published the next release dates yet. They will appear here as soon as it does.' });
    const a = answer(r.request().url(), r.request().method());
    if (!/ohlc|candles|intraday/.test(u.pathname) && typeof a.body === 'string') a.body = a.body.replace(/"time":"\d{4}-[^"]*"/g, `"time":"${at}"`); // every price source says "just now", or the given time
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
    const r = await p.text();
    ok(!p.api.includes('/api/research') && /AI report unavailable right now/.test(r) && !/AI deep research|AI outlook|offline/.test(r), 'AI down: the report page says the AI part is unavailable and asks nothing');
    ok(/Wall Street analysts/.test(r) && /Technical rating/.test(r) && /Average target from \d+ analysts/.test(r) && /\d+ ratings:/.test(r), 'AI down: analyst and technical sections stay, and each analyst count is labelled'); },
  // closed market: the wording says which session the prices belong to
  async () => { const D = { marketOpen: false, ai: false, session: '2026-12-24', at: '2026-12-24T18:00:00Z' }, p = await open('#/markets', D), t = await p.text();
    ok(/Market closed · prices from Dec 24/.test(t) && /LAST SESSION/i.test(t) && !/\btoday\b/i.test(t.replace(/today’s brief/gi, '')), 'closed market: Markets says last session, never today: ' + (t.match(/.{0,50}\btoday\b.{0,40}/i) || ''));
    ok(/last 24 hours/i.test(t), 'closed market: crypto stays 24-hour');
    await p.evaluate(() => { location.hash = '#/brief'; }); await p.waitForTimeout(2500); const b = await p.text();
    ok(/MARKET CLOSED · PRICES FROM DEC 24/i.test(b) && /in the last session \(Dec 24\)/.test(b) && /over 24 hours/.test(b), 'closed market: the brief names the session');
    await p.evaluate(() => { location.hash = '#/'; }); await p.waitForTimeout(3500); const h = await p.text();
    ok(/Markets, last session/.test(h) && /Market closed · prices from Dec 24/.test(h) && /Biggest moves, last session/.test(h) && !/Live · updated|Biggest moves today|Markets today/.test(h), 'closed market: the home page says last session');
    ok((p.news || []).some(q => /lead=1/.test(q)), 'the home page asks for lead stories'); },
  async () => { const p = await open('#/', { marketOpen: true, ai: true }), h = await p.text();
    ok(/Markets today/.test(h) && /Live · updated/.test(h) && /Biggest moves today/.test(h) && !/last session|Market closed/i.test(h), 'open market: the home page says today and live');
    await p.evaluate(() => { location.hash = '#/markets'; }); await p.waitForTimeout(2500); ok(!/last session|Market closed/i.test(await p.text()), 'open market: Markets says today');
    await p.evaluate(() => { location.hash = '#/report/AAPL'; }); await p.waitForTimeout(2500); const r = await p.text();
    ok(/Positive\s+Trend: uptrend/i.test(r) && /6 positive · 1 neutral · 1 negative signals/.test(r) && !/buy signals|sell signals/i.test(r), 'technical rating: Positive with the trend beside it, no buy or sell words');
    ok(/AI deep research/.test(r), 'AI working: the report is offered again'); },
  async () => { const p = await open('#/asset/AAPL', { marketOpen: true, ai: true }), t = await p.text(); ok(/Live data/.test(t) && !/Last close,/.test(t), 'open market: AAPL says Live data');
    ok(await p.evaluate(() => [...document.querySelectorAll('a[href="#/ai"]')].some(a => a.offsetParent)), 'AI working: Ask AI is shown');
    await p.evaluate(() => { location.hash = '#/markets'; }); await p.waitForTimeout(2500); ok(/last 24 hours/i.test(await p.text()), 'markets: crypto change says 24 hours'); },
  async () => { const p = await open('#/story/fh123456', { marketOpen: true, ai: true }); ok(/Apple opens a new lab/.test(await p.text()), 'a shared story link opens the story');
    await p.evaluate(() => { location.hash = '#/story/fh999'; }); await p.waitForTimeout(1500); const t = await p.text(); ok(/no longer available/.test(t) && !/Loading|No listed companies/.test(t), 'a story that is gone says so, with no endless loading'); },
  async () => { const p = await open('#/insights', { marketOpen: true, ai: true }), t = await p.text(); ok(/88 measurements from 73 news stories/.test(t) && !/88 companies/.test(t), 'tracker: measurements, not companies');
    ok(/standard deviation/.test(t) && /haven’t found a company-size effect/.test(t), 'tracker: explains a normal day and says no size effect found'); },
  async () => { const p = await open('#/calendar', { marketOpen: true, ai: true }); await p.waitForFunction(() => /not published/.test(document.getElementById('qecon')?.textContent || ''), null, { timeout: 15000 }).catch(() => {}); const t = await p.evaluate(() => document.getElementById('qecon')?.textContent || '');
    ok(/has not published the next release dates yet/.test(t) && /\(BLS\)/.test(t) && !/unavailable/.test(t), 'calendar: no dates published yet is said plainly, with the official schedules: ' + t.slice(0, 200)); },
];
for (let i = 0; i < jobs.length; i += 2) await Promise.all(jobs.slice(i, i + 2).map(f => f()));
await br.close();
if (fails.length) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('OK: Last session wording, Last close when the market is shut, crypto live with 24-hour changes, Ask AI hidden while it is down, story links open, tracker wording.');
