// Unit tests for the money maths in the TypeScript modules, with hand-checked answers. Node's built-in test runner,
// no extra dependencies; Node loads the .ts files directly (type stripping, Node 22.18+).
// Calculators that live inside public/app.js (Black-Scholes, Kelly) are checked through the page in interact.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dcf, impliedGrowth, startingInputs } from '../src/valuation.ts';
import { RATIOS } from '../src/ratios.ts';

const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const base = { fcf: 10, g: 0, d: 10, t: 0, shares: 1, net: 0, price: 50 };

test('DCF: a flat $10 a year forever at 10% is worth $100 (a perpetuity), per share with 1 share', () => {
  const r = dcf(base);
  close(r.ev, 100);
  close(r.ps, 100);
});

test('DCF: years 1-10 are discounted at (1 + d)^year', () => {
  const r = dcf(base);
  close(r.rows[0].pv, 10 / 1.1);
  close(r.rows[9].df, 1 / Math.pow(1.1, 10));
  close(r.pv, 10 * (1 - Math.pow(1.1, -10)) / 0.1); // annuity of 10 for 10 years
});

test('DCF: Gordon terminal value is FCF(10) × (1 + t) / (d − t), discounted 10 years', () => {
  const x = { ...base, t: 2 };
  const r = dcf(x);
  const c10 = r.rows[9].fcf;
  close(r.tv, c10 * 1.02 / 0.08);
  close(r.tvpv, r.tv / Math.pow(1.1, 10));
});

test('DCF: growth runs at g for years 1-5, then fades in a straight line to t by year 10', () => {
  const r = dcf({ ...base, g: 10, t: 0 });
  assert.deepEqual(r.rows.map(x => +x.growth.toFixed(6)), [10, 10, 10, 10, 10, 8, 6, 4, 2, 0]);
  close(r.rows[4].fcf, 10 * Math.pow(1.1, 5));
});

test('DCF: net cash is added and value is split across shares', () => {
  const r = dcf({ ...base, net: 20, shares: 4 });
  close(r.eq, 120);
  close(r.ps, 30);
});

test('DCF: no terminal value when the discount rate is not above terminal growth', () => {
  assert.ok(Number.isNaN(dcf({ ...base, d: 2, t: 2 }).tv));
});

test('Reverse DCF: the implied growth reproduces the price', () => {
  const x = { ...base, t: 2.5, d: 9 };
  const target = dcf(x, 7).ps;
  const g = impliedGrowth({ ...x, price: target });
  close(g, 7, 1e-6);
});

const ratio = name => RATIOS.flatMap(([, rs]) => rs).find(r => r.name === name);
test('Ratios: margins, returns, cash and safety on simple numbers', () => {
  const x = { revenue: 200, grossProfit: 80, operatingIncome: 40, netIncome: 20, assets: 400, equity: 100, currentAssets: 150, currentLiabilities: 100, cash: 30, totalDebt: 50, operatingCashFlow: 35, capex: -15, marketCap: 400 };
  close(ratio('Gross margin').v(x), 0.4);
  close(ratio('Operating margin').v(x), 0.2);
  close(ratio('Net margin').v(x), 0.1);
  close(ratio('Return on equity').v(x), 0.2);
  close(ratio('Return on assets').v(x), 0.05);
  close(ratio('Free cash flow').v(x), 20); // capex counts as spending whatever its sign
  close(ratio('Free cash flow margin').v(x), 0.1);
  close(ratio('Current ratio').v(x), 1.5);
  close(ratio('Debt to equity').v(x), 0.5);
  close(ratio('Net debt').v(x), 20);
  close(ratio('Price to earnings (P/E)').v(x), 20);
  close(ratio('Price to sales (P/S)').v(x), 2);
  close(ratio('Free cash flow yield').v(x), 0.05);
});

test('Ratios: no number where it would mislead (losses, negative equity, missing inputs, divide by zero)', () => {
  assert.equal(ratio('Price to earnings (P/E)').v({ marketCap: 100, netIncome: -5 }), null);
  assert.equal(ratio('Return on equity').v({ netIncome: 5, equity: -10 }), null);
  assert.equal(ratio('Debt to equity').v({ totalDebt: 5, equity: 0 }), null);
  assert.equal(ratio('Gross margin').v({ grossProfit: 5, revenue: 0 }), null);
  assert.equal(ratio('Gross margin').v({ grossProfit: null, revenue: 10 }), null);
});

