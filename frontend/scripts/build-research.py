#!/usr/bin/env python3
"""Builds the Research Library from scripts/research.json.

Writes, in frontend/public:
  research/index.html          the library page (static, indexable)
  research/<slug>.html         one article page each, with Article structured data
  insights.html                how the reaction analysis works (static, indexable)
  research/index.json          the list the app's library page (#/research) reads
  research/<slug>.json         each article for the app's reader (#/research/<slug>)
  sitemap-research.xml         and adds it to sitemap.xml

Run after editing research.json:  python3 frontend/scripts/build-research.py
"""
import html, json, os, re

SITE = 'https://quanteraorg.vercel.app'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public')
E = html.escape

HEAD_JS = ("<script>try{var t=JSON.parse(localStorage.getItem(\"q_theme\"));if(t==\"system\")t=matchMedia(\"(prefers-color-scheme: light)\").matches?\"light\":\"dark\";"
           "if(t!=\"dark\"){document.documentElement.dataset.theme=\"light\";document.querySelector(\"meta[name=theme-color]\").content=\"#f7f5f0\"}}catch(e){}</script>"
           "<script>(function(){var v=null;try{v=JSON.parse(localStorage.getItem('q_priv')||'null')}catch(e){}"
           "var sig=navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||window.doNotTrack==='1';var ok=!sig&&(v?v==='all':true);"
           "if(ok){window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};var s=document.createElement('script');s.defer=true;s.src='/_vercel/insights/script.js';document.head.appendChild(s)}})()</script><script defer src=\"/ga.js\"></script>")
