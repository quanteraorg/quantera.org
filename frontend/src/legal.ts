// Privacy choices and accessibility basics:
// - a privacy choice in Settings (no ads; Google Analytics only if accepted; anonymous statistics and error reports can be turned off), with links to every policy
// - a "Skip to content" link, keyboard access for click-only links, and text labels for charts drawn on <canvas>
// The choice itself is read in index.html (window.QPRIV / QSTATS) before analytics or error reporting load.

declare global { interface Window { QPRIV?: () => 'all' | 'essential'; QSTATS?: () => boolean; QSIG?: () => boolean; QLOADSENTRY?: () => void; QLOADVA?: () => void; QSENTRYLOADED?: number; QVALOADED?: number; Sentry?: any; va?: any; QGA?: { allowed: () => boolean; set: (v: 'yes' | 'no') => void } } }

const CSS = `
.qskip{position:fixed;left:-9999px;top:12px;z-index:200;padding:10px 14px;border-radius:10px;background:var(--ac);color:#111;font-weight:600;text-decoration:none}
.qskip:focus{left:12px}
.qlink{background:none;border:0;padding:0;font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.qagree{display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.45;margin:12px 0 0;color:var(--tx)}
.qagree input{margin:2px 0 0;width:16px;height:16px;flex:none;accent-color:var(--ac)}
.qpv .opt{display:flex;gap:10px;align-items:flex-start;margin:10px 0;line-height:1.5}.qpv .opt input{margin-top:4px;accent-color:var(--ac)}
.qpv .links{display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;font-size:13.5px}`;

const get = (): 'all' | 'essential' => (window.QPRIV ? window.QPRIV() : 'all');
const gpc = () => (window.QSIG ? window.QSIG() : (navigator as any).globalPrivacyControl === true || navigator.doNotTrack === '1');
let stoppedThisVisit = false; // turned off after the trackers had loaded: they can only restart on the next page load

/** Saves the choice and applies it now. Returns the message to show, which says plainly when a reload is needed. */
function choose(v: 'all' | 'essential'): string {
  SS('q_priv', v);
  if (v === 'essential') {
    if (window.QSENTRYLOADED || window.QVALOADED) stoppedThisVisit = true;
    try { window.Sentry?.close?.(); } catch { /* not loaded */ }
    window.QGA?.set('no'); // turning statistics off turns Google Analytics off too
    window.va = () => {}; // Vercel Web Analytics: drop anything queued from now on
    return 'Anonymous statistics and error reports are off.';
  }
  if (stoppedThisVisit) return 'Anonymous statistics and error reports will be back on from the next time a page loads.';
  try { window.QLOADSENTRY?.(); window.QLOADVA?.(); } catch { /* loaders missing on old pages */ }
  return 'Anonymous statistics and error reports are on.';
}

function settingsPanel(): void {
  if (!/^#\/settings/.test(location.hash) || document.getElementById('qpv')) return;
  const m = document.getElementById('m'); if (!m || !m.firstElementChild) return;
  const p = document.createElement('div'); p.id = 'qpv'; p.className = 'pan qpv'; p.style.marginTop = '14px';
  const v = get();
  p.innerHTML = `<h3 style="margin:0 0 4px">Privacy</h3>
    <p class="mu" style="margin:0 0 6px;font-size:13.5px">Quantera shows no ads, and sets no cookies unless you accept Google Analytics. Your watchlist, paper trades and settings stay in this browser unless you create an account.</p>
    <label class="opt"><input type="checkbox" id="qpvs" ${v === 'all' ? 'checked' : ''} ${gpc() ? 'disabled aria-describedby="qpvsig"' : ''}><span><b>Anonymous statistics and error reports</b><br><span class="mu" style="font-size:13px">Page-view counts (Vercel Web Analytics, no cookies), which features are used (no name or email attached), and reports when a page breaks (Sentry). ${gpc() ? '<span id="qpvsig">Your browser sends a privacy signal (Global Privacy Control or Do Not Track), so these are off and stay off while it is on. To change this, turn the signal off in your browser settings.</span>' : ''}</span></span></label>
    <label class="opt"><input type="checkbox" id="qpvg" ${window.QGA?.allowed() ? 'checked' : ''} ${gpc() ? 'disabled aria-describedby="qpvsig"' : ''}><span><b>Google Analytics</b><br><span class="mu" style="font-size:13px">Uses cookies to count visits, returning visitors and where they come from. Off unless you accept it. No advertising features.</span></span></label>
    <div class="links"><a href="/privacy">Privacy policy</a><a href="/cookies">Cookies and storage</a><a href="/terms">Terms of use</a><a href="/accessibility">Accessibility</a></div>`;
  m.appendChild(p);
  const ga = p.querySelector('#qpvg') as HTMLInputElement;
  (p.querySelector('#qpvs') as HTMLInputElement).onchange = e => { qtoast(choose((e.target as HTMLInputElement).checked ? 'all' : 'essential')); ga.checked = !!window.QGA?.allowed(); };
  ga.onchange = () => { window.QGA?.set(ga.checked ? 'yes' : 'no'); ga.checked = !!window.QGA?.allowed(); qtoast(ga.checked ? 'Google Analytics is on.' : 'Google Analytics is off and its cookies are deleted.'); };
}

function a11y(root: ParentNode): void {
  // Links that only have a click handler can't be reached with the keyboard; make them behave like buttons.
  root.querySelectorAll<HTMLAnchorElement>('a[onclick]:not([href]):not([tabindex]), a[id]:not([href]):not([tabindex])').forEach(a => {
    a.tabIndex = 0; if (!a.getAttribute('role')) a.setAttribute('role', 'button');
    a.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.click(); } });
  });
  // Charts are drawn on <canvas>; give each a text label naming what it shows.
  root.querySelectorAll<HTMLCanvasElement>('#m canvas:not([aria-label]):not([aria-hidden])').forEach(c => {
    const r = c.getBoundingClientRect();
    if (r.width < 80 || r.height < 40) { c.setAttribute('aria-hidden', 'true'); return; }
    const sym = /^#\/(?:asset|trade|report|valuation)\/([^/]+)/.exec(location.hash);
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', sym ? `Price chart for ${decodeURIComponent(sym[1]).toUpperCase()}. The figures shown beside the chart give the same information as text.` : 'Chart. The figures shown beside it give the same information as text.');
  });
}

export function initLegal(): void {
  document.head.insertAdjacentHTML('beforeend', `<style id="qlegal-css">${CSS}</style>`);
  const m = document.getElementById('m');
  if (m) { if (!m.hasAttribute('tabindex')) m.tabIndex = -1; }
  const skip = document.createElement('a'); skip.className = 'qskip'; skip.href = '#m'; skip.textContent = 'Skip to content';
  skip.onclick = e => { e.preventDefault(); const t = document.getElementById('m'); if (t) { t.focus(); t.scrollIntoView(); } };
  document.body.insertBefore(skip, document.body.firstChild);
  let t = 0;
  const run = () => { clearTimeout(t); t = window.setTimeout(() => { settingsPanel(); a11y(document); }, 120); };
  new MutationObserver(run).observe(document.body, { childList: true, subtree: true });
  run();
  // The only notice is the small Google Analytics question (public/ga.js). Every choice also lives in Settings
  // (linked as "Privacy choices" in the footer), and browser privacy signals switch statistics off automatically.
}
