// Browser smoke test for the static frontend.
// Serves nothing itself: point BASE at a running static server for frontend/public (default http://localhost:8124).
// For every route, at desktop and phone size, in dark and light theme, it fails on:
//   - uncaught page errors
//   - horizontal overflow (page wider than the screen)
//   - WCAG 2 A/AA violations reported by axe-core (desktop, dark theme)
//   - the navigation moving when hovered, or a click on Markets not landing (desktop)
// /api calls are not served here, so pages run on their built-in fallbacks; live data is checked separately.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = process.env.BASE || 'http://localhost:8124';
const ROUTES = ['', 'markets', 'world', 'news', 'stocks', 'screener', 'compare', 'ipos', 'asset/AAPL', 'trade', 'plan',
  'portfolio', 'planner', 'learn', 'glossary', 'ai', 'macro', 'calendar', 'about', 'settings', 'settings/appearance', 'settings/experience', 'settings/charts', 'settings/alerts', 'settings/updates', 'settings/data', 'settings/security', 'settings/help', 'settings/about', 'options', 'valuation/AAPL', 'asset/AAPL/research', 'lesson/pe', 'report', 'report/AAPL', 'dashboard/student', 'dashboard/professional'];
const SIZES = [[1440, 900, 'desktop'], [390, 844, 'phone']];
const failures = [];

