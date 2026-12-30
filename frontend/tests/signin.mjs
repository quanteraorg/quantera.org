// Sign-in check (public/app.js): links sign in only in the browser that asked for them (PKCE), tokens in the address
// are never used, an existing session is never replaced without asking, and busy sign-up email gets a clear message.
// Supabase is replaced by a stub: no network, no real accounts.
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { useFixtures } from './fixtures.mjs';
const ROOT = fileURLToPath(new URL('../public', import.meta.url)), HOST = 'https://quanteraorg.vercel.app', SB = 'https://tpcyvpyoeyulxstgaxnf.supabase.co';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const CODE = '11111111-2222-3333-4444-555555555555', A = { id: 'aaaaaaaa-0000-0000-0000-000000000001', email: 'a@example.com' }, B = { id: 'bbbbbbbb-0000-0000-0000-000000000002', email: 'b@example.com' };
const sess = u => ({ access_token: 'tok-' + u.id, refresh_token: 'ref-' + u.id, expires_in: 3600, user: u });
const br = await chromium.launch();

async function open(path, { seed = {}, auth = () => null } = {}) {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(), calls = [], dialogs = [];
  page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  page.on('pageerror', e => fails.push(`${path}: page error: ${e.message}`));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.origin === SB) {
      let body = null; try { body = r.request().postDataJSON(); } catch { body = null; }
      calls.push({ path: u.pathname + u.search, body });
      const a = auth(u, body);
      if (a) return r.fulfill({ status: a.status || 200, contentType: 'application/json', body: JSON.stringify(a.json ?? {}) });
      if (u.pathname === '/auth/v1/settings') return r.fulfill({ contentType: 'application/json', body: '{"external":{"google":false}}' });
      if (u.pathname.startsWith('/rest/v1/')) return r.fulfill({ contentType: 'application/json', body: '[]' });
      return r.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    }
    if (u.origin !== HOST) return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    let f = join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname); if (!extname(f)) f = existsSync(f + '.html') ? f + '.html' : join(f, 'index.html');
    return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: TYPES[extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' });
  });
  await useFixtures(page, 'ok', 0);
  await page.addInitScript(seed => {
    if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); localStorage.setItem('q_cc', '"1"'); localStorage.setItem('q_ga', '"no"'); for (const k in seed) localStorage.setItem(k, seed[k]); }
  }, seed);
  await page.goto(HOST + path); await page.waitForTimeout(2200);
  return { page, ctx, calls, dialogs, user: () => page.evaluate(() => QAUTH.user && QAUTH.user.email), toast: () => page.evaluate(() => document.body.innerText) };
}

{ // tokens in the address are never used, even with a matching-looking link
  const t = await open('/#access_token=evil&refresh_token=evil&expires_in=3600&type=signup');
  ok(!(await t.user()), 'tokens in the address must not sign the browser in');
  ok(!t.calls.some(c => c.path.startsWith('/auth/v1/user')), 'tokens in the address must not be checked with Supabase either');
  ok(!(await t.page.evaluate(() => localStorage.getItem('q_sess'))), 'tokens in the address must not be saved');
  ok(!/access_token/.test(await t.page.evaluate(() => location.href)), 'tokens must be removed from the address');
  ok(/can’t be used/.test(await t.toast()), 'a message should say the link can’t be used');
  await t.ctx.close();
}

