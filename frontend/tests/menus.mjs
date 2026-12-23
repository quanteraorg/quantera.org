// Menus and phone layout (roadmap step 3): five menu items, four Research tabs plus "More tools", the dashboard behind the
// account button, Portfolio under Practice without an account, no XP or streaks in Professional, study filters that always
// find something, and nothing floating over the phone's bottom menu or a stock's key figures. Recorded data only.
import { chromium } from 'playwright';
import { answer } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124', OUT = process.env.OUT;
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const br = await chromium.launch();
async function open(path, { phone, mode, nudge } = {}) {
  const c = await br.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 850 }, isMobile: !!phone, hasTouch: !!phone, serviceWorkers: 'block' }), p = await c.newPage();
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(([m, n]) => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('q_ga', '"no"'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); localStorage.setItem('q_mnd', n ? '0' : '1'); if (m) localStorage.setItem('q_mode', JSON.stringify(m)); localStorage.setItem('q_streak', JSON.stringify({ c: 4, b: 6, l: new Date().toLocaleDateString('en-CA') })); }, [mode, nudge]);
  await p.route(/sentry-cdn|_vercel\/insights|supabase\.co/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await p.route('**/api/**', async r => { const a = answer(r.request().url(), r.request().method()); try { await r.fulfill(a); } catch { /* navigated away */ } });
  p.go = async h => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(1800); };
  p.text = () => p.evaluate(() => document.getElementById('m').innerText);
  p.vis = s => p.evaluate(q => [...document.querySelectorAll(q)].filter(e => e.offsetParent || getComputedStyle(e).position === 'fixed').filter(e => e.getBoundingClientRect().width).map(e => e.innerText.trim().replace(/\s+/g, ' ')), s);
  p.shot = async n => { if (OUT) await p.screenshot({ path: `${OUT}/${n}.png` }); };
  await p.goto(BASE + '/' + path); await p.waitForFunction(() => document.querySelectorAll('#nav a .ni').length >= 5 && document.getElementById('qmenus-css'), null, { timeout: 20000 }); await p.waitForTimeout(1500); return p;
}
const FIVE = 'Markets,Research,Insights,Learn,Practice';
const jobs = [
  async function desktop() {
    const p = await open('#/stocks');
    ok((await p.vis('#nav > a:not(.sm)')).join() === FIVE, 'desktop menu: ' + await p.vis('#nav > a:not(.sm)'));
    ok((await p.vis('#sub > *:not(.qpill)')).filter(Boolean).join('|').replace(' ▾', '') === 'Studies|Stocks|Screener|Valuation|More tools', 'research tabs: ' + await p.vis('#sub > *'));
    ok(!(await p.vis('#modet')).length, 'the Student / Professional switch is no longer in the header');
    await p.click('#sub .smore'); ok((await p.vis('#smenu a')).length === 6, 'More tools lists 6 tools'); await p.shot('new-desk-more-tools');
    await p.keyboard.press('Escape'); ok(!(await p.vis('#smenu')).length, 'Escape closes More tools');
    await p.click('#sub .smore'); await p.click('#smenu a[href="#/compare"]'); await p.waitForTimeout(1200);
    ok(await p.evaluate(() => location.hash === '#/compare' && !document.getElementById('smenu') && document.querySelector('#sub .smore').classList.contains('on')), 'choosing a tool opens it, closes the list and marks More tools');
    for (const [h, on] of [['#/insights', 'Insights'], ['#/news', 'Markets'], ['#/portfolio', 'Practice'], ['#/practice', 'Practice'], ['#/glossary', 'Learn'], ['#/asset/AAPL', 'Research']]) { await p.go(h); ok((await p.vis('#nav > a.on')).join() === on, `${h} should light up ${on}, got ${await p.vis('#nav > a.on')}`); }
    await p.go('#/portfolio'); ok(/cash|portfolio/i.test(await p.text()) && !document_signin(await p.text()), 'Portfolio opens without an account'); await p.shot('new-desk-portfolio');
    await p.click('#acct'); await p.waitForTimeout(400); await p.click('#acd'); await p.waitForTimeout(1500); ok(await p.evaluate(() => /^#\/dashboard/.test(location.hash) && !document.querySelector('.qm')), 'the account button leads to the dashboard');
    ok(!p.errs.length, 'desktop errors: ' + p.errs.join('; '));
  },
  async function professional() {
    const p = await open('#/dashboard', { mode: 'pro' }), X = /\bXP\b|streak|\blevel up\b|Daily goal|Badges|Achievement/i;
    for (const h of ['#/dashboard', '#/learn', '#/me', '#/progress', '#/research/tesla-q3-2026-cars-ai-and-valuation', '#/settings', '#/settings/notify']) {
      await p.go(h); const t = await p.text(), hit = (h === '#/progress' ? t.replace(/Professional doesn’t show XP, levels or streaks\./, '') : t).match(new RegExp('.{0,40}(' + X.source + ').{0,30}', 'i')); ok(!hit, `Professional ${h} still shows: ${hit && hit[0]}`);
    }
    ok(!(await p.vis('#sub a')).some(x => /Progress|Leaderboard/.test(x)), 'Professional has no Progress or Leaderboard tab');
    await p.evaluate(() => setMode_('simple')); await p.go('#/learn'); ok((await p.vis('#sub a')).join().includes('Progress') && /streak/i.test(await p.text()), 'switching to Student brings levels and streaks back');
    ok(!p.errs.length, 'professional errors: ' + p.errs.join('; '));
  },
  async function phone() {
    const p = await open('#/asset/AAPL', { phone: 1 });
    ok((await p.vis('#nav > a')).join() === FIVE, 'phone bar: ' + await p.vis('#nav > a')); await p.shot('new-phone-asset');
    const nav = await p.evaluate(() => { const r = document.getElementById('nav').getBoundingClientRect(); return [r.top, r.bottom]; });
    ok(nav[1] > 800, 'the menu is at the bottom of the phone screen');
    const over = () => p.evaluate(top => [...document.querySelectorAll('body *')].filter(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.position === 'fixed' && c.pointerEvents !== 'none' && c.visibility !== 'hidden' && !e.closest('#nav') && e.tagName !== 'CANVAS' && r.width > 1 && r.right > 0 && r.bottom > top + 1 && r.top < innerHeight; }).map(e => e.id || e.className), nav[0]);
    ok(!(await over()).length, 'stock page: something covers the bottom menu: ' + await over());
    await p.waitForSelector('.qphtr', { timeout: 15000 }).catch(() => {}); // drawn once the quote is in
    const float = await p.evaluate(top => [...document.querySelectorAll('body *')].filter(e => getComputedStyle(e).position === 'fixed' && /trade/i.test(e.innerText || '') && !e.closest('#nav') && e.getBoundingClientRect().top < top && e.getBoundingClientRect().width).length, nav[0]);
    ok(!float && (await p.vis('.qphtr')).length === 1, 'the Trade button is in the page, not floating over the figures');
    await p.evaluate(() => { qtoast('A message'); QSHEET('<h4>A card</h4><p>Text</p>'); }); await p.waitForTimeout(700); ok(!(await over()).length, 'a message or card covers the bottom menu: ' + await over());
    await p.evaluate(() => document.querySelectorAll('.qsheet,.qt').forEach(e => e.remove()));
    await p.tap('#nav .nmore'); await p.waitForTimeout(400); const more = await p.vis('.msh .gl a'); ok(['Dashboard', 'Portfolio', 'News', 'Settings'].every(x => more.includes(x)), 'phone More holds Dashboard, Portfolio, News, Settings: ' + more); await p.shot('new-phone-more');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: no sideways scrolling'); ok(!p.errs.length, 'phone errors: ' + p.errs.join('; '));
  },
  async function filtersAndBanner() {
    const p = await open('#/research', { phone: 1, nudge: 1 });
    const cats = await p.evaluate(() => [...document.querySelectorAll('.qrl-cats [data-c]')].map(b => b.dataset.c).filter(c => c && c !== '★')); ok(cats.length > 1, 'study filters shown');
    for (const c of cats) { await p.evaluate(x => [...document.querySelectorAll('.qrl-cats [data-c]')].find(b => b.dataset.c === x).click(), c); ok(await p.evaluate(() => document.querySelectorAll('.qrl-card').length > 0), `study filter "${c}" finds nothing`); }
    await p.shot('new-phone-studies'); await p.go('#/markets'); await p.go('#/stocks'); await p.waitForTimeout(1500);
    const b = (await p.vis('.qmode')).join(' '); ok(b && /in Settings/.test(b) && !/top of the page/.test(b), 'the Student / Professional question points to Settings: ' + b);
    await p.evaluate(() => document.querySelector('.qmode [data-a=close]').click()); await p.go('#/markets'); await p.go('#/insights'); ok(!(await p.vis('.qmode')).length, 'the question is asked once');
    await p.go('#/settings/experience'); ok(/Student/.test(await p.text()) && /Professional/.test(await p.text()), 'Settings holds Student / Professional'); ok(!p.errs.length, 'filter errors: ' + p.errs.join('; '));
  },
];
function document_signin(t) { return /sign in to (see|use|open)/i.test(t); }
for (let i = 0; i < jobs.length; i += 2) await Promise.all(jobs.slice(i, i + 2).map(f => f().catch(e => fails.push(f.name + ': ' + e.message.split('\n')[0]))));
await br.close();
if (fails.length) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('OK: five menu items, Research tabs and More tools, dashboard behind the account button, no XP in Professional, filters always find a study, nothing covers the phone menu.');
