// Globals defined by the legacy bundle (public/app.js). Modules may read them;
// each one listed here is a dependency to remove as more code moves into modules.
declare const QLIVE: { ok: boolean; market: boolean; marketOpen?: boolean; ai?: boolean };
/** Outside US trading hours: no symbol (US market as a whole) or a US symbol. */
declare function SHUT(symbol?: string): boolean;
/** 'today' | 'last session' | 'last 24 hours', and the same as part of a sentence ('in the last session'). */
declare function TDW(symbol?: string): string;
declare function TDIN(symbol?: string): string;
/** 'Market closed · prices from Dec 24' */
declare function SHUTW(): string;
declare function qtoast(html: string): void;
declare function LS<T>(key: string, fallback: T): T;
declare function SS(key: string, value: unknown): void;
declare function esc(s: unknown): string;
declare function fmt(n: number, digits?: number): string;
declare function go(hash: string): void;
declare function track(event: string): void;
declare function jf(url: string): Promise<{ ok: boolean; b: any }>;
declare function ACT_(kind: string): void;
declare function checkBadges(): void;
declare function route(): void;
declare const SYNC: string[];
/** Lessons: [id, title, category, level, color, color, description, link, [question, options[], answerIndex], fact] */
declare const LES: [string, string, string, string, string, string, string, string, [string, string[], number], string][];
declare const BADGES: [string, string, string, string, (d: any) => boolean][];
declare const DONE: Set<string>;
declare const PAGES: Record<string, (arg?: string) => void>;
declare const SUBT: Record<string, [string, string, number?][]>;
/** Professional mode: XP, levels, streaks and badges are counted quietly but never shown. */
declare function XPOFF(): boolean;
/** Route → navigation hub, and route → [title, subtitle]. */
declare const HUB: Record<string, string>;
declare const TT: Record<string, [string, string]>;
/** A provider URL safe for href/src (http, https or #/ route), else '#'. Defined in public/app.js. */
declare function safeHref(u: unknown): string;