{ // sign-up sends only the hash of a secret kept here; the emailed code then works in this browser
  const t = await open('/#/', { auth: (u, b) => u.pathname === '/auth/v1/signup' ? { json: { id: B.id, email: B.email } } : u.pathname === '/auth/v1/token' && u.search.includes('grant_type=pkce') ? (b && b.auth_code === CODE ? { json: sess(B) } : { status: 400, json: { error: 'invalid' } }) : null });
  await t.page.evaluate(() => ACCT_('up'));
  await t.page.fill('#aem', B.email); await t.page.fill('#apw', 'a-long-password'); await t.page.check('#aok');
  await t.page.click('.qm form .btn'); await t.page.waitForTimeout(800);
  const su = t.calls.find(c => c.path.startsWith('/auth/v1/signup')), st = await t.page.evaluate(() => JSON.parse(localStorage.getItem('q_pkce') || '[]'));
  ok(su && su.body.code_challenge_method === 's256' && su.body.code_challenge, 'sign-up should send a PKCE challenge');
  ok(st.length === 1 && st[0].kind === 'signup', 'the secret should be kept in this browser');
  ok(su && st[0] && createHash('sha256').update(st[0].v).digest('base64url') === su.body.code_challenge, 'the challenge should be the SHA-256 of the kept secret');
  ok(!su || !JSON.stringify(su.body).includes(st[0] && st[0].v), 'the secret itself must never be sent with the sign-up');
  await t.page.goto(HOST + '/?code=' + CODE); await t.page.waitForFunction(() => QAUTH.user, null, { timeout: 8000 }).catch(() => null);
  const ex = t.calls.find(c => c.path.includes('grant_type=pkce'));
  ok(ex && ex.body.code_verifier === st[0].v && ex.body.auth_code === CODE, 'the link should be exchanged with the kept secret');
  ok(await t.user() === B.email, 'the browser that signed up should be signed in by its own link');
  await t.page.waitForFunction(() => /Email confirmed/.test(document.body.innerText), null, { timeout: 6000 }).catch(() => null);
  ok(/Email confirmed/.test(await t.toast()), 'a message should confirm the email');
  ok(!/code=/.test(await t.page.evaluate(() => location.href)), 'the code should be removed from the address');
  ok((await t.page.evaluate(() => JSON.parse(localStorage.getItem('q_pkce') || '[]'))).length === 0, 'a used secret should be forgotten');
  await t.ctx.close();
}

{ // a link opened in another browser (or sent by someone else) signs nobody in
  const t = await open('/?code=' + CODE, { auth: u => u.pathname === '/auth/v1/token' ? { json: sess(B) } : null });
  ok(!(await t.user()), 'a code without this browser’s secret must not sign in');
  ok(!t.calls.some(c => c.path.includes('grant_type=pkce')), 'without a kept secret there is nothing to exchange');
  ok(/Please log in/.test(await t.toast()) && await t.page.locator('.qm').count() === 1, 'it should explain and open Log in');
  await t.ctx.close();
}

{ // already signed in as A: a link for B asks first, and saying no keeps A
  const seed = { q_sess: JSON.stringify({ ...sess(A), expires_at: Math.floor(Date.now() / 1000) + 3600, user: A }), q_pkce: JSON.stringify([{ v: 'x'.repeat(64), kind: 'signup', t: Date.now() }]) };
  const t2 = await open('/?code=' + CODE, { seed, auth: u => u.pathname === '/auth/v1/token' && u.search.includes('grant_type=pkce') ? { json: sess(B) } : null });
  ok(t2.dialogs.some(m => /signed in as a@example\.com\. Switch to b@example\.com/.test(m)), 'switching accounts should be asked first');
  ok(await t2.user() === A.email, 'saying no should keep the current account');
  await t2.ctx.close();
}

{ // password reset: the link opens the new-password form
  const t = await open('/#/', { auth: (u, b) => u.pathname === '/auth/v1/recover' ? { json: {} } : u.pathname === '/auth/v1/token' && u.search.includes('grant_type=pkce') && b && b.auth_code === CODE ? { json: sess(A) } : null });
  await t.page.evaluate(() => ACCT_('in')); await t.page.fill('#aem', A.email); await t.page.click('#afg'); await t.page.waitForTimeout(600);
  const rc = t.calls.find(c => c.path.startsWith('/auth/v1/recover'));
  ok(rc && rc.body.code_challenge_method === 's256', 'a reset request should send a PKCE challenge');
  await t.page.goto(HOST + '/?code=' + CODE); await t.page.waitForSelector('#anp', { timeout: 8000 }).catch(() => null);
  ok(await t.user() === A.email && await t.page.locator('#anp').count() === 1, 'the reset link should sign in and show the new-password field');
  await t.ctx.close();
}

