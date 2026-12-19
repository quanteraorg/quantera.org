// Cloudflare Turnstile, a free bot check, on the feedback, newsletter, sign-up, log-in and password-reset forms.
// It stays off until the owner sets the keys: /api/health then carries the public site key. Only then is Cloudflare's
// script loaded, and the check is shown only when Cloudflare needs an interaction. Without a key it does nothing at all.

declare global { interface Window { turnstile?: { render(el: HTMLElement, o: Record<string, unknown>): string }; QTS?: (host: HTMLElement) => Promise<string | null> } }

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<void> | null = null;

/** The public site key from /api/health, or '' when Turnstile is off. */
export function siteKey(): string {
  const k = (QLIVE as unknown as { turnstile?: unknown }).turnstile;
  return typeof k === 'string' && /^[0-9A-Za-z_-]{10,100}$/.test(k) ? k : '';
}

function load(): Promise<void> {
  if (!loading) loading = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = SRC; s.async = true;
    s.onload = () => ok();
    s.onerror = () => { loading = null; no(new Error('turnstile')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** A fresh one-use token for a form submission, or null when Turnstile is off. Rejects if the check can't load or fails. */
export async function turnstileToken(host: HTMLElement): Promise<string | null> {
  const key = siteKey();
  if (!key) return null;
  await load();
  const ts = window.turnstile;
  if (!ts) throw new Error('turnstile');
  host.querySelector('.qts')?.remove(); // tokens are single-use: a new widget for every submission
  const box = document.createElement('div');
  box.className = 'qts';
  host.appendChild(box);
  return new Promise((ok, no) => {
    ts.render(box, {
      sitekey: key, appearance: 'interaction-only',
      callback: (t: string) => ok(t),
      'error-callback': () => no(new Error('turnstile')),
      'expired-callback': () => no(new Error('turnstile')),
    });
  });
}

export function initTurnstile(): void { window.QTS = turnstileToken; }
