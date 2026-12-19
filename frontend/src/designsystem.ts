// Design-system review page (#/design). Shows every component in light and dark, in every state, at Student and
// Professional density. Not linked from the site, not in the sitemap, and marked noindex while open.
// All figures here are made-up samples, labelled "Sample"; none of it is market data.
import {
  BarChartSoft, BentoCard, Button3D, FloatingSidebar, GradientStatCard, Headline, ListRows, MonoLabel, PillToggle,
  StatusChip, ensureDsCss, wireDs, type DataState,
} from './ds/components';

const STATES: DataState[] = ['ready', 'loading', 'empty', 'error'];
const SAMPLE_ROWS = [
  { title: 'Sample Co. A', sub: 'Sample · not a real company', value: '$124.50', change: 1.84, mono: 'SA' },
  { title: 'Sample Co. B', sub: 'Sample · not a real company', value: '$87.10', change: -0.62, mono: 'SB' },
  { title: 'Sample Co. C', sub: 'Sample · not a real company', value: '$12.00', change: 0, mono: 'SC' },
];
const SAMPLE_BARS = [{ label: 'Mon', value: 1.2 }, { label: 'Tue', value: -0.8 }, { label: 'Wed', value: 0.4 }, { label: 'Thu', value: 2.1 }, { label: 'Fri', value: -1.5 }];

function block(theme: 'light' | 'dark', dense: boolean): string {
  const t = `${theme === 'light' ? 'Light' : 'Dark'} · ${dense ? 'Professional' : 'Student'}`;
  return `<section class="qds qds-${theme}${dense ? ' qds-dense' : ''} qdg-block" aria-label="${t}">
    <div class="qdg-head">${MonoLabel(t, 'brand')}</div>
    ${Headline('Same news.', { level: 2, italic: 'Different world.', kicker: 'Headline + MonoLabel' })}
    <h3 class="qdg-sub">Buttons (Button3D)</h3>
    <div class="qdg-row">${Button3D('Primary', { magnetic: true })}${Button3D('Ghost', { variant: 'ghost', magnetic: true })}${Button3D('Dark', { variant: 'dark' })}${Button3D('Small', { size: 'sm', variant: 'ghost' })}${Button3D('Disabled', { disabled: true })}</div>
    <h3 class="qdg-sub">Status chips</h3>
    <div class="qdg-row">${StatusChip('Gain', 'gain')}${StatusChip('Loss / risk', 'loss')}${StatusChip('Info', 'neutral')}${StatusChip('Brand', 'brand')}${StatusChip('Muted', 'muted')}${StatusChip('Sample', 'neutral')}</div>
    <h3 class="qdg-sub">Pill toggle</h3>
    <div class="qdg-row">${PillToggle({ label: `Chart range (${t})`, options: ['1D', '1W', '1M', '1Y'], value: '1W' })}</div>
    <h3 class="qdg-sub">Gradient stat cards</h3>
    <div class="qds-grid">
      ${GradientStatCard({ label: 'Sample gain', value: '$1,240', change: 2.35, note: 'Made-up figure', sample: true })}
      ${GradientStatCard({ label: 'Sample loss', value: '$980', change: -1.10, note: 'Made-up figure', sample: true })}
      ${GradientStatCard({ label: 'Sample neutral', value: '42', note: 'Info tone', tone: 'neutral', sample: true })}
      ${GradientStatCard({ label: 'Sample brand', value: '7 lessons', tone: 'brand', sample: true })}
      ${GradientStatCard({ label: 'Loading', state: 'loading' })}
      ${GradientStatCard({ label: 'Error', state: 'error' })}
    </div>
    <h3 class="qdg-sub">Bento cards: ready, loading, empty, error</h3>
    <div class="qds-grid">${STATES.map(s => BentoCard({ label: 'Sample', title: `Card (${s})`, body: '<p>Bento cards hold one idea each. This text is a placeholder.</p>', state: s, what: 'sample data', retry: 'demo' })).join('')}
      ${BentoCard({ label: 'Span 2', title: 'Wide card', span: 2, body: `<p>Cards can span two or three columns. On phones they stack.</p>` })}</div>
    <h3 class="qdg-sub">Bar chart (soft)</h3>
    <div class="qds-grid">
      ${BentoCard({ body: BarChartSoft({ title: 'Sample daily change', bars: SAMPLE_BARS, unit: '%', signedColours: true }) })}
      ${BentoCard({ body: BarChartSoft({ title: 'Sample counts (neutral)', bars: [{ label: 'A', value: 12 }, { label: 'B', value: 30 }, { label: 'C', value: 21 }] }) })}
      ${BentoCard({ body: BarChartSoft({ title: 'Loading chart', bars: [], state: 'loading' }) })}
      ${BentoCard({ body: BarChartSoft({ title: 'Empty chart', bars: [] }) })}
      ${BentoCard({ body: BarChartSoft({ title: 'Error chart', bars: [], state: 'error' }) })}
    </div>
    <h3 class="qdg-sub">List rows</h3>
    <div class="qds-grid">
      ${BentoCard({ body: ListRows(SAMPLE_ROWS.map(r => ({ ...r, href: '#/design' })), { label: `Sample list (${t})` }) })}
      ${BentoCard({ body: ListRows([], { what: 'items' }) })}
      ${BentoCard({ body: ListRows([], { state: 'loading' }) })}
      ${BentoCard({ body: ListRows([], { state: 'error', what: 'list' }) })}
    </div>
    <h3 class="qdg-sub">Floating sidebar</h3>
    ${FloatingSidebar({ label: `Sample sidebar (${t})`, items: [{ text: 'Overview', href: '#/design', icon: '◆', current: true }, { text: 'Watchlist', href: '#/design', icon: '☆', count: 3 }, { text: 'Lessons', href: '#/design', icon: '▤', count: 12 }, { text: 'Settings', href: '#/design', icon: '⚙' }] })}
  </section>`;
}