// Hover effects must never move the navigation (a hover light once knocked the fixed side menu into the page).
const navBox = page => page.evaluate(() => {
  const n = document.getElementById('nav'); if (!n) return null;
  const r = n.getBoundingClientRect();
  return `${getComputedStyle(n).position} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`;
});
async function pointerCheck(page, where) {
  const before = await navBox(page);
  const links = await page.$$('#nav > a');
  for (const a of links.slice(0, 3)) { const b = await a.boundingBox(); if (b) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 }); }
  await page.mouse.move(720, 450, { steps: 4 });
  await page.waitForTimeout(150);
  const after = await navBox(page);
  if (before !== after) failures.push(`${where}: navigation moved on hover (${before} → ${after})`);
}
async function navClickCheck(page, where) {
  await page.evaluate(() => { location.hash = '#/news'; });
  await page.waitForTimeout(1200);
  const before = await navBox(page);
  const link = await page.$('#nav > a[data-r="markets"]');
  if (!link) { failures.push(`${where}: no Markets link in the navigation`); return; }
  await link.hover();
  await page.waitForTimeout(150);
  await link.click();
  await page.waitForTimeout(1200);
  const hash = await page.evaluate(() => location.hash), after = await navBox(page);
  if (!/^#\/markets/.test(hash)) failures.push(`${where}: clicking Markets in the navigation went to ${hash}`);
  if (before !== after) failures.push(`${where}: navigation moved when clicking Markets (${before} → ${after})`);
}

const browser = await chromium.launch();
try {
  // dark and light side by side: each page has its own storage, so the passes don't affect each other
  await Promise.all(['dark', 'light'].map(async theme => {
    for (const [w, h, size] of SIZES) {
      const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: size === 'phone', hasTouch: size === 'phone' });
      await page.addInitScript(t => { try { localStorage.setItem('q_theme', JSON.stringify(t)); localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_ga', '"no"'); } catch (e) {} }, theme);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(BASE + '/');
      // Without /api, app.js shows a placeholder and redraws the page 5 s after load (app.js "setTimeout(...route(), 5000)").
      // Start after that, or the home page can be checked mid fade-in, when axe sees half-transparent text.
      await page.waitForTimeout(6000);
      for (const r of ROUTES) {
        errors.length = 0;
        await page.evaluate(r => { location.hash = '#/' + r; }, r);
        await page.waitForTimeout(1800);
        const where = `${theme}/${size} #/${r}`;
        const sw = await page.evaluate(() => document.documentElement.scrollWidth);
        if (sw > w + 1) failures.push(`${where}: page is ${sw}px wide on a ${w}px screen`);
        for (const e of errors) failures.push(`${where}: page error: ${e}`);
        // exactly one page title (h1) on every route
        const h1s = await page.evaluate(() => [...document.querySelectorAll('h1')].filter(e => !e.closest('[hidden],[aria-hidden="true"]')).length);
        if (h1s !== 1) failures.push(`${where}: ${h1s} h1 elements (expected exactly 1)`);
        if (size === 'desktop' || w <= 400) { // both themes (light-theme contrast is checked too), desktop and a 390 px phone
          await page.addScriptTag({ content: AXE });
          const check = () => page.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag22aa'] }, resultTypes: ['violations'], preload: { assets: ['cssom'] } /* don't wait 10 s per page for videos that only load when played */ }))
            .violations.map(x => `${x.id} (${x.impact}, ${x.nodes.length}): ${x.nodes[0].html.slice(0, 120)}`));
          let v = await check();
          // A slow machine can catch a page fading in after a late redraw, when text is half-transparent. Let it settle and
          // look once more: a real fault is still there the second time.
          if (v.length) { await page.waitForTimeout(4000); v = await check(); }
          for (const x of v) failures.push(`${where}: accessibility: ${x}`);
        }
        if (size === 'desktop') await pointerCheck(page, where);
      }
      if (size === 'desktop') await navClickCheck(page, `${theme}/${size}`);
      await page.close();
    }
  }));
  // Generated pages (research, lessons, legal, insights) must never show template code to visitors. This shipped twice.
  {
    const { readdirSync, statSync } = await import('node:fs'), { join } = await import('node:path');
    const root = (await import('node:url')).fileURLToPath(new URL('../public/', import.meta.url)), leak = /\{(E\(|a\.get|a\[|nice_date|cite\()|\$\{[a-zA-Z_]/;
    const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'assets' || f === 'node_modules' ? [] : walk(p)) : f.endsWith('.html') ? [p] : []; });
    for (const f of walk(root)) { const t = readFileSync(f, 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''); const m = leak.exec(t); if (m) failures.push(`${f.slice(root.length)}: template code shown to visitors: ${t.slice(m.index, m.index + 50)}`); }
    // every research card links to a report that exists
    const idx = readFileSync(join(root, 'research/index.html'), 'utf8');
    for (const m of idx.matchAll(/href="\/research\/([a-z0-9-]+)"/g)) { try { statSync(join(root, 'research', m[1] + '.html')); } catch { failures.push(`research index links to a missing report: ${m[1]}`); } }
  }
  // First visit to the homepage: no pop-up; the two inline Student / Professional cards offer the choice instead
  // (the cards need market data, so interact.mjs checks them on recorded data).
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(BASE + '/'); await page.waitForTimeout(2500);
    if (await page.locator('.qx-ov,.qp-ov').count()) failures.push('first visit: a pop-up opened on the homepage (the inline cards replace it)');
    await page.close();
  }
  // First visit to the dashboard: the short onboarding (which includes the Student / Professional choice) opens as an accessible dialog, takes focus, closes with Escape and stays closed.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/#/dashboard'); await page.waitForTimeout(2500);
    const dlg = await page.evaluate(() => { const d = document.querySelector('.qp-ov [role=dialog]'); return d ? { modal: d.getAttribute('aria-modal'), label: !!document.getElementById(d.getAttribute('aria-labelledby') || ''), focus: !!d.contains(document.activeElement) } : null; });
    if (!dlg) failures.push('first visit: the onboarding did not open');
    else if (dlg.modal !== 'true' || !dlg.label || !dlg.focus) failures.push(`first visit: onboarding dialog is not accessible (${JSON.stringify(dlg)})`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    if (await page.locator('.qp-ov').count()) failures.push('first visit: Escape did not close the onboarding');
    await page.reload(); await page.waitForTimeout(2500);
    if (await page.locator('.qp-ov').count()) failures.push('first visit: the onboarding came back after it was skipped');
    for (const e of errors) failures.push(`first visit: page error: ${e}`);
    await page.close();
  }
  // Big screens: the interface scales up to fill the display (public/fit.js), and pointer positions must still line up.
  {
    const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } });
    await page.addInitScript(() => { try { localStorage.setItem('q_mnd', '1'); localStorage.setItem('q_ga', '"no"'); } catch (e) {} }); // not a first visit: no chooser
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/#/markets'); await page.waitForTimeout(1500);
    const z = await page.evaluate(() => window.__qzoom);
    if (z !== 1.6) failures.push(`big screen: expected the interface to scale 1.6x on 2560x1440, got ${z}`);
    for (const r of ['markets', 'asset/AAPL', 'news', 'report/AAPL']) {
      await page.evaluate(h => { location.hash = '#/' + h; }, r); await page.waitForTimeout(1500);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (ov > 1) failures.push(`big screen ${r}: page scrolls sideways by ${ov}px`);
    }
    // what the page thinks is under the pointer must be what is really under it
    const rectOk = await page.evaluate(() => { const a = document.querySelector('#nav > a[data-r="learn"]'), r = a.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('a') === a; });
    if (!rectOk) failures.push('big screen: element positions and pointer positions disagree');
    await navClickCheck(page, 'big screen');
    for (const e of errors) failures.push(`big screen: page error: ${e}`);
    await page.close();
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`${failures.length} problem(s):\n` + failures.map(f => '  - ' + f).join('\n'));
  process.exit(1);
}
console.log(`OK: ${ROUTES.length} routes x 2 themes x 2 sizes, no page errors, no overflow, no WCAG 2.2 AA violations (desktop and 390 px phone, both themes), one h1 per page, navigation steady under the pointer; big screens scale to fit.`);
