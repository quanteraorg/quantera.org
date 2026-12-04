// One design system for every page. The site grew in layers (see the vNN blocks in app.js), and each layer styled
// buttons, headings and tables a little differently: an audit of 29 pages found 59 button sizes, 7 sub-heading sizes
// and 9 table styles. This sheet loads last and sets one scale for each, scoped to the page content (#m) so the
// chart toolbar, menus and dialogs keep their own compact styles. Tokens live in :root so modules can reuse them.
const CSS = `
:root{--q-ctl:36px;--q-ctl-sm:32px;--q-ctl-lg:46px;--q-r-pill:999px;--q-r-card:16px;--q-fs-ctl:13.5px;--q-fs-h3:16.5px;--q-fs-th:12px;--q-fs-td:14px}
/* page titles: the stock and lesson pages used their own sizes */
#m>h1,#m h1.qpt,#m h2.qpt{font-family:Fraunces,Georgia,serif;font-weight:300;font-size:clamp(26px,2.8vw,36px);line-height:1.12;letter-spacing:-.01em}
#m h2.qpt,#m h1.qpt{font-size:clamp(26px,2.8vw,36px)!important}
/* section headings inside pages and cards */
#m h3:not(.hm-mv):not([class*="tv"]){font-size:var(--q-fs-h3);font-weight:600;line-height:1.3;letter-spacing:0}
#m .body h3,#m .lesson h3{font-size:19px}
#m .hm-mv h3{font-size:12.5px}
#m h1.k[data-sp] span{margin-right:0}
/* the menu bar: Windows draws a full scrollbar when its content is a pixel taller than the bar; hide it (phones still swipe it) */
#nav{overflow-y:hidden!important;scrollbar-width:none}#nav::-webkit-scrollbar{display:none}
/* the price ticker keeps moving: no pause button, no pause on hover (founders' decision) */
/* the logo artwork is cream for the dark theme: darken it on light backgrounds so it stays visible */
:root[data-theme="light"] img[src="/logo-mark.png"]{filter:brightness(.28) sepia(.35) saturate(1.4)}
/* Compare: the period and source under each company figure */
.cmpt small.cmsrc{display:block;font-size:11px;line-height:1.3;color:var(--mu);margin-top:2px;font-weight:400;white-space:normal}
/* Solid surfaces (Dec 2026 audit): no frosted-glass blur, glow or pointer shine. Menus, dialogs, the header and the
   sub-navigation sit on the page color with a 1px line, the look that was only used for reduced transparency before. */
header::before,nav#nav,.mm,#res,.qcp-box,.qm .box,.qsheet,.qf-pop,#sub{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
header::before,nav#nav,.mm,#res,.qcp-box,.qm .box,.qsheet,.qf-pop{background:rgb(var(--bgc))!important}
#sub{background:rgb(var(--bgc))!important}
.mm,#res,.qcp-box,.qm .box,.qsheet,.qf-pop{box-shadow:0 0 0 1px var(--ln),0 8px 24px -12px rgba(0,0,0,.35)!important}
.qpill{box-shadow:none!important}#sub.qpill-host .qpill{box-shadow:none!important}
.qglint::before{display:none!important}
/* backdrop-filter made each panel a containing block and stacking context; keep both so hidden labels and layered children stay put */
.pan{position:relative;isolation:isolate;background:var(--s1)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.body{isolation:isolate;background:rgb(var(--bgc))!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.fst{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;background:var(--s1)!important}
/* The animated background chart is made-up decoration, not data: show it only behind the homepage hero, never behind research, data or reading pages */
body:not(.hm-bg) #tr{display:none!important}
/* Touch targets (WCAG 2.2 2.5.8, at least 24 x 24 px): small icon buttons keep their look but get a larger invisible hit area */
.qinfo{position:relative}.qinfo::after{content:'';position:absolute;inset:-4px}
button[aria-label^="Remove"],button[aria-label^="Close"],button[aria-label^="Dismiss"],button.x{min-width:24px;min-height:24px}
.qctd>summary{padding:4px 0}
/* Sub-navigation tabs: one line, and they scroll inside their own row instead of widening the page (tablets, small laptops) */
#sub{overflow-x:auto;overflow-y:hidden;scrollbar-width:none;max-width:100vw;box-sizing:border-box}#sub::-webkit-scrollbar{display:none}#sub a{white-space:nowrap;flex-shrink:0}
/* Market strip (Dec 2026 redesign): static, not a moving ticker. Moving text with no pause control fails WCAG 2.2.2,
   and a still strip is calmer. Prices update in place; scroll sideways (or Tab to it and use the arrow keys) for more. */
#tpb{display:none!important}
#tape{display:flex!important;overflow-x:auto!important;overscroll-behavior-x:contain;scrollbar-width:none}#tape::-webkit-scrollbar{display:none}
#tape:before,#tape:after{display:none!important}
#tape .tt{flex:none;animation:none!important;transform:none!important;will-change:auto}
#tape .qfresh{position:sticky;right:0;margin-left:auto;background:var(--bg);z-index:1}
/* buttons: one height per size, never wrapping onto two lines */
#m .btn{min-height:var(--q-ctl);padding:0 15px;font-size:var(--q-fs-ctl);line-height:1.2;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;vertical-align:middle;box-sizing:border-box}
#m .sc.hx .cta .btn,#m .hm .cta .btn,#m .btn.lg{min-height:var(--q-ctl-lg);padding:0 22px;font-size:15px}
#m .chip{min-height:var(--q-ctl-sm);padding:0 13px;font-size:13px;line-height:1.2;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;vertical-align:middle;box-sizing:border-box;align-self:center}
#m .btn:focus-visible,#m .chip:focus-visible{outline:2px solid var(--focus,#4c8dff);outline-offset:2px}
@media (max-width:640px){#m .btn{min-height:40px}#m .chip{min-height:36px}}
/* tables: one header and cell style; numbers line up */
#m table:not(.tvt) th{font-size:var(--q-fs-th);font-weight:600;letter-spacing:.03em;color:var(--mu);padding:8px 10px;text-align:left;white-space:nowrap}
#m table:not(.tvt) td{font-size:var(--q-fs-td);padding:9px 10px;font-variant-numeric:tabular-nums}
#m table:not(.tvt) th.r,#m table:not(.tvt) td.r,#m table:not(.tvt) td.num{text-align:right}
@media (max-width:640px){#m table:not(.tvt) th{padding:7px 8px}#m table:not(.tvt) td{font-size:13.5px;padding:8px}}
`;