import { readFileSync as readText } from 'node:fs';
test('Privacy page: lists feedback, and no longer says statistics are totals or that Settings cannot remove waitlist entries', () => {
  const html = readText(new URL('../public/privacy.html', import.meta.url), 'utf8');
  assert.ok(html.includes('<td>Feedback</td>'), 'no Feedback row');
  assert.ok(!html.includes('only as totals'), 'still says "only as totals"');
  assert.ok(!/Settings can.t remove/.test(html), 'still says Settings can\'t remove them');
});

// ---------- one footer for the whole site ----------
import { readdirSync, existsSync } from 'node:fs';
import { FOOTER, appFooter, javaFooter, FILES } from '../scripts/sync-footer.mjs';
test('Footer: every page, the app and the server-built pages carry the same footer', () => {
  const pub = new URL('../public/', import.meta.url), out = [];
  const walk = d => { for (const e of readdirSync(new URL(d, pub), { withFileTypes: true })) e.isDirectory() ? walk(d + e.name + '/') : e.name.endsWith('.html') && d + e.name !== 'index.html' && !readText(new URL(d + e.name, pub), 'utf8').includes(FOOTER) && out.push(d + e.name); };
  walk('');
  assert.deepEqual(out, [], 'rebuild these pages (see scripts/sync-footer.mjs)');
  assert.ok(readText(FILES.index, 'utf8').includes(appFooter), 'index.html: run scripts/sync-footer.mjs');
  assert.ok(readText(FILES.java, 'utf8').includes(javaFooter), 'Seo.java: run scripts/sync-footer.mjs');
});
test('Footer: every link leads to a page, an app route or a section that exists', () => {
  const pub = new URL('../public/', import.meta.url), server = ['/stocks', '/private-companies'];
  const code = readText(new URL('app.js', pub), 'utf8') + readdirSync(new URL('../src/', import.meta.url)).map(f => f.endsWith('.ts') ? readText(new URL('../src/' + f, import.meta.url), 'utf8') : '').join('');
  for (const [, h] of (FOOTER + appFooter).matchAll(/href="([^"]+)"/g)) {
    if (/^(https:|mailto:)/.test(h) || server.includes(h) || h === '/' || h === '#/') continue;
    const app = /^\/?#\/([a-z]+)/.exec(h);
    if (app) { assert.ok(new RegExp(`PAGES\\.${app[1]} ?=`).test(code), `${h}: no such app page`); continue; }
    const [p, id] = h.split('#'), f = [`.${p}.html`, `.${p}/index.html`].map(x => new URL(x, pub)).find(x => existsSync(x));
    assert.ok(f, `${h}: no such page`);
    if (id) assert.ok(readText(f, 'utf8').includes(`id="${id}"`), `${h}: the page has no #${id}`);
  }
});

// ---------- DCF starting inputs (Dec 2026 audit D1–D4, F6): one fiscal year, nothing missing becomes zero ----------
const P3 = ['FY2023', 'FY2024', 'FY2025'].map((label, i) => ({ label, end: `202${3 + i}-12-31` }));
const L = (key, values) => ({ key, values });
const ST = (over = {}) => ({
  symbol: 'TST', financial: false,
  annual: {
    periods: P3,
    income: [L('revenue', [100e9, 110e9, 121e9]), L('shares', [2.0e9, 1.9e9, 1.8e9])],
    balance: [L('cash', [10e9, 11e9, 12e9]), L('shortTermInvestments', [1e9, 2e9, 3e9]), L('totalDebt', [5e9, 6e9, 7e9])],
    cashflow: [L('freeCashFlow', [20e9, 22e9, 24e9])],
    ...over,
  },
});

test('DCF start: all inputs from the latest year with both FCF and shares', () => {
  const r = startingInputs(ST(), 100);
  assert.ok(r.ok);
  assert.equal(r.s.i, 2);
  close(r.s.x.fcf, 24); close(r.s.x.shares, 1.8); close(r.s.x.net, 12 + 3 - 7);
  close(r.s.cagr, 10, 1e-9); assert.equal(r.s.years, 2);
});

test('DCF start (D2): FCF filed for FY2025 but shares only to FY2024 -> the model starts at FY2024, balance sheet read at FY2024', () => {
  const r = startingInputs(ST({ income: [L('revenue', [100e9, 110e9, 121e9]), L('shares', [2.0e9, 1.9e9, null])] }), 100);
  assert.ok(r.ok);
  assert.equal(r.s.i, 1);
  close(r.s.x.fcf, 22); close(r.s.x.shares, 1.9); close(r.s.x.net, 11 + 2 - 6);
  assert.equal(r.s.parts.cash.i, 1);
  close(r.s.cagr, 10, 1e-9); // revenue growth also ends at FY2024
});

