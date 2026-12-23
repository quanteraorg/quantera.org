// Regression checks for things a visitor would lose trust over (Dec 2026): figures that are never wrong while a page
// animates, preferred-share tickers, and readable dashboard buttons. Recorded data, no network or keys.
import { chromium } from 'playwright';
import { useFixtures } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124';
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const br = await chromium.launch();
async function open(route, mode, before) {
  const p = await br.newPage({ viewport: { width: 1440, height: 2000 } });
  p.on('pageerror', e => fails.push(`#/${route}: ${e.message}`));
  await useFixtures(p, 'ok', 0);
  await p.addInitScript(m => { localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_mode', JSON.stringify(m)); localStorage.setItem('q_onb', '{"done":true,"size":1}'); }, mode);
  if (before) await p.addInitScript(before);
  await p.goto(`${BASE}/#/${route}`); await p.waitForTimeout(4000);
  return p;
}
// Frame times that run behind the clock, as on a slow page: this is what produced "S&P 500 −76,445.91". Every value
// ever written to a figure must be one the page finally shows or a real update, never a step of an animation.
for (const route of ['', 'markets', 'asset/AAPL', 'portfolio']) {
  const p = await open(route, 'pro', () => {
    const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => f(t - 4000));
    window.__w = [];
    addEventListener('DOMContentLoaded', () => new MutationObserver(L => L.forEach(m => { if (m.type === 'characterData' && m.target.parentElement?.closest('#m')) window.__w.push([m.oldValue, m.target.nodeValue]); })).observe(document.body, { subtree: true, characterData: true, characterDataOldValue: true }));
  });
  const r = await p.evaluate(() => ({ n: (document.getElementById('m').innerText.match(/\d[\d,]*\.\d\d/g) || []).length, bad: window.__w.filter(([, v]) => /^\s*[+\-−]?\$?[\d,]+\.\d+%?\s*$/.test(v)) }));
  ok(route === 'portfolio' || route === '' || r.n > 3, `#/${route}: no figures loaded, so nothing was checked`);
  ok(!r.bad.length, `#/${route}: figures were animated through values that aren't real: ${JSON.stringify(r.bad.slice(0, 3))}`);
  await p.close();
}
{ const p = await open('asset/GOOGN', 'pro'); const t = await p.innerText('#m');
  ok(/preferred shares/.test(t) && await p.locator('#m a[href="#/asset/GOOGL"]').count() === 1 && !/Dividend yield/i.test(t), 'GOOGN is shown as if it were the ordinary Alphabet share'); await p.close(); }
for (const [route, mode] of [['dashboard/student', 'simple'], ['dashboard/professional', 'pro']]) {
  const p = await open(route, mode);
  const s = await p.evaluate(() => { const c = e => e && getComputedStyle(e).color; return { btns: [...document.querySelectorAll('.qd .qds-card a.qds-btn,.qd .qds-card a.btn')].map(e => [e.textContent.trim(), c(e)]), link: c(document.querySelector('.qd .qds-card a:not(.qds-btn):not(.btn)')) }; });
  ok(s.link, `${route}: no links found`); const same = s.btns.filter(b => b[1] === s.link);
  ok(s.btns.length, `${route}: no buttons found`); ok(!same.length, `${route}: buttons use the link colour: ${same.map(b => b[0]).join(', ')}`);
  await p.close();
}
await br.close();
if (fails.length) { console.error('FAILED\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('OK: figures, preferred-share tickers and dashboard buttons behave');