FOOT = open(os.path.join(HERE, 'footer.html'), encoding='utf-8').read().strip()  # one footer for the whole site (see sync-footer.mjs)
STYLE = ('<style>''.cls{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;border-radius:6px;padding:2px 7px;margin-right:6px;background:rgba(76,141,255,.16);color:#9cbcf0;vertical-align:1px}:root[data-theme="light"] .cls{color:#24508f;background:rgba(36,80,143,.1)}:root[data-theme="light"] .lbl{color:#6b4e12;border-color:rgba(107,78,18,.45)}:root[data-theme="light"] .upd h2{color:#6b4e12}''.depthbar{display:inline-flex;flex-wrap:wrap;border:1px solid rgba(127,127,127,.35);border-radius:99px;overflow:hidden;margin:0 0 18px}''.depthbar button{font:inherit;font-size:13.5px;background:none;border:0;color:inherit;opacity:.75;padding:8px 14px;cursor:pointer}.depthbar button.on{opacity:1;background:rgba(232,199,122,.16)}''.depth-overview .dz[data-depth=detail],.depth-overview .dz[data-depth=method],.depth-overview .toc{display:none}''.depth-method .dz[data-depth=overview],.depth-method .dz[data-depth=detail],.depth-method .toc{display:none}''.toc{border-left:2px solid rgba(232,199,122,.5);padding:4px 0 4px 14px;margin:18px 0}.toc ol{margin:6px 0 0;padding-left:18px;font-size:14px;line-height:1.75}''.terms dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 14px;margin:6px 0}.terms dt{font-weight:600}.terms dd{margin:0}@media(max-width:560px){.terms dl{grid-template-columns:1fr}.terms dd{margin-bottom:6px}}''.box.terms .src{font-size:12.5px}''main table{border-collapse:collapse;width:100%;font-size:14.5px;margin:10px 0 18px;font-variant-numeric:tabular-nums}'
         'main th,main td{border-bottom:1px solid rgba(127,127,127,.25);padding:8px 10px;text-align:left;vertical-align:top;white-space:normal}main td:first-child{white-space:nowrap}main th{font-weight:600;font-size:13px;color:var(--mu)}'
         '.dek{font-size:19px;line-height:1.5;color:var(--mu);margin:4px 0 14px}.meta{font-size:13.5px;color:var(--mu);margin:0 0 22px}.meta b{color:var(--ac)}'
         '.box{border:1px solid var(--ln);border-radius:14px;padding:14px 18px;margin:16px 0;background:var(--s1)}.box h2{margin-top:0;font-size:20px}'
         '.upd{border-color:rgba(232,199,122,.6)}.upd h2{color:#e8c77a}.lbl{display:inline-block;font-size:11px;letter-spacing:.06em;text-transform:uppercase;border:1px solid rgba(232,199,122,.45);color:#e8c77a;border-radius:999px;padding:2px 9px;margin-left:8px;vertical-align:3px}'
         '.chart{margin:8px 0 4px}.chart svg{width:100%;max-width:680px;height:auto}.chart text{fill:var(--mu);font-size:11px}.src{font-size:12.5px;color:var(--mu)}'
         # charts on cards, the reaction bar and the right-hand column (the app has the same rules in src/minichart.ts and src/library.ts)
         '.qmc{margin:0 0 12px}.qmc svg{display:block;width:100%;height:auto}.qmc span{display:block;font-size:11.5px;color:var(--mu);margin-top:4px}.qmc text{font:500 10px Manrope,system-ui,sans-serif;fill:var(--mu)}.qmc .s1{fill:var(--tx);opacity:.78}.qmc .s2{fill:var(--mu);opacity:.45}.qmc .z{stroke:var(--ln)}.qmc .l{fill:none;stroke:var(--tx);stroke-width:2}'
         '.rxb{margin:22px 0;padding:16px 18px;border:1px solid var(--ln);border-radius:14px;background:var(--s1)}.rxb figcaption span{display:block;font-size:13.5px;color:var(--mu)}.rxb p{font-size:14px;margin:10px 0 0;color:var(--mu)}.rxb p b{color:var(--tx)}'
         '.qrx-trk{position:relative;height:30px;border-radius:8px;background:rgba(127,127,127,.1);overflow:hidden;margin-top:12px}.qrx-trk>div{position:absolute}.qrx-band{top:0;bottom:0;background:rgba(127,127,127,.16);border-left:1px dashed rgba(127,127,127,.6);border-right:1px dashed rgba(127,127,127,.6)}.qrx-zero{top:0;bottom:0;width:1px;background:var(--mu)}.qrx-seg{top:15px;height:10px;border-radius:2px}.qrx-seg.m{top:5px;background:rgba(142,151,168,.85)}.qrx-seg.up{background:var(--up)}.qrx-seg.dn{background:var(--dn)}'
         'main.wide{max-width:1120px}.st>.hd,.st>.bd{max-width:760px}.side h2{font-size:14px;margin:0 0 8px}.side dl{margin:0 0 20px}.side dl div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--ln);font-size:14px}.side dt{color:var(--mu)}.side dd{margin:0;font-weight:600;text-align:right;white-space:nowrap}'
         '@media(min-width:1040px){.st{display:grid;grid-template-columns:minmax(0,760px) minmax(0,280px);grid-template-rows:auto 1fr;gap:0 56px}.side{grid-column:2;grid-row:1/span 2;position:sticky;top:84px;align-self:start;padding-top:44px}.st>.hd,.st>.bd{grid-column:1}}'
         'ol.srcs li{margin:6px 0;font-size:14px}ol.srcs small{color:var(--mu)}.lib a.card{display:block;border:1px solid var(--ln);border-radius:14px;padding:16px 18px;margin:12px 0;color:inherit;text-decoration:none;background:var(--s1)}'
         '.lib a.card:hover{border-color:var(--ac)}.lib .card b{display:block;font-weight:600;font-size:18px;line-height:1.3;margin:4px 0}.lib .card small{color:var(--mu)}'
         '@media(max-width:640px){main table{display:block;overflow-x:auto}}</style>')


def head(path, title, desc, kind='article', ld=None):
    t, d = E(title), E(desc)
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{t} | Quantera Research</title><meta name="description" content="{d}"><link rel="canonical" href="{SITE}/{path}">'
            '<link rel="icon" href="/favicon-64.png"><link rel="stylesheet" href="/fonts/fonts.css"><link rel="stylesheet" href="/seo.css">'
            f'<meta name="theme-color" content="#070d1f">{HEAD_JS}<meta property="og:type" content="{kind}"><meta property="og:site_name" content="Quantera Research">'
            f'<meta property="og:title" content="{t}"><meta property="og:description" content="{d}"><meta property="og:url" content="{SITE}/{path}">'
            f'<meta property="og:image" content="{SITE}/og.png"><meta name="twitter:card" content="summary_large_image">'
            + (f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>' if ld else '') + STYLE +
            '</head><body><a href="#main" style="position:absolute;left:-999px" onfocus="this.style.left=\'12px\'" onblur="this.style.left=\'-999px\'">Skip to content</a>'
            '<header><a class="logo" href="/"><img src="/logo-mark.png" alt="" width="26" height="26">QUANTERA</a><nav><a href="/research">Research</a><a href="/stocks">Stocks</a>'
            '<a href="/private-companies">Private companies</a><a href="/learn">Learn</a><a class="cta" href="/#/markets">Open the app</a></nav></header>')