const CSS = `.qdg{display:grid;gap:24px;padding:24px 0 64px}
.qdg-intro{max-width:70ch;color:var(--mu);line-height:1.6}
.qdg-block{padding:28px;border-radius:36px;background:var(--q-canvas);display:grid;gap:16px}
.qdg-head{display:flex;justify-content:space-between}
.qdg-sub{margin:12px 0 0;font:700 13px/1.2 var(--q-font-text);color:var(--q-ink-2)}
.qdg-row{display:flex;flex-wrap:wrap;gap:12px;align-items:center}`;

function setNoindex(on: boolean): void {
  let m = document.getElementById('qdg-robots') as HTMLMetaElement | null;
  if (on && !m) { m = document.createElement('meta'); m.id = 'qdg-robots'; m.name = 'robots'; m.content = 'noindex, nofollow'; document.head.appendChild(m); }
  if (!on && m) m.remove();
}

function page(): void {
  ensureDsCss();
  if (!document.getElementById('qdg-css')) document.head.insertAdjacentHTML('beforeend', `<style id="qdg-css">${CSS}</style>`);
  setNoindex(true);
  const m = document.getElementById('m'); if (!m) return;
  m.innerHTML = `<div class="qdg">
    <h1 style="margin:0">Design system review</h1>
    <p class="qdg-intro">Every component in light and dark, at Student and Professional density, with loading, empty and error states.
    All numbers are <b>samples</b>, not market data. Green means gain only, red means loss or risk only, purple is neutral, gold is the brand;
    gains and losses always show a sign and an arrow. Use Tab to check focus, and arrow keys in the pill toggles.</p>
    ${block('light', false)}${block('light', true)}${block('dark', false)}${block('dark', true)}
  </div>`;
  wireDs(m);
  m.addEventListener('click', ev => { const b = (ev.target as HTMLElement).closest('[data-qds-retry]'); if (b) b.textContent = 'Retried (sample)'; });
}

export function initDesignSystem(): void {
  if (typeof PAGES === 'undefined') return;
  PAGES.design = () => { try { track('view_design'); } catch { /* analytics optional */ } page(); };
  addEventListener('hashchange', () => { if (!/^#\/design\b/.test(location.hash)) setNoindex(false); });
}
