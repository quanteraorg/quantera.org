// The landing hero's depth layer (Remap Phase 4).
// - Frosted tiles with real, live market figures (HTML, with source and time, or an error state) beside the hero
//   on wide screens.
// - On capable desktops only, a decorative 3D tile field (hero3d-scene.ts, Three.js) loads after the page has
//   loaded and the visitor first moves the mouse, scrolls or presses a key. The pointer tilts it and the tiles, scrolling drifts it, and the headline gets a slight
//   depth parallax. Every word stays HTML; nothing is hidden while it loads, so it never delays the main content.
// - Everyone else gets the static 2D version: phones and tablets, reduced motion (system or Settings), 3D effects
//   off in Settings, save-data, fewer than 4 CPU cores or under 4 GB of memory, no WebGL2, or a scene that runs
//   under 40 frames per second (then it stays off for the rest of the visit).
// No tracking, no new script origins: the scene is a chunk served from /assets like the rest of the site.
import { effects3d } from './settings';
import { etTime } from './dash';
import type { SceneHandle } from './hero3d-scene';

interface Quote { symbol: string; name?: string; price: number | null; changePct?: number | null; asOf?: string; time?: string; source?: string }

const TILES: [string, string, string][] = [['^GSPC', 'S&P 500', '#/trade/%5EGSPC'], ['^NDX', 'Nasdaq 100', '#/trade/%5ENDX'], ['BTC-USD', 'Bitcoin', '#/trade/BTC-USD']];
const SLOW = 'q_3d_slow';
const e = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

const CSS = `
.qh3-tiles{position:absolute;right:0;top:clamp(150px,19vh,210px);width:min(300px,24vw);display:grid;gap:12px;z-index:3;perspective:900px}
.qh3-stack{display:grid;gap:12px;transform:rotateY(calc(var(--qh3-px,0)*-7deg)) rotateX(calc(var(--qh3-py,0)*5deg));transform-style:preserve-3d;transition:transform .25s ease-out}
.qh3-t{display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:2px 10px;padding:14px 16px;border-radius:var(--q-r-card,18px);background:rgba(var(--bgc),.55);border:1px solid rgba(var(--fgc),.12);box-shadow:var(--q-shadow-2,0 10px 30px rgba(0,0,0,.12));backdrop-filter:blur(14px) saturate(1.2);-webkit-backdrop-filter:blur(14px) saturate(1.2);color:var(--tx);text-decoration:none}
.qh3-t:nth-child(2){transform:translateZ(18px) translateX(-14px)}.qh3-t:nth-child(3){transform:translateZ(36px) translateX(-28px)}
.qh3-t small{grid-column:1/-1;font:600 11px/1.2 var(--q-font-mono,ui-monospace,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--mu)}
.qh3-t b{font:400 24px/1.1 Fraunces,Georgia,serif}
.qh3-t .up{color:var(--up)}.qh3-t .dn{color:var(--dn)}.qh3-t .ch{font:600 13px/1 var(--q-font-mono,ui-monospace,monospace);white-space:nowrap}
.qh3-t:hover{border-color:rgba(var(--acc),.55)}.qh3-t:focus-visible{outline:2px solid var(--focus,currentColor);outline-offset:2px}
.qh3-src{margin:0;font-size:11.5px;line-height:1.4;color:var(--mu)}
.qh3-err{padding:14px 16px;border-radius:var(--q-r-card,18px);background:rgba(var(--bgc),.6);border:1px solid rgba(var(--fgc),.12);font-size:13.5px;color:var(--tx)}
.qh3-err button{font:inherit;color:var(--tx);background:none;border:1px solid rgba(var(--fgc),.25);border-radius:99px;padding:4px 12px;margin-left:6px;cursor:pointer;min-height:24px}
.qh3-skel{height:62px;border-radius:var(--q-r-card,18px);background:rgba(var(--fgc),.06)}
@media(max-width:1099px){.qh3-tiles{display:none}}
.qh3-cv{position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;opacity:0;transition:opacity .8s ease}
html.q-3d-on .qh3-cv{opacity:var(--qh3-op,.9)}
html.q-3d-on body.cine.hm-bg #tr{display:none!important}
html.q-3d-on .hm .qh-h1{transform:translate3d(calc(var(--qh3-px,0)*5px),calc(var(--qh3-py,0)*3px),0);transition:transform .3s ease-out}
html.q-3d-on .hm .qh-h1 em{display:inline-block;transform:translate3d(calc(var(--qh3-px,0)*9px),calc(var(--qh3-py,0)*5px),0);transition:transform .3s ease-out;background:linear-gradient(100deg,var(--ac) 40%,var(--amb,var(--ac)) 50%,var(--ac) 60%) 0 0/250% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:qh3-sheen 6s ease-in-out 1s 2}
@keyframes qh3-sheen{0%{background-position:100% 0}60%,100%{background-position:-50% 0}}
html.q-rm .qh3-stack,html.q-no3d .qh3-stack{transform:none!important}
`;