def nice_date(d):
    y, m, dd = d.split('-')
    return f"{['January','February','March','April','May','June','July','August','September','October','November','December'][int(m)-1]} {int(dd)}, {y}"


def chart_svg(c):
    """Grouped bars, one group per label; zero line in the middle. Static and accessible (role=img with a description)."""
    W, H, L, B, T = 640, 240, 40, 30, 14
    vals = [v for s in c['series'] for v in s['values']]
    top = max(1.0, max(abs(v) for v in vals)) * 1.15
    n, k = len(c['labels']), len(c['series'])
    gw = (W - L - 10) / n
    bw = min(26, gw / (k + 1))
    plain = c.get('plain') and min(vals) >= 0  # positive-only data: baseline at the bottom, no + signs
    Y = (lambda v: T + (H - B - T) * (1 - v / top)) if plain else (lambda v: T + (H - B - T) / 2 * (1 - v / top))
    cols = ['#c8a96a', '#8e97a8', '#22c55e']
    out = [f'<line x1="{L}" x2="{W-10}" y1="{Y(0):.1f}" y2="{Y(0):.1f}" stroke="rgba(142,151,168,.45)"/>']
    step = c.get('step') or (2 if top <= 10 else 5)
    v = 0 if plain else -int(top // step) * step
    while v <= top:
        lab = (f'{v:g}' if plain else f'{v:+g}') + c.get("unit", "")
        out.append(f'<text x="{L-6}" y="{Y(v)+4:.1f}" text-anchor="end">{E(lab)}</text>' if v else f'<text x="{L-6}" y="{Y(0)+4:.1f}" text-anchor="end">0</text>')
        v += step
    for i, lab in enumerate(c['labels']):
        x0 = L + gw * i + (gw - bw * k) / 2
        for j, s in enumerate(c['series']):
            val = s['values'][i]
            y, h = (Y(val), Y(0) - Y(val)) if val >= 0 else (Y(0), Y(val) - Y(0))
            out.append(f'<rect x="{x0 + j*bw:.1f}" y="{y:.1f}" width="{bw-3:.1f}" height="{max(1,h):.1f}" fill="{cols[j % 3]}" rx="2"><title>{E(s["name"])} {E(lab)}: {(f'{val:.2f}' if plain else f'{val:+.2f}')}{E(c.get("unit",""))}</title></rect>')
        out.append(f'<text x="{L + gw*i + gw/2:.1f}" y="{H-8}" text-anchor="middle">{E(lab)}</text>')
    legend = ' · '.join(f'<span style="color:{cols[j % 3]}">■</span> {E(s["name"])}' for j, s in enumerate(c['series']))
    desc = '; '.join(f'{s["name"]}: ' + ', '.join(f'{l} ' + (f'{v:.2f}' if plain else f'{v:+.2f}') + c.get("unit", "") for l, v in zip(c['labels'], s['values'])) for s in c['series'])
    return (f'<figure class="chart"><figcaption><b>{E(c["title"])}</b> <span class="src">{legend}</span></figcaption>'
            f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="{E(c["title"])}. {E(desc)}">{"".join(out)}</svg><p class="src">{E(c.get("source",""))}</p></figure>')


def cite(s):
    """[1] style references become links to the sources list."""
    return re.sub(r'\[(\d+)\]', lambda m: f'<a href="#src{m.group(1)}">[{m.group(1)}]</a>', E(s))


# ---- research depth: one study, three views (Overview · Detailed analysis · Methodology and data) ----
# The page is built once; the depth control only hides parts of it, so every figure exists in one place.
METHOD_HEADS = ('method', 'methodology', 'data', 'how we measured')
def is_method(s): return s.get('h', '').strip().lower().startswith(METHOD_HEADS)

DEPTH_BAR = ('<div class="depthbar" role="group" aria-label="How much detail to show">'
             '<button type="button" data-d="overview">Overview</button><button type="button" data-d="detail" aria-pressed="true" class="on">Detailed analysis</button>'
             '<button type="button" data-d="method">Methodology and data</button></div>')
DEPTH_JS = ("<script>(function(){var m=document.getElementById('main'),b=document.querySelector('.depthbar');if(!m||!b)return;"
            "function set(d){m.className=d=='detail'?'':'depth-'+d;b.querySelectorAll('button').forEach(function(x){var on=x.dataset.d==d;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)})}"
            "b.addEventListener('click',function(e){var t=e.target.closest('button');if(t)set(t.dataset.d)});"
            "var q=new URLSearchParams(location.search).get('depth');if(q=='overview'||q=='method')set(q)})()</script>")

# Plain-English definitions for terms a study uses. Shown with the Overview so a new reader can follow it.
TERMS = [
    ('revenue', 'Revenue', 'The money a company takes in from sales before any costs are taken off.'),
    ('gross margin', 'Gross margin', 'Revenue minus the direct cost of what was sold, as a share of revenue.'),
    ('operating profit', 'Operating profit', 'Profit from the main business after running costs, before interest and taxes.'),
    ('net loss', 'Net loss', 'What is left when total costs, including one-off and accounting items, exceed revenue.'),
    ('guidance', 'Guidance', 'The company’s own forecast for a coming period.'),
    ('valuation', 'Valuation', 'What a company is worth, or what investors priced it at in a deal.'),
    ('ipo', 'IPO', 'An initial public offering: when a company first sells shares on a stock exchange.'),
    ('s-1', 'S-1', 'The registration statement a US company files with the SEC before an IPO.'),
    ('8-k', '8-K', 'An SEC filing for important news, such as quarterly results.'),
    ('n-port', 'N-PORT', 'A monthly SEC filing in which a fund lists what it holds and what each holding is worth.'),
    ('s&p 500', 'S&P 500', 'An index of about 500 large US companies, used as a measure of the whole market.'),
    ('beta', 'Beta', 'How much a stock tends to move when the whole market moves 1%.'),
    ('abnormal return', 'Abnormal return', 'The part of a stock’s move not explained by the market’s move.'),
    ('market-adjusted', 'Market-adjusted return', 'A stock’s return minus the market’s return over the same period.'),
    ('data center', 'Data center', 'Nvidia’s segment that sells chips and systems to the companies running large computing facilities.'),
    ('fiscal year', 'Fiscal year', 'A company’s 12-month accounting year, which may not match the calendar year.'),
]
def terms_html(a):
    text = json.dumps(a, ensure_ascii=False).lower()
    hits = [(t, d) for k, t, d in TERMS if k in text][:8]
    if not hits: return ''
    return ('<div class="box terms"><h2>Key terms</h2><dl>' + ''.join(f'<dt>{E(t)}</dt><dd>{E(d)}</dd>' for t, d in hits) +
            '</dl><p class="src">Plain-English definitions. <a href="/learn">Learn more in the Academy</a>.</p></div>')

def contents_html(a):
    items = [('summary', 'Executive summary'), ('question', 'Research question')] + [(f's{n + 1}', s['h']) for n, s in enumerate(a['sections'])] + [('limitations', 'Limitations'), ('references', 'References')]
    return '<div class="toc" role="navigation" aria-label="In this report"><b>In this report</b><ol>' + ''.join(f'<li><a href="#{i}">{E(t)}</a></li>' for i, t in items) + '</ol></div>'

KIND = {'Primary': 'Primary sources (company filings and official releases)', 'Data': 'Data providers', 'Secondary': 'News and secondary reporting', 'Other': 'Other sources'}
def data_sources_html(a):
    c = {}
    for s_ in a['sources']: c[s_.get('kind', 'Other')] = c.get(s_.get('kind', 'Other'), 0) + 1
    return ('<h2 id="data">Data sources</h2><ul>' + ''.join(f'<li>{E(KIND.get(k, k))}: {n}</li>' for k, n in sorted(c.items(), key=lambda kv: list(KIND).index(kv[0]) if kv[0] in KIND else 9)) +
            '</ul><p class="src">Numbers in the text link to the reference they came from. Facts are kept apart from interpretation, which is labeled “Not fact”.</p>')


# Guard: a Python expression left outside an f-string is shown to visitors as code. It happened twice (the reading
# time, then the library cards), so every page this script writes is checked, and the build stops if one leaks.
LEAK = re.compile(r'\{(a\.get|a\[|a\.|E\(|nice_date|cite\(|x\[|s\[)')
def guard(name, page):
    m = LEAK.search(page)
    if m: raise SystemExit(f"{name}: unformatted template code in the page: {page[m.start():m.start() + 60]}")
    return page

def mini_svg(a):
    """The small chart on a study card: the study's own first chart, or the company's share price up to publication."""
    W, H = 320, 96
    c = next((s['chart'] for s in a['sections'] if s.get('chart')), None)
    if c:
        vals = [v for s in c['series'] for v in s['values']]; hi, lo = max(0, *vals), min(0, *vals); span = (hi - lo) or 1
        n, k = len(c['labels']), len(c['series']); gw = W / n; bw = min(26, gw * .7 / k); Y = lambda v: 6 + (hi - v) / span * (H - 26); g = ''
        for i in range(n):
            for j, s in enumerate(c['series']):
                v = s['values'][i]; t, b = Y(max(v, 0)), Y(min(v, 0))
                g += f'<rect x="{i * gw + (gw - bw * k) / 2 + j * bw:.1f}" y="{t:.1f}" width="{bw - 2:.1f}" height="{max(1, b - t):.1f}" rx="1.5" class="s{min(j, 1) + 1}"/>'
        g += f'<line x1="0" x2="{W}" y1="{Y(0):.1f}" y2="{Y(0):.1f}" class="z"/>' + ''.join(f'<text x="{x:.1f}" y="{H - 3}" text-anchor="middle">{E(l)}</text>' for x, l in ((gw / 2, c['labels'][0]), (W - gw / 2, c['labels'][-1])))
        title = c['title']
    else:
        v = a['spark']['values']; lo, hi = min(v), max(v); title = a['spark']['title']
        g = '<path class="l" d="' + ''.join(f'{"L" if i else "M"}{i / (len(v) - 1) * W:.1f} {8 + (hi - x) / ((hi - lo) or 1) * (H - 20):.1f}' for i, x in enumerate(v)) + '"/>'
    return f'<div class="qmc"><svg viewBox="0 0 {W} {H}" role="img" aria-label="{E(title)}">{g}</svg><span>{E(title)}</span></div>'


def reaction_html(a):
    """The reaction bar: how much of the move was the market and how much was the company. Same picture as src/reaction.ts."""
    r = a.get('reaction')
    if not r: return ''
    span = max(2, abs(r['move']), abs(r['market']) + abs(r['abnormal']), r['typicalDay']) * 1.08
    X = lambda v: 50 + v / span * 50
    sg = lambda v: ('+' if v >= 0 else '−') + f'{abs(v):.1f}%'
    m0, m1, a1 = X(0), X(r['market']), X(r['market'] + r['abnormal']); cl = 'up' if r['abnormal'] >= 0 else 'dn'
    return (f'<figure class="rxb"><figcaption><b>{E(r["symbol"])} on {nice_date(r["date"])}: {sg(r["move"])}</b><span>{E(r["when"][0].upper() + r["when"][1:])}</span></figcaption>'
            f'<div class="qrx-trk" role="img" aria-label="{E(r["symbol"])} moved {sg(r["move"])}: market part {sg(r["market"])}, company part {sg(r["abnormal"])}; a normal day is plus or minus {r["typicalDay"]:.1f}%">'
            f'<div class="qrx-band" style="left:{X(-r["typicalDay"]):.1f}%;width:{X(r["typicalDay"]) - X(-r["typicalDay"]):.1f}%"></div><div class="qrx-zero" style="left:50%"></div>'
            f'<div class="qrx-seg m" style="left:{min(m0, m1):.1f}%;width:{abs(m1 - m0):.1f}%"></div><div class="qrx-seg {cl}" style="left:{min(m1, a1):.1f}%;width:{max(.4, abs(a1 - m1)):.1f}%"></div></div>'
            f'<p>The market explains about {sg(r["market"])}. The other <b>{sg(r["abnormal"])}</b> was the company, {abs(r["sigmas"]):.1f} times its normal day. {E(r.get("note", ""))} <a href="/insights">How this is measured</a>.</p></figure>')


def side_html(a):
    fig = ('<h2>Key figures</h2><dl>' + ''.join(f'<div><dt>{E(k)}</dt><dd>{E(v)}</dd></div>' for k, v in a['figures']) + '</dl>') if a.get('figures') else ''
    return f'<aside class="side" aria-label="About this study">{fig}{contents_html(a)}</aside>'


def article_html(a, allarts):
    url = f'research/{a["slug"]}'
    ld = {"@context": "https://schema.org", "@type": "Article", "headline": a['title'], "description": a['dek'], "datePublished": a['date'], "dateModified": a.get('updated', a['date']),
          "articleSection": a['category'], "author": {"@type": "Organization", "name": "Quantera Research", "url": SITE + "/about"},
          "publisher": {"@type": "Organization", "name": "Quantera Research", "logo": {"@type": "ImageObject", "url": SITE + "/icon-512.png"}},
          "mainEntityOfPage": f"{SITE}/{url}", "image": SITE + "/og.png", "about": [{"@type": "Corporation", "tickerSymbol": t} for t in a.get('tickers', [])]}
    b = [f'<main id="main" class="wide"><div class="st"><div class="hd"><p class="crumb"><a href="/research">Research</a> › {E(a["category"])}</p><h1>{E(a["title"])}</h1><p class="dek">{E(a["dek"])}</p>',
         f'<p class="meta"><span class="cls">{E(a.get("classification", "Research"))}</span> <b>{E(a["category"])}</b> · Published {nice_date(a["date"])}' + (f' · Updated {nice_date(a["updated"])}' if a.get('updated') else '') + f' · {a.get("readMinutes", 5)} min read · By Quantera Research'
         + (f' · {" ".join(E(t) for t in a["tickers"])}' if a.get('tickers') else '') + '</p></div>',
         side_html(a), '<div class="bd">', DEPTH_BAR,
         ''.join(f'<div class="box upd" role="note"><h2>Update, {nice_date(u["date"])}</h2><p>{E(u["text"])}</p>'
                 + (f'<p class="meta">Source: <a href="{E(u["url"])}" rel="noopener">{E(u["source"])}</a></p>' if u.get('url') else '') + '</div>'
                 for u in a.get('updates', [])),
         '<div class="dz" data-depth="overview">', f'<div class="box"><h2 id="question">Research question</h2><p>{E(a["question"])}</p></div>',
         '<h2 id="summary">Executive summary</h2>' + ''.join(f'<p>{cite(p)}</p>' for p in a['summary']), reaction_html(a),
         '<div class="box"><h2>Key findings</h2><ul>' + ''.join(f'<li>{cite(f)}</li>' for f in a['findings']) + '</ul></div>',
         terms_html(a), '</div>']
    for n, s in enumerate(a['sections']):
        dz = 'method' if is_method(s) else 'detail'
        b.append(f'<div class="dz" data-depth="{dz}"><h2 id="s{n + 1}">{E(s["h"])}' + (f'<span class="lbl">{E(s["label"])}</span>' if s.get('label') else '') + '</h2>')
        b += [f'<p>{cite(p)}</p>' for p in s.get('p', [])]
        if s.get('list'): b.append('<ol>' + ''.join(f'<li>{cite(x)}</li>' for x in s['list']) + '</ol>')
        if s.get('table'):
            t = s['table']
            b.append('<table tabindex="0"><tr>' + ''.join(f'<th>{E(h)}</th>' for h in t['head']) + '</tr>' + ''.join('<tr>' + ''.join(f'<td>{E(c)}</td>' for c in r) + '</tr>' for r in t['rows']) + '</table>')
        if s.get('chart'): b.append(chart_svg(s['chart']))
        b.append('</div>')
    b.append('<div class="dz" data-depth="method">' + data_sources_html(a) + '<h2 id="limitations">Limitations</h2><ul>' + ''.join(f'<li>{cite(x)}</li>' for x in a['limitations']) + '</ul>')
    b.append('<h2 id="references">References</h2><ol class="srcs">' + ''.join(
        f'<li id="src{i+1}">' + (f'<a href="{E(s["url"])}" rel="noopener">{E(s["label"])}</a>' if s.get('url') else E(s['label'])) + f' <small>{E(s.get("kind",""))}</small></li>'
        for i, s in enumerate(a['sources'])) + '</ol></div>')
    if a.get('explore'): b.append('<h2>Explore further</h2><ul>' + ''.join(f'<li><a href="{E(x["href"])}">{E(x["label"])}</a></li>' for x in a['explore']) + '</ul>')
    rel = [x for x in allarts if x['slug'] != a['slug'] and (x['category'] == a['category'] or set(x.get('tickers', [])) & set(a.get('tickers', [])))][:3]
    if rel: b.append('<h2>Related research</h2><div class="lib">' + ''.join(f'<a class="card" href="/research/{x["slug"]}"><small>{E(x["category"])} · {nice_date(x["date"])}</small><b>{E(x["title"])}</b></a>' for x in rel) + '</div>')
    b.append('<div class="box"><p style="margin:0"><b>Education, not investment advice.</b> This study describes what happened and is not a recommendation to buy, sell or hold any security. '
             'Quantera Research is a student-led initiative, not a registered investment adviser, broker or research analyst. Figures were correct to the sources listed on the publication date. '
             'Spotted an error? Email <a href="mailto:quantera.org@gmail.com">quantera.org@gmail.com</a> or tell us on Instagram at <a href="https://instagram.com/quantera.research" rel="noopener">@quantera.research</a>.</p></div></div></div></main>')
    return head(url, a['title'], a['dek'], 'article', ld) + ''.join(b) + FOOT + DEPTH_JS + '</body></html>\n'


def index_html(data):
    arts = data['articles']
    ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": "Quantera Research library", "url": SITE + "/research",
          "hasPart": [{"@type": "Article", "headline": a['title'], "url": f"{SITE}/research/{a['slug']}", "datePublished": a['date']} for a in arts]}
    body = ('<main id="main"><h1>Research</h1><p class="dek">Original, sourced studies of companies, earnings and how markets react to the news. '
            'Every figure links to its source, facts are kept apart from interpretation, and every study states its limits.</p>'
            '<p><a href="/#/research">Search and filter the library in the app</a> · <a href="/#/insights">Compare how companies reacted to the same news</a></p><div class="lib">'
            + ''.join(f'<a class="card" href="/research/{a["slug"]}">{mini_svg(a)}<small>{E(a.get("classification", "Research"))} · {E(a["category"])} · {nice_date(a["date"])}' + (f' · updated {nice_date(a["updated"])}' if a.get('updated') else '') + f'</small><b>{E(a.get("title") or "Untitled study")}</b><span>{E(a.get("dek") or "")}</span></a>' for a in arts)
            + '</div><div class="box"><h2>How we research</h2><ul><li>Primary sources first: company filings with the SEC, official releases and exchange data.</li>'
            '<li>No source, no number: if we can\'t verify a figure, we say it wasn\'t found.</li><li>Facts and interpretation are labeled separately; a coincidence in time is never presented as a cause.</li>'
            '<li>Every calculation is re-run independently before publication.</li></ul></div></main>')
    return head('research', 'Research library', 'Original, sourced research from Quantera: company investigations, earnings analysis and how markets react to the news.', 'website', ld) + body + FOOT + '</body></html>\n'


def insights_html():
    ld = {"@context": "https://schema.org", "@type": "WebPage", "name": "Insights: why the same news moves stocks differently", "url": SITE + "/insights",
          "publisher": {"@type": "Organization", "name": "Quantera Research"}}
    body = ('<main id="main"><p class="crumb"><a href="/research">Research</a> › Insights</p><h1>Same news. Different world.</h1>'
            '<p class="dek">When a story breaks, one company moves 5% and another 25%. Quantera\'s Insights tool measures how much of each move was the whole market, '
            'how unusual it was for that particular stock, and which differences between the companies usually explain the gap.</p>'
            '<p><a class="cta" href="/#/insights">Open Insights and compare any companies →</a></p>'
            '<h2>How a reaction is measured</h2><ol>'
            '<li><b>Day 0</b> is the first trading session that could react to the news. News published after the 4 p.m. New York close counts from the next session.</li>'
            '<li><b>The market part</b> is the share of the move the whole market explains: the company\'s beta (its usual sensitivity to the S&amp;P 500, estimated from up to 120 trading days before the news) times the S&amp;P 500\'s move that day.</li>'
            '<li><b>The company-specific part</b> (the abnormal return) is the actual move minus the market part.</li>'
            '<li><b>A normal day</b> is the usual size of the stock\'s company-specific moves over the same period. Dividing by it shows how unusual the reaction was for that stock: a 25% move by a stock that often moves 8% a day can be less unusual than a 5% move by one that rarely moves 1%.</li></ol>'
            '<h2>What usually explains the gap</h2><div class="box"><ul>'
            '<li><b>The whole market</b> (measured): how much each stock tracks the S&amp;P 500.</li>'
            '<li><b>Normal volatility</b> (measured): some stocks always move more.</li>'
            '<li><b>Company size</b> (typical pattern): smaller companies usually react more, because one event can be a larger share of their business, fewer analysts follow them and their shares trade less.</li>'
            '<li><b>Who the news is about</b> (typical pattern): the company named in the story usually moves more than competitors or suppliers.</li>'
            '<li><b>Trading activity</b> (measured): volume compared with the stock\'s average.</li>'
            '<li><b>Valuation and the run-up before the news</b> (typical patterns): expensive or recently strong stocks can react more to news that changes expectations.</li></ul></div>'
            '<h2>Limits</h2><ul><li>Daily closing prices only, so news during the trading day is measured over the whole day.</li>'
            '<li>Other news, earnings or market events on the same day can also move a stock, so these measurements never prove why a price moved.</li>'
            '<li>Each comparison is one event per company: a sample of one, which can\'t show a lasting pattern. No statistical significance test is run; "times its normal day" compares the move with the stock\'s typical daily size and is not a formal test.</li>'
            '<li>Size and valuation are today\'s figures, not the figures on the day of the news.</li><li>Education, not investment advice.</li></ul>'
            '<h2>Read a full study</h2><p>See the method applied in <a href="/research/nvidia-q2-fy2027-earnings-reaction">Nvidia\'s Q2 FY2027 results: an 8.7% jump, then half of it given back</a>, '
            'or try the <a href="/#/challenge">market reaction challenge</a> in the Academy.</p></main>')
    return head('insights', 'Insights: why the same news moves stocks differently', 'How Quantera measures why the same news moves one company 5% and another 25%: market part, company-specific part, each stock\'s normal day, and what usually explains the gap.', 'website', ld) + body + FOOT + '</body></html>\n'


def main():
    data = json.load(open(os.path.join(HERE, 'research.json'), encoding='utf-8'))
    arts = sorted(data['articles'], key=lambda a: a['date'], reverse=True)
    for a in arts:
        assert re.fullmatch(r'[a-z0-9-]+', a['slug']) and a['category'] in data['categories'], a['slug']
        assert all(int(n) <= len(a['sources']) for n in re.findall(r'\[(\d+)\]', json.dumps(a))), 'citation without a source in ' + a['slug']
    d = os.path.join(OUT, 'research'); os.makedirs(d, exist_ok=True)
    for a in arts:
        page = article_html(a, arts)
        # Guard: a Python expression left outside an f-string would be shown to visitors as code (it happened once).
        guard(a['slug'], page)
        open(os.path.join(d, a['slug'] + '.html'), 'w', encoding='utf-8').write(page)
        json.dump(a, open(os.path.join(d, a['slug'] + '.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(guard('research/index', index_html({**data, 'articles': arts})))
    json.dump({'categories': data['categories'], 'articles': [{**{k: a[k] for k in ('slug', 'title', 'dek', 'date', 'updated', 'category', 'classification', 'industry', 'tickers', 'readMinutes', 'findings') if k in a}, 'mini': mini_svg(a), 'sources': len(a.get('sources', [])), 'primarySources': sum(1 for x in a.get('sources', []) if x.get('kind') == 'Primary')} for a in arts]},
              open(os.path.join(d, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    open(os.path.join(OUT, 'insights.html'), 'w', encoding='utf-8').write(guard('insights', insights_html()))
    urls = [f'{SITE}/research', f'{SITE}/insights'] + [f'{SITE}/research/{a["slug"]}' for a in arts]
    open(os.path.join(OUT, 'sitemap-research.xml'), 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + ''.join(f'<url><loc>{u}</loc>' + (f'<lastmod>{a["date"]}</lastmod>' if (a := next((x for x in arts if u.endswith(x["slug"])), None)) else '') + '</url>\n' for u in urls) + '</urlset>\n')
    sm = os.path.join(OUT, 'sitemap.xml'); s = open(sm).read()
    if 'sitemap-research.xml' not in s:
        open(sm, 'w').write(s.replace('</sitemapindex>', f'<sitemap><loc>{SITE}/sitemap-research.xml</loc></sitemap>\n</sitemapindex>'))
    print(f'Built {len(arts)} research article(s).')


if __name__ == '__main__':
    main()
