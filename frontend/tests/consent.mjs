// Google Analytics consent check (public/ga.js): nothing from Google and no cookie before Accept; Accept counts one
// view per page with a clean address; Decline, Settings and browser privacy signals all keep it off.
// Served as the live hostname, because ga.js only runs there. Google's script is replaced by a stub: no network.
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { useFixtures } from './fixtures.mjs';
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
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

{ // ask, accept, navigate, turn off in Settings
  const t = await open('/?utm_source=ig&code=SECRET#/markets'), { page } = t;
  ok(await t.bar() === 1 && !t.google.length && !(await t.cookies()), 'before a choice: expected the question, no Google request and no cookie');
  await page.click('.qga [data-v=yes]'); await page.waitForTimeout(500);
  ok(t.google.length === 1 && await t.cookies() === 2 && !(await t.bar()), 'Accept did not start Google Analytics');
  await page.evaluate(() => { location.hash = '#/asset/NVDA'; }); await page.waitForTimeout(700);
  await page.evaluate(() => { location.hash = '#/settings/data'; }); await page.waitForTimeout(1200);
  const s = await sets(page);
  ok(JSON.stringify(s) === JSON.stringify(['/app/markets?utm_source=ig', '/app/asset/NVDA', '/app/settings'].map(x => HOST + x)), `page addresses: ${s}`);
  ok(await views(page) === 2, 'expected one page_view per page change');
  ok(await page.isChecked('#qpvg'), 'Settings does not show Google Analytics as on');
  await page.click('#qpvg'); await page.waitForTimeout(300);
  ok(!(await t.cookies()) && await page.evaluate(() => window['ga-disable-G-M6882Y55Z5'] === true), 'turning it off in Settings did not stop it and delete the cookies');
  await page.click('#qpvg'); await page.waitForTimeout(300);
  ok(await page.isChecked('#qpvg'), 'could not turn it back on');
  await page.click('#qpvs'); await page.waitForTimeout(300);
  ok(!(await page.isChecked('#qpvg')), 'turning statistics off left Google Analytics on');
  await page.reload(); await page.waitForTimeout(1200);
  ok(t.google.length === 1 && !(await t.bar()), 'the refusal was not remembered after a reload');
  await t.ctx.close();
}
for (const path of ['/about', '/learn/pe', '/privacy', '/research', '/insights']) { // every kind of static page asks; Decline holds
  const t = await open(path); ok(await t.bar() === 1, `${path}: no question`);
  await t.page.click('.qga [data-v=no]'); await t.page.reload(); await t.page.waitForTimeout(600);
  ok(!(await t.bar()) && !t.google.length && !(await t.cookies()), `${path}: Decline did not hold`); await t.ctx.close();
}
for (const [name, o] of [['privacy signal', { gpc: true, seed: { q_ga: '"yes"' } }], ['statistics already off', { seed: { q_priv: '"essential"' } }]]) {
  const t = await open('/', o); ok(!(await t.bar()) && !t.google.length, `${name}: Google Analytics asked or loaded`); await t.ctx.close();
}
for (const theme of ['light', 'dark']) for (const phone of [false, true]) for (const path of ['/#/markets', '/about']) {
  const t = await open(path, { theme, phone }), where = `${path} ${theme} ${phone ? 'phone' : 'desktop'}`;
  await t.page.evaluate(axe);
  const v = await t.page.evaluate(async () => (await axe.run('.qga', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(x => x.id));
  ok(!v.length, `${where}: accessibility: ${v}`);
  const over = await t.page.evaluate(() => { const b = document.querySelector('.qga').getBoundingClientRect(), n = document.getElementById('nav')?.getBoundingClientRect(); return { out: b.left < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1, nav: !!n && b.left < n.right && b.right > n.left && b.top < n.bottom && b.bottom > n.top }; });
  ok(!over.out && !over.nav, `${where}: the question is off screen or covers the menu (${JSON.stringify(over)})`);
  if (process.env.OUT) await t.page.screenshot({ path: `${process.env.OUT}/consent-${where.replace(/[^a-z]+/g, '-')}.png` });
  await t.ctx.close();
}
await br.close();
if (fails.length) { console.error(`${fails.length} problem(s):\n` + fails.map(f => '  - ' + f).join('\n')); process.exit(1); }
console.log('OK: Google Analytics loads only after Accept, and every way of refusing it works');