export function initUi(): void {
  try { localStorage.removeItem('q_tp'); } catch { /* an old "ticker paused" choice no longer applies */ }
  const put = () => { document.getElementById('qui-css')?.remove(); document.head.insertAdjacentHTML('beforeend', `<style id="qui-css">${CSS}</style>`); };
  put();
  // page headers are drawn one word per span for an entrance animation, with no spaces between them, so screen
  // readers and copy-paste got "WhobuildsQuanteraandwhy.". Put real spaces back (the CSS gap is removed to match).
  const space = () => document.querySelectorAll<HTMLElement>('#m h1.k:not([data-sp])').forEach(h => {
    h.setAttribute('data-sp', '1');
    [...h.children].slice(0, -1).forEach(sp => sp.after(document.createTextNode(' ')));
  });
  const mm = document.getElementById('m');
  if (mm) new MutationObserver(space).observe(mm, { childList: true, subtree: true });
  // pages without an h1 (stock, lesson) use their first h2 as the title: give it the shared title style
  const main = document.getElementById('m');
  const title = () => { if (!main || main.querySelector('h1')) return; const h = main.querySelector('h2'); if (h && !h.classList.contains('qpt') && h.getBoundingClientRect().top - main.getBoundingClientRect().top < 320) h.classList.add('qpt'); };
  if (main) { let u = 0; new MutationObserver(() => { clearTimeout(u); u = window.setTimeout(title, 40); }).observe(main, { childList: true, subtree: true }); }
  // legacy code adds style blocks later as features load; keep this sheet last so it stays the final word
  let t = 0;
  new MutationObserver(() => { if (document.head.lastElementChild?.id !== 'qui-css') { clearTimeout(t); t = window.setTimeout(put, 50); } }).observe(document.head, { childList: true });
}