function why2d(): string {
  if (!effects3d()) return 'motion or 3D effects are off';
  if (matchMedia('(max-width: 1099px), (pointer: coarse)').matches) return 'small or touch screen';
  const n = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (n.connection?.saveData) return 'save-data';
  if (n.hardwareConcurrency && n.hardwareConcurrency < 4) return 'few CPU cores';
  if (n.deviceMemory && n.deviceMemory < 4) return 'low memory';
  try { if (sessionStorage.getItem(SLOW)) return 'ran slowly earlier in this visit'; } catch { /* storage blocked */ }
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'no WebGL2';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { return 'no WebGL2'; }
  return '';
}

// ---------- live tiles ----------
async function fillTiles(box: HTMLElement): Promise<void> {
  box.innerHTML = `<div class="qh3-stack">${TILES.map(() => '<div class="qh3-skel" aria-hidden="true"></div>').join('')}</div><p class="qh3-src">Loading live prices…</p>`;
  box.setAttribute('aria-busy', 'true');
  let q: Quote[] | null = null;
  try {
    const r = await fetch('/api/quotes?symbols=' + encodeURIComponent(TILES.map(t => t[0]).join(',')), { headers: { accept: 'application/json' } });
    if (r.ok) q = ((await r.json()) as { quotes?: Quote[] }).quotes || null;
  } catch { q = null; }
  box.removeAttribute('aria-busy');
  const Q = new Map((q || []).map(x => [x.symbol, x]));
  const rows = TILES.map(([s, name, href]) => {
    const x = Q.get(s); if (!x || x.price == null) return '';
    const c = x.changePct, cls = c == null ? '' : c >= 0 ? 'up' : 'dn';
    const ch = c == null ? 'change not available' : `${c >= 0 ? '▲ +' : '▼ −'}${Math.abs(c).toFixed(2)}%`;
    return `<a class="qh3-t" href="${href}"><small>${e(name)}</small><b>${x.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}</b><span class="ch ${cls}">${ch}<span class="vh"> ${TDIN(s)}</span></span></a>`;
  }).filter(Boolean);
  if (!rows.length) {
    box.innerHTML = `<div class="qh3-err" role="status">Live prices couldn’t load just now.<button type="button">Try again</button></div>`;
    box.querySelector('button')!.addEventListener('click', () => { void fillTiles(box); });
    return;
  }
  const src = [...new Set((q || []).map(x => x.source).filter(Boolean))].join(', ') || 'Market data';
  const t = (q || []).map(x => x.time || x.asOf || '').filter(Boolean).sort().pop();
  box.innerHTML = `<div class="qh3-stack">${rows.join('')}</div><p class="qh3-src">${e(src)}${t ? ' · as of ' + e(etTime(t)) : ''} · may be delayed</p>`;
}

// ---------- the 3D layer ----------
let live: { open: HTMLElement; canvas: HTMLCanvasElement; scene: SceneHandle; off: () => void } | null = null;

function teardown(): void {
  if (!live) return;
  const l = live; live = null;
  l.off(); l.scene.dispose(); l.canvas.remove();
  document.documentElement.classList.remove('q-3d-on');
}

const cssVar = (n: string, fb: string): string => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  return v || fb;
};

