// Regression checks for things a visitor would lose trust over (Dec 2026): prices that are never wrong while the page
// animates, preferred-share tickers, shared story links, the menu covering other controls, streaks on the
// Professional dashboard, and the Ask AI link while the AI is down. Recorded data, no network or keys.
import { chromium } from 'playwright';
import { useFixtures } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124', OUT = process.env.OUT;
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const REACTION = { day0: '2026-08-27', companies: [{ symbol: 'NVDA', name: 'Nvidia Corp', move: 8.74, sigmas: 4.25 }, { symbol: 'AVGO', name: 'Broadcom Inc', move: 4.49, sigmas: 1.25 }, { symbol: 'AMD', name: 'Advanced Micro Devices, Inc.', move: -0.89, sigmas: -0.82 }] };
const br = await chromium.launch();
async function open(w, h, route, before, ai = true) {
  const p = await br.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => fails.push(`${w}px #/${route}: ${e.message}`));
  await useFixtures(p, 'ok', 0);
  await p.route('**/api/reaction**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(REACTION) }));
  await p.route('**/api/health', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, market: true, news: true, ai, intraday: true, marketOpen: false }) }));
  await p.addInitScript(() => { localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_mode', '"pro"'); });
  if (before) await before(p);
  await p.goto(`${BASE}/#/${route}`); await p.waitForTimeout(2500);
  return p;
}
{ // frame times that run behind the clock, as on a slow page: this is what produced "S&P 500 −76,445.91"
  const p = await open(1440, 2400, '', q => q.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => f(t - 4000));
    window.__bad = [];
    setInterval(() => document.querySelectorAll('.hl .p,.hmv .p').forEach(el => { const t = (el.firstChild?.nodeValue || '').trim(); if (/^[-−]|^\$[-−]/.test(t)) window.__bad.push(t); else (window.__seen ||= {})[el.closest('a')?.getAttribute('href')] = [...new Set([...((window.__seen || {})[el.closest('a')?.getAttribute('href')] || []), t])]; }), 15);
  }));
  const r = await p.evaluate(() => ({ bad: window.__bad.slice(0, 3), moved: Object.entries(window.__seen || {}).filter(([, v]) => v.length > 1).slice(0, 3), n: Object.keys(window.__seen || {}).length }));
  ok(r.n > 3, 'homepage prices did not load, so nothing was checked');
  ok(!r.bad.length, 'negative prices on the homepage: ' + r.bad.join(', '));
  ok(!r.moved.length, 'homepage prices showed values that were not the quote: ' + JSON.stringify(r.moved));
  await p.close();
}
for (const w of [801, 900, 1012, 1131, 1280, 1330, 1440]) { // the floating homepage menu must not cover other header controls
  const p = await open(w, 848, '');
  const hit = await p.evaluate(() => { const n = document.getElementById('nav').getBoundingClientRect(); return ['.logo', '#modet', '#thm', '#acct'].filter(s => { const e = document.querySelector('header ' + s), r = e?.getBoundingClientRect(); return r && r.width && r.left < n.right + 8 && r.right > n.left - 8 && r.top < n.bottom && r.bottom > n.top; }); });
  ok(!hit.length, `${w}px homepage: the menu covers or touches ${hit.join(', ')}`);
  if (OUT) await p.screenshot({ path: `${OUT}/home-${w}.png` });
  await p.close();
}
for (const w of [390, 768, 1131, 1440]) { // homepage example and sections
  const p = await open(w, 848, '');
  const s = await p.evaluate(() => ({ ex: document.querySelector('.qh-ex')?.innerText || '', over: document.documentElement.scrollWidth - innerWidth, n: document.querySelectorAll('.hm>section').length, clash: (() => { const a = document.querySelector('.qh-ex')?.getBoundingClientRect(); return a ? [...document.querySelectorAll('.qh-brand .lk,.hm-open .lead,.hm-open .cta .btn,.qh-h1')].filter(e => { const r = e.getBoundingClientRect(); return r.right > a.left && r.left < a.right && r.bottom > a.top && r.top < a.bottom; }).map(e => e.className) : []; })() }));
  ok(/NVDA/.test(s.ex) && /\+8\.7%/.test(s.ex) && /−0\.9%/.test(s.ex), `${w}px homepage: the reaction example is missing or wrong: ${s.ex}`);
  ok(s.over <= 0, `${w}px homepage is ${s.over}px too wide`); ok(s.n <= 7, `${w}px homepage has ${s.n} sections`); ok(!s.clash.length, `${w}px homepage: the example covers ${s.clash.join(', ')}`);
  if (OUT) await p.screenshot({ path: `${OUT}/full-${w}.png`, fullPage: true });
  await p.close();
}
{ const p = await open(1280, 850, 'asset/GOOGN'); const t = await p.innerText('#m');
  ok(/preferred shares/.test(t) && await p.locator('#m a[href="#/asset/GOOGL"]').count() === 1 && !/Dividend yield/i.test(t), 'GOOGN is still shown as if it were the ordinary Alphabet share'); await p.close(); }
{ // a story link opened directly
  const st = { id: 'fh8902931', title: 'A test headline', summary: 'What happened.', url: 'https://example.com/a', source: 'Reuters', publishedAt: '2026-12-15T14:00:00Z', symbols: [{ symbol: 'AAPL' }] };
  let p = await open(1280, 850, 'story/fh8902931', q => q.route('**/api/article**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(st) })));
  let t = await p.innerText('#m'); ok(/A test headline/.test(t) && !/can’t find this story/.test(t), 'a shared story link does not open the story'); await p.close();
  p = await open(1280, 850, 'story/fh1', q => q.route('**/api/article**', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"Story not found"}' })));
  t = await p.innerText('#m'); ok(/can’t find this story/.test(t) && !/Loading|No listed companies/.test(t), 'an old story link leaves a half-empty page'); await p.close();
}
{ const p = await open(1280, 850, 'dashboard/professional', null, false); // AI down
  const s = await p.evaluate(() => { const b = document.querySelector('.qd .qds-card a.qds-btn,.qd .qds-card a.btn'); return { text: document.querySelector('.qd').innerText, first: document.querySelector('.qd-grid>*')?.id, ai: !!document.querySelector('#nav a[data-r=ai]')?.offsetWidth, btn: b && getComputedStyle(b).color, link: getComputedStyle(document.querySelector('.qd .qds-card a:not(.qds-btn):not(.btn)')).color }; });
  ok(!/day streak|\bXP this week\b/i.test(s.text), 'the Professional dashboard still opens with streaks and XP');
  ok(s.first === 'qd-mkt', `the Professional dashboard starts with ${s.first}`); ok(!s.ai, 'Ask AI is in the menu while the AI is down'); ok(!s.btn || s.btn !== s.link, 'dashboard buttons use the link colour');
  if (OUT) await p.screenshot({ path: `${OUT}/dash.png` }); await p.close(); }
await br.close();
if (fails.length) { console.error('FAILED\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('OK: prices, tickers, story links, header, dashboards and the Ask AI link behave');
