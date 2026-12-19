// Pure helpers for the progress engine (progress.ts): the ISO week used by the weekly leaderboard and the named
// levels. No browser globals, so tests/unit.mjs can check them directly.
/** ISO week, e.g. 2026-W51 (weeks start on Monday). */
export function weekKey(s: string): string {
  const [y, m, d] = s.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d)), wd = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - wd);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)), w = Math.ceil(((+t - +y0) / 864e5 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(w).padStart(2, '0')}`;
}

export const LEVELS: [string, number, string][] = [
  ['Beginner', 0, 'Getting started: the vocabulary and how a stock market works.'],
  ['Explorer', 150, 'Finding your way around companies, charts and the news.'],
  ['Researcher', 500, 'Reading studies and filings, and checking claims against sources.'],
  ['Analyst', 1200, 'Valuation, financial statements and comparing companies.'],
  ['Strategist', 2500, 'Putting it together: theses, risks and reviewing your own reasoning.'],
];
export function levelFor(xp: number): { i: number; name: string; at: number; next: [string, number] | null; into: number; need: number; pct: number } {
  let i = 0; while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1][1]) i++;
  const at = LEVELS[i][1], nx = LEVELS[i + 1] || null, need = nx ? nx[1] - at : 0, into = xp - at;
  return { i, name: LEVELS[i][0], at, next: nx ? [nx[0], nx[1]] : null, into, need, pct: nx ? Math.min(100, Math.round(into / need * 100)) : 100 };
}

