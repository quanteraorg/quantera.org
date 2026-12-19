// Settings in two panes (Remap Phase 3): a pill menu on the left, grouped sections on the right.
// It rearranges the panels app.js (PAGES.settings) and other modules already render. It doesn't rebuild them,
// so every existing control keeps its own handler and behaviour (export, delete account, password, alerts...).
// It adds only:
//   - Appearance: reduce motion (on top of the device setting) and 3D effects on/off; sounds now default to off.
//   - Security: password change and log out (moved here), plus "Sign out everywhere", which revokes every session via
//     Supabase Auth's logout endpoint with scope=global. A list of active sessions isn't offered: Supabase Auth has
//     no browser endpoint for it with the publishable key, so it's left out (see docs/settings.md).
//   - Delete account sits in its own card; its existing confirm step (type DELETE) is unchanged.
//   - About and legal: links only. No legal or privacy wording is changed.

declare function aFetch(path: string, body: unknown, tok?: string, method?: string): Promise<{ ok: boolean; status: number; j: { msg?: string; error_description?: string } }>;
declare function aTok(): Promise<string | null>;
declare function aSet(s: unknown): void;
declare function acctBtn(): void;
declare function cloudPush(): Promise<unknown>;
declare const QAUTH: { user: { id: string; email: string } | null };

