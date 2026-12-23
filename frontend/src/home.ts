// Quantera's identity on the pages a first-time visitor sees:
// - Homepage: a research-first hero ("Same news. Different world.") with a real reaction comparison beside it, then the
//   research desk, today's markets, the Student and Professional paths, tools, and questions with the email sign-up.
// - About: an honest account of who runs Quantera and why, its research rules and what's next.
// - A browser-tab title and description for every page (they were all the same before).
import { library } from './library';
import { turnstileToken } from './turnstile';
import { mountHero3d } from './hero3d';

// ---------- About: founders ----------
// To add an approved photo: put it in frontend/public/founders/ (about 800×600, JPEG or WebP, under 120 KB) and set
// photo below, e.g. '/founders/aarav.jpg'. To add an approved profile: links: [['LinkedIn', 'https://…']].
// Until then each card shows a monogram placeholder and no links. Keep build-legal.py (the static /about page) in step.
interface Founder { name: string; bio: string; photo: string; links: [string, string][] }
const CONTRIBUTES = ['Research', 'Website development', 'Technology', 'Branding', 'Design', 'Content creation', 'Business strategy'];
const FOUNDERS: Founder[] = [
  { name: 'Aarav Gupta', photo: '', links: [],
    bio: 'Aarav is a student and co-founder of Quantera Research. He is passionate about investing and believes students should have better opportunities to learn how financial markets and businesses work. With his twin brother Aryan, he works on every part of Quantera, from the research to the platform itself.' },
  { name: 'Aryan Gupta', photo: '', links: [],
    bio: 'Aryan is a student and co-founder of Quantera Research. He shares his twin brother Aarav’s passion for investing and the belief that students deserve a clearer way into financial markets and the businesses behind them. The two build Quantera together and share its responsibilities rather than dividing them.' },
];
const founderCard = (f: Founder) => {
  const initials = f.name.split(' ').map(w => w[0]).join('');
  const pic = f.photo
    ? `<img src="${esc(f.photo)}" alt="Portrait of ${esc(f.name)}" width="800" height="600" loading="lazy" decoding="async">`
    : `<span class="mono" aria-hidden="true">${esc(initials)}</span>`;
  const links = f.links.length ? `<p class="qfo-ln">${f.links.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}<span class="vh"> profile of ${esc(f.name)} (opens in a new tab)</span></a>`).join('')}</p>` : '';
  return `<article class="qfo-card"><div class="qfo-ph${f.photo ? '' : ' empty'}">${pic}</div><div class="qfo-bd">
    <h3>${esc(f.name)}</h3><p class="qfo-t">Co-Founder</p><p class="qfo-bio">${esc(f.bio)}</p>
    <p class="qfo-k">Contributes to</p><ul class="qfo-tags" aria-label="${esc(f.name)} contributes to">${CONTRIBUTES.map(c => `<li>${c}</li>`).join('')}</ul>${links}</div></article>`;
};
const PILLARS: [string, string][] = [
  ['Independent research', 'Studies of companies and how markets react to the news, with every figure traced to its source.'],
  ['Financial analytics', 'Statements, valuation and comparison tools built on primary data such as SEC filings.'],
  ['Interactive technology', 'Charts, screeners and practice tools you can use, not just read about.'],
  ['Accessible education', 'Lessons and explanations that start from real companies and real events.'],
];
const FOUNDERS_HTML = () => `<section class="qfo" aria-labelledby="qfo-h"><p class="qfo-ey">The founders</p><h2 id="qfo-h">Who we are</h2>
    <p>Quantera was founded by twin brothers <b>Aarav Gupta</b> and <b>Aryan Gupta</b>, who are students. They research, write, design and build Quantera together, and its responsibilities are shared rather than formally divided.</p>
    <div class="qfo-grid">${FOUNDERS.map(founderCard).join('')}</div>
    <p>Quantera is an independent initiative: we are not a bank, broker, investment adviser or research firm, and we have no outside investors or institutional partners.</p></section>
    <section class="qfo-vis" aria-labelledby="qfo-v"><p class="qfo-ey">Our vision</p><h2 id="qfo-v">What we’re building</h2>
    <p>Our long-term aim is one platform that connects four things that are usually kept apart:</p>
    <ol class="qfo-pl">${PILLARS.map(([t, d], i) => `<li><span class="n" aria-hidden="true">0${i + 1}</span><b>${t}</b><p>${d}</p></li>`).join('')}</ol>
    <p class="qfo-note">This is an ambition we are working toward, not a finished product. Some of it is on the site today; much of it is still being built.</p></section>`;
const FOUNDERS_CSS = `.qfo-ey{margin:38px 0 -4px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:var(--ac)}
.qab .qfo h2,.qab .qfo-vis h2{margin-top:6px}
.qfo-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin:22px 0}
.qfo-card{display:flex;flex-direction:column;border:1px solid var(--ln);border-radius:12px;background:var(--s1);overflow:hidden;transition:border-color .25s ease,transform .25s ease,box-shadow .25s ease}
.qfo-card:hover{border-color:rgba(var(--acc),.45);transform:translateY(-2px);box-shadow:0 14px 32px -22px rgba(0,0,0,.55)}
.qfo-ph{position:relative;aspect-ratio:4/3;background:#0a0d13;border-bottom:1px solid var(--ln)}
.qfo-ph img{width:100%;height:100%;object-fit:cover;object-position:50% 25%;display:block}
.qfo-ph.empty{display:grid;place-items:center;background:radial-gradient(120% 90% at 50% 30%,#161c26 0%,#0a0d13 70%)}
.qfo-ph.empty::after{content:"";position:absolute;inset:14px;border:1px solid rgba(var(--acc),.18);border-radius:6px;pointer-events:none}
.qfo-ph .mono{font-family:Fraunces,Georgia,serif;font-weight:300;font-size:clamp(44px,5vw,60px);letter-spacing:.12em;color:rgba(var(--acc),.82)}
html[data-theme=light] .qfo-ph.empty{background:radial-gradient(120% 90% at 50% 30%,#fbfaf6 0%,#eeece6 70%)}
.qfo-bd{padding:20px 22px 22px;position:relative}
.qfo-bd::before{content:"";display:block;width:28px;height:1px;background:var(--ac);margin-bottom:14px}
.qab .qfo-bd h3{margin:0;font-family:Fraunces,Georgia,serif;font-weight:400;font-size:clamp(22px,2vw,26px);letter-spacing:-.01em}
.qab .qfo-t{margin:2px 0 12px;font-size:12.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--mu)}
.qab .qfo-bio{margin:0 0 16px;font-size:15px;line-height:1.65}
.qab .qfo-k{margin:0 0 8px;font-size:12.5px;color:var(--mu)}
.qfo-tags{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.qab .qfo-tags li{font-size:12.5px;line-height:1;padding:7px 10px;border:1px solid var(--ln);border-radius:6px;color:var(--tx)}
.qfo-ln{display:flex;gap:14px;margin:16px 0 0}.qfo-ln a{font-size:14px}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.qfo-vis{margin-top:8px}
.qfo-pl{list-style:none;margin:18px 0 10px;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:var(--ln);border:1px solid var(--ln);border-radius:12px;overflow:hidden}
.qab .qfo-pl li{background:var(--s1);padding:18px 20px;margin:0}
.qfo-pl .n{display:block;font-size:12px;letter-spacing:.12em;color:var(--ac);margin-bottom:8px;font-variant-numeric:tabular-nums}
.qfo-pl b{display:block;font-family:Fraunces,Georgia,serif;font-weight:400;font-size:19px;margin-bottom:4px}
.qab .qfo-pl p{margin:0;font-size:14.5px;line-height:1.55;color:var(--mu)}
.qab .qfo-note{font-size:13.5px;color:var(--mu)}
@media (max-width:640px){.qfo-grid,.qfo-pl{grid-template-columns:1fr}.qfo-bd{padding:18px 18px 20px}}
@media (prefers-reduced-motion:reduce){.qfo-card{transition:none}.qfo-card:hover{transform:none}}`;

const CSS = `
.qh-brand{display:flex;align-items:center;gap:clamp(14px,1.6vw,22px);margin:0 0 clamp(26px,3vw,40px)}.qh-brand .mk{width:clamp(48px,6vw,84px);height:auto;flex:none;opacity:.95}.qh-brand .lk{display:inline-flex;flex-direction:column;gap:clamp(7px,.7vw,10px)}.qh-brand .wm{font:300 clamp(38px,7.4vw,112px)/.9 Fraunces,Georgia,serif;letter-spacing:.14em;margin-right:-.14em;text-transform:uppercase;color:var(--tx)}.qh-brand .rs{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:clamp(12px,1.25vw,18px);font-weight:600;color:var(--ac,#c8a96a);text-transform:uppercase}.qh-brand .rs::before,.qh-brand .rs::after{content:'';flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(200,169,106,.6))}.qh-brand .rs::after{background:linear-gradient(90deg,rgba(200,169,106,.6),transparent)}.qh-brand .rs span{letter-spacing:.5em;margin-right:-.5em}
.hm .hm-open{justify-content:flex-start} /* top-anchored, so swapping in the branded hero doesn't move the text */
.hm .qh-h1{font:300 clamp(30px,4.2vw,60px)/1.05 Fraunces,Georgia,serif!important;letter-spacing:-.03em!important;margin:0 0 24px!important;color:var(--tx)}
.hm .qh-h1 em{font-style:italic;color:var(--ac,#c8a96a)}
.qh-alt{display:inline-block;margin-top:14px;font-size:14px;color:var(--mu)}.qh-alt:hover{color:var(--tx)}
.qh-desk{margin:8px 0 8px}.qh-desk>h2{margin:0}.qh-desk>.sub{margin:4px 0 16px}
.qh-grid{display:grid;grid-template-columns:1.35fr 1fr 1fr;gap:14px}
@media (max-width:980px){.qh-grid{grid-template-columns:1fr}}
.qh-card{display:flex;flex-direction:column;gap:8px;border:1px solid var(--ln);border-radius:16px;padding:20px 22px;background:var(--s1);color:inherit;text-decoration:none;transition:border-color .15s}
a.qh-card:hover{border-color:rgba(var(--acc),.55)}
.qh-card small{font-size:11.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--ac,#c8a96a);font-weight:600}
.qh-card b{font-family:Fraunces,Georgia,serif;font-weight:400;font-size:clamp(20px,1.9vw,25px);line-height:1.25}
.qh-card p{margin:0;color:var(--mu);font-size:14.5px;line-height:1.55}.qh-card .go{margin-top:auto;padding-top:6px;font-size:14px;color:var(--tx)}
.qh-card ul{margin:0;padding-left:18px;color:var(--mu);font-size:14px;line-height:1.6}
.qh-nl{display:grid;grid-template-columns:1fr minmax(0,420px);gap:20px;align-items:center;border:1px solid var(--ln);border-radius:16px;padding:22px 24px;background:var(--s1)}
.qh-nl h3{margin:0 0 4px;font-family:Fraunces,Georgia,serif;font-weight:400;font-size:24px}.qh-nl p{margin:0;color:var(--mu);font-size:14.5px}
.qh-nl form{display:flex;gap:8px;flex-wrap:wrap}.qh-nl input.nm{flex:0 1 170px}.qh-nl input{flex:1;min-width:0;font:inherit;font-size:14px;padding:10px 12px!important}
.qh-nl .msg{grid-column:1/-1;font-size:13.5px;margin:0}
@media (max-width:760px){.qh-nl{grid-template-columns:1fr}}
.qab{max-width:820px}.qab .lede{font-size:clamp(18px,1.7vw,21px);line-height:1.6;color:rgba(var(--fgc),.86);margin:6px 0 26px}
.qab h2{font-family:Fraunces,Georgia,serif;font-weight:400;font-size:clamp(22px,2.2vw,28px)!important;margin:34px 0 10px}
.qab p,.qab li{font-size:16px;line-height:1.7}.qab .rules{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}
.qab .rules div{border:1px solid var(--ln);border-radius:14px;padding:14px 16px;background:var(--s1)}.qab .rules b{display:block;margin-bottom:4px}
.qab .rules p{margin:0;font-size:14.5px;color:var(--mu);line-height:1.55}
.hm-open>.qh-ex{position:absolute;right:0;top:clamp(150px,19vh,210px);width:min(380px,31vw);z-index:3}
.qh-ex{display:grid;gap:10px;padding:20px 22px;border-radius:18px;border:1px solid var(--ln);background:var(--s1);color:var(--tx);text-decoration:none;box-shadow:var(--q-shadow-2,0 10px 30px rgba(0,0,0,.12))}
.qh-ex:hover{border-color:rgba(var(--acc),.55)}.qh-ex>small{font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--ac);font-weight:600}
.qh-ex>b{font:400 21px/1.25 Fraunces,Georgia,serif}.qh-exr{display:grid;gap:12px}
.qh-exr>span{display:grid;grid-template-columns:52px minmax(0,1fr) 62px;gap:2px 10px;align-items:center}
.qh-exr i{font-style:normal;font-weight:700;font-size:14px}.qh-exr em{font-style:normal;font-weight:700;font-size:16px;text-align:right;font-variant-numeric:tabular-nums}
.qh-exr small{grid-column:2/-1;font-size:12px;color:var(--mu)}.qh-ex .bar{height:10px;border-radius:99px;background:rgba(var(--fgc),.07);overflow:hidden}
.qh-ex .bar span{display:block;height:100%;border-radius:99px}.qh-ex .bar .u{background:var(--up)}.qh-ex .bar .d{background:var(--dn)}
.qh-ex .src{font-size:12px;line-height:1.5;color:var(--mu)}.qh-ex .go{font-size:14px;font-weight:600}
@media (min-width:1100px){.hm-open:has(>.qh-ex)>div:first-child{max-width:calc(100% - min(420px,34vw))}.hm-open:has(>.qh-ex) .qh-brand .wm{font-size:clamp(38px,5.6vw,88px)}}
@media (max-width:1099px){.hm-open>.qh-ex{position:static;width:auto;max-width:560px;margin-top:26px}}
@media (max-width:640px){.qab .rules{grid-template-columns:1fr}}
${FOUNDERS_CSS}`;

// ---------- homepage: a real reaction comparison beside the headline ----------
// Live from the same endpoint as the Insights page (a past event, so the answer is cached for hours). Nothing is
// hard-coded: if it can't load, the card is removed rather than filled in.
const EX = { symbols: 'NVDA,AVGO,AMD', at: '2026-08-26T21:00:00Z' };
const EX_HREF = `#/insights/${EX.symbols}@${EX.at}`;
interface ExRow { symbol: string; name: string; move: number; sigmas: number | null }
let exData: Promise<{ day0: string; companies: ExRow[] } | null> | null = null;
const exLoad = (): NonNullable<typeof exData> => exData ||= fetch(`/api/reaction?symbols=${EX.symbols}&at=${encodeURIComponent(EX.at)}`)
  .then(r => (r.ok ? r.json() : null)).catch(() => null).then((d: { day0: string; companies: ExRow[] } | null) => { if (!d) exData = null; return d; });
async function example(open: HTMLElement): Promise<void> {
  if (open.querySelector('.qh-ex')) return;
  const box = document.createElement('a'); box.className = 'qh-ex'; box.href = EX_HREF;
  box.innerHTML = '<small>A real example</small><b>Loading the comparison…</b>';
  open.appendChild(box);
  const d = await exLoad(), rows = (d?.companies || []).filter(c => c.move != null && isFinite(c.move));
  if (rows.length < 2 || !d) { box.remove(); return; }
  const top = Math.max(...rows.map(c => Math.abs(c.move)), 1), pc = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
  const day = new Date(d.day0 + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  box.innerHTML = `<small>A real example · ${esc(day)}</small><b>Nvidia reported results. Three chip stocks, three reactions.</b>
    <span class="qh-exr">${rows.map(c => `<span><i>${esc(c.symbol)}</i><span class="bar" aria-hidden="true"><span class="${c.move >= 0 ? 'u' : 'd'}" style="width:${Math.max(2, Math.abs(c.move) / top * 100)}%"></span></span><em class="${c.move >= 0 ? 'up' : 'dn'}">${pc(c.move)}</em><small>${c.sigmas == null ? '' : `${Math.abs(c.sigmas).toFixed(1)}× its normal day`}</small></span>`).join('')}</span>
    <span class="src">First session after the news, from daily closing prices. “Normal day” compares the company’s own part of the move with its usual one.</span><span class="go">See what explains the gap →</span>`;
}

// ---------- homepage ----------
function hero(open: HTMLElement): void {
  const inner = open.querySelector(':scope > div'); if (!inner || inner.hasAttribute('data-qh')) return;
  inner.setAttribute('data-qh', '1');
  const facts = inner.querySelector('.hm-facts')?.outerHTML || '';
  inner.innerHTML = `<div class="qh-brand" role="img" aria-label="Quantera Research"><img class="mk" src="/logo-mark.png" alt="" width="84" height="84"><span class="lk"><span class="wm">Quantera</span><span class="rs"><span>Research</span></span></span></div>
    <h1 class="qh-h1">Same news.<br><em>Different world.</em></h1>
    <p class="lead">The same headline can send one stock up and leave its rival behind. Quantera shows you why: how much was the whole market, how much was the company, and how unusual the move really was. Every number has a source.</p>
    <div class="cta"><a class="btn p" href="${EX_HREF}">See why stocks react differently</a><a class="btn" href="#/research">Read the research</a></div>
    <a class="qh-alt" href="#/trade">Or practice investing with $100,000 of virtual money →</a>
    <div class="fine" style="margin-top:12px">Free and student-led. No sign-up needed. For education, not investment advice.</div>${facts}`;
  const f = inner.querySelector('.hm-facts');
  if (f) f.innerHTML = `<span><b>SEC financials</b> for every US stock</span><span><b>44 countries</b> of market prices</span><span><b>43</b> free lessons</span><a href="#/private"><b>100+</b> private company valuations →</a>`;
}

async function desk(hm: HTMLElement): Promise<void> {
  const open = hm.querySelector('.hm-open'); if (!open || hm.querySelector('.qh-desk')) return;
  const sec = document.createElement('section'); sec.className = 'qh-desk qin'; // qin: shown straight away (the homepage's scroll-reveal hides sections until revealed)
  sec.innerHTML = `<h2>From the research desk</h2><p class="sub">Original studies and the questions behind them. <a href="#/research">All research →</a></p>
    <div class="qh-grid"><a class="qh-card" id="qhst" href="#/research"><small>Latest study</small><b>Loading…</b></a>
    <a class="qh-card" href="#/insights/NVDA,AMD,SMCI,AVGO@2026-08-26T21:00:00Z"><small>Insights</small><b>Same results, different reactions</b><p>Nvidia's results on August 26 moved chip stocks by very different amounts. See how much of each move was the whole market, how unusual it was for each stock, and what usually explains the gap.</p><span class="go">Compare the reactions →</span></a>
    <a class="qh-card" href="#/about"><small>How we work</small><b>No source, no number</b><ul><li>Primary sources first: SEC filings and official releases</li><li>Facts and interpretation labeled separately</li><li>Every calculation re-run before publication</li></ul><span class="go">About Quantera Research →</span></a></div>`;
  open.after(sec);
  try {
    const lib = await library(), a = lib.articles[0], c = sec.querySelector('#qhst') as HTMLAnchorElement;
    if (a && c) { c.href = `#/research/${a.slug}`; c.innerHTML = `<small>Latest study · ${esc(a.category)}</small><b>${esc(a.title)}</b><p>${esc(a.dek)}</p><span class="go">Read the study →</span>`; }
  } catch { const c = sec.querySelector('#qhst'); if (c) c.innerHTML = '<small>Research</small><b>Browse the research library</b><span class="go">Open →</span>'; }
}

function newsletter(hm: HTMLElement): void {
  const faq = hm.querySelector('#faq'); if (!faq || hm.querySelector('.qh-nl')) return;
  const sec = document.createElement('div'); sec.style.marginTop = '28px';
  faq.append(sec);
  newsletterForm(sec, 'home');
}

/** The research-updates sign-up, used on the homepage and in Settings → Updates. */
export function newsletterForm(sec: HTMLElement, source: string): void {
  sec.innerHTML = `<div class="qh-nl"><div><h3>New research, by email</h3><p>One short email when we publish a new study. No spam, no selling your address, unsubscribe any time.</p></div>
    <form novalidate><input class="nm" type="text" placeholder="First name (optional)" aria-label="First name (optional)" autocomplete="given-name" maxlength="40"><input class="em" type="email" required placeholder="you@example.com" aria-label="Email address" autocomplete="email"><button class="btn p" type="submit">Notify me</button></form><p class="msg" aria-live="polite"></p></div>`;
  const form = sec.querySelector('form') as HTMLFormElement, inp = form.querySelector('input.em') as HTMLInputElement, nm = form.querySelector('input.nm') as HTMLInputElement, msg = sec.querySelector('.msg') as HTMLElement;
  form.onsubmit = async e => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(inp.value.trim())) { msg.textContent = 'Please enter a valid email address.'; return; }
    msg.textContent = 'Signing you up…';
    let ts: string | null = null;
    try { ts = await turnstileToken(form); } catch { msg.textContent = 'The anti-spam check could not load. Please try again.'; return; }
    try {
      const r = await fetch('/api/waitlist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: inp.value.trim(), name: nm.value.trim(), interest: 'research-updates', source, ...(ts ? { turnstile: ts } : {}) }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { msg.textContent = 'Thanks. We’ll email you when the next study is published.'; inp.value = ''; nm.value = ''; track('newsletter_join'); }
      else msg.innerHTML = r.status === 503 ? 'Email sign-ups open soon. Meanwhile, follow <a href="https://instagram.com/quantera.research" target="_blank" rel="noopener">@quantera.research</a> for new research.' : esc(j.error || 'That didn’t work. Please try again.');
    } catch { msg.textContent = 'Could not reach the server. Please try again.'; }
  };
}

function home(): void {
  const hm = document.querySelector<HTMLElement>('#m .hm'); if (!hm) return;
  const open = hm.querySelector<HTMLElement>('.hm-open'); if (open) { hero(open); mountHero3d(open); void example(open); }
  desk(hm); newsletter(hm);
  const doHead = [...hm.querySelectorAll('section > h2')].find(h => /What you can do here/.test(h.textContent || ''));
  if (doHead) { doHead.textContent = 'Tools for your own research'; const sub = doHead.nextElementSibling; if (sub?.classList.contains('sub')) sub.textContent = 'Free to use, no account needed.'; }
}

// ---------- About ----------
// The router replaces each page's first h2 (and the paragraph after it) with its own page header; the empty h2
// first takes that place so the article's own headings stay.
function about(): void {
  const m = document.getElementById('m'); if (!m) return;
  m.innerHTML = `<h2 hidden aria-hidden="true"></h2><article class="qab">
    <p class="lede">Quantera Research is a student-led financial research, education and technology initiative. We study how companies and markets react to the news, publish what we find with every source shown, and build free tools so anyone can check the work.</p>
    <h2>Why we started</h2>
    <p>Quantera was founded by twin brothers Aarav Gupta and Aryan Gupta, who share a passion for investing and financial markets.</p>
    <p>We believed that students should have better opportunities to understand businesses, financial markets and the reasoning behind financial decisions. We started building Quantera to bring independent research, accessible financial education and useful analytical tools together in one platform.</p>
    <p>Financial news tells you what happened. It rarely explains why the same story moves one company 5% and another 25%, how unusual a move really was, or what the numbers in a company’s filings actually say. The tools that join all of this up are built for professionals and cost thousands a year, and much of what is free is scattered, full of jargon or unsourced.</p>
    <p>We wanted one place where the research comes first, every number shows where it came from, and learning is built in rather than bolted on.</p>
    ${FOUNDERS_HTML()}
    <h2>How we research</h2>
    <div class="rules">
      <div><b>Primary sources first</b><p>Company filings with the SEC, official releases and exchange data come before news coverage or opinion.</p></div>
      <div><b>No source, no number</b><p>If we can’t verify a figure, we say it wasn’t found rather than estimate it.</p></div>
      <div><b>Facts apart from interpretation</b><p>What happened is labeled separately from what it might mean. Things that happen at the same time are never presented as cause and effect.</p></div>
      <div><b>Checked before publishing</b><p>Every calculation is re-run independently, and every study states its limits.</p></div>
    </div>
    <p><a href="/methodology">Data sources and methodology</a>: who supplies each kind of data and how delayed it can be.</p>
    <h2>What you’ll find here</h2>
    <ul><li><a href="#/research">Research</a>: our published studies of companies, earnings and market events.</li>
      <li><a href="#/insights">Insights</a>: compare how different companies reacted to the same news, measured against the market and each stock’s normal day.</li>
      <li><a href="#/stocks">Company research</a>: financial statements from SEC filings, valuation, competitors and earnings history for any US stock.</li>
      <li><a href="#/learn">Academy</a>: 43 short lessons and exercises, from reading a chart to valuing a company.</li>
      <li><a href="#/trade">Practice</a>: paper trading with $100,000 of virtual money, always labeled as practice.</li></ul>
    <h2>Our educational mission</h2>
    <p>Learning finance should start from real companies and real events, not abstract definitions. Every lesson links to a company you can open, every ratio explains how it is calculated, and the Academy includes exercises where you interpret what actually happened before seeing the answer.</p>
    <h2>What’s next</h2>
    <p>Our long-term research question is how companies of different sizes react to comparable events: how large the moves are, how long they last and how they recover. We are building that dataset one study at a time, and we hope to open it to other students who want to research with us.</p>
    <h2 id="qab-contact">Get in touch</h2>
    <p>Email us at <a href="mailto:quantera.org@gmail.com">quantera.org@gmail.com</a>, or follow and message us on Instagram at <a href="https://instagram.com/quantera.research" target="_blank" rel="noopener">@quantera.research</a>. If you spot an error in our research, please tell us: we correct it and note the change.</p>
    <p class="mu" style="font-size:13.5px">Everything on Quantera is for education. It is not investment advice or a recommendation to buy or sell any security. <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/accessibility">Accessibility</a></p></article>`;
}

// ---------- titles for every page ----------
const TITLES: Record<string, [string, string]> = {
  '': ['Quantera Research: same news, different world', 'Student-led research into how companies and markets react to the news, with free tools to check it yourself: SEC financials, reaction analysis, charts and an Academy.'],
  markets: ['Markets today', 'Indexes, movers, sectors and the economy, with the data source and time on every figure.'],
  world: ['World markets', 'Stock markets in 44 countries, with currencies and commodities.'],
  news: ['Market news, explained', 'Headlines with the companies they move and a plain-English explanation of why it matters.'],
  story: ['News story, explained', 'What happened, who it affects and how each company reacted.'],
  stocks: ['All stocks', 'Over 11,000 US stocks and funds, plus major markets worldwide.'],
  screener: ['Stock screener', 'Filter stocks by size, valuation, growth and dividends.'],
  compare: ['Compare stocks', 'Compare companies side by side.'],
  ipos: ['IPO calendar', 'Upcoming and recent stock market listings.'],
  calendar: ['Earnings and economic calendar', 'Earnings dates, IPOs and official US economic releases.'],
  macro: ['Economy', 'Inflation, jobs, growth and interest rates from official sources.'],
  trade: ['Paper trading', 'Practice investing with $100,000 of virtual money on real prices.'],
  portfolio: ['Practice portfolio', 'Your paper portfolio against the S&P 500, with risk and a trade journal.'],
  planner: ['Goal planner', 'How much to invest each month to reach a goal.'],
  learn: ['Academy', 'Short lessons and exercises, from reading a chart to valuing a company.'],
  lesson: ['Lesson', 'A short Quantera Academy lesson.'],
  glossary: ['Glossary', 'Finance terms explained in plain English.'],
  ai: ['Ask Quantera', 'Answers grounded in market data and SEC filings, with sources.'],
  report: ['AI deep research', 'An AI outlook, analysts’ consensus and technicals, side by side, from sourced data.'],
  valuation: ['Valuation', 'A discounted cash flow model on real filed figures, with every assumption visible.'],
  private: ['Private company valuations', 'Valuations of 100+ private companies, with how each was worked out.'],
  about: ['About Quantera Research', 'Who runs Quantera, why it exists and how we research.'],
  settings: ['Settings', 'Your account, preferences, notifications and privacy.'],
  leaderboard: ['Leaderboard', 'Paper trading leaderboard.'],
  options: ['Options basics', 'How options pay off, explained with an interactive chart.'],
  ratios: ['Ratio calculator', 'Work out a company’s main financial ratios from its SEC filings, with each formula shown.'],
  dashboard: ['Dashboard', 'Your Quantera dashboard: markets, research and learning in one place.'],
};
const OWN = new Set(['insights', 'research', 'challenge', 'statex', 'pvt']); // these pages set their own titles
function setMeta(): void {
  const parts = location.hash.replace(/^#\/?/, '').split('/'), r = parts[0] || '';
  if (OWN.has(r)) return;
  let t = TITLES[r];
  if (r === 'asset' && parts[1]) { const s = decodeURIComponent(parts[1]).toUpperCase().slice(0, 12); t = [`${s} stock: price, financials and research`, `${s}: price, chart, SEC financial statements, valuation, competitors and earnings history.`]; }
  // Any page without its own entry still gets its router header as the title, so the previous page's title never lingers.
  if (!t && typeof TT !== 'undefined' && TT[r]) t = TT[r];
  if (!t) t = ['Quantera Research', ''];
  document.title = r === '' ? t[0] : `${t[0]} | Quantera`;
  const md = document.querySelector('meta[name=description]'); if (md && t[1]) md.setAttribute('content', t[1]);
}

export function initHome(): void {
  document.head.insertAdjacentHTML('beforeend', `<style id="qh-css">${CSS}</style>`);
  (TT as Record<string, [string, string]>).about = ['About', 'Quantera Research: who we are and how we work.']; // the router draws this as the page header
  PAGES.about = (a?: string) => {
    track('view_about'); about();
    // #/about/founders and #/about/contact (footer, Settings) open the page at that part
    const id = a === 'founders' ? 'qfo-h' : a === 'contact' ? 'qab-contact' : '';
    if (id) setTimeout(() => { const el = document.getElementById(id); if (el) { el.style.scrollMarginTop = '120px'; el.scrollIntoView({ block: 'start' }); } }, 120);
  };
  const main = document.getElementById('m');
  if (main) { let t = 0; new MutationObserver(() => { clearTimeout(t); t = window.setTimeout(home, 20); }).observe(main, { childList: true }); }
  home();
  window.addEventListener('hashchange', () => setTimeout(setMeta, 0));
  setMeta();
}
