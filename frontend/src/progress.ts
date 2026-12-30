// Progress engine (Dec 2026 engagement redesign): one place that turns real learning into XP, levels, a streak,
// achievements, a daily goal, in-app updates and a short onboarding.
//
// Rules:
//   - XP is derived, never stored as a free-standing number: it is recalculated from what the visitor actually
//     finished (lessons, quiz answers, the daily and concept challenges, the market-reaction challenge and research
//     understanding checks). Opening pages, clicking around or trading earns nothing. Recalculating twice gives the
//     same total, so nothing can be double counted.
//   - Weekly XP (for the leaderboard) is the increase in that total, recorded against the day it was first seen
//     (q_xpl). XP that already existed before this shipped is a baseline and doesn't count towards any week.
//   - The streak is the existing q_streak (app.js ACT_). This adds the days you learned (q_act), streak freezes you
//     earn (one per 7 days in a row, at most 2, used automatically unless turned off) and a no-guilt restart message.
//   - Achievements are original and each one is a real learning milestone. Share cards carry no financial figures.
//   - Updates (in-app notices) are generated from real events only: a challenge that is ready, lessons added since
//     your last visit, a new SEC filing from a company you watch, an achievement, a weekly summary. Each type can be
//     turned off in Settings → Updates. No fake urgency, no guilt, no market "alerts".
//   - Usage counts (track) stay anonymous: no ID. Daily and weekly active counts are one counter event per browser per
//     day or week (active_day, active_week), and returning visits are counted the same way (ret_d1, ret_w1).
// Everything is saved in this browser and synced to the visitor's account like lesson progress (SYNC).
import { BentoCard, MonoLabel, ensureDsCss, wireDs } from './ds/components';
import { prefs, setPrefs, type Level } from './prefs';
import { QZKEY, type QuizScore } from './learning';
import { LEVELS, levelFor, weekKey as wkOf } from './xp';

declare function setMode_(m: string): void;
declare function DNAME(): string;
declare const WL: Set<string> | undefined;
declare const QAUTH: { user?: unknown } | undefined;

// ---------- keys ----------
const K = {
  xpl: 'q_xpl', act: 'q_act', frz: 'q_frz', ach: 'q_ach', onb: 'q_onb', np: 'q_np', ns: 'q_nseen', rq: 'q_rq', seen: 'q_seen', day: 'q_today',
} as const;