{ // busy sign-up email: a clear message, and the typed email stays
  const t = await open('/#/', { auth: u => u.pathname === '/auth/v1/signup' ? { status: 429, json: { code: 429, error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' } } : null });
  await t.page.evaluate(() => ACCT_('up'));
  await t.page.fill('#aem', 'new@example.com'); await t.page.fill('#apw', 'a-long-password'); await t.page.check('#aok');
  await t.page.click('.qm form .btn'); await t.page.waitForTimeout(800);
  const m = await t.page.locator('#amsg').innerText();
  ok(/emails are busy/.test(m) && !/wait a minute/.test(m), 'busy sign-up email should say so, not "wait a minute": ' + m);
  ok(await t.page.inputValue('#aem') === 'new@example.com', 'the typed email should stay in the form');
  await t.ctx.close();
}

{ // every way a sign-up or reset can fail: a plain message, the typed email stays, and only a code and status are recorded
  const PW = 'a-long-password', EM = 'new@example.com', mail = k => ({ status: 500, json: { code: 500, error_code: 'unexpected_failure', msg: `Error sending ${k} email` } });
  const cases = [
    ['signup', 'email not sent', mail('confirmation'), /couldn’t send the email, so your account wasn’t created. This is our problem/, 'signup_fail_500_unexpected_failure'],
    ['signup', 'other server fault', { status: 500, json: { code: 500, error_code: 'unexpected_failure', msg: 'Database error saving new user' } }, /^Something went wrong on our side/, 'signup_fail_500_unexpected_failure'],
    ['signup', 'email limit', { status: 429, json: { code: 429, error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' } }, /emails are busy/, 'signup_fail_429_over_email_send_ra'],
    ['signup', 'existing account', { status: 422, json: { code: 422, error_code: 'user_already_exists', msg: 'User already registered' } }, /already has an account/, 'signup_fail_422_user_already_exist'],
    ['signup', 'weak password', { status: 422, json: { code: 422, error_code: 'weak_password', msg: 'Password should be at least 10 characters.' } }, /at least 10 characters/, 'signup_fail_422_weak_password'],
    ['signup', 'no connection', 'abort', /Check your connection/, 'signup_fail_0_network'],
    ['recovery', 'email not sent', mail('recovery'), /couldn’t send the reset email. Your password hasn’t changed/, 'recovery_fail_500_unexpected_failure'],
    ['recovery', 'no connection', 'abort', /Check your connection/, 'recovery_fail_0_network'],
  ];
  await Promise.all([0, 1].map(async half => { for (const [kind, name, reply, want, event] of cases.filter((_, i) => i % 2 === half)) {
    const path = kind === 'signup' ? '/auth/v1/signup' : '/auth/v1/recover';
    const t = await open('/#/', { auth: u => u.pathname === path && reply !== 'abort' ? reply : null });
    if (reply === 'abort') await t.page.route(u => u.pathname === path, r => r.abort());
    await t.page.evaluate(() => { QLIVE.ok = true; window.__sentry = []; window.Sentry = { captureMessage: (m, o) => __sentry.push(JSON.stringify([m, o])) }; });
    await t.page.evaluate(k => ACCT_(k), kind === 'signup' ? 'up' : 'in');
    await t.page.fill('#aem', EM); await t.page.fill('#apw', PW);
    if (kind === 'signup') { await t.page.check('#aok'); await t.page.click('.qm form .btn'); } else await t.page.click('#afg');
    await t.page.waitForFunction(() => !/^$|…$/.test(document.getElementById('amsg')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
    const r = await t.page.evaluate(() => ({ m: document.getElementById('amsg').textContent, em: document.getElementById('aem').value, q: [...QEV], s: __sentry, off: !!document.querySelector('.qm form .btn').disabled }));
    ok(want.test(r.m), `${kind}, ${name}: ${r.m}`); ok(r.em === EM && !r.off, `${kind}, ${name}: the typed email stays and the form can be sent again`);
    ok(r.q.includes(event), `${kind}, ${name}: recorded as ${event}, got ${r.q.filter(x => /fail/.test(x))}`);
    ok(r.s.length === (reply.status === 500 ? 1 : 0) && !/new@example|a-long-password/.test(r.q.join() + r.s.join()), `${kind}, ${name}: Sentry only for our own faults, never the email or password: ${r.s}`);
    await t.ctx.close();
  } }));
}

{ // a ?code= that isn't a sign-in code (marketing links and the like) is left alone
  const t = await open('/?utm_source=x&code=SECRET#/markets');
  ok(!t.calls.some(c => c.path.includes('grant_type=pkce')) && !(await t.page.locator('.qm').count()), 'a non-sign-in code should be ignored');
  ok(/#\/markets$/.test(await t.page.evaluate(() => location.href)), 'the page route should be kept');
  await t.ctx.close();
}

await br.close();
if (fails.length) { console.log(fails.length + ' problem(s):\n  - ' + fails.join('\n  - ')); process.exit(1); }
console.log('OK: sign-in links only work in the browser that asked, tokens in the address are refused, account switches are asked, reset and busy-email messages work, and every failed sign-up or reset says what happened.');
