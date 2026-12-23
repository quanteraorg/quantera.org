// The landing hero's depth layer (Remap Phase 4).
// - On capable desktops only, a decorative 3D tile field (hero3d-scene.ts, Three.js) loads after the page has
//   loaded and the visitor first moves the mouse, scrolls or presses a key. The pointer tilts it, scrolling drifts it, and the headline gets a slight
//   depth parallax. Every word stays HTML; nothing is hidden while it loads, so it never delays the main content.
// - Everyone else gets the static 2D version: phones and tablets, reduced motion (system or Settings), 3D effects
//   off in Settings, save-data, fewer than 4 CPU cores or under 4 GB of memory, no WebGL2, or a scene that runs
//   under 40 frames per second (then it stays off for the rest of the visit).
// No tracking, no new script origins: the scene is a chunk served from /assets like the rest of the site.
import { effects3d } from './settings';
import type { SceneHandle } from './hero3d-scene';

const SLOW = 'q_3d_slow';

const CSS = `
.qh3-cv{position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;opacity:0;transition:opacity .8s ease}
html.q-3d-on .qh3-cv{opacity:var(--qh3-op,.9)}
html.q-3d-on body.cine.hm-bg #tr{display:none!important}
html.q-3d-on .hm .qh-h1{transform:translate3d(calc(var(--qh3-px,0)*5px),calc(var(--qh3-py,0)*3px),0);transition:transform .3s ease-out}
html.q-3d-on .hm .qh-h1 em{display:inline-block;transform:translate3d(calc(var(--qh3-px,0)*9px),calc(var(--qh3-py,0)*5px),0);transition:transform .3s ease-out;background:linear-gradient(100deg,var(--ac) 40%,var(--amb,var(--ac)) 50%,var(--ac) 60%) 0 0/250% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:qh3-sheen 6s ease-in-out 1s 2}
@keyframes qh3-sheen{0%{background-position:100% 0}60%,100%{background-position:-50% 0}}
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
  if (live && live.open !== open) teardown();
  if (live || why2d()) return;
  target = open;
  schedule();
}
