// What each section of the menu holds (Dec 2026 roadmap, step 3). Runs last, after every page has registered itself.
// A third value of 1 puts a page under "More tools" instead of giving it a tab.
//   Markets · Research (Studies, Stocks, Screener, Valuation + More tools) · Insights · Learn · Practice
// The dashboard is behind the account button. XP, levels and streaks are for Student only (XPOFF).

type Tab = [string, string, number?];
const RESEARCH: Tab[] = [['Studies', 'research'], ['Stocks', 'stocks'], ['Screener', 'screener'], ['Valuation', 'valuation'],
  ['Deep research', 'report', 1], ['Compare', 'compare', 1], ['Ratio calculator', 'ratios', 1], ['IPOs', 'ipos', 1], ['Private companies', 'private', 1], ['SEC filings', 'filings', 1]];
const MARKETS: Tab[] = [['Overview', 'markets'], ['News', 'news'], ['Daily brief', 'brief'], ['World & commodities', 'world'], ['Economy', 'macro'], ['Calendar', 'calendar']];
const PRACTICE: Tab[] = [['Paper trade', 'trade'], ['Portfolio', 'portfolio'], ['Chart Gym', 'practice'], ['Trade planner', 'plan'], ['Goal planner', 'planner'], ['My research', 'notes']];
const LEARN: Tab[] = [['Academy', 'learn'], ['How to read a chart', 'chartschool'], ['Options payoff', 'options'], ['Glossary', 'glossary']];
const LEARN_XP: Tab[] = [['Progress', 'progress'], ['Leaderboard', 'leaderboard']];

function sections(): void {
  SUBT.markets = MARKETS; SUBT.research = RESEARCH; SUBT.trade = PRACTICE; SUBT.news = []; SUBT.portfolio = [];
  SUBT.learn = XPOFF() ? LEARN : [LEARN[0], ...LEARN_XP, ...LEARN.slice(1)];
  TT.progress = XPOFF() ? ['Your learning', 'Lessons finished and studies read.'] : ['Your progress', 'XP, level, streak and achievements, earned by learning.'];
}

/** The "More tools" list under the Research tabs. */
function moreTools(btn: HTMLElement): void {
  const old = document.getElementById('smenu'); if (old) { old.remove(); return; }
  const here = location.hash.split('/')[1] || '', m = document.createElement('div');
  m.id = 'smenu'; m.className = 'amenu smenu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'More tools');
  m.innerHTML = (SUBT.research || []).filter(x => x[2]).map(x => `<a role="menuitem" href="#/${x[1]}"${x[1] === here ? ' aria-current="page"' : ''}>${x[0]}</a>`).join('');
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect();
  m.style.top = Math.round(r.bottom + 6) + 'px';
  m.style.left = Math.round(Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left))) + 'px';
  btn.setAttribute('aria-expanded', 'true');
  const close = () => {
    m.remove(); btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('mousedown', out, true); document.removeEventListener('keydown', key, true); removeEventListener('hashchange', close); removeEventListener('scroll', close);
  };
  const out = (e: Event) => { const t = e.target as Node; if (!m.contains(t) && !btn.contains(t)) close(); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { close(); btn.focus(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const l = [...m.querySelectorAll('a')], i = l.indexOf(document.activeElement as HTMLAnchorElement);
    l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus();
  };
  document.addEventListener('mousedown', out, true); document.addEventListener('keydown', key, true); addEventListener('hashchange', close); addEventListener('scroll', close, { passive: true });
  m.querySelector('a')?.focus({ preventScroll: true });
}

export function initMenus(): void {
  Object.assign(HUB, { news: 'markets', story: 'markets', brief: 'markets', research: 'research', asset: 'research', insights: 'insights', portfolio: 'trade', notes: 'trade', planner: 'trade', plan: 'trade', practice: 'trade', trade: 'trade', progress: 'learn', leaderboard: 'learn' });
  sections();
  document.head.insertAdjacentHTML('beforeend', `<style id="qmenus-css">
#sub .smore{font:inherit;padding:7px 16px;border:0;border-bottom:2px solid transparent;background:none;color:var(--mu);white-space:nowrap;flex-shrink:0;cursor:pointer}
#sub .smore:hover{color:var(--tx)}#sub .smore.on{color:var(--ac);border-bottom-color:var(--ac)}
.smenu{width:220px}.smenu a[aria-current]{color:var(--ac)}
.qphtr{display:none!important}
@media(max-width:800px),(pointer:coarse) and (max-height:500px){
 .qphtr{display:inline-flex!important;margin:8px 0 0!important}
 .qt,#qbusy{bottom:calc(84px + env(safe-area-inset-bottom,0px))!important}
 .qt{left:16px;right:16px;max-width:none}
 #sub{gap:0}#sub a,#sub .smore{padding-left:12px;padding-right:12px}
}
</style>`);
  (window as unknown as { SMORE_: (b: HTMLElement) => void }).SMORE_ = moreTools;
  addEventListener('qmode', sections); // Student or Professional changes what Learn holds
  route(); // the first page was drawn before this list was final
}
