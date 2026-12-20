// Google Analytics check (public/ga.js): counts without cookies and with clean page addresses; Settings, an earlier
// Decline and browser privacy signals all keep it off.
// Served as the live hostname, because ga.js only runs there. Google's script is replaced by a stub: no network.
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';
import { useFixtures } from './fixtures.mjs';
const ROOT = fileURLToPath(new URL('../public', import.meta.url)), HOST = 'https://quanteraorg.vercel.app';
const csp = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers[0].headers.find(h => h.key === 'Content-Security-Policy').value;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const br = await chromium.launch();
async function open(path, { seed = {}, gpc = false, phone = false, theme = 'light' } = {}) {
  const ctx = await br.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, serviceWorkers: 'block' });
  const page = await ctx.newPage(), google = [];
  page.on('pageerror', e => fails.push(`${path}: page error: ${e.message}`));
  page.on('console', m => { if (/Content Security Policy/.test(m.text())) fails.push(`${path}: ${m.text()}`); });
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (/google/.test(u.hostname)) { google.push(u.href); return r.fulfill({ contentType: 'text/javascript', body: "document.cookie='_ga=GA1.1.1.1;path=/;max-age=999';document.cookie='_ga_M6882Y55Z5=GS1;path=/;max-age=999'" }); }
    if (u.origin !== HOST) return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    let f = join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname); if (!extname(f)) f = existsSync(f + '.html') ? f + '.html' : join(f, 'index.html');
    return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: TYPES[extname(f)] || 'application/octet-stream', headers: { 'Content-Security-Policy': csp } }) : r.fulfill({ status: 404, body: '' });
  });
  await useFixtures(page, 'ok', 0);
  await page.addInitScript(({ seed, gpc, theme }) => {
    if (gpc) Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
    if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); localStorage.setItem('q_theme', JSON.stringify(theme)); for (const k in seed) localStorage.setItem(k, seed[k]); }
  }, { seed, gpc, theme });
  await page.goto(HOST + path); await page.waitForTimeout(1800);
  return { page, ctx, google, cookies: async () => (await ctx.cookies()).filter(c => c.name.startsWith('_ga')).length, bar: () => page.locator('.qga').count() };
}
const sets = p => p.evaluate(() => (window.dataLayer || []).map(a => [...a]).filter(a => a[0] === 'set').map(a => a[1].page_location));
const views = p => p.evaluate(() => (window.dataLayer || []).map(a => [...a]).filter(a => a[1] === 'page_view').length);

{ // counted without asking and without cookies; one view per page; Settings turns it off and on
  const t = await open('/?utm_source=ig&code=SECRET#/markets'), { page } = t;
  ok(t.google.length === 1 && !(await t.bar()), 'Google Analytics should start on its own, without a question');
  ok(!(await t.cookies()) && await page.evaluate(() => /_ga=GA1/.test(document.cookie)), 'the _ga cookies must stay in page memory, never in the browser');
  await page.evaluate(() => { document.cookie = 'other=1;path=/'; });
  ok((await t.ctx.cookies()).some(c => c.name === 'other'), 'ordinary cookies no longer work');
  await page.evaluate(() => { location.hash = '#/asset/NVDA'; }); await page.waitForTimeout(700);
  await page.evaluate(() => { location.hash = '#/settings/data'; }); await page.waitForTimeout(1200);
  const s = await sets(page);
  ok(JSON.stringify(s) === JSON.stringify(['/app/markets?utm_source=ig', '/app/asset/NVDA', '/app/settings'].map(x => HOST + x)), `page addresses: ${s}`);
  ok(await views(page) === 2, 'expected one page_view per page change');
  await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(500);
  const home = await page.evaluate(() => window.dataLayer.map(a => [...a]).filter(a => a[0] === 'set').pop()[1]);
  ok(home.page_title === 'Home' && home.page_location === HOST + '/', `going home was recorded as ${home.page_title}`);
  await page.evaluate(() => { location.hash = '#/settings/data'; }); await page.waitForTimeout(1200);
  ok(await page.isChecked('#qpvg'), 'Settings does not show Google Analytics as on');
  await page.click('#qpvg'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window['ga-disable-G-M6882Y55Z5'] === true), 'turning it off in Settings did not stop it');
  await page.click('#qpvg'); await page.waitForTimeout(300);
  ok(await page.isChecked('#qpvg') && await page.evaluate(() => window['ga-disable-G-M6882Y55Z5'] === false), 'could not turn it back on');
  await page.click('#qpvs'); await page.waitForTimeout(300);
  ok(!(await page.isChecked('#qpvg')), 'turning statistics off left Google Analytics on');
  await page.reload(); await page.waitForTimeout(1200);
  ok(t.google.length === 1, 'the refusal was not remembered after a reload');
  await t.ctx.close();
}
for (const path of ['/about', '/learn/pe', '/privacy', '/research', '/insights']) { // every kind of static page counts, without cookies
  const t = await open(path); ok(t.google.length === 1 && !(await t.cookies()) && !(await t.bar()), `${path}: not counted, or a cookie was set`); await t.ctx.close();
}
for (const [name, o] of [['privacy signal', { gpc: true, seed: { q_ga: '"yes"' } }], ['statistics already off', { seed: { q_priv: '"essential"' } }], ['declined earlier', { seed: { q_ga: '"no"' } }]]) {
  const t = await open('/', o); ok(!t.google.length, `${name}: Google Analytics loaded`); await t.ctx.close();
}
{ // cookies from the version that asked are removed
  const t = await open('/about', { seed: { q_ga: '"yes"' } });
  await t.ctx.addCookies([{ name: '_ga', value: 'old', url: HOST }]); await t.page.reload(); await t.page.waitForTimeout(600);
  ok(!(await t.cookies()), 'old _ga cookies were left behind'); await t.ctx.close();
}
await br.close();
if (fails.length) { console.error(`${fails.length} problem(s):\n` + fails.map(f => '  - ' + f).join('\n')); process.exit(1); }
console.log('OK: Google Analytics counts visits without cookies, and every way of refusing it works');