// ---------- dates (the visitor's local day, like app.js DAY) ----------
const dk = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s: string, n: number): string => { const [y, m, d] = s.split('-').map(Number); return dk(new Date(y, m - 1, d + n)); };
const today = (): string => dk();
export const weekKey = (s = today()): string => wkOf(s);
const monday = (s = today()): string => { const [y, m, d] = s.split('-').map(Number), wd = new Date(y, m - 1, d).getDay() || 7; return addDays(s, 1 - wd); };
const nice = (s: string, o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', o); };
const reduced = (): boolean => document.documentElement.classList.contains('q-rm');
const e = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

// ---------- XP: derived from real learning ----------
export interface Src { id: string; label: string; xp: number; n: number; how: string; href: string }
const lessonsDone = (): number => (typeof DONE !== 'undefined' ? DONE.size : 0);
export function sources(): Src[] {
  const qz = LS<Record<string, QuizScore>>(QZKEY, {}), qbest = Object.values(qz).reduce((s, v) => s + (v && v.best > 0 ? v.best : 0), 0);
  const dly = LS<{ total?: number; days?: number }>('q_daily', {});
  const cx = Object.values(LS<Record<string, { ok: boolean }>>('q_cx', {}));
  const rxc = Object.values(LS<Record<string, number>>('q_rxc', {})).reduce((s, v) => s + (+v > 0 ? +v : 0), 0);
  const rq = Object.values(LS<Record<string, { ok: boolean }>>(K.rq, {}));
  const n = lessonsDone();
  return [
    { id: 'lessons', label: 'Lessons finished', xp: n * 30, n, how: '30 XP for each lesson you finish (passing its quiz)', href: '#/learn' },
    { id: 'quiz', label: 'Quiz answers', xp: qbest * 5, n: qbest, how: '5 XP for each question in your best score on a lesson quiz', href: '#/learn' },
    { id: 'daily', label: 'Daily challenges', xp: Math.max(0, +(dly.total || 0)), n: +(dly.days || 0), how: 'Up to 30 XP a day: 5–10 for reading the news story, 10 for each quiz answer you get right', href: '#/learn' },
    { id: 'concept', label: 'Concept challenges', xp: cx.reduce((s, c) => s + (c && c.ok ? 10 : 5), 0), n: cx.length, how: '5 XP for answering and reading the explanations, 10 if your answer was the best one', href: '#/dashboard' },
    { id: 'reaction', label: 'Market-reaction challenges', xp: rxc * 10, n: rxc, how: '10 XP for each question you get right (your best try counts)', href: '#/challenge' },
    { id: 'research', label: 'Research checks', xp: rq.reduce((s, r) => s + (r && r.ok ? 20 : 5), 0), n: rq.length, how: '20 XP for passing a study’s understanding check, 5 for trying (once per study)', href: '#/research' },
  ];
}
export const totalXP = (): number => sources().reduce((s, x) => s + x.xp, 0);

// ---------- levels: see xp.ts ----------
export { LEVELS };
export const level = (xp = totalXP()) => levelFor(xp);

// ---------- XP log (weekly XP) ----------
interface XpLog { last: number; log: Record<string, number> }
function logXP(): XpLog {
  const t = totalXP(), r = LS<XpLog | null>(K.xpl, null);
  if (!r || typeof r.last !== 'number') { const n = { last: t, log: {} }; SS(K.xpl, n); return n; }
  if (t !== r.last) {
    if (t > r.last) r.log[today()] = (r.log[today()] || 0) + (t - r.last);
    r.last = t;
    const keep = Object.keys(r.log).sort().slice(-120), log: Record<string, number> = {}; keep.forEach(k => log[k] = r.log[k]); r.log = log;
    SS(K.xpl, r);
  }
  return r;
}
export const xpOn = (day: string): number => (LS<XpLog | null>(K.xpl, null)?.log || {})[day] || 0;
export function weekXP(wk = weekKey()): number { const l = LS<XpLog | null>(K.xpl, null)?.log || {}; return Object.keys(l).filter(d => weekKey(d) === wk).reduce((s, d) => s + l[d], 0); }

// ---------- streak, activity days and freezes ----------
interface Streak { c: number; b: number; l: string }
interface Frz { n: number; earned: number; used: string[]; off?: boolean }
const streakRaw = (): Streak => ({ c: 0, b: 0, l: '', ...LS<Partial<Streak>>('q_streak', {}) });
/** Current streak as shown everywhere: alive if you learned today or yesterday. */
export const streakNow = (): number => { const s = streakRaw(); return s.l === today() || s.l === addDays(today(), -1) ? s.c : 0; };
export const activeDays = (): string[] => LS<string[]>(K.act, []);
const frz = (): Frz => ({ n: 0, earned: 0, used: [], ...LS<Partial<Frz>>(K.frz, {}) });

function markActive(): void {
  const s = streakRaw(), t = today();
  if (s.l !== t && !xpOn(t)) return;
  const a = activeDays(); if (a.includes(t)) return;
  SS(K.act, [...a, t].sort().slice(-400));
}
/** One freeze for every 7 days in a row (at most 2 saved). */
function earnFreezes(): void {
  const s = streakRaw(), f = frz(), k = Math.floor(streakNow() / 7);
  if (k > f.earned) { const add = k - f.earned; f.n = Math.min(2, f.n + add); f.earned = k; SS(K.frz, f); if (add) notice('frz' + k, 'milestones', `You earned a streak freeze`, `Seven more days in a row. If you miss a day, a freeze keeps your ${s.c}-day streak going.`, '#/progress'); }
  else if (k < f.earned) { f.earned = k; SS(K.frz, f); }
}
/** A missed day (yesterday) is covered by a freeze if you have one: the streak continues today. Never two days. */
function applyFreeze(): void {
  const s = streakRaw(), f = frz(), t = today(), y = addDays(t, -1), y2 = addDays(t, -2);
  if (f.off || f.n < 1 || s.c < 1 || s.l !== y2) return;
  s.l = y; f.n--; f.used = [...f.used, y].slice(-30);
  SS('q_streak', s); SS(K.frz, f);
  track('streak_freeze_used');
  if (!XPOFF()) setTimeout(() => qtoast(`A streak freeze covered yesterday. Your ${s.c}-day streak is safe.`), 1500);
}

// ---------- today's goal ----------
interface Today { d: string; l0: number }
function todayRec(): Today { const r = LS<Today | null>(K.day, null); if (r && r.d === today()) return r; const n = { d: today(), l0: lessonsDone() }; SS(K.day, n); return n; }
export interface Goal { id: string; text: string; href: string; done: boolean; xp: string }
export function goals(): { size: number; list: Goal[]; done: number } {
  const t = today(), d = LS<{ day?: string; done?: boolean }>('q_daily', {}), cx = LS<Record<string, unknown>>('q_cx', {})[t];
  const rqT = Object.values(LS<Record<string, { day: string }>>(K.rq, {})).filter(r => r && r.day === t).length;
  const lesT = Math.max(0, lessonsDone() - todayRec().l0);
  const size = Math.min(3, Math.max(1, +(LS<{ size?: number }>(K.onb, {}).size || 1)));
  const all: Goal[] = [
    { id: 'daily', text: 'Today’s challenge: one news story and two questions', href: '#/learn', done: d.day === t && !!d.done, xp: 'up to 30 XP' },
    { id: 'rq', text: 'Read a study and pass its understanding check', href: '#/research', done: rqT > 0, xp: '20 XP' },
    { id: 'concept', text: 'The one-minute concept challenge', href: '#/dashboard', done: !!cx, xp: '5–10 XP' },
    { id: 'lesson', text: 'Finish a lesson', href: '#/learn', done: lesT > 0, xp: '30 XP + quiz' },
  ];
  // the goal is the first `size` activities, but anything else you finished today still counts towards it
  const done = Math.min(size, all.filter(g => g.done).length), list = all.slice(0, Math.max(size, 2));
  return { size, list, done };
}

// ---------- achievements ----------
interface Facts { rread: number; rqok: number; seen: number; dcf: boolean; best: number; days: number; lessons: number; oc: number; daily: number }
function facts(): Facts {
  const qz = LS<Record<string, QuizScore>>(QZKEY, {}).dcf;
  return {
    rread: LS<string[]>('q_rread', []).length,
    rqok: Object.values(LS<Record<string, { ok: boolean }>>(K.rq, {})).filter(r => r && r.ok).length,
    seen: LS<string[]>(K.seen, []).length,
    dcf: !!(qz && qz.n > 0 && qz.best >= qz.n),
    best: Math.max(streakRaw().b || 0, streakNow()),
    days: activeDays().length,
    lessons: lessonsDone(),
    oc: Object.values(LS<Record<string, { oc?: unknown }>>('q_rs', {})).filter(r => r && r.oc).length,
    daily: +(LS<{ days?: number }>('q_daily', {}).days || 0),
  };
}
export const ACH: { id: string; name: string; desc: string; icon: string; ok: (f: Facts) => boolean; prog: (f: Facts) => [number, number]; href: string }[] = [
  { id: 'first', name: 'First Discovery', desc: 'Read your first research study.', icon: '◇', ok: f => f.rread >= 1, prog: f => [f.rread, 1], href: '#/research' },
  { id: 'rbeg', name: 'Research Beginner', desc: 'Pass the understanding check on 3 studies.', icon: '◈', ok: f => f.rqok >= 3, prog: f => [f.rqok, 3], href: '#/research' },
  { id: 'mexp', name: 'Market Explorer', desc: 'Investigate 10 different companies.', icon: '⌖', ok: f => f.seen >= 10, prog: f => [f.seen, 10], href: '#/stocks' },
  { id: 'val', name: 'Valuation Analyst', desc: 'Get every question right in the discounted cash flow lesson quiz.', icon: '∑', ok: f => f.dcf, prog: f => [f.dcf ? 1 : 0, 1], href: '#/lesson/dcf' },
  { id: 'seven', name: 'Seven-Day Scholar', desc: 'Learn something 7 days in a row.', icon: '☼', ok: f => f.best >= 7, prog: f => [f.best, 7], href: '#/progress' },
  { id: 'cons', name: 'Research Consistency', desc: 'Learn on 20 different days. They don’t need to be in a row.', icon: '▦', ok: f => f.days >= 20, prog: f => [f.days, 20], href: '#/progress' },
  { id: 'lit', name: 'Financial Literacy Milestone', desc: 'Finish 10 lessons.', icon: '▤', ok: f => f.lessons >= 10, prog: f => [f.lessons, 10], href: '#/learn' },
  { id: 'thesis', name: 'Thesis Reviewer', desc: 'Go back to a saved research note and record how it turned out.', icon: '✎', ok: f => f.oc >= 1, prog: f => [f.oc, 1], href: '#/stocks' },
  { id: 'habit', name: 'Daily Reader', desc: 'Finish 5 daily challenges.', icon: '◎', ok: f => f.daily >= 5, prog: f => [f.daily, 5], href: '#/learn' },
];
const unlocked = (): Record<string, string> => LS<Record<string, string>>(K.ach, {});
function checkAch(): void {
  const had = LS<Record<string, string> | null>(K.ach, null), first = had === null, got = { ...(had || {}) }, f = facts(), fresh: typeof ACH = [];
  for (const a of ACH) if (!got[a.id] && a.ok(f)) { got[a.id] = today(); fresh.push(a); }
  if (!fresh.length && !first) return;
  SS(K.ach, got);
  if (first) return; // the first run records what you'd already earned, quietly
  fresh.forEach((a, i) => {
    track('ach_' + a.id);
    notice('ach-' + a.id, 'milestones', `Achievement: ${a.name}`, a.desc, '#/progress#qp-ach');
    if (!XPOFF()) setTimeout(() => { qtoast(`<b>${e(a.icon)} ${e(a.name)}</b> unlocked. <a href="#/progress#qp-ach">See it</a>`); celebrate(); }, 600 + i * 1800);
  });
}
function celebrate(): void {
  if (reduced()) return;
  const cols = ['var(--q-gold)', 'var(--q-up)', 'var(--q-info)', 'var(--q-link)'];
  for (let i = 0; i < 22; i++) {
    const p = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 70 + Math.random() * 120;
    p.className = 'qp-burst'; p.setAttribute('aria-hidden', 'true');
    p.style.cssText = `left:50%;top:38%;background:${cols[i % 4]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 40}px;--r:${Math.random() * 540}deg`;
    document.body.appendChild(p); setTimeout(() => p.remove(), 1100);
  }
}

/** A share card (PNG) for an achievement or the current level. Learning only: no portfolio or return figures. */
async function shareCard(title: string, line: string): Promise<void> {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
  const x = c.getContext('2d'); if (!x) return;
  // colours from the dark-theme tokens (tokens.css), so the card always matches the brand
  const probe = document.createElement('div'); probe.className = 'qds-dark'; probe.hidden = true; document.body.appendChild(probe);
  const cs = getComputedStyle(probe), tk = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
  const C = { bg: tk('--q-canvas', 'black'), bg2: tk('--q-raised', 'black'), ac: tk('--q-link', 'royalblue'), ink: tk('--q-ink', 'white'), ink2: tk('--q-ink-2', 'silver') };
  probe.remove();
  const g = x.createLinearGradient(0, 0, 1200, 630); g.addColorStop(0, C.bg); g.addColorStop(1, C.bg2);
  x.fillStyle = g; x.fillRect(0, 0, 1200, 630);
  x.fillStyle = C.ac; x.fillRect(80, 92, 72, 6);
  x.fillStyle = C.ink2; x.font = '600 26px "IBM Plex Mono", monospace'; x.fillText('QUANTERA · ACHIEVEMENT', 80, 150);
  x.fillStyle = C.ink; x.font = '700 72px Fraunces, Georgia, serif';
  const words = title.split(' '); let row = '', y = 270;
  for (const w of words) { if (x.measureText(row + w).width > 1000) { x.fillText(row.trim(), 80, y); row = ''; y += 84; } row += w + ' '; }
  x.fillText(row.trim(), 80, y);
  x.fillStyle = C.ink; x.font = '400 32px Manrope, Arial, sans-serif'; x.fillText(line.slice(0, 70), 80, y + 70);
  const lv = level();
  x.fillStyle = C.ink2; x.font = '500 26px "IBM Plex Mono", monospace'; x.fillText(`Level: ${lv.name} · ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`, 80, 540);
  x.fillText('quanteraorg.vercel.app · learning, not investment advice', 80, 580);
  const blob: Blob | null = await new Promise(r => c.toBlob(b => r(b), 'image/png'));
  if (!blob) return;
  const file = new File([blob], 'quantera-achievement.png', { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  track('share_card');
  if (nav.canShare && nav.canShare({ files: [file] })) { try { await nav.share({ files: [file], title: 'Quantera', text: `${title} on Quantera` }); return; } catch { /* cancelled: fall back to download */ } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'quantera-achievement.png'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  qtoast('Card saved as an image. It shows only your achievement and level.');
}

// ---------- updates (in-app notifications) ----------
export type NType = 'challenge' | 'lessons' | 'filings' | 'milestones' | 'weekly';
export const NTYPES: [NType, string, string][] = [
  ['challenge', 'Today’s challenge is ready', 'A short note when a new daily challenge is waiting.'],
  ['lessons', 'New lessons', 'When lessons are added to the Academy.'],
  ['filings', 'Watchlist filings', 'When a company on your watchlist files a 10-K, 10-Q or 8-K with the SEC (checked once a day, up to 3 companies).'],
  ['milestones', 'Milestones', 'Achievements and streak freezes you earn.'],
  ['weekly', 'Weekly summary', 'On your first visit each week: last week’s XP and learning days.'],
];
const XPTYPES: NType[] = ['challenge', 'milestones', 'weekly']; // about XP and streaks: Student only
interface Notice { id: string; type: NType; title: string; body: string; href: string; at: string }
interface NSeen { les?: number; fil?: Record<string, string>; fday?: string; wk?: string; x?: string[]; list?: Notice[] }
export const nprefs = (): Record<NType, boolean> => ({ challenge: true, lessons: true, filings: true, milestones: true, weekly: true, ...LS<Partial<Record<NType, boolean>>>(K.np, {}) });
const nseen = (): NSeen => LS<NSeen>(K.ns, {});
function notice(id: string, type: NType, title: string, body: string, href: string): void {
  const s = nseen(), list = s.list || [];
  if (list.some(n => n.id === id) || (s.x || []).includes(id)) return;
  s.list = [{ id, type, title, body, href, at: today() }, ...list].slice(0, 20); SS(K.ns, s);
}
export function notices(): Notice[] {
  const p = nprefs(), s = nseen(), out: Notice[] = [], t = today();
  const d = LS<{ day?: string; done?: boolean }>('q_daily', {});
  if (p.challenge && !XPOFF() && !(d.day === t && d.done) && !(s.x || []).includes('ch-' + t)) out.push({ id: 'ch-' + t, type: 'challenge', title: 'Today’s challenge is ready', body: 'One real news story and two questions. About three minutes.', href: '#/learn', at: t });
  const cutoff = addDays(t, -14);
  for (const n of s.list || []) if (p[n.type] && !(XPOFF() && XPTYPES.includes(n.type)) && n.at >= cutoff && !(s.x || []).includes(n.id)) out.push(n);
  return out.slice(0, 6);
}
function dismiss(id: string): void { const s = nseen(); s.x = [...(s.x || []), id].slice(-200); SS(K.ns, s); }
/** New lessons since the last visit (the first visit only records how many there are). */
function lessonNotices(): void {
  const n = typeof LES !== 'undefined' ? LES.length : 0, s = nseen();
  if (!n) return;
  if (s.les == null) { s.les = n; SS(K.ns, s); return; }
  if (n > s.les) { const add = n - s.les; s.les = n; SS(K.ns, s); notice('les-' + n, 'lessons', `${add} new lesson${add === 1 ? '' : 's'} in the Academy`, 'Added since your last visit.', '#/learn'); }
}
/** Weekly summary, once, on the first visit of a new week. Real numbers from this browser only. */
function weeklyNotice(): void {
  const s = nseen(), wk = weekKey();
  if (s.wk === wk) return;
  const prev = weekKey(addDays(monday(), -1)), had = s.wk != null;
  s.wk = wk; SS(K.ns, s);
  if (!had) return;
  const xp = weekXP(prev), days = activeDays().filter(d => weekKey(d) === prev).length;
  notice('wk-' + wk, 'weekly', 'Your week in review', xp || days ? `Last week you earned ${xp} XP and learned on ${days} day${days === 1 ? '' : 's'}.` : 'A new week starts today. Even one short lesson counts.', '#/progress');
}
interface Filing { form: string; label?: string; date: string; url?: string }
/** New 10-K, 10-Q or 8-K from up to 3 watchlist companies, checked at most once a day. The first check is a baseline. */
async function filingNotices(): Promise<void> {
  if (!nprefs().filings || typeof WL === 'undefined' || !WL || !QLIVE.ok) return;
  const s = nseen(), t = today();
  if (s.fday === t) return;
  s.fday = t; SS(K.ns, s);
  const syms = [...WL].filter(x => /^[A-Z.]{1,6}$/.test(x)).slice(0, 3), fil = { ...(s.fil || {}) };
  for (const sym of syms) {
    try {
      const r = await jf('/api/filings?symbol=' + encodeURIComponent(sym));
      if (!r.ok || !r.b || !Array.isArray(r.b.filings)) continue;
      const major = (r.b.filings as Filing[]).filter(f => /^(10-K|10-Q|8-K)$/.test(f.form)).sort((a, b) => b.date.localeCompare(a.date))[0];
      if (!major) continue;
      const key = major.date + ' ' + major.form;
      if (fil[sym] && fil[sym] < key) notice(`fil-${sym}-${key}`, 'filings', `${r.b.name || sym} filed a ${major.form}`, `Filed with the SEC on ${nice(major.date, { month: 'short', day: 'numeric', year: 'numeric' })}${major.label ? ' · ' + major.label : ''}. Source: SEC EDGAR.`, major.url ? safeHref(major.url) : '#/filings');
      fil[sym] = key;
    } catch { /* one company failing doesn't stop the others */ }
  }
  const n = nseen(); n.fil = fil; SS(K.ns, n);
}

// ---------- anonymous active counts (no ID) ----------
function activeCounts(): void {
  const s = LS<{ d?: string; w?: string }>('q_actc', {}), t = today(), wk = weekKey();
  if (s.d === t && s.w === wk) return;
  if (s.d !== t) { track('active_day'); if (s.d === addDays(t, -1)) track('ret_d1'); }
  if (s.w !== wk) { track('active_week'); if (s.w === weekKey(addDays(monday(), -1))) track('ret_w1'); }
  SS('q_actc', { d: t, w: wk });
}
/** A/B helper: a stable variant per browser for a named test, counted once a day as exp_<name>_<variant>. No ID leaves the browser. */
export function variant(name: string, arms: string[]): string {
  let seed = LS<string>('q_abs', '');
  if (!seed) { seed = Math.random().toString(36).slice(2, 10); SS('q_abs', seed); }
  let h = 2166136261; for (const c of seed + name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const v = arms[(h >>> 0) % arms.length], k = 'q_abd_' + name;
  if (LS<string>(k, '') !== today()) { SS(k, today()); track(`exp_${name}_${v}`.slice(0, 40)); }
  return v;
}

// ---------- companies investigated ----------
function noteCompany(): void {
  const m = /^#\/asset\/([A-Za-z0-9.^=\-]{1,12})/.exec(location.hash); if (!m) return;
  const s = decodeURIComponent(m[1]).toUpperCase(), l = LS<string[]>(K.seen, []);
  if (!l.includes(s)) SS(K.seen, [...l, s].slice(-300));
}

// ---------- the tick: keeps everything in step ----------
let ticking = false;
export function tick(): void {
  if (ticking) return; ticking = true;
  try { todayRec(); logXP(); markActive(); earnFreezes(); checkAch(); } finally { ticking = false; }
}

// ---------- onboarding ----------
interface Onb { done?: boolean; skipped?: boolean; level?: Level; goal?: string; size?: number; at?: string }
const onb = (): Onb => LS<Onb>(K.onb, {});
const GOALS: [string, string, string][] = [
  ['basics', 'Learn the basics', '#/lesson/intro'],
  ['research', 'Research companies', '#/research'],
  ['news', 'Understand market news', '#/insights'],
  ['practice', 'Practice investing with virtual money', '#/trade'],
];
const SIZES: [number, string, string][] = [[1, 'Light', 'One activity, about 3 minutes'], [2, 'Regular', 'Two activities, about 6 minutes'], [3, 'Focused', 'Three activities, about 10 minutes']];
export function onboarding(): void {
  if (document.querySelector('.qp-ov')) return;
  track('onboarding_start');
  const st: Onb & { topics: string[]; mode?: 'simple' | 'pro' } = { topics: [...(prefs().topics || [])], size: 1 };
  const cats = typeof LES !== 'undefined' ? [...new Set(LES.map(l => l[2]))].sort() : [];
  const ov = document.createElement('div'); ov.className = 'qp-ov';
  ov.innerHTML = `<div class="qp-box" role="dialog" aria-modal="true" aria-labelledby="qp-oh"><div class="qp-ob"></div></div>`;
  document.body.appendChild(ov);
  const prev = document.activeElement as HTMLElement | null, box = ov.querySelector<HTMLElement>('.qp-ob')!;
  let step = 0;
  const close = (how: 'done' | 'skip') => {
    ov.remove(); removeEventListener('keydown', key, true); prev?.focus?.();
    if (how === 'skip') { SS(K.onb, { ...onb(), skipped: true, at: today() }); SS('q_mnd', Math.max(1, LS<number>('q_mnd', 0))); track('onboarding_skip'); }
  };
  const key = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') close('skip');
    if (ev.key === 'Tab') { const f = [...ov.querySelectorAll<HTMLElement>('button,a[href]')]; if (!f.length) return; const i = f.indexOf(document.activeElement as HTMLElement);
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); } }
  };
  addEventListener('keydown', key, true);
  const dots = () => `<div class="qp-dots" aria-label="Step ${step + 1} of 4">${[0, 1, 2, 3].map(i => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`;
  const opt = (k: string, v: string, label: string, sub: string, on: boolean) => `<button type="button" class="qp-opt" data-k="${k}" data-v="${e(v)}" aria-pressed="${on}"><b>${e(label)}</b>${sub ? `<small>${e(sub)}</small>` : ''}</button>`;
  const foot = (next: string, can = true) => `<div class="qp-of"><button type="button" class="qp-skip" data-x="skip">Skip for now</button>${step ? '<button type="button" class="qds-btn qds-btn-ghost qds-btn-sm" data-x="back">Back</button>' : ''}<button type="button" class="qds-btn qds-btn-primary qds-btn-sm" data-x="next"${can ? '' : ' disabled'}>${next}</button></div>`;
  const paint = () => {
    if (step === 0) box.innerHTML = `${dots()}<h2 id="qp-oh">Welcome to Quantera.</h2><p class="qp-sub">Four quick questions so your dashboard starts in the right place. About 30 seconds.</p>
      <p class="qp-q">How much do you know about investing?</p><div class="qp-opts">${opt('level', 'Beginner', 'I’m new to it', 'Start from what a stock is', st.level === 'Beginner')}${opt('level', 'Intermediate', 'I know the basics', 'Stocks, funds, earnings', st.level === 'Intermediate')}${opt('level', 'Advanced', 'I’m experienced', 'Valuation, statements, risk', st.level === 'Advanced')}</div>${foot('Next', !!st.level)}`;
    if (step === 1) box.innerHTML = `${dots()}<h2 id="qp-oh">What interests you?</h2><p class="qp-sub">Pick any. They shape which lessons and studies we suggest first.</p>
      <div class="qp-chips">${cats.map(c => `<button type="button" data-t="${e(c)}" aria-pressed="${st.topics.includes(c)}">${e(c)}</button>`).join('')}</div>${foot('Next')}`;
    if (step === 2) box.innerHTML = `${dots()}<h2 id="qp-oh">What’s your goal?</h2><div class="qp-opts">${GOALS.map(g => opt('goal', g[0], g[1], '', st.goal === g[0])).join('')}</div>
      <p class="qp-q">How much each day?</p><div class="qp-opts">${SIZES.map(s => opt('size', String(s[0]), s[1], s[2], st.size === s[0])).join('')}</div>${foot('Next', !!st.goal)}`;
    if (step === 3) { if (!st.mode) st.mode = st.level === 'Advanced' || st.goal === 'research' ? 'pro' : 'simple';
      box.innerHTML = `${dots()}<h2 id="qp-oh">How do you want to use Quantera?</h2><p class="qp-sub">Same data and research either way. You can switch at any time.</p>
      <div class="qp-opts">${opt('mode', 'simple', 'Student', 'Lessons, challenges and plain-English explanations first', st.mode === 'simple')}${opt('mode', 'pro', 'Professional', 'Research, statements and data tables first', st.mode === 'pro')}</div>${foot('Finish')}`; }
    if (step === 4) {
      const g = GOALS.find(x => x[0] === st.goal) || GOALS[0], path = st.level === 'Advanced' ? ['dcf', 'Discounted cash flow'] : st.level === 'Intermediate' ? ['pe', 'Price-to-earnings'] : ['intro', 'Introduction to investing'];
      const les = typeof LES !== 'undefined' ? LES.find(l => l[0] === path[0]) : undefined;
      box.innerHTML = `<h2 id="qp-oh">You’re set.</h2><p class="qp-sub">Here’s where we suggest you start. ${st.mode === 'pro' ? '' : `Your daily goal is ${st.size === 1 ? 'one activity' : st.size + ' activities'}; finishing it keeps your streak going.`}</p>
        <ol class="qp-path"><li><b>First challenge:</b> today’s 3-minute challenge, one real news story and two questions. <a href="#/learn" data-go="1">Start it</a></li>
        <li><b>Your path:</b> the lesson “${e(les ? les[1] : path[1])}”. <a href="#/lesson/${e(les ? les[0] : 'intro')}" data-go="1">Open it</a></li>
        <li><b>Your goal:</b> ${e(g[1])}. <a href="${g[2]}" data-go="1">Go there</a></li></ol>
        <div class="qp-of"><a class="qds-btn qds-btn-primary qds-btn-sm" href="#/learn" data-go="1">Start today’s challenge</a><a class="qds-btn qds-btn-ghost qds-btn-sm" href="#/dashboard" data-go="1">See my dashboard</a></div>`;
    }
    (box.querySelector<HTMLElement>('[aria-pressed=true]') || box.querySelector<HTMLElement>('.qp-opt,button[data-t],a[data-go]'))?.focus();
  };
  const save = () => {
    const p = prefs(); if (st.level) p.level = st.level; p.topics = st.topics; setPrefs(p);
    SS(K.onb, { done: true, level: st.level, goal: st.goal, size: st.size, at: today() });
    if (st.mode) { try { setMode_(st.mode); } catch { SS('q_mode', st.mode); } }
    SS('q_mnd', Math.max(1, LS<number>('q_mnd', 0)));
    track('onboarding_done'); track('onb_goal_' + (st.goal || 'none')); track('onb_size_' + st.size);
  };
  box.addEventListener('click', ev => {
    const t = ev.target as HTMLElement, b = t.closest<HTMLElement>('button,a'); if (!b) return;
    if (b.dataset.k) { const k = b.dataset.k, v = b.dataset.v!; if (k === 'size') st.size = +v; else if (k === 'level') st.level = v as Level; else if (k === 'mode') st.mode = v as 'simple' | 'pro'; else st.goal = v; paint(); return; }
    if (b.dataset.t) { const v = b.dataset.t, i = st.topics.indexOf(v); i < 0 ? st.topics.push(v) : st.topics.splice(i, 1); b.setAttribute('aria-pressed', String(i < 0)); return; }
    if (b.dataset.x === 'skip') { close('skip'); return; }
    if (b.dataset.x === 'back') { step = Math.max(0, step - 1); paint(); return; }
    if (b.dataset.x === 'next') { if (step === 3) save(); step++; paint(); return; }
    if (b.dataset.go) { close('done'); }
  });
  ov.addEventListener('click', ev => { if (ev.target === ov) close('skip'); });
  paint();
}
(window as unknown as { QONB: () => void }).QONB = onboarding;
export const needsOnboarding = (): boolean => { const o = onb(); return !o.done && !o.skipped; };

// ---------- dashboard blocks ----------
const greet = (): string => { const h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
function bar(pct: number, label: string): string { return `<div class="qp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${e(label)}"><i style="width:${pct}%"></i></div>`; }
function welcomeCard(): string {
  let name = ''; try { name = DNAME(); } catch { /* no name */ }
  const lv = level(), st = streakNow(), g = goals(), wk = weekXP();
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return BentoCard({ label: date, title: `${greet()}${name ? ', ' + name : ''}.`, span: 2, body: `
    <div class="qp-wel">
      <div class="qp-wl"><span class="qp-big">${st}</span><span>day streak${st ? '' : ' · start one today'}</span></div>
      <div class="qp-wl"><span class="qp-big">${lv.name}</span><span>${lv.next ? `${lv.into} of ${lv.need} XP to ${lv.next[0]}` : 'Top level reached'}</span>${bar(lv.pct, 'Progress to the next level')}</div>
      <div class="qp-wl"><span class="qp-big">${wk}</span><span>XP this week</span></div>
    </div>
    <p class="qp-obj"><b>Today’s objective:</b> ${g.done >= g.size ? 'done. Anything more is a bonus.' : e((g.list.find(x => !x.done) || g.list[0]).text) + '.'}</p>
    <div class="qp-qa" role="group" aria-label="Quick actions"><a class="qds-btn qds-btn-primary qds-btn-sm" href="#/learn">Daily challenge</a><a class="qds-btn qds-btn-ghost qds-btn-sm" href="#/research">Research library</a><a class="qds-btn qds-btn-ghost qds-btn-sm" href="#/stocks">Investigate a company</a><a class="qds-btn qds-btn-ghost qds-btn-sm" href="#/trade">Practice trade</a><a class="qds-btn qds-btn-ghost qds-btn-sm" href="#/progress">My progress</a></div>` });
}
function goalCard(): string {
  const g = goals(), all = g.done >= g.size, xp = xpOn(today());
  return BentoCard({ label: 'Daily goal', title: `Today’s research goal: ${g.done}/${g.size}`, body: `${bar(Math.round(g.done / g.size * 100), 'Daily goal progress')}
    <ul class="qp-goals">${g.list.map(x => `<li class="${x.done ? 'ok' : ''}"><span aria-hidden="true">${x.done ? '✓' : '○'}</span><a href="${x.href}">${e(x.text)}</a><small>${x.done ? 'done' : e(x.xp)}</small></li>`).join('')}</ul>
    <p class="qp-rew">${all ? `Goal complete: your streak continues${xp ? ` and you earned ${xp} XP today` : ''}.` : `Reward: keeps your streak going${xp ? ` · ${xp} XP earned so far today` : ''}.`} <a href="#/settings/experience" data-onb="1">Change goal</a></p>` });
}
const ext = (h: string): string => (h.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : '');
export function updatesCard(): string {
  const n = notices();
  return `<div id="qp-upd" class="qp-cell">${BentoCard({ label: 'Updates', title: 'What’s new', body: `${n.length ? `<ul class="qp-nl">${n.map(x => `<li><div><a href="${e(x.href)}"${ext(x.href)}>${e(x.title)}</a><small>${e(x.body)}</small></div><button type="button" class="qp-nx" data-nx="${e(x.id)}" aria-label="Dismiss: ${e(x.title)}">×</button></li>`).join('')}</ul>` : '<p class="qp-mu">Nothing new. Updates appear here when there’s something real to tell you.</p>'}<p class="qp-src"><a href="#/settings/updates">Choose which updates you get</a></p>` })}</div>`;
}
interface Art { slug: string; title: string; dek?: string; date: string; category?: string; industry?: string; tickers?: string[]; readMinutes?: number; findings?: string[] }
let ARTS: Art[] | null = null;
async function arts(): Promise<Art[]> { if (ARTS) return ARTS; try { const r = await fetch('/research/index.json'); ARTS = r.ok ? ((await r.json()).articles || []) : []; } catch { ARTS = []; } return ARTS || []; }
async function discovery(root: HTMLElement): Promise<void> {
  const host = root.querySelector<HTMLElement>('#qp-disc'); if (!host) return;
  const a = await arts(), read = new Set(LS<string[]>('q_rread', [])), p = prefs(), wl = typeof WL !== 'undefined' && WL ? WL : new Set<string>();
  const like = (x: Art) => ((x.tickers || []).some(t => wl.has(t)) ? 2 : 0) + ((p.industries || []).includes(x.industry || '') ? 1 : 0) + ((p.topics || []).includes(x.category || '') ? 1 : 0);
  const byDate = [...a].sort((x, y) => x.date.localeCompare(y.date)), wk = byDate.length ? byDate[Math.floor((Date.now() / 864e5 + 3) / 7) % byDate.length].slug : ''; // the weekly brief's study (engage.ts)
  const list = a.filter(x => x.slug !== wk).sort((x, y) => (+read.has(x.slug) - +read.has(y.slug)) || (like(y) - like(x)) || y.date.localeCompare(x.date)).slice(0, 2);
  host.innerHTML = (list.length ? `<h4 class="qp-h4">More studies</h4><ul class="qp-dl">${list.map(x => `<li><a href="#/research/${encodeURIComponent(x.slug)}">${e(x.title)}</a><small>${e(x.category || 'Research')} · ${e(nice(x.date, { month: 'short', day: 'numeric', year: 'numeric' }))} · ${x.readMinutes || 5} min${read.has(x.slug) ? ' · read' : ''}${(x.tickers || []).some(t => wl.has(t)) ? ' · on your watchlist' : ''}</small></li>`).join('')}</ul><p class="qp-src">Original Quantera research, with sources. Each study ends with a short understanding check worth 20 XP.</p>` : '<p class="qp-mu">The research library couldn’t load just now.</p>');
}
/** The engagement row at the top of the dashboard. */
export function dashTop(): string {
  tick();
  const o = onb(), pers = !o.done ? `<div class="qp-pers" role="note"><span>${XPOFF() ? 'Answer four quick questions to set your interests.' : 'Answer four quick questions to set your level, interests and daily goal.'}</span><button type="button" class="qds-btn qds-btn-ghost qds-btn-sm" data-onb="1">Personalize</button></div>` : '';
  if (XPOFF()) return pers; // Professional: no levels, streaks or daily goals
  return `${pers}<div class="qds-grid qp-top">${welcomeCard()}${goalCard()}</div>`;
}
export function wireDashTop(root: HTMLElement): void {
  root.addEventListener('click', ev => {
    const t = ev.target as HTMLElement, x = t.closest<HTMLElement>('[data-nx]'), o = t.closest<HTMLElement>('[data-onb]');
    if (x) { dismiss(x.dataset.nx!); const li = x.closest('li'); li?.remove(); track('notif_dismiss'); }
    if (o && o.tagName === 'BUTTON') { ev.preventDefault(); onboarding(); }
  });
  void discovery(root);
  void filingNotices().then(() => { const u = root.querySelector('#qp-upd'); if (u && u.isConnected) u.outerHTML = updatesCard(); });
}

// ---------- learning path ----------
type LesRow = { id: string; title: string; level: string; cat: string };
function lessonList(): LesRow[] {
  const order: Record<string, number> = { Beginner: 0, Intermediate: 1, Advanced: 2 };
  return (typeof LES !== 'undefined' ? LES : []).map(l => ({ id: l[0], title: l[1], cat: l[2], level: l[3] })).sort((a, b) => (order[a.level] ?? 3) - (order[b.level] ?? 3));
}
function nextLessons(n = 3): LesRow[] {
  const done = typeof DONE !== 'undefined' ? DONE : new Set<string>(), p = prefs(), all = lessonList().filter(l => !done.has(l.id));
  const lv = p.level, t = p.topics || [];
  const score = (l: LesRow) => (lv && l.level === lv ? -2 : 0) + (t.includes(l.cat) ? -1 : 0);
  return [...all].sort((a, b) => score(a) - score(b)).slice(0, n);
}
/** Lessons finished at each level, as bars (the dashboard's lessons card). */
export function levelBars(): string {
  const all = lessonList(), done = typeof DONE !== 'undefined' ? DONE : new Set<string>();
  const rows = ['Beginner', 'Intermediate', 'Advanced'].map(lv => { const l = all.filter(x => x.level === lv), d = l.filter(x => done.has(x.id)).length; return { lv, d, n: l.length, pct: l.length ? Math.round(d / l.length * 100) : 0 }; });
  return `<ul class="qp-lp">${rows.map(r => `<li><span>${r.lv}</span>${bar(r.pct, r.lv + ' lessons finished')}<small>${r.d}/${r.n}</small></li>`).join('')}</ul>`;
}
/** The learning-path card on the Progress page. */
function pathCard(): string {
  const nx = nextLessons(2);
  return BentoCard({ label: 'Academy', title: 'Your learning path', body: `${levelBars()}
    ${nx.length ? `<p class="qp-mu">Up next: ${nx.map(l => `<a href="#/lesson/${e(l.id)}">${e(l.title)}</a>`).join(' · ')}</p>` : '<p class="qp-mu">Every lesson finished. Impressive.</p>'}` });
}

// ---------- the progress page ----------
function calendar(): string {
  const act = new Set(activeDays()), used = new Set(frz().used), t = today(), mon = monday();
  const cells = Array.from({ length: 7 }, (_, i) => { const d = addDays(mon, i), on = act.has(d), fz = used.has(d), fut = d > t;
    const state = on ? 'Learned' : fz ? 'Covered by a streak freeze' : fut ? 'Coming up' : d === t ? 'Today: not yet' : 'No activity';
    return `<li class="${on ? 'on' : fz ? 'fz' : ''}${d === t ? ' td' : ''}${fut ? ' fu' : ''}"><span>${nice(d, { weekday: 'short' })}</span><i aria-hidden="true">${on ? '✓' : fz ? '❄' : ''}</i><span class="qds-sr">${nice(d, { weekday: 'long', month: 'long', day: 'numeric' })}: ${state}</span></li>`; });
  return `<ol class="qp-cal" aria-label="This week">${cells.join('')}</ol>`;
}
function heatmap(): string {
  const act = new Set(activeDays()), l = LS<XpLog | null>(K.xpl, null)?.log || {}, start = addDays(monday(), -77), t = today();
  const days = Array.from({ length: 84 }, (_, i) => addDays(start, i));
  const lvl = (d: string) => !act.has(d) && !l[d] ? 0 : (l[d] || 0) >= 40 ? 3 : (l[d] || 0) >= 15 ? 2 : 1;
  const n = days.filter(d => act.has(d)).length;
  return `<div class="qp-hm" role="img" aria-label="Learning activity over the last 12 weeks: ${n} active days">${days.map(d => `<i class="l${d > t ? 'x' : lvl(d)}" title="${nice(d)}${l[d] ? ': ' + l[d] + ' XP' : act.has(d) ? ': learned' : ''}"></i>`).join('')}</div><p class="qp-src">12 weeks, Monday to Sunday in each column. Darker means more XP that day.</p>`;
}
function recommend(): [string, string, string] {
  const g = goals(), nx = nextLessons(1)[0];
  const open = g.list.find(x => !x.done);
  if (open) return [open.text, open.href, open.xp];
  if (nx) return [`Next lesson: ${nx.title}`, `#/lesson/${nx.id}`, '30 XP'];
  return ['Read a study you haven’t read yet', '#/research', '20 XP'];
}
async function lbBlock(host: HTMLElement): Promise<void> {
  const wk = weekXP(), on = LS<{ on?: boolean; nick?: string } | null>('q_lb', null);
  host.innerHTML = BentoCard({ label: 'Community', title: 'Weekly XP leaderboard', body: `<p>You’ve earned <b>${wk} XP</b> this week (${e(weekKey())}). The leaderboard ranks learning XP only, never portfolio returns, and resets every Monday.</p>
    <p class="qp-mu">${on && on.on ? `You’re listed as <b>${e(on.nick || '')}</b>.` : 'Joining is optional and shows only a nickname you choose and your XP.'} <a href="#/leaderboard">Open the leaderboard →</a></p>` });
}
function page(): void {
  const m = document.getElementById('m'); if (!m) return;
  tick(); ensureDsCss();
  if (XPOFF()) {
    const done = typeof DONE !== 'undefined' ? DONE.size : 0, read = LS<string[]>('q_rread', []).length;
    m.innerHTML = `<div class="qds qp"><p class="qp-lead">Professional doesn’t show XP, levels or streaks. What you’ve done is still saved: ${done} lesson${done === 1 ? '' : 's'} finished and ${read} ${read === 1 ? 'study' : 'studies'} read.</p>${pathCard()}<p class="qp-mu">Prefer goals and levels? Choose Student in <a href="#/settings/experience">Settings</a>.</p></div>`;
    return;
  }
  const xp = totalXP(), lv = level(xp), src = sources(), s = streakRaw(), now = streakNow(), f = frz(), got = unlocked(), fx = facts(), rec = recommend();
  const miles = [3, 7, 14, 30, 60, 100];
  m.innerHTML = `<div class="qds qp">
    <p class="qp-lead">XP comes only from finishing lessons, quizzes, challenges and research checks. Browsing, clicking or trading earns nothing. Everything here is saved ${typeof QAUTH !== 'undefined' && QAUTH && (QAUTH as { user?: unknown }).user ? 'to your account' : 'in this browser'}.</p>
    <div class="qp-next" role="note"><div>${MonoLabel('Recommended next')}<b>${e(rec[0])}</b><small>${e(rec[2])}</small></div><a class="qds-btn qds-btn-primary qds-btn-sm" href="${rec[1]}">Start</a></div>
    <div class="qds-grid qp-g">
      ${BentoCard({ label: 'Level', title: `${lv.name} · ${xp} XP`, body: `${bar(lv.pct, 'Progress to the next level')}<p class="qp-mu">${lv.next ? `${lv.need - lv.into} XP to ${lv.next[0]}.` : 'You’ve reached the top level.'}</p>
        <table class="qp-t"><caption class="qds-sr">Levels and the XP each one needs</caption><thead><tr><th scope="col">Level</th><th scope="col" class="n">From</th><th scope="col">What it means</th></tr></thead><tbody>${LEVELS.map((L, i) => `<tr class="${i === lv.i ? 'me' : ''}"><td>${i === lv.i ? '<b>' + L[0] + '</b>' : L[0]}</td><td class="n">${L[1]} XP</td><td>${L[2]}</td></tr>`).join('')}</tbody></table>` })}
      ${BentoCard({ label: 'Streak', title: now ? `${now}-day streak` : 'No streak right now', body: `${calendar()}
        <p class="qp-mu">Longest: <b>${Math.max(s.b || 0, now)} days</b> · Days learned: <b>${activeDays().length}</b> · Streak freezes: <b>${f.n}</b> of 2</p>
        ${!now && (s.b || 0) > 0 ? '<p class="qp-soft">Streaks restart, progress doesn’t. Your XP, level and achievements are all still here. One short activity today starts a new streak.</p>' : ''}
        <p class="qp-mu">Milestones: ${miles.map(n => `<span class="qp-ms${Math.max(s.b || 0, now) >= n ? ' ok' : ''}">${n}</span>`).join('')}</p>
        <label class="qp-opt"><input type="checkbox" id="qp-frz"${f.off ? '' : ' checked'}> Use a streak freeze automatically if I miss a day. You earn one for every 7 days in a row (2 at most).</label>` })}
      ${BentoCard({ label: 'Activity', title: 'Last 12 weeks', body: heatmap() })}
      ${BentoCard({ label: 'XP', title: 'Where your XP comes from', span: 2, body: `<table class="qp-t"><caption class="qds-sr">XP by source</caption><thead><tr><th scope="col">Source</th><th scope="col" class="n">Done</th><th scope="col" class="n">XP</th><th scope="col">How it’s earned</th></tr></thead><tbody>${src.map(x => `<tr><td><a href="${x.href}">${x.label}</a></td><td class="n">${x.n}</td><td class="n">${x.xp}</td><td>${x.how}</td></tr>`).join('')}<tr class="me"><td><b>Total</b></td><td></td><td class="n"><b>${xp}</b></td><td>This week: ${weekXP()} XP</td></tr></tbody></table>` })}
      <div class="qp-cell">${pathCard()}</div>
    </div>
    <section id="qp-ach" class="qp-sec" aria-labelledby="qp-ach-h"><h2 id="qp-ach-h" class="qds-h2">Achievements <small>${Object.keys(got).length} of ${ACH.length}</small></h2>
      <ul class="qp-ach">${ACH.map(a => { const on = !!got[a.id], [v, n] = a.prog(fx); return `<li class="${on ? 'on' : ''}"><span class="qp-ai" aria-hidden="true">${a.icon}</span><div><b>${e(a.name)}</b><small>${e(a.desc)}</small>
        ${on ? `<small class="qp-when">Unlocked ${e(nice(got[a.id], { month: 'short', day: 'numeric', year: 'numeric' }))}</small><button type="button" class="qds-btn qds-btn-ghost qds-btn-sm" data-share="${a.id}">Share card</button>` : `${bar(Math.round(Math.min(v, n) / n * 100), a.name + ' progress')}<small>${Math.min(v, n)} of ${n} · <a href="${a.href}">Work on it</a></small>`}</div></li>`; }).join('')}</ul></section>
    <div class="qds-grid qp-g2"><div id="qp-lb" class="qp-cell"></div>${BentoCard({ label: 'Daily goal', title: 'Your daily goal', body: `<p>${goals().size === 1 ? 'One activity' : goals().size + ' activities'} a day. <button type="button" class="qds-btn qds-btn-ghost qds-btn-sm" data-onb="1">Change</button></p><p class="qp-mu">Any finished lesson, challenge or research check counts. Nothing bad happens if you miss a day.</p>` })}</div>
  </div>`;
  const root = m.querySelector<HTMLElement>('.qp')!;
  wireDs(root);
  void lbBlock(root.querySelector<HTMLElement>('#qp-lb')!);
  root.querySelector<HTMLInputElement>('#qp-frz')!.onchange = ev => { const c = (ev.target as HTMLInputElement).checked, x = frz(); x.off = !c; SS(K.frz, x); track(c ? 'freeze_on' : 'freeze_off'); };
  root.addEventListener('click', ev => {
    const t = ev.target as HTMLElement, sh = t.closest<HTMLElement>('[data-share]'), o = t.closest<HTMLElement>('[data-onb]');
    if (sh) { const a = ACH.find(x => x.id === sh.dataset.share); if (a) void shareCard(a.name, a.desc); }
    if (o) onboarding();
  });
  if (location.hash.includes('#qp-ach')) setTimeout(() => root.querySelector('#qp-ach')?.scrollIntoView({ block: 'start' }), 50);
  track('view_progress');
}

// ---------- research understanding check ----------
const strip = (s: string): string => s.replace(/\s*\[\d+\](\[\d+\])*/g, '').trim();
async function researchCheck(): Promise<void> {
  const mm = /^#\/research\/([a-z0-9-]+)/.exec(location.hash); if (!mm) return;
  const slug = mm[1], art = document.querySelector<HTMLElement>('#m article.qra'); if (!art || art.querySelector('.qp-rq')) return;
  const all = await arts(), me = all.find(a => a.slug === slug), others = all.filter(a => a.slug !== slug && (a.findings || []).length);
  if (!me || !(me.findings || []).length || others.length < 2 || !art.isConnected || art.querySelector('.qp-rq')) return; // drawn again, or already added, while loading
  let h = 0; for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const right = strip(me.findings![h % me.findings!.length]);
  const wrong = [others[h % others.length], others[(h + 1) % others.length]].map((o, i) => strip(o.findings![(h + i) % o.findings!.length]));
  const opts = [{ t: right, ok: true }, ...wrong.map(t => ({ t, ok: false }))].sort((a, b) => ((a.t.length * 7 + h) % 5) - ((b.t.length * 7 + h) % 5));
  const done = LS<Record<string, { ok: boolean; day: string; i?: number }>>(K.rq, {})[slug];
  const box = document.createElement('section'); box.className = 'qp-rq'; box.setAttribute('aria-labelledby', 'qp-rqh');
  box.innerHTML = `<h2 id="qp-rqh">Check your understanding</h2><p>Which of these is a finding from <b>this</b> study? <span class="qp-mu">The other two come from other Quantera studies. One try per study${XPOFF() ? '' : ', worth 20 XP'}.</span></p>
    <div class="qp-rqo">${opts.map((o, i) => `<button type="button" data-i="${i}">${e(o.t)}</button>`).join('')}</div><p class="qp-rqr" role="status" aria-live="polite"></p>`;
  const anchor = art.querySelector('p.mu:last-child'); anchor ? anchor.before(box) : art.appendChild(box);
  const show = (pick: number) => {
    box.querySelectorAll<HTMLButtonElement>('button[data-i]').forEach((b, i) => { b.disabled = true; b.classList.toggle('ok', opts[i].ok); b.classList.toggle('no', i === pick && !opts[i].ok); });
    const ok = opts[pick] && opts[pick].ok;
    box.querySelector<HTMLElement>('.qp-rqr')!.innerHTML = ok ? '<b>Correct.</b> That figure is in the key findings above, with its source.' : `<b>Not this one.</b> The study’s finding is: “${e(right)}”. Look for it in the key findings above.`;
  };
  if (done) { show(done.i != null && opts[done.i] ? done.i : opts.findIndex(o => o.ok === done.ok)); return; }
  box.querySelectorAll<HTMLButtonElement>('button[data-i]').forEach(b => b.onclick = () => {
    const i = +b.dataset.i!, ok = opts[i].ok, l = LS<Record<string, { ok: boolean; day: string; i?: number }>>(K.rq, {});
    if (l[slug]) return;
    l[slug] = { ok, day: today(), i }; SS(K.rq, l);
    show(i); track('research_check_' + (ok ? 'right' : 'wrong'));
    try { ACT_('research'); } catch { /* streak helper may not exist */ }
    tick(); (window as unknown as { qKes?: (k: string, t?: string) => void }).qKes?.(ok ? 'correct' : 'tip', XPOFF() ? (ok ? 'That’s in the key findings.' : 'Read the key findings again.') : ok ? '+20 XP for checking your understanding.' : '+5 XP for trying. Read the key findings again.');
  });
}

// ---------- settings: notification preferences ----------
function npPanel(): void {
  if (!/^#\/settings/.test(location.hash) || document.getElementById('qs-np')) return;
  const m = document.getElementById('m'); if (!m) return;
  const p = nprefs();
  m.insertAdjacentHTML('beforeend', `<div class="pan" id="qs-np"><h3>On your dashboard</h3><p class="qs-in">Short notices in the “For you” card. Each is based on something real; there are no countdowns or market alerts.</p>
    ${NTYPES.filter(([k]) => !(XPOFF() && XPTYPES.includes(k))).map(([k, t, d]) => `<label class="qs-opt"><input type="checkbox" data-np="${k}"${p[k] ? ' checked' : ''}><span><b>${t}</b><small>${d}</small></span></label>`).join('')}
    <p class="qs-foot">These appear on the site only. For notifications on this device, use <a class="qlink" href="#/settings/alerts">Price alerts</a>.</p></div>
    <div class="pan" id="qs-goalp"${XPOFF() ? ' hidden' : ''}><h3>Daily goal</h3><label class="qs-opt"><span><b>Goal size</b><small>How many activities count as your goal each day.</small></span><select id="qs-goal" aria-label="Daily goal">${SIZES.map(s => `<option value="${s[0]}"${(onb().size || 1) === s[0] ? ' selected' : ''}>${s[1]}: ${s[2].toLowerCase()}</option>`).join('')}</select></label></div>`);
  const el = document.getElementById('qs-np')!;
  el.querySelectorAll<HTMLInputElement>('input[data-np]').forEach(i => i.onchange = () => { const x = nprefs(); x[i.dataset.np as NType] = i.checked; SS(K.np, x); track(`notif_${i.checked ? 'on' : 'off'}_${i.dataset.np}`); qtoast(i.checked ? 'Turned on.' : 'Turned off.'); });
  document.querySelector<HTMLSelectElement>('#qs-goal')!.onchange = ev => { const v = +(ev.target as HTMLSelectElement).value; SS(K.onb, { ...onb(), size: v }); track('goal_size_' + v); qtoast('Daily goal updated.'); };
}

const CSS = `
.qp{display:grid;grid-template-columns:minmax(0,1fr);gap:22px;max-width:1180px}
.qp-crumb{margin:0}.qp-lead{margin:-6px 0 0;color:var(--q-ink-2);max-width:760px;line-height:1.6}
.qp-g,.qp-top{grid-template-columns:repeat(3,minmax(0,1fr))}.qp-g2{grid-template-columns:repeat(2,minmax(0,1fr))}
.qp-cell{display:grid;min-width:0}.qp-cell>.qds-card{min-width:0}
.qp-bar{height:8px;border-radius:999px;background:var(--q-sunken);overflow:hidden;margin:6px 0}
.qp-bar>i{display:block;height:100%;border-radius:inherit;background:var(--q-link);transition:width var(--q-dur-slow,.6s) var(--q-ease-out,ease)}
.qp-mu{color:var(--q-ink-2);font-size:13.5px;line-height:1.55;margin:6px 0 0}.qp-h4{margin:16px 0 0;font:700 14px/1.3 var(--q-font-text)}.qp-src{color:var(--q-ink-2);font-size:12.5px;margin:10px 0 0}
.qp-wel{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.qp-wl{display:grid;gap:2px;align-content:start;font-size:13px;color:var(--q-ink-2)}.qp-big{font:600 26px/1.1 var(--q-font-text);color:var(--q-ink)}
.qp-obj{margin:14px 0 10px;font-size:14.5px}.qp-qa{display:flex;flex-wrap:wrap;gap:8px}
.qp-goals,.qp-nl,.qp-dl,.qp-lp{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:8px}
.qp-goals li{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:baseline;font-size:14px}
.qp-goals li small{color:var(--q-ink-2);font-size:12px}.qp-goals li.ok>span{color:var(--q-up-ink)}.qp-goals li.ok a{color:var(--q-ink-2)}
.qp-rew{font-size:13px;color:var(--q-ink-2);margin:10px 0 0}
.qp-nl li{display:flex;gap:8px;justify-content:space-between;align-items:flex-start;border-top:1px solid var(--q-hairline);padding-top:8px}.qp-nl li:first-child{border-top:0;padding-top:0}
.qp-nl small,.qp-dl small{display:block;color:var(--q-ink-2);font-size:12.5px;line-height:1.45;margin-top:2px}
.qp-nx{border:0;background:none;color:var(--q-ink-2);font-size:20px;line-height:1;min-width:32px;min-height:32px;border-radius:999px;cursor:pointer}.qp-nx:hover{background:var(--q-sunken)}
.qp-nx:focus-visible,.qp-opt input:focus-visible,.qp-rqo button:focus-visible,.qp-ob button:focus-visible{outline:3px solid var(--q-focus);outline-offset:2px}
.qp-lp li{display:grid;grid-template-columns:96px minmax(0,1fr) 44px;gap:10px;align-items:center;font-size:13.5px}.qp-lp small{text-align:right;color:var(--q-ink-2);font-family:var(--q-font-mono)}
.qp-pers{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:12px 16px;border-radius:var(--q-r-card-sm);background:var(--q-info-soft);color:var(--q-ink);font-size:14px}
.qp-next{display:flex;gap:14px;align-items:center;justify-content:space-between;padding:16px 20px;border-radius:var(--q-r-card);background:var(--q-surface);box-shadow:var(--q-shadow-1)}
.qp-next b{display:block;font-size:16px;margin-top:4px}.qp-next small{color:var(--q-ink-2)}
.qp-t{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:8px}.qp-t th,.qp-t td{text-align:left;padding:7px 8px;border-top:1px solid var(--q-hairline);vertical-align:top}
.qp-t th{font:500 11px/1.2 var(--q-font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--q-ink-2)}.qp-t .n{text-align:right;font-family:var(--q-font-mono);white-space:nowrap}.qp-t tr.me td{background:var(--q-info-soft)}
.qp-cal{list-style:none;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin:8px 0 10px;padding:0}
.qp-cal li{display:grid;justify-items:center;gap:4px;font-size:11.5px;color:var(--q-ink-2)}
.qp-cal i{display:grid;place-items:center;width:34px;height:34px;border-radius:999px;background:var(--q-sunken);box-shadow:inset 0 0 0 1px var(--q-hairline-strong);font-style:normal;color:var(--q-on-fill);font-weight:700}
.qp-cal li.on i{background:var(--q-up-fill)}.qp-cal li.fz i{background:var(--q-info);}.qp-cal li.td i{box-shadow:0 0 0 2px var(--q-link)}.qp-cal li.fu i{opacity:.45}
.qp-ms{display:inline-grid;place-items:center;min-width:30px;height:24px;margin:0 4px 4px 0;padding:0 6px;border-radius:999px;border:1px solid var(--q-hairline-strong);font:500 12px/1 var(--q-font-mono);color:var(--q-ink-2)}
.qp-ms.ok{background:var(--q-gold-soft);border-color:var(--q-gold);color:var(--q-gold-ink)}
.qp-soft{padding:10px 12px;border-radius:12px;background:var(--q-sunken);font-size:13.5px;line-height:1.55;margin:8px 0 0}
.qp-opt{display:flex;gap:10px;align-items:flex-start;font-size:13px;color:var(--q-ink-2);margin-top:10px;line-height:1.5}.qp-opt input{width:18px;height:18px;flex:none;margin-top:1px}
.qp-hm{display:grid;grid-template-rows:repeat(7,14px);grid-auto-flow:column;grid-auto-columns:14px;gap:4px;margin-top:8px;overflow-x:auto;padding-bottom:2px}
.qp-hm i{border-radius:3px;background:var(--q-sunken)}.qp-hm i.l1{background:var(--q-up-soft-2)}.qp-hm i.l2{background:var(--q-up)}.qp-hm i.l3{background:var(--q-up-fill)}.qp-hm i.lx{background:transparent;box-shadow:inset 0 0 0 1px var(--q-hairline)}
.qp-sec{display:grid;gap:12px}.qp-sec h2 small{font:500 13px var(--q-font-mono);color:var(--q-ink-2);margin-left:8px}
.qp-ach{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.qp-ach li{display:flex;gap:12px;padding:16px;border-radius:var(--q-r-card-sm);background:var(--q-surface);box-shadow:var(--q-shadow-1);opacity:.82}
.qp-ach li.on{opacity:1;box-shadow:var(--q-shadow-2),inset 0 0 0 1px var(--q-gold)}
.qp-ach li>div{display:grid;gap:4px;min-width:0;flex:1}.qp-ach small{color:var(--q-ink-2);font-size:12.5px;line-height:1.45}.qp-ach .qds-btn{justify-self:start;margin-top:4px}
.qp-ai{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:12px;background:var(--q-sunken);font-size:20px;color:var(--q-ink-2)}.qp-ach li.on .qp-ai{background:var(--q-gold-soft);color:var(--q-gold-ink)}
.qp-when{color:var(--q-gold-ink)!important;font-weight:600}
.qp-ov{position:fixed;inset:0;z-index:400;display:grid;place-items:center;padding:16px;background:rgba(6,12,28,.55)}
.qp-box{width:min(620px,100%);max-height:calc(100vh - 32px);overflow:auto;border-radius:var(--q-r-card-lg);background:var(--q-surface);color:var(--q-ink);box-shadow:var(--q-shadow-3);padding:clamp(20px,4vw,34px)}
.qp-box h2{font:600 clamp(24px,4vw,30px)/1.15 var(--q-font-text);margin:10px 0 6px}.qp-sub{color:var(--q-ink-2);margin:0 0 16px;line-height:1.55}
.qp-q{font-weight:600;margin:16px 0 8px}.qp-opts{display:grid;gap:8px}
.qp-opt{all:unset}
.qp-ob .qp-opt{display:block;box-sizing:border-box;width:100%;padding:12px 14px;border-radius:14px;border:1px solid var(--q-hairline-strong);background:var(--q-raised);cursor:pointer;font:inherit;color:inherit;text-align:left}
.qp-ob .qp-opt small{display:block;color:var(--q-ink-2);font-size:12.5px;margin-top:2px}
.qp-ob .qp-opt[aria-pressed=true]{border-color:var(--q-link);box-shadow:inset 0 0 0 1px var(--q-link);background:var(--q-info-soft)}
.qp-chips{display:flex;flex-wrap:wrap;gap:8px}.qp-chips button{font:inherit;font-size:13.5px;min-height:36px;padding:6px 14px;border-radius:999px;border:1px solid var(--q-hairline-strong);background:var(--q-raised);color:var(--q-ink);cursor:pointer}
.qp-chips button[aria-pressed=true]{border-color:var(--q-link);background:var(--q-info-soft);box-shadow:inset 0 0 0 1px var(--q-link)}
.qp-of{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:flex-end;margin-top:20px}.qp-skip{margin-right:auto;border:0;background:none;color:var(--q-ink-2);font:inherit;font-size:13.5px;text-decoration:underline;cursor:pointer;min-height:36px}
.qp-dots{display:flex;gap:6px}.qp-dots i{width:22px;height:5px;border-radius:999px;background:var(--q-sunken)}.qp-dots i.on{background:var(--q-link)}
.qp-path{margin:0;padding-left:20px;display:grid;gap:10px;line-height:1.55}
.qp-rq{margin:28px 0;padding:20px;border-radius:var(--q-r-card);background:var(--q-surface);box-shadow:var(--q-shadow-1)}.qp-rq h2{margin:0 0 6px;font-size:20px}
.qp-rqo{display:grid;gap:8px;margin-top:10px}.qp-rqo button{font:inherit;font-size:14.5px;text-align:left;padding:12px 14px;border-radius:14px;border:1px solid var(--q-hairline-strong);background:var(--q-raised);color:var(--q-ink);cursor:pointer;line-height:1.5}
.qp-rqo button.ok{border-color:var(--q-up);background:var(--q-up-soft)}.qp-rqo button.no{border-color:var(--q-dn);background:var(--q-dn-soft)}.qp-rqo button:disabled{cursor:default}
.qp-rqr{min-height:1.2em;margin:10px 0 0;font-size:14px;line-height:1.55}
.qp-burst{position:fixed;pointer-events:none;z-index:500;width:8px;height:8px;border-radius:2px;animation:qpb 1s cubic-bezier(.2,.7,.3,1) forwards}
@keyframes qpb{to{transform:translate(var(--dx),var(--dy)) rotate(var(--r));opacity:0}}
@media(max-width:1000px){.qp-g,.qp-top{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:680px){.qp-g,.qp-top,.qp-g2{grid-template-columns:minmax(0,1fr)}.qp-wel{grid-template-columns:minmax(0,1fr)}.qp-t td:last-child,.qp-t th:last-child{display:none}.qp-next{flex-direction:column;align-items:flex-start}}
html.q-rm .qp-burst{display:none}html.q-rm .qp-bar>i{transition:none}
`;

export function initProgress(): void {
  document.head.insertAdjacentHTML('beforeend', `<style id="qp-css">${CSS}</style>`);
  for (const k of Object.values(K)) if (!SYNC.includes(k)) SYNC.push(k);
  PAGES.progress = () => page();
  if (typeof HUB !== 'undefined') HUB.progress = 'learn';
  if (typeof TT !== 'undefined') TT.progress = ['Your progress', 'XP, level, streak and achievements, earned by learning.'];
  if (typeof SUBT !== 'undefined' && SUBT.learn && !SUBT.learn.some(x => x[1] === 'progress')) SUBT.learn.splice(1, 0, ['Progress', 'progress'], ['Leaderboard', 'leaderboard']);
  const set = PAGES.settings;
  if (typeof set === 'function') PAGES.settings = (a?: string) => { set(a); try { npPanel(); } catch (err) { console.warn('notification settings', err); } };
  applyFreeze(); lessonNotices(); weeklyNotice(); tick(); activeCounts();
  document.addEventListener('qstudy', () => void researchCheck());
  const after = () => { noteCompany(); tick(); if (/^#\/research\/[a-z0-9-]+/.test(location.hash)) [400, 1500].forEach(t => setTimeout(() => void researchCheck(), t)); };
  addEventListener('hashchange', () => setTimeout(after, 60));
  setTimeout(after, 300);
  // finishing something on a page (a quiz, a challenge) doesn't change the address: check again after clicks
  let tm = 0; document.addEventListener('click', () => { clearTimeout(tm); tm = window.setTimeout(tick, 900); }, true);
  (window as unknown as { QXP: () => { xp_total: number; xp_week: number; week: string } }).QXP = () => { tick(); return { xp_total: totalXP(), xp_week: weekXP(), week: weekKey() }; };
}
