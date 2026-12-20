// Settings: grouped navigation on the left, one section at a time on the right (Dec 2026 redesign).
// Each section has its own address (#/settings/appearance), so it can be linked, bookmarked and reached with Back.
// On narrow screens #/settings is the list of sections and each section opens on its own with a link back.
//
// It arranges the panels app.js (PAGES.settings) and other modules render; it doesn't rebuild them, so every control
// keeps its own handler. The handlers for theme, experience, order review, avatar and candle colors are attached to
// app.js's `.st` element, so that element must stay the parent of the panels: never replace it with a copy.
// Only settings that do something are listed. What isn't offered, and why, is in docs/settings.md.
import { mountPersonalize } from './engage';
import { newsletterForm } from './home';

declare function aFetch(path: string, body: unknown, tok?: string, method?: string): Promise<{ ok: boolean; status: number; j: { msg?: string; error_description?: string } }>;
declare function aTok(): Promise<string | null>;
declare function aSet(s: unknown): void;
declare function acctBtn(): void;
declare function cloudPush(): Promise<unknown>;
declare function MODE(): string | null;
declare const QAUTH: { user: { id: string; email: string } | null };
declare const QFAQ: [string, string][];

export const K_RMO = 'q_rmo', K_3D = 'q_3d';
export const motionReduced = (): boolean => document.documentElement.classList.contains('q-rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const effects3d = (): boolean => !document.documentElement.classList.contains('q-no3d') && !motionReduced();

/** Apply the saved appearance preferences to <html>. Called at start-up and whenever they change. */
export function applyPrefs(): void {
  const h = document.documentElement;
  h.classList.toggle('q-rm', LS<number>(K_RMO, 0) === 1);
  h.classList.toggle('q-no3d', LS<number>(K_3D, 1) === 0);
}

interface Sec { id: string; label: string; desc: string; icon: string; panels: string[] }
const SECS: Sec[] = [
  { id: 'profile', label: 'Profile', desc: 'Your account, display name and leaderboard nickname.', icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>', panels: ['st-profile', 'st-lb'] },
  { id: 'appearance', label: 'Appearance', desc: 'Theme, motion and sound.', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 7.5h4.8M12 12h9M12 16.5h4.8"/>', panels: ['st-look', 'qs-motion', 'qsnd-set', 'qs-app'] },
  { id: 'experience', label: 'Experience', desc: 'Choose Student or Professional, then what you want to see first.', icon: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/>', panels: ['qs-exp', 'qs-pers', 'qs-goalp'] },
  { id: 'charts', label: 'Charts and trading', desc: 'Candle colors, indicators and paper-trade confirmation.', icon: '<path d="M7 4v3M7 15v5M17 4v5M17 17v3"/><rect x="4.5" y="7" width="5" height="8" rx="1"/><rect x="14.5" y="9" width="5" height="8" rx="1"/>', panels: ['st-charts', 'st-trade'] },
  { id: 'alerts', label: 'Price alerts', desc: 'Alerts you’ve set, and whether this device notifies you.', icon: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>', panels: ['qs-al', 'st-alerts'] },
  { id: 'updates', label: 'Updates', desc: 'Dashboard notices and research by email.', icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 7l8 6 8-6"/>', panels: ['qs-np', 'qs-mail'] },
  { id: 'data', label: 'Privacy and data', desc: 'What’s collected, where your data is kept, and how to export or delete it.', icon: '<path d="M12 3l8 3v5c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>', panels: ['qpv', 'st-data', 'qs-danger'] },
  { id: 'security', label: 'Security', desc: 'Your password and where you’re signed in.', icon: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', panels: ['qs-secp'] },
  { id: 'help', label: 'Help and feedback', desc: 'Common questions, and how to reach the people who build Quantera.', icon: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.7M12 16.6v.1"/>', panels: ['qs-contact', 'qs-faq'] },
  { id: 'about', label: 'About and legal', desc: 'Who we are, where the data comes from, and the terms that apply.', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.1"/>', panels: ['qs-aboutp', 'qs-legal'] },
];
const GROUPS: [string, string[]][] = [
  ['Account', ['profile']],
  ['Preferences', ['appearance', 'experience', 'charts']],
  ['Notifications', ['alerts', 'updates']],
  ['Privacy and security', ['data', 'security']],
  ['Support', ['help', 'about']],
];
// addresses used before the redesign
const OLD: Record<string, string> = { look: 'appearance', tools: 'charts', trade: 'charts', notify: 'updates', lb: 'profile', sec: 'security', privacy: 'data', legal: 'about', feedback: 'help' };
const find = (a?: string): string => { const s = OLD[a || ''] || a || ''; return SECS.some(x => x.id === s) ? s : ''; };
const ic = (d: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CHEV = ic('<path d="M9 6l6 6-6 6"/>');

const CSS = `
.qs{display:grid;grid-template-columns:200px minmax(0,1fr);gap:clamp(28px,4vw,56px);align-items:start;max-width:1060px}
.qs-nav{position:sticky;top:calc(var(--qtop,90px) + 20px);display:grid;gap:16px}
.qs-g{display:grid;gap:2px}
.qs-g>p{margin:0 0 4px;padding:0 10px;font-size:12px;font-weight:500;color:var(--mu)}
.qs-nav a{display:flex;gap:11px;align-items:center;min-height:34px;padding:6px 10px;border-radius:8px;color:var(--mu);text-decoration:none;font-weight:500;font-size:14px;line-height:1.3;transition:background var(--q-dur-fast,.12s),color var(--q-dur-fast,.12s)}
.qs-nav a svg{width:17px;height:17px;flex:none}
.qs-nav a .ch{display:none}
.qs-nav a:hover{background:rgba(var(--fgc),.045);color:var(--tx)}
.qs-nav a[aria-current]{background:rgba(var(--fgc),.085);color:var(--tx)}
.qs-nav a:focus-visible,.qs-back:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.st.qs-main{display:block;min-width:0;max-width:none}
.qs-main>section{display:grid;gap:16px;min-width:0}
.qs-main>section[hidden]{display:none}
.qs-h{margin:0;font:600 20px/1.3 Manrope,system-ui,sans-serif;letter-spacing:-.005em;color:var(--tx)}
.qs-h:focus{outline:none}
.qs-hd p{margin:4px 0 0;color:var(--mu);font-size:14px;line-height:1.5}
.qs-back{display:none;align-items:center;gap:4px;margin:0 0 12px;min-height:32px;font-size:14px;font-weight:600;color:var(--mu);text-decoration:none}
.qs-back svg{width:16px;height:16px;transform:rotate(180deg)}
.st.qs-main .pan{margin:0!important;padding:18px 22px!important;min-width:0}
.st.qs-main .pan>h3{margin:0 0 6px!important;font-size:15px!important}
.qs-main .qs-in{margin:0 0 4px;color:var(--mu);font-size:13.5px;line-height:1.55}
/* one row pattern: what it is on the left, its control on the right */
.st.qs-main .row,.qs-opt{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:13px 0;border-top:1px solid var(--ln);margin:0}
.st.qs-main .pan>h3+.row,.pan>h3+.qs-opt,.st.qs-main .pan>:is(.row,.qs-opt):last-child{padding-bottom:13px}
.st.qs-main .pan>:is(.row,.qs-opt):first-of-type{border-top:0}
.st.qs-main .pan>h3+:is(.row,.qs-opt),.qs-main .qs-in+:is(.row,.qs-opt){border-top:0}
.st.qs-main .pan>:last-child{margin-bottom:0}.st.qs-main .pan>:is(.row,.qs-opt):last-child{padding-bottom:4px}
.st.qs-main .row b,.qs-opt b{display:block;font-size:14px;font-weight:600;color:var(--tx)}
.st.qs-main .row small,.qs-opt small{display:block;margin-top:2px;color:var(--mu);font-size:13px;line-height:1.5;max-width:62ch}
.st.qs-main .row>:last-child{flex:none}
.st.qs-main .row>.qs-act{display:flex;gap:8px;flex-wrap:wrap}
.st.qs-main .row .btn,.qs-main .qs-act .btn{margin:0!important}
.st.qs-main .row>.av+div{flex:1}
.qs-opt{cursor:pointer}.qs-opt>span{min-width:0;flex:1}
.qs-opt input[type=checkbox]{order:2;appearance:none;-webkit-appearance:none;position:relative;flex:none;width:40px;height:24px;margin:0;border-radius:999px;border:1px solid var(--mu);background:transparent;cursor:pointer;transition:background var(--q-dur-fast,.12s),border-color var(--q-dur-fast,.12s)}
.qs-opt input[type=checkbox]::before{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:var(--mu);transition:transform var(--q-dur-fast,.12s)}
.qs-opt input[type=checkbox]:checked{background:var(--ac);border-color:var(--ac)}
.qs-opt input[type=checkbox]:checked::before{transform:translateX(16px);background:var(--s1)}
.qs-opt input[type=checkbox]:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.qs-opt input[type=checkbox]:disabled{opacity:.5;cursor:default}
@media(forced-colors:active){.qs-opt input[type=checkbox]{appearance:auto;-webkit-appearance:auto;width:18px;height:18px}.qs-opt input[type=checkbox]::before{display:none}}
.qs-opt select{flex:none;max-width:300px;font:inherit;font-size:13.5px}
.st.qs-main .pan:has(>h3+:is(.row,.qs-opt):last-child)>h3,.st.qs-main .pan:has(>h3+div>.row:only-child)>h3{position:absolute;width:1px;height:1px;margin:0!important;overflow:hidden;clip-path:inset(50%);white-space:nowrap} /* one row: its label is the title */
.st.qs-main .pan{position:relative}.st.qs-main .pan:has(>h3+:is(.row,.qs-opt):last-child),.st.qs-main .pan:has(>h3+div>.row:only-child){padding:8px 22px!important}
.st.qs-main .pan:has(>h3+:is(.row,.qs-opt):last-child)>:last-child{padding-bottom:13px}.qs-danger .row{border-top:0!important}
#qs-pers .src{margin:12px 0 0;color:var(--mu);font-size:13px;line-height:1.55}#qs-pers select{max-width:340px}#qs-pers label{margin-top:8px}
.st.qs-main #qs-secrows .row:first-child{border-top:0}
.qs-main .qh-nl h3{font:600 15px/1.3 Manrope,system-ui,sans-serif!important}.qs-main .qh-nl p{font-size:13.5px;line-height:1.55}
.qs-foot{margin:10px 0 0;color:var(--mu);font-size:13px;line-height:1.55}
.qs-msg{min-height:1.2em;margin:4px 0 0;font-size:13px;color:var(--mu)}.qs-msg:empty{display:none}
.st.qs-main .qs-danger{border:1px solid rgba(var(--dnc),.4)!important}.qs-danger h3{color:var(--q-dn-ink,var(--dn))}
.qs-lk{list-style:none;margin:0;padding:0}
.qs-lk li+li{border-top:1px solid var(--ln)}
.qs-lk a{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 0;color:var(--tx);text-decoration:none}
.qs-lk a b{display:block;font-size:14px;font-weight:600}.qs-lk a small{display:block;margin-top:2px;color:var(--mu);font-size:13px;line-height:1.5}
.qs-lk a svg{width:16px;height:16px;flex:none;color:var(--mu);transition:transform var(--q-dur-fast,.12s)}
.qs-lk a:hover b{color:var(--ac)}.qs-lk a:hover svg{transform:translateX(2px)}
.qs-main .faq{max-width:none;padding:18px 22px!important}.qs-main .faq summary{font-size:14.5px;padding:13px 32px 13px 0}.qs-main .faq details p{font-size:14px;margin-bottom:14px}
.qs-main .qh-nl{display:block;border:0;border-radius:0;padding:0;background:none}.qs-main .qh-nl form{margin-top:10px;max-width:560px}
@media(max-width:900px){
 .qs{display:block}
 .qs[data-view=list] .qs-main,.qs[data-view=one] .qs-nav{display:none}
 .qs[data-view=one] .qs-back{display:inline-flex}
 .qs-nav{position:static}
 .qs-g{gap:0;background:var(--s1);border:1px solid var(--ln);border-radius:14px;overflow:hidden}
 .qs-g>p{padding:12px 16px 4px;margin:0}
 .qs-nav a{min-height:48px;padding:12px 16px;border-radius:0;font-size:15px;color:var(--tx)}
 .qs-nav a .ch{display:block;margin-left:auto;width:16px;height:16px;color:var(--mu)}
 .qs-nav a[aria-current]{background:none;font-weight:500}.qs-nav a[aria-current] svg{color:inherit}
 .qs-nav a:focus-visible{outline-offset:-3px}
}
@media(max-width:640px){
 .st.qs-main .pan,.qs-main .faq{padding:16px!important}
 .st.qs-main .row{flex-direction:column;align-items:stretch;gap:10px}
 .st.qs-main .row>.btn{align-self:flex-start}
 .qs-opt:has(select){flex-direction:column;align-items:stretch;gap:10px}.qs-opt select{max-width:none;width:100%}
}
html.q-rm *,html.q-rm *::before,html.q-rm *::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}
html.q-rm{--q-dur-fast:0ms;--q-dur-base:0ms;--q-dur-slow:0ms;--q-lift:0px;--q-press:0px}
html.q-no3d{--q-lift:0px;--q-press:0px}
html.q-no3d [data-qds-magnetic]{transform:none!important}
`;

const pan = (id: string, title: string, body: string, cls = ''): string => `<div class="pan ${cls}" id="${id}"><h3>${title}</h3>${body}</div>`;
const links = (l: [string, string, string][]): string => `<ul class="qs-lk">${l.map(([h, t, d]) => `<li><a href="${h}"><span><b>${t}</b><small>${d}</small></span>${CHEV}</a></li>`).join('')}</ul>`;

interface Alert { sym: string; op: string; px: number; fired?: unknown; sid?: unknown }
function alertsPanel(): string {
  const A = LS<Alert[]>('q_al', []);
  return pan('qs-al', 'Your alerts', A.length
    ? A.map((a, i) => `<div class="row"><div><b>${esc(a.sym)} ${a.op === '>' ? 'rises to' : 'falls to'} ${esc(fmt(a.px))}</b><small>${a.fired ? 'Triggered' : a.sid ? 'Active, also when Quantera is closed' : 'Active while Quantera is open'}</small></div><button type="button" class="btn" data-al="${i}" aria-label="Remove the ${esc(a.sym)} alert">Remove</button></div>`).join('')
    : '<p class="qs-in">You haven’t set any price alerts. Open a company’s chart on the <a class="qlink" href="#/trade">Trade page</a> and choose a price to be told about.</p>');
}

function extras(): string {
  const signed = !!(typeof QAUTH !== 'undefined' && QAUTH.user);
  const device = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return pan('qs-motion', 'Motion and effects', `
    <label class="qs-opt"><input type="checkbox" id="qs-rmo" ${LS<number>(K_RMO, 0) === 1 ? 'checked' : ''}><span><b>Reduce motion</b><small>Turns off page transitions, count-ups and other movement. ${device ? 'Your device already asks for reduced motion, so movement is off now.' : 'If your device asks for reduced motion, that’s always respected too.'}</small></span></label>
    <label class="qs-opt"><input type="checkbox" id="qs-3d" ${LS<number>(K_3D, 1) !== 0 ? 'checked' : ''}><span><b>3D effects</b><small>Depth, lift on hover and moving 3D scenes. Off gives a flat, still version of the same pages.</small></span></label>`)
    + pan('qs-app', 'App', '')
    + pan('qs-exp', 'Experience mode', '')
    + `<div class="pan qx-pf" id="qs-pers"><h3>${MODE() === 'simple' ? 'Learning preferences' : 'Research preferences'}</h3><div id="qs-persb"></div></div>`
    + alertsPanel()
    + '<div class="pan" id="qs-mail"></div>'
    + pan('qs-secp', 'Sign-in and sessions', signed ? `<div id="qs-secrows"></div>
    <div class="row"><div><b>Sign out everywhere</b><small>Ends every session on every device and browser, including this one. You’ll need to sign in again.</small></div><button class="btn" id="qs-glob" type="button">Sign out everywhere</button></div>
    <p class="qs-msg" id="qs-globm" role="status"></p>
    <p class="qs-foot">Two-step verification and a list of signed-in devices aren’t available yet.</p>`
      : '<div class="row"><div><b>You’re not signed in</b><small>Sign in to change your password or sign out of other devices.</small></div><button type="button" class="btn" onclick="ACCT_(\'in\')">Log in</button></div>')
    + (signed ? pan('qs-danger', 'Delete account', '<div id="qs-delrow"></div>', 'qs-danger') : '')
    + pan('qs-contact', 'Contact us', `
    <div class="row"><div><b>Send feedback</b><small>Report a problem, suggest something or ask a question. Add your email if you’d like a reply.</small></div><button type="button" class="btn" data-fb="other">Send feedback</button></div>
    <div class="row"><div><b>Report a wrong number</b><small>Tell us which figure and where you saw the right one. We check it against the source.</small></div><button type="button" class="btn" data-fb="data">Report a number</button></div>
    <div class="row"><div><b>Email</b><small>For privacy requests, corrections to our research and everything else.</small></div><a class="qlink" href="mailto:quantera.org@gmail.com">quantera.org@gmail.com</a></div>`)
    + `<div class="pan faq" id="qs-faq"><h3>Common questions</h3>${QFAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`
    + pan('qs-aboutp', 'About Quantera', links([
      ['#/about', 'About Quantera Research', 'Why we started and what we’re building.'],
      ['#/about/founders', 'Our founders', 'Aarav and Aryan Gupta, twin brothers and students.'],
      ['/methodology', 'Data sources and methodology', 'Who supplies each kind of data, how delayed it can be, and how we research.'],
    ]))
    + pan('qs-legal', 'Legal', links([
      ['/terms', 'Terms of use', 'The rules for using Quantera.'],
      ['/terms#advice', 'Investment disclaimer', 'Quantera is for education and research. It isn’t investment advice.'],
      ['/privacy', 'Privacy policy', 'What’s collected, why, and your rights.'],
      ['/cookies', 'Cookies and storage', 'What’s kept in your browser.'],
      ['/accessibility', 'Accessibility', 'What we support, known limitations and how to report a problem.'],
    ]));
}

/** Move a row (found by the label in its <b>) into another panel, keeping its handlers. */
function moveRow(from: Element | null, label: string, to: Element | null): void {
  if (!from || !to) return;
  const row = [...from.querySelectorAll('.row')].find(r => (r.querySelector('b')?.textContent || '').trim() === label);
  if (row) to.appendChild(row);
}

let busy = false;
function place(m: HTMLElement): void {
  const main = m.querySelector<HTMLElement>('.qs-main'); if (!main || busy) return;
  busy = true;
  for (const s of SECS) { // keeps the listed order
    const host = main.querySelector<HTMLElement>('#qs-' + s.id)!;
    for (const id of s.panels) { const p = document.getElementById(id); if (p) host.appendChild(p); }
  }
  // a panel added by another module that isn't listed above: keep it reachable rather than dropping it
  m.querySelectorAll<HTMLElement>(':scope > .pan, .body > .pan, .qs-main > .pan').forEach(p => main.querySelector('#qs-experience')!.appendChild(p));
  busy = false;
}

/** Show one section. `list` is the narrow-screen list of sections (#/settings with nothing after it). */
function show(root: HTMLElement, id: string, o: { list?: boolean; focus?: boolean } = {}): void {
  root.dataset.view = o.list ? 'list' : 'one';
  root.querySelectorAll<HTMLElement>('.qs-main>section').forEach(s => { s.hidden = s.id !== 'qs-' + id; });
  root.querySelectorAll<HTMLElement>('.qs-nav a').forEach(a => { if (a.dataset.qs === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const s = SECS.find(x => x.id === id)!;
  setTimeout(() => { if (root.isConnected) document.title = `${o.list ? '' : s.label + ' · '}Settings | Quantera`; }, 30);
  if (o.focus) root.querySelector<HTMLElement>(`#qs-${id}-h`)?.focus({ preventScroll: true });
}

function layout(sec?: string): void {
  const m = document.getElementById('m'), st = m?.querySelector<HTMLElement>('.st'); if (!m || !st || m.querySelector('.qs')) return;
  if (!document.getElementById('qs-css')) document.head.insertAdjacentHTML('beforeend', `<style id="qs-css">${CSS}</style>`);
  const root = document.createElement('div'); root.className = 'qs';
  root.innerHTML = `<div class="qs-nav" role="navigation" aria-label="Settings">${GROUPS.map(([g, ids], i) => `<div class="qs-g" role="group" aria-labelledby="qs-g${i}"><p id="qs-g${i}">${g}</p>${ids.map(id => { const s = SECS.find(x => x.id === id)!; return `<a href="#/settings/${id}" data-qs="${id}">${ic(s.icon)}<span>${s.label}</span>${CHEV.replace('<svg', '<svg class="ch"')}</a>`; }).join('')}</div>`).join('')}</div>`;
  st.before(root); root.appendChild(st); st.classList.add('qs-main');
  // a div with role=heading, not <h2>: the router (app.js) removes a page's first <h2>, taking it for a duplicate title
  st.insertAdjacentHTML('afterbegin', SECS.map(s => `<section id="qs-${s.id}" aria-labelledby="qs-${s.id}-h" hidden><div class="qs-hd"><a class="qs-back" href="#/settings">${CHEV}All settings</a><div class="qs-h" role="heading" aria-level="2" id="qs-${s.id}-h" tabindex="-1">${s.label}</div><p>${s.desc}</p></div></section>`).join(''));
  st.insertAdjacentHTML('beforeend', extras());
  const $ = <T extends HTMLElement>(q: string) => st.querySelector<T>(q);
  const prof = $('#st-profile'), look = $('#st-look');
  moveRow(prof, 'Password', $('#qs-secrows'));
  moveRow(prof, 'Log out', $('#qs-secrows'));
  moveRow(prof, 'Delete account', $('#qs-delrow'));
  moveRow(look, 'Experience', $('#qs-exp'));
  moveRow(look, 'Install the app', $('#qs-app'));
  if (!$('#qs-app .row')) $('#qs-app')?.remove(); // already installed, or this browser can't install
  const rename = (q: string, t: string) => { const h = $(q + ' > h3'); if (h) h.textContent = t; };
  rename('#st-profile', 'Account'); rename('#st-look', 'Theme'); rename('#st-alerts', 'Notifications on this device');
  const ml = $('#qs-exp .row b'); if (ml) ml.textContent = 'Experience mode';
  $('#st-profile .btn.p')?.parentElement?.classList.add('qs-act');
  place(m);
  wire(root);
  const id = find(sec);
  show(root, id || 'profile', { list: !id });
  // other modules add their panels a little later (Privacy, Sounds, Updates): put them in place as they arrive
  const mo = new MutationObserver(() => place(m));
  mo.observe(m, { childList: true, subtree: false });
  const body = root.parentElement; if (body && body !== m) mo.observe(body, { childList: true });
  const stop = () => { mo.disconnect(); removeEventListener('hashchange', stop); };
  addEventListener('hashchange', stop);
}

function wire(root: HTMLElement): void {
  root.addEventListener('click', e => {
    const t = e.target as HTMLElement, a = t.closest<HTMLAnchorElement>('.qs-nav a,.qs-back');
    if (a) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      // Change the address without a full re-render, so the menu keeps its place. Back and Forward still go through the router.
      e.preventDefault();
      const id = a.dataset.qs || '', from = root.querySelector<HTMLElement>('.qs-nav a[aria-current]')?.dataset.qs || 'profile';
      if (location.hash !== a.getAttribute('href')) history.pushState(null, '', a.getAttribute('href')!);
      show(root, id || from, { list: !id, focus: !!id });
      if (!id) root.querySelector<HTMLElement>(`.qs-nav a[data-qs="${from}"]`)?.focus({ preventScroll: true });
      const top = root.getBoundingClientRect().top - 110; if (top < 0) scrollBy(0, top);
      if (id) track('settings_nav_' + id);
      return;
    }
    const al = t.closest<HTMLElement>('[data-al]');
    if (al) (window as unknown as { MEALD_: (i: number) => void }).MEALD_(+al.dataset.al!); // removes it here and on the server, then re-renders
  });
  const pers = root.querySelector<HTMLElement>('#qs-persb'); if (pers) void mountPersonalize(pers, MODE() !== 'simple');
  const mail = root.querySelector<HTMLElement>('#qs-mail'); if (mail) newsletterForm(mail, 'settings');
  const rmo = root.querySelector<HTMLInputElement>('#qs-rmo'), d3 = root.querySelector<HTMLInputElement>('#qs-3d');
  if (rmo) rmo.onchange = () => { SS(K_RMO, rmo.checked ? 1 : 0); applyPrefs(); qtoast(rmo.checked ? 'Motion reduced.' : 'Motion follows your device setting.'); };
  if (d3) d3.onchange = () => { SS(K_3D, d3.checked ? 1 : 0); applyPrefs(); qtoast(d3.checked ? '3D effects on.' : '3D effects off.'); };
  const glob = root.querySelector<HTMLButtonElement>('#qs-glob'), msg = root.querySelector<HTMLElement>('#qs-globm');
  if (glob && msg) glob.onclick = async () => {
    if (glob.dataset.armed !== '1') { glob.dataset.armed = '1'; glob.textContent = 'Confirm: sign out everywhere'; msg.textContent = 'Press again to confirm. This also signs you out here.'; setTimeout(() => { if (glob.isConnected) { glob.dataset.armed = ''; glob.textContent = 'Sign out everywhere'; msg.textContent = ''; } }, 8000); return; }
    glob.disabled = true; msg.textContent = 'Signing out everywhere…';
    const tk = await aTok().catch(() => null);
    if (!tk) { msg.textContent = 'Please sign in again, then try once more.'; glob.disabled = false; return; }
    await cloudPush().catch(() => { /* saved on this device anyway */ });
    const r = await aFetch('/auth/v1/logout?scope=global', {}, tk).catch(() => null);
    if (!r || !r.ok) { msg.textContent = 'That didn’t work. Please try again.'; glob.disabled = false; glob.dataset.armed = ''; glob.textContent = 'Sign out everywhere'; return; }
    track('logout_global'); aSet(null); acctBtn(); go('#/'); setTimeout(() => qtoast('Signed out on every device.'), 300);
  };
}

export function initSettings(): void {
  applyPrefs();
  SYNC.push(K_RMO, K_3D);
  const orig = PAGES.settings;
  if (typeof orig !== 'function') return;
  HUB.settings = 'settings'; // highlights Settings in the side menu
  TT.settings = ['Settings', 'Your account, preferences and privacy.'];
  PAGES.settings = (sec?: string) => { orig(''); try { layout(sec); } catch (e) { console.warn('settings layout', e); } };
}
