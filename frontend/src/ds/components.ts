// Quantera design-system components ("Quantera Light 3D", Phase 2). Plain TypeScript and CSS, no runtime dependencies.
// Each component is a function that returns HTML (the codebase renders with template strings), plus wireDs(root) for the
// interactive parts (pill toggles, magnetic buttons). CSS is injected once, on first use, so pages that don't use the
// components are unchanged. Colours come from public/qds/tokens.css: green = gain only, red = loss or risk only,
// purple = neutral/info, gold = brand, blue = links and focus. Gains and losses always carry a sign and an arrow too.
import { reducedMotion } from './tokens';

export type DataState = 'ready' | 'loading' | 'empty' | 'error';
export type Tone = 'gain' | 'loss' | 'neutral' | 'brand';

const e = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
let uid = 0;
const id = (p: string): string => `${p}-${++uid}`;

/** A signed change with arrow: "▲ +1.24%" / "▼ −0.80%" / "0.00%". Colour is never the only signal. */
export function signed(v: number, digits = 2, suffix = '%'): string {
  if (!isFinite(v)) return '<span class="qds-chg">—</span>';
  const abs = Math.abs(v).toFixed(digits);
  if (Number(abs) === 0) return `<span class="qds-chg">${abs}${suffix}</span>`;
  const up = v > 0;
  return `<span class="qds-chg ${up ? 'qds-up' : 'qds-dn'}"><span aria-hidden="true">${up ? '▲' : '▼'}</span> ${up ? '+' : '−'}${abs}${suffix}<span class="qds-sr"> ${up ? 'gain' : 'loss'}</span></span>`;
}

/** Shared empty / loading / error body for data components. */
function stateBody(state: DataState, what: string, retry?: string): string {
  if (state === 'loading') return `<div class="qds-state" role="status" aria-live="polite"><span class="qds-skel" aria-hidden="true"></span><span class="qds-skel qds-skel-s" aria-hidden="true"></span><span class="qds-sr">Loading ${e(what)}…</span></div>`;
  if (state === 'empty') return `<div class="qds-state qds-empty"><p>No ${e(what)} yet.</p></div>`;
  if (state === 'error') return `<div class="qds-state qds-err" role="alert"><p><span aria-hidden="true">⚠</span> ${e(what[0].toUpperCase() + what.slice(1))} couldn’t load.</p>${retry ? `<button type="button" class="qds-btn qds-btn-ghost qds-btn-sm" data-qds-retry="${e(retry)}">Try again</button>` : ''}</div>`;
  return '';
}

export function Headline(text: string, opts: { level?: 1 | 2 | 3; kicker?: string; italic?: string } = {}): string {
  const l = opts.level || 2;
  return `<div class="qds-hl">${opts.kicker ? MonoLabel(opts.kicker) : ''}<h${l} class="qds-h${l}">${e(text)}${opts.italic ? ` <em>${e(opts.italic)}</em>` : ''}</h${l}></div>`;
}

export function MonoLabel(text: string, tone: Tone | 'muted' = 'muted'): string {
  return `<span class="qds-mono qds-tone-${tone}">${e(text)}</span>`;
}

export function StatusChip(text: string, tone: Tone | 'muted' = 'neutral'): string {
  const icon = tone === 'gain' ? '▲' : tone === 'loss' ? '▼' : tone === 'brand' ? '◆' : '●';
  return `<span class="qds-chip qds-chip-${tone}"><span aria-hidden="true">${icon}</span>${e(text)}</span>`;
}

export function BentoCard(o: { title?: string; label?: string; body?: string; span?: 1 | 2 | 3; state?: DataState; what?: string; retry?: string }): string {
  const st = o.state || 'ready';
  const hid = o.title ? id('qbt') : '';
  return `<section class="qds-card qds-span-${o.span || 1}"${hid ? ` aria-labelledby="${hid}"` : ''}${st === 'loading' ? ' aria-busy="true"' : ''}>
    ${o.label ? MonoLabel(o.label) : ''}${o.title ? `<h3 class="qds-card-t" id="${hid}">${e(o.title)}</h3>` : ''}
    ${st === 'ready' ? (o.body || '') : stateBody(st, o.what || 'data', o.retry)}</section>`;
}

