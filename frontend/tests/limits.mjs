// Data limits (public/app.js): account data over the size limit stays in the browser with a clear message instead of
// being sent, a refusal by the database says the same, and leaderboard XP is clamped to the database's limits.
// Supabase is replaced by a stub: no network, no real accounts.
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';
import { useFixtures } from './fixtures.mjs';
const ROOT = fileURLToPath(new URL('../public', import.meta.url)), HOST = 'https://quanteraorg.vercel.app', SB = 'https://tpcyvpyoeyulxstgaxnf.supabase.co';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const U = { id: 'aaaaaaaa-0000-0000-0000-000000000001', email: 'a@example.com' };
const br = await chromium.launch();
async function open({ seed = {}, refuse = false } = {}) {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }), page = await ctx.newPage(), pushes = [];
  page.on('pageerror', e => fails.push('page error: ' + e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.origin === SB) {
      if (u.pathname === '/rest/v1/user_data' && r.request().method() === 'POST') { pushes.push(r.request().postData().length); return refuse ? r.fulfill({ status: 400, contentType: 'application/json', body: '{"code":"23514","message":"new row for relation \\"user_data\\" violates check constraint \\"user_data_size\\""}' }) : r.fulfill({ status: 201, body: '' }); }
      if (u.pathname === '/auth/v1/settings') return r.fulfill({ contentType: 'application/json', body: '{"external":{}}' });
      return r.fulfill({ contentType: 'application/json', body: '[]' });
    }
    if (u.origin !== HOST) return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    let f = join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname); if (!extname(f)) f = existsSync(f + '.html') ? f + '.html' : join(f, 'index.html');
    return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: TYPES[extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' });
  });
  await useFixtures(page, 'ok', 0);
  const s = { q_mnd: '1', q_onb: '{"done":true,"size":2}', q_cc: '"1"', q_ga: '"no"', q_sess: JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: U }), ...seed };
  await page.addInitScript(s => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); for (const k in s) localStorage.setItem(k, s[k]); } }, s);
  await page.goto(HOST + '/#/markets'); await page.waitForTimeout(2000);
  return { page, ctx, pushes };
}
const msg = p => p.evaluate(() => /too big to sync/.test(document.body.innerText));

{ // normal data syncs
  const t = await open({ seed: { q_wl: '["AAPL","MSFT"]' } });
  await t.page.evaluate(() => { localStorage.setItem('q_wl', '["AAPL","MSFT","NVDA"]'); return cloudPush(); }); await t.page.waitForTimeout(300);
  ok(t.pushes.length >= 1 && !(await msg(t.page)), 'normal account data should sync without a message');
  await t.ctx.close();
}
{ // over the limit: nothing sent, a clear message once
  const t = await open();
  const n0 = t.pushes.length;
  await t.page.evaluate(async () => { localStorage.setItem('q_al', JSON.stringify(Array.from({ length: 3000 }, (_, i) => ({ s: 'AAPL', p: i, note: 'x'.repeat(80) })))); await cloudPush(); await cloudPush(); });
  await t.page.waitForTimeout(300);
  ok(t.pushes.length === n0, 'data over the limit must not be sent');
  ok(await msg(t.page), 'data over the limit should show a message');
  ok(await t.page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.children.length === 0 && /too big to sync/.test(e.textContent)).length) <= 1, 'the message should show once');
  ok(await t.page.evaluate(() => JSON.parse(localStorage.getItem('q_al')).length === 3000), 'the data should stay in the browser');
  await t.ctx.close();
}
{ // the database refuses it anyway (an older copy of the site, or a different count): same message
  const t = await open({ refuse: true });
  await t.page.evaluate(async () => { localStorage.setItem('q_wl', '["AAPL","TSLA"]'); await cloudPush(); }); await t.page.waitForTimeout(300);
  ok(await msg(t.page), 'a refusal by the database should show the same message');
  await t.ctx.close();
}
{ // leaderboard XP is clamped to the database's limits, and the board says it isn't verified
  const t = await open();
  const r = await t.page.evaluate(() => LBCLAMP({ nickname: 'Tester', week: '2026-W52', xp_week: 99999, xp_total: 5e7 }));
  ok(r && r.xp_week === 5000 && r.xp_total === 1000000, 'leaderboard XP should be clamped to 5,000 a week and 1,000,000 in total: ' + JSON.stringify(r));
  await t.page.goto(HOST + '/#/leaderboard'); await t.page.waitForTimeout(1500);
  ok(await t.page.evaluate(() => /isn’t verified/.test(document.body.innerText)), 'the leaderboard should say XP isn’t verified');
  await t.ctx.close();
}
await br.close();
if (fails.length) { console.log(fails.length + ' problem(s):\n  - ' + fails.join('\n  - ')); process.exit(1); }
console.log('OK: account data over 256 KB stays in the browser with a clear message; leaderboard XP is clamped and labelled unverified.');