export const K_RMO = 'q_rmo', K_3D = 'q_3d';
export const motionReduced = (): boolean => document.documentElement.classList.contains('q-rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const effects3d = (): boolean => !document.documentElement.classList.contains('q-no3d') && !motionReduced();

/** Apply the saved appearance preferences to <html>. Called at start-up and whenever they change. */
export function applyPrefs(): void {
  const h = document.documentElement;
  h.classList.toggle('q-rm', LS<number>(K_RMO, 0) === 1);
  h.classList.toggle('q-no3d', LS<number>(K_3D, 1) === 0);
}

interface Sec { id: string; label: string; icon: string; panels: string[] }
const SECS: Sec[] = [
  { id: 'qs-profile', label: 'Profile', icon: '◉', panels: ['st-profile', 'st-lb'] },
  { id: 'qs-look', label: 'Appearance', icon: '◐', panels: ['st-look', 'qs-motion', 'qsnd-set'] },
  { id: 'qs-tools', label: 'Charts and trading', icon: '▦', panels: ['st-charts', 'st-trade'] },
  { id: 'qs-notify', label: 'Notifications', icon: '◔', panels: ['qs-np', 'st-alerts'] },
  { id: 'qs-data', label: 'Privacy and data', icon: '▤', panels: ['st-data', 'qpv', 'qs-danger'] },
  { id: 'qs-sec', label: 'Security', icon: '⚿', panels: ['qs-security'] },
  { id: 'qs-about', label: 'About and legal', icon: 'ⓘ', panels: ['qs-legal'] },
];
// sections reachable by the old #/settings/<x> links (app.js scrolls to #st-<x>)
const OLD: Record<string, string> = { profile: 'qs-profile', look: 'qs-look', charts: 'qs-tools', trade: 'qs-tools', alerts: 'qs-notify', lb: 'qs-profile', data: 'qs-data' };

const CSS = `
.qs{display:grid;grid-template-columns:240px minmax(0,1fr);gap:28px;align-items:start;max-width:1120px}
.qs-nav{position:sticky;top:96px;display:grid;gap:4px;padding:10px;border-radius:var(--q-r-card,28px);background:var(--q-dock);box-shadow:var(--q-shadow-3,none)}
.qs-nav a{display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:999px;color:var(--q-dock-ink-2);text-decoration:none;font-weight:600;font-size:14px}
.qs-nav a:hover{background:rgba(255,255,255,.08)}
.qs-nav a[aria-current=true]{background:rgba(255,255,255,.14);color:var(--q-dock-ink)}
.qs-nav a:focus-visible{outline:3px solid var(--q-gold);outline-offset:2px}
.qs-nav i{font-style:normal;width:18px;text-align:center;opacity:.85}
.qs-main{display:grid;gap:34px;min-width:0;max-width:none}
.qs-main section{display:grid;gap:14px;scroll-margin-top:96px}
.qs-main .pan{margin:0!important}
.qs-crumb{margin:0 0 16px;font:500 11px/1 var(--q-font-mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--q-ink-2,var(--mu))}
.qs-danger{border:1px solid rgba(var(--dnc),.45)!important}
.qs-danger h3{color:var(--q-dn-ink,var(--dn))}
.qs-opt{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--ln)}
.qs-opt:first-of-type{border-top:0}
.qs-opt input{margin-top:3px;width:18px;height:18px;flex:none}
.qs-opt small{display:block;color:var(--mu);font-size:13px;line-height:1.5;margin-top:2px}
.qs-links{display:flex;flex-wrap:wrap;gap:8px 18px}
.qs-msg{min-height:1.2em;font-size:13px;color:var(--mu)}
@media(max-width:900px){.qs{grid-template-columns:1fr}.qs-nav{position:static;display:flex;overflow-x:auto;border-radius:999px}.qs-nav a{white-space:nowrap}}
html.q-rm *,html.q-rm *::before,html.q-rm *::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}
html.q-rm{--q-dur-fast:0ms;--q-dur-base:0ms;--q-dur-slow:0ms;--q-lift:0px;--q-press:0px}
html.q-no3d{--q-lift:0px;--q-press:0px}
html.q-no3d [data-qds-magnetic]{transform:none!important}
`;

const pan = (id: string, title: string, body: string, cls = ''): string => `<div class="pan ${cls}" id="${id}"><h3>${title}</h3>${body}</div>`;

function extras(): string {
  const signed = !!(typeof QAUTH !== 'undefined' && QAUTH.user);
  const motion = pan('qs-motion', 'Motion and effects', `
    <label class="qs-opt"><input type="checkbox" id="qs-rmo" ${LS<number>(K_RMO, 0) === 1 ? 'checked' : ''}><span><b>Reduce motion</b><small>Turns off page transitions, count-ups and other movement. Your device’s reduced-motion setting is always respected as well${matchMedia('(prefers-reduced-motion: reduce)').matches ? ', and it’s on now' : ''}.</small></span></label>
    <label class="qs-opt"><input type="checkbox" id="qs-3d" ${LS<number>(K_3D, 1) !== 0 ? 'checked' : ''}><span><b>3D effects</b><small>Depth, lift on hover and moving 3D scenes. Off gives a flat, still version of the same pages.</small></span></label>`);
  const security = pan('qs-security', 'Security', signed ? `<div id="qs-secrows"></div>
    <div class="row"><div><b>Sign out everywhere</b><small>Ends every session on every device and browser, including this one. You’ll need to sign in again.</small></div><button class="btn" id="qs-glob" type="button" style="margin:0">Sign out everywhere</button></div>
    <p class="qs-msg" id="qs-globm" role="status"></p>
    <p class="mu" style="font-size:13px;margin:0">A list of the devices you’re signed in on isn’t available yet.</p>`
    : '<p class="mu" style="margin:0">Sign in to change your password or sign out of other devices.</p>');
  const danger = signed ? pan('qs-danger', 'Delete account', '<div id="qs-delrow"></div>', 'qs-danger') : '';
  const legal = pan('qs-legal', 'About and legal', `<div class="qs-links"><a href="/about">About Quantera</a><a href="/privacy">Privacy policy</a><a href="/cookies">Cookies and storage</a><a href="/terms">Terms of use</a><a href="/accessibility">Accessibility</a></div>`);
  return motion + security + danger + legal;
}

/** Move a row out of the profile panel (by the label in its <b>) into a new host, keeping its handlers. */
function moveRow(from: Element, label: string, to: Element | null): void {
  if (!to) return;
  const row = [...from.querySelectorAll('.row')].find(r => (r.querySelector('b')?.textContent || '').trim() === label);
  if (row) to.appendChild(row);
}

let busy = false;
function place(m: HTMLElement): void {
  const main = m.querySelector<HTMLElement>('.qs-main'); if (!main || busy) return;
  busy = true;
  for (const s of SECS) {
    const host = main.querySelector<HTMLElement>('#' + s.id)!;
    for (const id of s.panels) { const p = document.getElementById(id); if (p) { host.appendChild(p); p.querySelector(':scope > h3')?.setAttribute('aria-level', '2'); } } // keeps the listed order; panel titles sit right under the page h1
  }
  // any panel added later by another module that we don't know: keep it, under Profile's neighbours
  m.querySelectorAll<HTMLElement>(':scope > .pan, .st > .pan').forEach(p => main.querySelector('#qs-tools')!.appendChild(p));
  for (const s of SECS) { const host = main.querySelector<HTMLElement>('#' + s.id)!; host.hidden = !host.querySelector('.pan'); }
  busy = false;
}

function layout(sec?: string): void {
  const m = document.getElementById('m'); const st = m?.querySelector('.st'); if (!m || !st || m.querySelector('.qs')) return;
  if (!document.getElementById('qs-css')) document.head.insertAdjacentHTML('beforeend', `<style id="qs-css">${CSS}</style>`);
  const shell = document.createElement('div');
  shell.className = 'qs-head';
  shell.innerHTML = `<p class="qs-crumb">Quantera / Settings</p>
    <div class="qs"><div class="qs-nav" role="navigation" aria-label="Settings sections">${SECS.map(s => `<a href="#/settings" data-qs="${s.id}"><i aria-hidden="true">${s.icon}</i>${s.label}</a>`).join('')}</div>
    <div class="qs-main st">${SECS.map(s => `<section id="${s.id}" aria-label="${s.label}"></section>`).join('')}</div></div>`;
  st.before(shell);
  const main = shell.querySelector<HTMLElement>('.qs-main')!;
  main.insertAdjacentHTML('beforeend', `<div hidden id="qs-stage">${extras()}</div>`);
  const stage = main.querySelector('#qs-stage')!;
  const prof = document.getElementById('st-profile');
  if (prof) {
    moveRow(prof, 'Password', stage.querySelector('#qs-secrows'));
    moveRow(prof, 'Log out', stage.querySelector('#qs-secrows'));
    moveRow(prof, 'Delete account', stage.querySelector('#qs-delrow'));
  }
  place(m);
  stage.remove(); st.remove();
  wire(shell);
  const target = sec && (OLD[sec] || (SECS.some(s => s.id === 'qs-' + sec) ? 'qs-' + sec : ''));
  if (target) setTimeout(() => go2(shell, target, false), 60);
  // other modules add their panels a little later (Privacy, Sounds...): put them in place as they arrive
  const mo = new MutationObserver(() => place(m));
  mo.observe(m, { childList: true, subtree: false });
  const stop = () => { mo.disconnect(); removeEventListener('hashchange', stop); };
  addEventListener('hashchange', stop);
}

function go2(root: HTMLElement, id: string, focus: boolean): void {
  const el = root.querySelector<HTMLElement>('#' + id); if (!el) return;
  root.querySelectorAll<HTMLElement>('.qs-nav a').forEach(a => a.setAttribute('aria-current', String(a.dataset.qs === id)));
  el.scrollIntoView({ behavior: motionReduced() ? 'auto' : 'smooth', block: 'start' });
  if (focus) { const h = el.querySelector<HTMLElement>('h3'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
}

function wire(root: HTMLElement): void {
  root.querySelectorAll<HTMLAnchorElement>('.qs-nav a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); go2(root, a.dataset.qs!, true); track('settings_nav_' + a.dataset.qs); }));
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
  PAGES.settings = (sec?: string) => { orig(sec); try { layout(sec); } catch (e) { console.warn('settings layout', e); } };
}