export function GradientStatCard(o: { label: string; value?: string; change?: number; note?: string; tone?: Tone; state?: DataState; sample?: boolean }): string {
  const st = o.state || 'ready';
  // The card's hue follows the change sign: gain = green, loss = red, otherwise the tone given (neutral/brand).
  const tone: Tone = o.change != null && isFinite(o.change) && Number(Math.abs(o.change).toFixed(2)) !== 0 ? (o.change > 0 ? 'gain' : 'loss') : (o.tone || 'neutral');
  return `<div class="qds-stat qds-stat-${tone}"${st === 'loading' ? ' aria-busy="true"' : ''}>
    <div class="qds-stat-top">${MonoLabel(o.label)}${o.sample ? StatusChip('Sample', 'neutral') : ''}</div>
    ${st === 'ready' ? `<div class="qds-stat-v">${e(o.value ?? '—')}</div>${o.change != null ? `<div class="qds-stat-c">${signed(o.change)}</div>` : ''}${o.note ? `<p class="qds-stat-n">${e(o.note)}</p>` : ''}` : stateBody(st, o.label.toLowerCase())}
  </div>`;
}

export function PillToggle(o: { label: string; options: string[]; value: string; name?: string }): string {
  const n = o.name || id('qpt');
  return `<div class="qds-pills" role="radiogroup" aria-label="${e(o.label)}" data-qds-pills="${e(n)}">${o.options.map(v => {
    const on = v === o.value;
    return `<button type="button" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-v="${e(v)}">${e(v)}</button>`;
  }).join('')}</div>`;
}

export function Button3D(text: string, o: { variant?: 'primary' | 'ghost' | 'dark'; size?: 'sm' | 'md' | 'lg'; magnetic?: boolean; href?: string; disabled?: boolean } = {}): string {
  const cls = `qds-btn qds-btn-${o.variant || 'primary'}${o.size && o.size !== 'md' ? ' qds-btn-' + o.size : ''}`;
  const mag = o.magnetic ? ' data-qds-magnetic' : '';
  if (o.href) return `<a class="${cls}" href="${e(o.href)}"${mag}><span>${e(text)}</span></a>`;
  return `<button type="button" class="${cls}"${mag}${o.disabled ? ' disabled' : ''}><span>${e(text)}</span></button>`;
}

export function ListRowPill(o: { title: string; sub?: string; value?: string; change?: number; href?: string; mono?: string }): string {
  const inner = `${o.mono ? `<span class="qds-row-badge" aria-hidden="true">${e(o.mono)}</span>` : ''}<span class="qds-row-main"><span class="qds-row-t">${e(o.title)}</span>${o.sub ? `<span class="qds-row-s">${e(o.sub)}</span>` : ''}</span><span class="qds-row-end">${o.value ? `<span class="qds-row-v">${e(o.value)}</span>` : ''}${o.change != null ? signed(o.change) : ''}</span>`;
  return o.href ? `<a class="qds-row" href="${e(o.href)}">${inner}</a>` : `<div class="qds-row">${inner}</div>`;
}

export function ListRows(rows: Parameters<typeof ListRowPill>[0][], o: { state?: DataState; what?: string; label?: string } = {}): string {
  const st = o.state || 'ready';
  if (st !== 'ready') return `<div class="qds-rows"${st === 'loading' ? ' aria-busy="true"' : ''}>${stateBody(st, o.what || 'items')}</div>`;
  if (!rows.length) return `<div class="qds-rows">${stateBody('empty', o.what || 'items')}</div>`;
  return `<ul class="qds-rows" ${o.label ? `aria-label="${e(o.label)}"` : ''}>${rows.map(r => `<li>${ListRowPill(r)}</li>`).join('')}</ul>`;
}