test('DCF start (D2): a balance-sheet figure from another year says which year', () => {
  const r = startingInputs(ST({ balance: [L('cash', [10e9, 11e9, null]), L('shortTermInvestments', [1e9, 2e9, 3e9]), L('totalDebt', [5e9, 6e9, 7e9])] }), 100);
  assert.ok(r.ok);
  assert.equal(r.s.i, 2);
  assert.equal(r.s.parts.cash.i, 1); // FY2024, shown next to the figure
  close(r.s.x.net, 11 + 3 - 7);
});

for (const [line, label] of [['totalDebt', 'debt'], ['cash', 'cash'], ['shortTermInvestments', 'short-term investments']]) {
  test(`DCF start (D1): no ${label} in the filings -> net cash unknown, listed as missing, never zero`, () => {
    const bal = ST().annual.balance.filter(l => l.key !== line);
    const r = startingInputs(ST({ balance: bal }), 100);
    assert.ok(r.ok);
    assert.deepEqual(r.s.missing, [label]);
    assert.ok(Number.isNaN(r.s.x.net));
    assert.ok(!Number.isFinite(dcf(r.s.x).ps), 'no value per share until it is entered');
    assert.equal(impliedGrowth(r.s.x), null);
    const entered = { ...r.s.x, net: 5 };
    assert.ok(Number.isFinite(dcf(entered).ps), 'a value once it is entered');
  });
}

test('DCF start (D1): long-term debt is used only when total debt is missing, and says so', () => {
  const r = startingInputs(ST({ balance: [L('cash', [10e9, 11e9, 12e9]), L('shortTermInvestments', [1e9, 2e9, 3e9]), L('longTermDebt', [4e9, 4e9, 4e9])] }), 100);
  assert.ok(r.ok);
  assert.deepEqual(r.s.missing, []);
  close(r.s.x.net, 12 + 3 - 4);
  assert.match(r.s.parts.debt.note, /long-term debt only/);
});

test('DCF start (D3, F6): latest FCF ≤ 0 is refused with the year and amount, not modelled', () => {
  for (const v of [-3e9, 0]) {
    const r = startingInputs(ST({ cashflow: [L('freeCashFlow', [20e9, 22e9, v])] }), 100);
    assert.equal(r.ok, false); assert.equal(r.why, 'negative'); assert.equal(r.i, 2); assert.equal(r.fcf, v);
  }
});

test('DCF start: banks, a missing price, or no FCF are refused without guessing', () => {
  assert.deepEqual(startingInputs({ ...ST(), financial: true }, 100), { ok: false, why: 'financial' });
  assert.equal(startingInputs(ST(), NaN).why, 'price');
  assert.equal(startingInputs(ST({ cashflow: [] }), 100).why, 'fcf');
});

// Progress engine (xp.ts): the week key used by the weekly XP leaderboard, and the named levels.
import { weekKey, levelFor, LEVELS } from '../src/xp.ts';

test('Weeks: ISO weeks start on Monday; the days around New Year belong to the right year', () => {
  assert.equal(weekKey('2026-12-19'), '2026-W51'); // Saturday
  assert.equal(weekKey('2026-12-14'), '2026-W51'); // Monday
  assert.equal(weekKey('2026-12-20'), '2026-W51'); // Sunday
  assert.equal(weekKey('2026-12-21'), '2026-W52');
  assert.equal(weekKey('2027-01-01'), '2026-W53'); // Friday 1 Jan 2027 is in 2026's last week
  assert.equal(weekKey('2027-01-04'), '2027-W01');
});

test('Levels: thresholds 0 / 150 / 500 / 1200 / 2500, with progress to the next level', () => {
  assert.deepEqual(LEVELS.map(l => l[1]), [0, 150, 500, 1200, 2500]);
  assert.equal(levelFor(0).name, 'Beginner');
  assert.equal(levelFor(149).name, 'Beginner');
  assert.equal(levelFor(150).name, 'Explorer');
  const r = levelFor(325); // halfway from 150 to 500
  assert.equal(r.name, 'Explorer'); assert.equal(r.into, 175); assert.equal(r.need, 350); assert.equal(r.pct, 50);
  const top = levelFor(9999); assert.equal(top.name, 'Strategist'); assert.equal(top.next, null); assert.equal(top.pct, 100);
});