async function start3d(open: HTMLElement): Promise<void> {
  if (live || why2d()) return;
  const { createScene } = await import('./hero3d-scene');
  // The homepage redraws its hero as data arrives; use whichever hero is on the page now.
  if (!open.isConnected) { const now = currentHero(); if (!now) return; open = now; }
  if (live || why2d()) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'qh3-cv'; canvas.setAttribute('aria-hidden', 'true');
  (document.getElementById('tr') || document.body.firstChild)?.after(canvas);
  let scene: SceneHandle;
  try {
    scene = createScene(canvas, { bg: cssVar('--bg', 'white'), ink: cssVar('--tx', 'black'), accent: cssVar('--ac', 'goldenrod'), up: cssVar('--up', 'green') });
  } catch { canvas.remove(); return; }

  let onScreen = true;
  const run = () => (onScreen && !document.hidden ? scene.start() : scene.stop());
  const onMove = (ev: PointerEvent) => {
    if (ev.pointerType !== 'mouse') return;
    const x = (ev.clientX / innerWidth) * 2 - 1, y = (ev.clientY / innerHeight) * 2 - 1;
    scene.setPointer(x, y); open.style.setProperty('--qh3-px', x.toFixed(3)); open.style.setProperty('--qh3-py', y.toFixed(3));
  };
  const onScroll = () => { const p = Math.min(1, scrollY / innerHeight); scene.setScroll(p); canvas.style.setProperty('--qh3-op', String(0.9 - p * 0.6)); };
  const onVis = () => run();
  const io = new IntersectionObserver(([en]) => { onScreen = !!en?.isIntersecting; run(); });
  const leave = () => { if (location.hash.replace(/^#\/?/, '') !== '') teardown(); };
  // Settings can turn motion or 3D off while the page is open
  const mo = new MutationObserver(() => { if (!effects3d()) teardown(); });
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', onVis);
  addEventListener('hashchange', leave);
  io.observe(open);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  live = { open, canvas, scene, off: () => {
    removeEventListener('pointermove', onMove); removeEventListener('scroll', onScroll); document.removeEventListener('visibilitychange', onVis);
    removeEventListener('hashchange', leave); io.disconnect(); mo.disconnect(); open.style.removeProperty('--qh3-px'); open.style.removeProperty('--qh3-py');
  } };
  onScroll(); scene.start();
  document.documentElement.classList.add('q-3d-on');

  // Too slow on this machine: go back to the 2D version for the rest of the visit.
  const fps = await scene.measureFps();
  if (live && live.scene === scene && fps && fps < 40) {
    try { sessionStorage.setItem(SLOW, '1'); } catch { /* storage blocked */ }
    teardown();
  }
}

// Wait for the page to finish loading and for the visitor's first mouse move, scroll or key press (anywhere, any
// time, even before the hero is redrawn), then for an idle moment: the 3D code is never parsed while the page is still
// loading, or for a tab nobody is looking at.
let target: HTMLElement | null = null, interacted = false, queued = false;
const currentHero = (): HTMLElement | null => (target && target.isConnected ? target : document.querySelector<HTMLElement>('.hm .hm-open'));
const EV = ['pointermove', 'wheel', 'scroll', 'keydown'] as const;
const onFirst = () => { interacted = true; EV.forEach(t => removeEventListener(t, onFirst)); schedule(); };
EV.forEach(t => addEventListener(t, onFirst, { passive: true }));
function schedule(): void {
  if (!interacted || queued || !currentHero()) return;
  if (document.readyState !== 'complete') { addEventListener('load', schedule, { once: true }); return; }
  queued = true;
  const run = () => { queued = false; const el = currentHero(); if (el) void start3d(el); };
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(run, { timeout: 1500 }); else setTimeout(run, 300);
}

/** Called each time the homepage hero is drawn. */
export function mountHero3d(open: HTMLElement): void {
  if (!document.getElementById('qh3-css')) document.head.insertAdjacentHTML('beforeend', `<style id="qh3-css">${CSS}</style>`);
  // The tiles show only on wide screens, so phones and tablets don't fetch them at all.
  if (!open.querySelector('.qh3-tiles') && matchMedia('(min-width: 1100px)').matches) {
    const box = document.createElement('div');
    box.className = 'qh3-tiles'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Live market prices');
    open.appendChild(box);
    void fillTiles(box);
  }
  if (live && live.open !== open) teardown();
  if (live || why2d()) return;
  target = open;
  schedule();
}
