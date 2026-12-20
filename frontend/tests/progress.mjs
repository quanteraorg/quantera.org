// Engagement engine check (Dec 2026): onboarding, dashboard "today" row, progress page, research understanding
// check (XP once per study), notification settings and the XP leaderboard copy. Recorded data, no network or keys.
// No horizontal overflow at phone, tablet and desktop widths. Set OUT=<dir> to also save screenshots.
import { chromium } from 'playwright';
import { useFixtures } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:8124';
const OUT = process.env.OUT;
const fails = [], errs = [];
const ok = (c, m) => { if (!c) fails.push(m); };
const br = await chromium.launch();
const seed = () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('q_mode', '"simple"'); localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_ga', '"no"'); localStorage.setItem('q_onb', '{"done":true,"size":2}'); } };
for (const w of [390, 768, 1440]) {
  const p = await br.newPage({ viewport: { width: w, height: 900 } });
  p.on('pageerror', e => errs.push(`${w}px: ${e.message}`));
  await useFixtures(p, 'ok', 0);
  await p.addInitScript(seed);
  for (const r of ['#/dashboard', '#/progress', '#/leaderboard', '#/research/tesla-q3-2026-cars-ai-and-valuation', '#/settings/notify']) {
    await p.goto(BASE + '/' + r); await p.waitForTimeout(2000);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(ov <= 0, `${w}px ${r}: page is ${ov}px wider than the screen`);
    const s = await p.evaluate(() => ({ top: !!document.querySelector('.qp-top'), goals: document.querySelectorAll('.qp-goals li').length, cx: !!document.querySelector('#qp-cx .op'), ach: document.querySelectorAll('.qp-ach li').length, rq: document.querySelectorAll('.qp-rq button[data-i]').length, np: !!document.querySelector('#qs-updates #qs-np'), text: document.getElementById('m')?.innerText || '' }));
    if (r === '#/dashboard') { ok(s.top, `${w}px: dashboard has no today row`); ok(s.goals === 2, `${w}px: daily goal should list 2 activities, has ${s.goals}`); ok(s.cx, `${w}px: concept challenge missing on the dashboard`); }
    if (r === '#/progress') { ok(s.ach >= 8, `${w}px: progress page shows ${s.ach} achievements`); ok(/Where your XP comes from/.test(s.text), `${w}px: XP sources table missing`); }
    if (r === '#/leaderboard') { ok(/learning XP/i.test(s.text) && !/return on your paper account/i.test(s.text), `${w}px: leaderboard still describes returns`); }
    if (r.startsWith('#/research/')) ok(s.rq === 3, `${w}px: research check has ${s.rq} options`);
    if (r === '#/settings/notify') ok(s.np, `${w}px: notification choices are not in Settings → Notifications`);
    if (OUT && w !== 768) await p.screenshot({ path: `${OUT}/progress-${w}-${r.replace(/[#/]/g, '_').slice(0, 30)}.png` });
  }
  await p.close();
}
// first visit: onboarding opens, saves the answers and closes
const p = await br.newPage({ viewport: { width: 390, height: 844 } });
p.on('pageerror', e => errs.push('onboarding: ' + e.message));
await useFixtures(p, 'ok', 0);
await p.goto(BASE + '/#/dashboard'); await p.waitForTimeout(2500);
ok(await p.locator('.qp-ov').count() === 1, 'onboarding did not open on the first dashboard visit');
await p.click('.qp-opt[data-v=Beginner]'); await p.click('[data-x=next]');
await p.click('.qp-chips button >> nth=0'); await p.click('[data-x=next]');
await p.click('.qp-opt[data-v=basics]'); await p.click('.qp-opt[data-v="2"]'); await p.click('[data-x=next]');
await p.click('[data-x=next]');
const saved = await p.evaluate(() => ({ onb: JSON.parse(localStorage.getItem('q_onb') || '{}'), mode: JSON.parse(localStorage.getItem('q_mode') || 'null'), pref: JSON.parse(localStorage.getItem('q_pref') || '{}') }));
ok(saved.onb.done && saved.onb.size === 2 && saved.onb.goal === 'basics', 'onboarding answers not saved: ' + JSON.stringify(saved.onb));
ok(saved.mode === 'simple' && saved.pref.level === 'Beginner' && (saved.pref.topics || []).length === 1, 'onboarding did not set mode, level and topics: ' + JSON.stringify(saved));
await p.click('a[data-go]:has-text("See my dashboard")'); await p.waitForTimeout(1200);
ok(await p.locator('.qp-ov').count() === 0, 'onboarding did not close');
// research check: XP once per study, kept after a reload
await p.goto(BASE + '/#/research/tesla-q3-2026-cars-ai-and-valuation'); await p.waitForTimeout(2500);
const before = await p.evaluate(() => window.QXP().xp_total);
await p.locator('.qp-rq button[data-i]').first().click(); await p.waitForTimeout(300);
const after = await p.evaluate(() => window.QXP());
ok(after.xp_total - before === 5 || after.xp_total - before === 20, `research check gave ${after.xp_total - before} XP`);
ok(after.xp_week === after.xp_total - before, `weekly XP ${after.xp_week} doesn't match what was earned`);
await p.reload(); await p.waitForTimeout(2500);
const again = await p.evaluate(() => [window.QXP().xp_total, document.querySelectorAll('.qp-rq button:disabled').length]);
ok(again[0] === after.xp_total && again[1] === 3, 'research check can be answered twice: ' + JSON.stringify(again));
await br.close();
if (errs.length) fails.push(...errs.map(e => 'page error: ' + e));
console.log(fails.length ? `FAIL\n${fails.join('\n')}` : 'progress: all checks passed (3 widths, 5 pages, onboarding, research check)');
process.exit(fails.length ? 1 : 0);
