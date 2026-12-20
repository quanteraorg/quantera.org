// Page transitions (Remap Phase 4).
// In-app links (#/...) cross-fade with the View Transitions API where the browser has it; elsewhere the new page
// eases in with a short CSS animation. Header and menu stay put. Nothing moves with reduced motion (system setting
// or Settings > Motion). A link whose own click handler cancels navigation is left alone.
import { motionReduced } from './settings';

const CSS = `
header{view-transition-name:q-header}
::view-transition-old(root),::view-transition-new(root){animation-duration:.2s;animation-timing-function:ease-out}
::view-transition-group(q-header){animation:none}
#m.q-enter{animation:q-enter .2s ease-out}
@keyframes q-enter{from{opacity:.55;transform:translateY(6px)}to{opacity:1;transform:none}}
html.q-rm #m.q-enter{animation:none}
@media (prefers-reduced-motion: reduce){#m.q-enter{animation:none}::view-transition-old(root),::view-transition-new(root){animation:none}}
`;

interface VT { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> }
type VTDoc = Document & { startViewTransition?: (cb: () => Promise<void> | void) => VT };

export function initTransitions(): void {
  document.head.insertAdjacentHTML('beforeend', `<style id="qvt-css">${CSS}</style>`);
  const d = document as VTDoc;

  // Browsers without View Transitions: ease the new page in after each in-app navigation.
  if (!d.startViewTransition) {
    addEventListener('hashchange', () => {
      if (motionReduced()) return;
      const m = document.getElementById('m'); if (!m) return;
      m.classList.remove('q-enter'); void m.offsetWidth; m.classList.add('q-enter');
      setTimeout(() => m.classList.remove('q-enter'), 260);
    });
    return;
  }

  document.addEventListener('click', ev => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || motionReduced() || document.visibilityState !== 'visible') return;
    const a = (ev.target as Element | null)?.closest?.('a[href^="#/"], a[href="#"]') as HTMLAnchorElement | null;
    if (!a || a.target === '_blank' || a.hasAttribute('download') || a.dataset.noVt != null) return;
    const href = a.getAttribute('href') || '';
    if (href === location.hash || (href === '#/' && /^#?\/?$/.test(location.hash))) return;
    ev.preventDefault();
    // Resolve on a timer, not an animation frame: frames don't run in a background tab, and Chrome aborts a
    // transition whose update takes too long. An aborted transition just skips the animation, so its rejections are
    // caught rather than reported as page errors.
    const t = d.startViewTransition!(() => new Promise<void>(res => {
      let done = false;
      const finish = () => { if (!done) { done = true; res(); } };
      addEventListener('hashchange', () => setTimeout(finish, 30), { once: true });
      setTimeout(finish, 400); // never hold the page if the route is slow
      location.hash = href;
    }));
    const quiet = () => { /* animation skipped; the page still changed */ };
    t.ready.catch(quiet); t.finished.catch(quiet); t.updateCallbackDone.catch(quiet);
  });
}