/** Soft rounded bar chart. Bars are decorative; the same numbers are given as text for screen readers. */
export function BarChartSoft(o: { title: string; bars: { label: string; value: number }[]; unit?: string; signedColours?: boolean; state?: DataState; summary?: string }): string {
  const st = o.state || 'ready';
  if (st !== 'ready') return `<figure class="qds-bars"${st === 'loading' ? ' aria-busy="true"' : ''}><figcaption class="qds-bars-t">${e(o.title)}</figcaption>${stateBody(st, 'chart data')}</figure>`;
  if (!o.bars.length) return `<figure class="qds-bars"><figcaption class="qds-bars-t">${e(o.title)}</figcaption>${stateBody('empty', 'chart data')}</figure>`;
  const max = Math.max(...o.bars.map(b => Math.abs(b.value)), 1e-9), u = o.unit || '';
  const fmtv = (v: number) => (o.signedColours ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 }) + u;
  const hi = o.bars.reduce((a, b) => (b.value > a.value ? b : a)), lo = o.bars.reduce((a, b) => (b.value < a.value ? b : a));
  const summary = o.summary || `${o.bars.length} bars. Highest: ${hi.label}, ${fmtv(hi.value)}. Lowest: ${lo.label}, ${fmtv(lo.value)}.`;
  return `<figure class="qds-bars">
    <figcaption class="qds-bars-t">${e(o.title)}</figcaption>
    <div class="qds-bars-plot" aria-hidden="true">${o.bars.map(b => {
      const tone = o.signedColours ? (b.value > 0 ? 'qds-bar-up' : b.value < 0 ? 'qds-bar-dn' : '') : '';
      return `<div class="qds-bar-col"><div class="qds-bar ${tone}" style="height:${Math.max(4, Math.round(Math.abs(b.value) / max * 100))}%"></div><span class="qds-bar-l">${e(b.label)}</span><span class="qds-bar-v ${tone.replace('qds-bar-', 'qds-v-')}">${o.signedColours ? (b.value > 0 ? '▲ ' : b.value < 0 ? '▼ ' : '') : ''}${e(fmtv(b.value))}</span></div>`;
    }).join('')}</div>
    <p class="qds-sr">${e(summary)}</p>
    <table class="qds-sr"><caption>${e(o.title)}</caption><tbody>${o.bars.map(b => `<tr><th scope="row">${e(b.label)}</th><td>${e(fmtv(b.value))}</td></tr>`).join('')}</tbody></table>
  </figure>`;
}

// A div with role=navigation, not <nav>: the site styles every <nav> as its own fixed side menu.
export function FloatingSidebar(o: { label: string; items: { text: string; href: string; count?: number; icon?: string; current?: boolean }[] }): string {
  return `<div class="qds-dock" role="navigation" aria-label="${e(o.label)}"><ul>${o.items.map(i => `<li><a href="${e(i.href)}"${i.current ? ' aria-current="page"' : ''}>${i.icon ? `<span class="qds-dock-i" aria-hidden="true">${e(i.icon)}</span>` : ''}<span class="qds-dock-t">${e(i.text)}</span>${i.count != null ? `<span class="qds-dock-c"><span class="qds-sr">, </span>${e(i.count)}<span class="qds-sr"> items</span></span>` : ''}</a></li>`).join('')}</ul></div>`;
}

