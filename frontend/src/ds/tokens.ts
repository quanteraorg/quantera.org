// Names of the design tokens in public/qds/tokens.css, for TypeScript that needs a value at run time
// (canvas charts, motion). CSS should use var(--q-*) directly.
export const T = {
  canvas: '--q-canvas', surface: '--q-surface', raised: '--q-raised', ink: '--q-ink', ink2: '--q-ink-2', hairline: '--q-hairline',
  up: '--q-up', upInk: '--q-up-ink', dn: '--q-dn', dnInk: '--q-dn-ink', info: '--q-info', infoInk: '--q-info-ink',
  gold: '--q-gold', goldInk: '--q-gold-ink', link: '--q-link', focus: '--q-focus',
} as const;
export type TokenName = keyof typeof T;

/** The current value of a token, read from the document (changes with the theme). */
export const tok = (k: TokenName): string => getComputedStyle(document.documentElement).getPropertyValue(T[k]).trim();

/** True when the visitor asked for less motion: no lift, spring or magnetic effects. */
export const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('q-rm');

export const MOTION = { fast: 120, base: 200, slow: 360 } as const;