/** Wire the interactive parts inside root: pill toggles (arrow keys, Home/End) and magnetic buttons (fine pointer only). */
export function wireDs(root: ParentNode, onPick?: (group: string, value: string) => void): void {
  root.querySelectorAll<HTMLElement>('[data-qds-pills]').forEach(g => {
    if (g.dataset.wired) return; g.dataset.wired = '1';
    const btns = () => [...g.querySelectorAll<HTMLButtonElement>('button[role=radio]')];
    const pick = (b: HTMLButtonElement, focus = false) => {
      btns().forEach(x => { const on = x === b; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
      if (focus) b.focus();
      onPick?.(g.dataset.qdsPills || '', b.dataset.v || '');
    };
    g.addEventListener('click', ev => { const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[role=radio]'); if (b) pick(b); });
    g.addEventListener('keydown', ev => {
      const B = btns(), i = B.indexOf(document.activeElement as HTMLButtonElement); if (i < 0) return;
      const k = ev.key; let j = -1;
      if (k === 'ArrowRight' || k === 'ArrowDown') j = (i + 1) % B.length;
      else if (k === 'ArrowLeft' || k === 'ArrowUp') j = (i - 1 + B.length) % B.length;
      else if (k === 'Home') j = 0; else if (k === 'End') j = B.length - 1;
      if (j >= 0) { ev.preventDefault(); pick(B[j], true); }
    });
  });
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!fine || reducedMotion()) return;
  root.querySelectorAll<HTMLElement>('[data-qds-magnetic]').forEach(b => {
    if (b.dataset.wired) return; b.dataset.wired = '1';
    b.addEventListener('pointermove', ev => {
      if (ev.pointerType !== 'mouse') return;
      const r = b.getBoundingClientRect(), x = (ev.clientX - r.left - r.width / 2) / r.width, y = (ev.clientY - r.top - r.height / 2) / r.height;
      b.style.setProperty('--qds-mx', `${(x * 6).toFixed(1)}px`); b.style.setProperty('--qds-my', `${(y * 4).toFixed(1)}px`);
    });
    b.addEventListener('pointerleave', () => { b.style.removeProperty('--qds-mx'); b.style.removeProperty('--qds-my'); });
  });
}

const CSS = `
.qds{font-family:var(--q-font-text);color:var(--q-ink)}
.qds-sr{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.qds :focus-visible{outline:3px solid var(--q-focus);outline-offset:3px}
.qds-mono{font-family:var(--q-font-mono);font-size:var(--q-fs-xs);letter-spacing:.08em;text-transform:uppercase;font-weight:500}
.qds-tone-muted{color:var(--q-ink-2)}.qds-tone-gain{color:var(--q-up-ink)}.qds-tone-loss{color:var(--q-dn-ink)}.qds-tone-neutral{color:var(--q-info-ink)}.qds-tone-brand{color:var(--q-gold-ink)}
.qds-hl{display:grid;gap:var(--q-sp-2)}
.qds-h1,.qds-h2,.qds-h3{font-family:var(--q-font-display);font-weight:400;color:var(--q-ink);margin:0;line-height:1.08;letter-spacing:-.01em}
.qds-h1{font-size:clamp(36px,6vw,var(--q-fs-3xl))}.qds-h2{font-size:clamp(26px,4vw,var(--q-fs-2xl))}.qds-h3{font-size:var(--q-fs-xl)}
.qds-hl em{font-style:italic;color:var(--q-gold-ink)}
.qds-chg{font-family:var(--q-font-mono);font-weight:500;white-space:nowrap;color:var(--q-ink-2)}
.qds-up{color:var(--q-up-ink)}.qds-dn{color:var(--q-dn-ink)}
.qds-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:var(--q-r-chip);font-size:var(--q-fs-xs);font-weight:600;line-height:1.5;border:1px solid transparent}
.qds-chip>span{font-size:9px}
.qds-chip-gain{background:var(--q-up-soft);color:var(--q-up-ink)}.qds-chip-loss{background:var(--q-dn-soft);color:var(--q-dn-ink)}
.qds-chip-neutral{background:var(--q-info-soft);color:var(--q-info-ink)}.qds-chip-brand{background:var(--q-gold-soft);color:var(--q-gold-ink)}
.qds-chip-muted{background:transparent;border-color:var(--q-hairline-strong);color:var(--q-ink-2)}
.qds-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--q-pad-gap,var(--q-sp-5))}
.qds-span-2{grid-column:span 2}.qds-span-3{grid-column:1/-1}
@media(max-width:760px){.qds-grid{grid-template-columns:minmax(0,1fr)}.qds-span-2,.qds-span-3{grid-column:auto}}
.qds-card{background:var(--q-surface);border-radius:var(--q-r-card);padding:var(--q-pad,var(--q-sp-6));box-shadow:var(--q-shadow-2),var(--q-highlight);border:1px solid var(--q-hairline);display:grid;gap:var(--q-sp-3);align-content:start;min-width:0}
.qds-card-t{font-family:var(--q-font-text);font-size:var(--q-fs-lg);font-weight:700;margin:0;color:var(--q-ink)}
.qds-card p{margin:0;color:var(--q-ink-2);line-height:1.55}
.qds-state{display:grid;gap:var(--q-sp-2);padding:var(--q-sp-2) 0}
.qds-state p{margin:0;color:var(--q-ink-2)}
.qds-err p{color:var(--q-ink)}
.qds-skel{display:block;height:18px;border-radius:8px;background:linear-gradient(90deg,var(--q-sunken),var(--q-raised),var(--q-sunken));background-size:200% 100%;animation:qds-sh 1.4s linear infinite}
.qds-skel-s{width:60%;height:12px}
@keyframes qds-sh{to{background-position:-200% 0}}
.qds-stat{border-radius:var(--q-r-card);padding:var(--q-pad,var(--q-sp-6));display:grid;gap:var(--q-sp-2);align-content:start;box-shadow:var(--q-shadow-2),var(--q-highlight);color:var(--q-ink);min-width:0}
.qds-stat-gain{background:linear-gradient(150deg,var(--q-up-soft),var(--q-up-soft-2))}
.qds-stat-loss{background:linear-gradient(150deg,var(--q-dn-soft),var(--q-dn-soft-2))}
.qds-stat-neutral{background:linear-gradient(150deg,var(--q-info-soft),var(--q-info-soft-2))}
.qds-stat-brand{background:linear-gradient(150deg,var(--q-gold-soft),var(--q-gold-soft-2))}
.qds-stat .qds-mono{color:var(--q-ink-2)}
.qds-stat-top{display:flex;justify-content:space-between;align-items:center;gap:var(--q-sp-2)}
.qds-stat-v{font-family:var(--q-font-display);font-size:var(--q-fs-2xl);line-height:1.1}
.qds-stat-c .qds-chg{color:var(--q-ink)}
.qds-stat-n{margin:0;color:var(--q-ink-2);font-size:var(--q-fs-sm)}
.qds-pills{display:inline-flex;padding:4px;gap:2px;border-radius:var(--q-r-pill);background:var(--q-sunken);box-shadow:inset 0 1px 2px rgba(0,0,0,.08)}
.qds-pills button{appearance:none;border:0;background:transparent;color:var(--q-ink-2);font:600 var(--q-fs-sm)/1 var(--q-font-mono);padding:8px 14px;border-radius:var(--q-r-pill);cursor:pointer;min-height:32px;transition:background var(--q-dur-base) var(--q-ease-out),color var(--q-dur-base)}
.qds-pills button[aria-checked=true]{background:var(--q-raised);color:var(--q-ink);box-shadow:var(--q-shadow-1)}
.qds-pills button:hover{color:var(--q-ink)}
.qds-btn{--qds-mx:0px;--qds-my:0px;position:relative;display:inline-flex;align-items:center;justify-content:center;gap:8px;appearance:none;border:0;cursor:pointer;text-decoration:none;font:700 var(--q-fs-md)/1 var(--q-font-text);padding:14px 22px;border-radius:var(--q-r-pill);min-height:44px;transform:translate(var(--qds-mx),var(--qds-my));box-shadow:var(--q-shadow-2),var(--q-highlight);transition:transform var(--q-dur-slow) var(--q-ease-spring),box-shadow var(--q-dur-base) var(--q-ease-out)}
.qds-btn:hover{transform:translate(var(--qds-mx),calc(var(--qds-my) + var(--q-lift)));box-shadow:var(--q-shadow-3),var(--q-highlight)}
.qds-btn:active{transform:translate(var(--qds-mx),calc(var(--qds-my) + var(--q-press)));box-shadow:var(--q-shadow-press);transition-duration:var(--q-dur-fast)}
.qds-btn:focus-visible{outline:3px solid var(--q-focus);outline-offset:3px}
.qds-btn[disabled]{opacity:.5;cursor:not-allowed;transform:none;box-shadow:none}
.qds-btn-primary{background:linear-gradient(180deg,#d8bd85,var(--q-gold));color:#1a1408}
.qds-btn-ghost{background:var(--q-raised);color:var(--q-ink);box-shadow:var(--q-shadow-1),inset 0 0 0 1px var(--q-hairline-strong)}
.qds-btn-dark{background:var(--q-dock);color:var(--q-dock-ink)}
.qds-btn-sm{padding:9px 14px;font-size:var(--q-fs-sm);min-height:36px}
.qds-btn-lg{padding:18px 28px;font-size:var(--q-fs-lg);min-height:56px}
.qds-rows{list-style:none;margin:0;padding:0;display:grid;gap:var(--q-sp-2)}
.qds-row{display:flex;align-items:center;gap:var(--q-sp-3);padding:var(--q-row-pad,12px 16px);border-radius:var(--q-r-pill);background:var(--q-raised);color:var(--q-ink);text-decoration:none;box-shadow:var(--q-shadow-1);border:1px solid var(--q-hairline);transition:transform var(--q-dur-base) var(--q-ease-out)}
a.qds-row:hover{transform:translateY(var(--q-lift))}
.qds-row-badge{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--q-gold-soft);color:var(--q-gold-ink);font:600 11px/1 var(--q-font-mono)}
.qds-row-main{display:grid;min-width:0;flex:1}
.qds-row-t{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qds-row-s{color:var(--q-ink-2);font-size:var(--q-fs-sm);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qds-row-end{display:grid;justify-items:end;gap:2px}
.qds-row-v{font-family:var(--q-font-mono);font-weight:500}
.qds-bars{margin:0;display:grid;gap:var(--q-sp-3)}
.qds-bars-t{font-weight:700}
.qds-bar-v{font:500 11px/1.2 var(--q-font-mono);color:var(--q-ink-2);white-space:nowrap;text-align:center}.qds-v-up{color:var(--q-up-ink)}.qds-v-dn{color:var(--q-dn-ink)}
@media(max-width:640px){.qds-bars-plot{gap:4px}.qds-bar-v{font-size:10px;white-space:normal;overflow-wrap:anywhere}}
.qds-bars-plot{display:flex;align-items:flex-end;gap:var(--q-sp-2);height:180px}
.qds-bar-col{flex:1;display:grid;grid-template-rows:1fr auto auto;height:100%;gap:6px;min-width:0}
.qds-bar{align-self:end;border-radius:12px 12px 6px 6px;background:linear-gradient(180deg,var(--q-info),var(--q-info-soft-2));box-shadow:var(--q-highlight)}
.qds-bar-up{background:linear-gradient(180deg,var(--q-up),var(--q-up-soft-2))}
.qds-bar-dn{background:linear-gradient(180deg,var(--q-dn),var(--q-dn-soft-2))}
.qds-bar-l{font:500 11px/1 var(--q-font-mono);color:var(--q-ink-2);text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qds-dock{display:inline-block;justify-self:start;min-width:220px;background:var(--q-dock);border-radius:var(--q-r-card);padding:10px;box-shadow:var(--q-shadow-3)}
.qds-dock ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.qds-dock a{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:var(--q-r-pill);color:var(--q-dock-ink-2);text-decoration:none;font-weight:600;font-size:var(--q-fs-sm);transition:background var(--q-dur-base),color var(--q-dur-base)}
.qds-dock a:hover,.qds-dock a[aria-current=page]{background:rgba(255,255,255,.08);color:var(--q-dock-ink)}
.qds-dock a:focus-visible{outline:3px solid var(--q-gold);outline-offset:2px}
.qds-dock-c{margin-left:auto;font:500 11px/1 var(--q-font-mono);color:var(--q-gold);background:rgba(200,169,106,.14);padding:4px 8px;border-radius:var(--q-r-pill)}
.qds-dense{--q-pad:var(--q-sp-4);--q-pad-gap:var(--q-sp-3);--q-row-pad:8px 12px}
.qds-dense .qds-stat-v{font-size:var(--q-fs-xl)}
html.q-rm .qds-btn,html.q-rm .qds-btn:hover,html.q-rm .qds-btn:active,html.q-rm a.qds-row:hover{transform:none!important;transition:none}html.q-rm .qds-skel{animation:none}
`;

/** Add the component CSS to the page once. */
export function ensureDsCss(): void {
  if (document.getElementById('qds-css')) return;
  document.head.insertAdjacentHTML('beforeend', `<style id="qds-css">${CSS}</style>`);
}
