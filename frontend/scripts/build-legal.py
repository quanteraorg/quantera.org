#!/usr/bin/env python3
"""Builds the legal pages (privacy, terms, cookies, accessibility) in frontend/public from one template.

Edit the text here, then run:  python3 frontend/scripts/build-legal.py
The pages are plain HTML so they load fast, work without JavaScript and can be read by search engines.
"""
import html, os

UPDATED = 'November 29, 2026'
PRIVACY_UPDATED = 'December 19, 2026'  # privacy and cookies pages: Google Analytics, only if accepted
SITE = 'https://quanteraorg.vercel.app'
EMAIL = '<a href="mailto:quantera.org@gmail.com">quantera.org@gmail.com</a>'
INSTAGRAM = '<a href="https://instagram.com/quantera.research" rel="noopener">@quantera.research on Instagram</a>'
CONTACT = f'{EMAIL} or {INSTAGRAM}'
# Quantera is a student-made project with no legal entity (founder decision, 29 Nov 2026): say so rather than name a company.
OPERATOR = ('Quantera is a free financial research and learning website, made and run by two students, its founders Aarav Gupta and Aryan Gupta. '
            'It is a student project, not a company or other registered legal entity')
OUT = os.path.join(os.path.dirname(__file__), '..', 'public')

# Analytics only loads if the visitor allows it (same rule as the app: Settings, or Global Privacy Control / Do Not Track).
HEAD_JS = ("<script>try{var t=JSON.parse(localStorage.getItem(\"q_theme\"));if(t==\"system\")t=matchMedia(\"(prefers-color-scheme: light)\").matches?\"light\":\"dark\";"
           "if(t!=\"dark\"){document.documentElement.dataset.theme=\"light\";document.querySelector(\"meta[name=theme-color]\").content=\"#f7f5f0\"}}catch(e){}</script>"
           "<script>(function(){var v=null;try{v=JSON.parse(localStorage.getItem('q_priv')||'null')}catch(e){}"
           "var sig=navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||window.doNotTrack==='1';var ok=!sig&&(v?v==='all':true);"
           "if(ok){window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};var s=document.createElement('script');s.defer=true;s.src='/_vercel/insights/script.js';document.head.appendChild(s)}})()</script><script defer src=\"/ga.js\"></script>")

FOOT = open(os.path.join(os.path.dirname(__file__), 'footer.html'), encoding='utf-8').read().strip()  # one footer for the whole site (see sync-footer.mjs)


def page(slug, title, desc, body):
    t = html.escape(title)
    d = html.escape(desc)
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{t} | Quantera</title><meta name="description" content="{d}"><link rel="canonical" href="{SITE}/{slug}">'
            '<link rel="icon" href="/favicon-64.png"><link rel="stylesheet" href="/fonts/fonts.css"><link rel="stylesheet" href="/seo.css">'
            f'<meta name="theme-color" content="#070d1f">{HEAD_JS}<meta property="og:type" content="article"><meta property="og:site_name" content="Quantera">'
            f'<meta property="og:title" content="{t} | Quantera"><meta property="og:description" content="{d}"><meta property="og:url" content="{SITE}/{slug}">'
            f'<meta property="og:image" content="{SITE}/og.png"><meta name="twitter:card" content="summary_large_image">'
            '<style>main table{border-collapse:collapse;width:100%;font-size:14.5px;margin:10px 0 18px}main th,main td{border-bottom:1px solid rgba(127,127,127,.25);padding:8px 10px;text-align:left;vertical-align:top}'
            'main th{font-weight:600}main th,main td{white-space:normal;overflow-wrap:anywhere}@media(max-width:640px){main table,main tbody,main tr,main td,main th{display:block;width:auto}main tr:first-child{display:none}main tr{padding:10px 0;border-bottom:1px solid rgba(127,127,127,.25)}main td{border:0;padding:2px 0}main td:first-child{font-weight:600}}.toc{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:14px;margin:6px 0 18px}.note{padding:12px 14px;border-radius:12px;border:1px solid rgba(127,127,127,.3);margin:12px 0}</style>'
            '</head><body><a href="#main" style="position:absolute;left:-999px" onfocus="this.style.left=\'12px\'" onblur="this.style.left=\'-999px\'">Skip to content</a>'
            '<header><a class="logo" href="/"><img src="/logo-mark.png" alt="" width="26" height="26">QUANTERA</a><nav><a href="/research">Research</a><a href="/stocks">Stocks</a>'
            '<a href="/private-companies">Private companies</a><a href="/learn">Learn</a><a class="cta" href="/#/markets">Open the app</a></nav></header>'
            f'<main id="main"><h1>{t}</h1>' + ('' if slug == 'about' else f'<p>Last updated {PRIVACY_UPDATED if slug in ("privacy", "cookies", "methodology") else UPDATED}.</p>') + f'\n{body}\n</main>{FOOT}</body></html>\n')


PRIVACY = f"""
<div class="toc"><a href="#who">Who we are</a><a href="#summary">Summary</a><a href="#collect">What we collect</a><a href="#why">Why, and our legal bases</a><a href="#share">Who we share it with</a><a href="#keep">How long we keep it</a><a href="#rights">Your rights and choices</a><a href="#children">Children</a><a href="#contact">Contact</a></div>
<h2 id="who">Who we are</h2>
<p>{OPERATOR}, and it is not a bank, broker, investment adviser or research analyst. “We” and “us” in this policy mean its two founders. You can reach us at {CONTACT}.</p>
<h2 id="summary">Summary</h2>
<ul><li>You can use Quantera without an account. Most of what you do stays in your own browser.</li>
<li>We set <b>no cookies unless you accept Google Analytics</b>, show <b>no ads</b> and <b>never sell or share</b> your personal information for advertising.</li>
<li>Anonymous usage statistics and error reports help us improve the site. You can turn them off in <a href="/#/settings">Settings</a>, and they start off if your browser sends Global Privacy Control or Do Not Track.</li>
<li>You can delete your account and everything stored with it yourself, in Settings.</li></ul>
<h2 id="collect">What we collect</h2>
<table><tr><th>What</th><th>When</th><th>Details</th></tr>
<tr><td>Your data in this browser</td><td>Always (needed for the site to work)</td><td>Watchlists, paper portfolio and trades, trade journal, notes, research folders and thesis notes, lesson progress, quiz scores, challenge answers and streaks, XP, achievements, research understanding checks, your daily goal and onboarding answers, which updates you want on your dashboard, recent reports, saved and read research studies, recently viewed companies and lessons, your reaction comparisons, your experience (Student or Professional), your preferences (lesson level, favorite topics, preferred industries, default research view) and settings (theme, layout, privacy choice). Stored in your browser’s local storage, not sent to us unless you create an account. See <a href="/cookies">Cookies and storage</a>.</td></tr>
<tr><td>Account</td><td>Only if you create one</td><td>Your email address and a synced copy of some of the data above, so it follows you between devices: watchlists, paper portfolio and trades (the latest 300), price alerts, practice scores, the last stock you viewed and your practice mode. Everything else stays in this browser only. Sign-in is handled by our database provider, Supabase; we never see your password. If you sign in with Google, Google shares your email address and basic profile with us through Supabase.</td></tr>
<tr><td>Leaderboard</td><td>Only if you join</td><td>The nickname you choose and your learning XP (this week and all-time), shown publicly. Nothing about your paper portfolio or its returns is shared. Please don’t use your real name. You can leave at any time.</td></tr>
<tr><td>Waitlist and research updates</td><td>Only if you sign up</td><td>Your email address, what you signed up for (a plan, or an email when we publish new research) and which page you signed up from. We use it only for that, and you can ask us to remove it at any time.</td></tr>
<tr><td>Feedback</td><td>Only if you send it</td><td>Your message, what it’s about, the page you were on, and your email if you choose to give it. Used only to reply and fix the site.</td></tr>
<tr><td>Price alerts</td><td>Only if you turn on background alerts</td><td>The notification address your browser gives us and your alert settings (which symbol, at what price).</td></tr>
<tr><td>Anonymous statistics</td><td>Unless you turn them off</td><td>Page views counted by Vercel Web Analytics, which uses no cookies and does not identify you across days; and counts of which features are used. Each feature count is stored as a separate entry (the feature name and time, nothing about you), such as “viewed the leaderboard”, with no name, email or ID attached.</td></tr>
<tr><td>Google Analytics</td><td>Only if you accept it</td><td>The pages you view (including which company or lesson), how you use them (such as scrolling and links you click), how you found us, your approximate location, your browser and device type, and a random ID kept in a cookie so a returning visitor is counted once. Google receives your IP address with each request and says Google Analytics 4 does not store it. Advertising features are off, and we don’t send your name, email or account details.</td></tr>
<tr><td>Error reports</td><td>Unless you turn them off</td><td>If a page breaks, a report goes to Sentry: the error, the page address, your browser and device type, and (once per visit, on large or touch screens) your screen size, so we can fix layout problems. No name, email or account details; sign-in tokens are removed before sending.</td></tr>
<tr><td>Ask AI</td><td>Only when you use it</td><td>The text of your conversation (up to the last 20 messages) is sent from our server to an AI provider, Google (Gemini) or Anthropic (Claude), together with the public market data our server looks up for it. We don’t send your name, email or account details, but anything you type is sent, so please don’t include personal or sensitive information. Each provider handles requests under its own terms and may keep them for a limited time, for example to prevent abuse.</td></tr>
<tr><td>AI deep research</td><td>When you open a report</td><td>Only the company’s ticker and public market data (filings, prices, ratios, headlines) are sent to the AI provider. Nothing about you.</td></tr>
<tr><td>Server and security logs</td><td>Every request</td><td>Like any website, our servers see your IP address and the page or data requested. We use this briefly to deliver the site, limit abuse (rate limits are counted in memory) and fix problems.</td></tr></table>
<p>We don’t knowingly collect sensitive information such as health, religion or financial account details. Quantera never asks for bank or brokerage logins, and paper trading uses virtual money only.</p>
<h2 id="why">Why we use it, and our legal bases</h2>
<p>For visitors in the UK, EU and similar places, these are the legal bases we rely on:</p>
<ul><li><b>To provide the service you ask for</b> (contract): your account, sync, alerts and the leaderboard you join.</li>
<li><b>Consent</b>: Google Analytics, the waitlist, the leaderboard and background alerts are opt-in, and you can withdraw at any time.</li>
<li><b>Legitimate interests</b>: anonymous statistics and error reports to improve the site, and server logs to keep it secure. You can object at any time by turning statistics and error reports off in Settings.</li></ul>
<h2 id="share">Who we share it with</h2>
<p>We share personal information only with services that run Quantera for us, and only what each needs. We do not sell personal information, share it for cross-context behavioral advertising, or let anyone use it for their own marketing.</p>
<table><tr><th>Service</th><th>What it does for us</th></tr>
<tr><td>Vercel</td><td>Hosts the website; Web Analytics (cookieless page counts)</td></tr>
<tr><td>Google Analytics</td><td>Visitor statistics, only if you accept</td></tr>
<tr><td>Render</td><td>Runs our data server</td></tr>
<tr><td>Supabase</td><td>Accounts, synced data, leaderboard, waitlist and alerts</td></tr>
<tr><td>Sentry</td><td>Error reports</td></tr>
<tr><td>Google (Gemini) and Anthropic (Claude)</td><td>Write Ask AI answers and research reports</td></tr>
<tr><td>Google</td><td>Optional “Continue with Google” sign-in</td></tr></table>
<p>Market data comes from providers such as SEC EDGAR, FRED, Finnhub, Twelve Data and Yahoo Finance. Market-data requests go through our server, so these providers never receive information about you from them. Error reporting code loads from Sentry’s server. Fonts are served from our own website. These services are mostly based in the United States, so your information may be processed there; where the law requires, they protect transfers with standard contractual clauses.</p>
<p>We may disclose information if the law requires it, or to protect the safety of our users or the site.</p>
<h2 id="keep">How long we keep it</h2>
<ul><li><b>Account and synced data</b>: until you delete your account.</li>
<li><b>Leaderboard</b>: until you leave it or delete your account.</li>
<li><b>Waitlist</b>: until we email you that the feature has launched, then deleted; or sooner if you ask.</li>
<li><b>Price alerts</b>: active alerts until you turn alerts off, delete your account, or your browser withdraws the address. Turning alerts off in this browser removes all of its alerts.</li>
<li><b>Error reports</b>: kept by Sentry for up to 90 days.</li>
<li><b>Statistics</b>: each feature count is stored as a separate entry (the feature name and time, nothing about you), until we delete them.</li>
<li><b>Google Analytics</b>: cookies last up to 13 months after your latest visit; Google deletes visitor-level data within 14 months, and we keep summary totals.</li>
<li><b>Server logs</b>: kept by our hosting providers for a short period, typically days.</li>
<li><b>Data in your browser</b>: until you clear it.</li></ul>
<h2 id="rights">Your rights and choices</h2>
<p>Depending on where you live (for example under the GDPR and UK GDPR, California’s CCPA, or India’s Digital Personal Data Protection Act), you can ask to access, correct, download or delete your personal information, object to or restrict how we use it, and withdraw consent. We will not treat you differently for using these rights.</p>
<ul><li><b>Delete everything</b>: open <a href="/#/settings">Settings</a>, choose Delete account and type DELETE. This removes your login, synced data, leaderboard entry, any waitlist sign-up or feedback under your account email, and this browser’s price alerts.</li>
<li><b>Withdraw consent to Google Analytics</b>: untick it in <a href="/#/settings">Settings</a>. It stops at once and its cookies are deleted.</li>
<li><b>Turn off statistics and error reports</b>: in <a href="/#/settings">Settings</a>. Global Privacy Control and Do Not Track signals are respected automatically.</li>
<li><b>Remove your email from the waitlist or research updates</b>: deleting your account also removes waitlist and feedback entries made with the same email. For any others, reply to any email we sent you, or message us at {CONTACT}.</li>
<li><b>Anything else</b>: message us at {CONTACT}. We reply within 30 days. If you’re not satisfied, you can complain to your local data protection authority.</li></ul>
<h2 id="children">Children</h2>
<p>Anyone can read Quantera without an account. You must be at least 13 to create an account, join the leaderboard, the waitlist or alerts. If you are under 18, or under the age of digital consent where you live, please use these features, and accept Google Analytics, only with a parent’s or guardian’s permission. If you believe a child under 13 has given us personal information, contact us and we’ll delete it.</p>
<h2>Security</h2>
<p>Connections are encrypted, passwords are handled by Supabase and never seen by us, database tables are protected by row-level security, and our API keys stay on our server. No system is perfectly secure, so please use a unique password.</p>
<h2 id="contact">Contact and changes</h2>
<p>Questions or requests: {CONTACT}. If this policy changes, we’ll update this page and the date at the top, and tell account holders about significant changes.</p>
"""

TERMS = f"""
<div class="toc"><a href="#who">Who we are</a><a href="#advice">Not investment advice</a><a href="#ai">AI content</a><a href="#data">Data</a><a href="#use">Using the site</a><a href="#refunds">Prices and refunds</a><a href="#ip">Intellectual property</a><a href="#liability">Liability</a></div>
<p>By using Quantera you agree to these terms and to our <a href="/privacy">privacy policy</a>. If you don’t agree, please don’t use the site.</p>
<h2 id="who">Who we are</h2>
<p>{OPERATOR}. “We” and “us” in these terms mean its two founders. Contact us at {CONTACT}.</p>
<h2 id="advice">Education, not investment advice</h2>
<p>Quantera is for learning and research. Nothing on it is investment, financial, tax or legal advice, and nothing is a personal recommendation to buy, sell or hold any security. Quantera is not a registered investment adviser, broker-dealer or research analyst, and it does not know your circumstances, goals or risk tolerance.</p>
<p>Ratings such as an AI outlook (positive, neutral or negative), a technical rating or Wall Street analysts’ consensus are general information produced by formulas, by other people or by AI from public data. They can be wrong and they are not tailored to you. Past performance does not predict future results. Make your own decisions and speak to a licensed professional before investing real money.</p>
<h2>Paper money only</h2>
<p>Trading on Quantera uses virtual money. No real money, securities or crypto change hands, and paper results don’t predict real results.</p>
<h2 id="ai">AI-generated content</h2>
<p>Ask AI answers, research reports and other content marked “AI” are written automatically by AI models. They can misread figures, miss information or state things that aren’t true. Check important facts against the original sources, which we list wherever we can.</p>
<h2 id="data">Data may be delayed or wrong</h2>
<p>Prices, financials, valuations and news come from third parties. They are often delayed (US prices by up to 15 minutes or more) and can be incomplete or incorrect. Private company valuations are estimates from funding rounds and reports, not market prices. Market data is provided for your personal, non-commercial use only; please don’t copy, resell or redistribute it.</p>
<h2>Who can use Quantera</h2>
<p>Anyone can read Quantera. You must be at least 13 to create an account. If you’re under 18, or under the age of majority where you live, please use account features with a parent’s or guardian’s permission.</p>
<h2 id="use">Using the site fairly</h2>
<p>Don’t misuse Quantera: no scraping or bulk downloading, no attempts to break, overload or get around its limits, no automated access, and no offensive, misleading or impersonating leaderboard nicknames. We may remove content or suspend accounts that break these rules.</p>
<h2>Your account and content</h2>
<p>Keep your sign-in details private; you’re responsible for activity under your account. You keep ownership of your notes and nickname. You give us permission to store and display them only as needed to run the site (for example, showing your nickname on the leaderboard if you join). You can delete your account at any time in Settings.</p>
<h2 id="refunds">Prices and refunds</h2>
<p>Quantera is free. We don’t take payments, and nothing is charged today; the Pricing page shows planned plans only. If we launch paid plans, we’ll show the price, what you get, how to cancel and the refund terms before you pay, and paid plans will come with refund terms at least as generous as the law where you live requires (for example, the 14-day right to cancel in the UK and EU).</p>
<h2 id="ip">Intellectual property</h2>
<p>Quantera’s design, text, lessons and code belong to Quantera. Company names, logos and trademarks shown on the site belong to their owners and are used only to identify those companies; Quantera is not affiliated with or endorsed by them or by any data provider. News summaries link to the original publisher, who owns the article.</p>
<h2>Links to other sites</h2>
<p>We link to news publishers, filings and other websites. We don’t control them and aren’t responsible for their content or privacy practices.</p>
<h2 id="liability">No warranty and limits on liability</h2>
<p>Quantera is provided free, “as is” and “as available”. We don’t promise it will always be available, accurate or error-free. To the fullest extent the law allows, we are not liable for any loss or damage from using the site or relying on its content, including investment losses. Nothing in these terms limits rights you have under consumer law that can’t be excluded.</p>
<h2>Changes and ending these terms</h2>
<p>We may update these terms; the date at the top shows the latest version, and we’ll tell account holders about significant changes. You can stop using Quantera at any time. We may suspend or end access if these terms are broken.</p>
"""

COOKIES = f"""
<p><b>Quantera sets no cookies unless you accept Google Analytics.</b> It uses your browser’s local storage, which works like a notebook kept only on your device, to remember your work and settings.</p>
<h2>What’s stored on your device</h2>
<table><tr><th>What</th><th>Why</th><th>Needed?</th></tr>
<tr><td>Watchlists, paper portfolio, trades and trade journal</td><td>So your practice investing is still there next time</td><td>Yes, for those features</td></tr>
<tr><td>Notes, research folders, thesis notes, recent reports</td><td>So your research is saved</td><td>Yes, for those features</td></tr>
<tr><td>Lesson progress, quiz scores, daily and concept challenge answers, streak, badges</td><td>To track your learning</td><td>Yes, for those features</td></tr>
<tr><td>Settings: theme, Student or Professional experience, layouts, chart settings, dismissed tips</td><td>To remember how you like the site</td><td>Yes</td></tr>
<tr><td>Preferences: lesson level, favorite topics, preferred industries, default research view; recently viewed companies and lessons</td><td>To recommend lessons and pick up where you left off</td><td>Yes</td></tr>
<tr><td>Your privacy choice</td><td>To remember whether statistics, error reports and Google Analytics are on</td><td>Yes</td></tr>
<tr><td>Sign-in session (only if you have an account)</td><td>To keep you signed in; issued by Supabase</td><td>Yes, for accounts</td></tr>
<tr><td>Short-lived page memory (session storage)</td><td>Scroll positions and one-time notices during a visit; cleared when you close the tab</td><td>Yes</td></tr>
<tr><td>Google Analytics cookies: _ga and _ga_M6882Y55Z5</td><td>A random ID and visit details, so visits and returning visitors are counted. Kept up to 13 months after your latest visit</td><td>No. Set only if you accept</td></tr></table>
<p>None of this is used for advertising or to track you across other websites.</p>
<h2>Google Analytics</h2>
<p>We ask before using it. If you decline, or your browser sends Global Privacy Control or Do Not Track, nothing loads from Google Analytics and no cookie is set. Change your mind at any time in <a href="/#/settings">Settings</a>: turning it off deletes its cookies. Advertising features are switched off. See <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">how Google uses this information</a>.</p>
<h2>Statistics and error reports</h2>
<p>Vercel Web Analytics counts page views without cookies or storage on your device. Sentry error reports don’t use cookies. Both are optional: turn them off in <a href="/#/settings">Settings</a> (or “Privacy choices” at the bottom of any page), and they stay off if your browser sends Global Privacy Control or Do Not Track.</p>
<h2>Other websites</h2>
<p>If you choose “Continue with Google”, you go to Google’s own sign-in page, where Google’s cookie policy applies. Links to news publishers and other sites take you to their websites, which have their own policies. Quantera doesn’t embed third-party ads, social media widgets or advertising trackers.</p>
<h2>How to clear it</h2>
<p>Clear this site’s data in your browser settings, or delete your account in <a href="/#/settings">Settings</a>. Clearing browser data removes anything you haven’t synced to an account. More in our <a href="/privacy">privacy policy</a>.</p>
"""

ACCESS = f"""
<p>We want everyone to be able to use Quantera, including people who use a keyboard, a screen reader, magnification or voice control. We aim to meet the <a href="https://www.w3.org/TR/WCAG22/" rel="noopener">Web Content Accessibility Guidelines (WCAG) 2.2</a> at level AA.</p>
<h2>What we do</h2>
<ul><li>Every change is checked automatically before it ships. Automated accessibility tests (axe, against WCAG 2 A and AA) run on 29 app pages at desktop size, in both the dark and light themes. The same 29 pages are also loaded in both themes, at desktop and phone sizes, to check for errors and content that spills off the screen. A change that fails any of these checks can’t ship.</li>
<li>The automated tests include color contrast in both themes. Price moves use ▲ and ▼ as well as color.</li>
<li>Everything can be used with a keyboard, with a visible focus outline and a “Skip to content” link.</li>
<li>Form fields have labels, buttons have names, and images have text alternatives.</li>
<li>Animations stop when your device asks for reduced motion, and see-through “glass” effects turn off when it asks for reduced transparency.</li>
<li>Pages scale to fit phones, tablets and large screens without sideways scrolling.</li></ul>
<h2>Known limitations</h2>
<ul><li>Charts are drawn as pictures. Each has a text label, and the key figures appear as text beside it, but individual points on a chart can’t yet be read by a screen reader.</li>
<li>Some older parts of the site still use custom controls that we are replacing with standard ones.</li>
<li>Automated tests catch only some accessibility problems. Beyond them, we have tested by hand with a keyboard. We have not yet tested with screen readers (such as VoiceOver, NVDA or JAWS), voice control or magnification software, so we can’t yet say the site fully meets WCAG 2.2 AA.</li></ul>
<h2>Tell us about a problem</h2>
<p>If something is hard to use, please tell us at {CONTACT}: what page, what you were trying to do and what assistive technology you use. We’ll reply within 5 working days and fix problems as quickly as we can.</p>
"""

# ---------- About: founders (keep in step with FOUNDERS in frontend/src/home.ts, the in-app About page) ----------
# To add an approved photo: put it in frontend/public/founders/ (about 800x600, JPEG or WebP, under 120 KB) and set
# 'photo', e.g. '/founders/aarav.jpg'. To add an approved profile: 'links': [('LinkedIn', 'https://...')]. Styles: seo.css (.qfo).
CONTRIBUTES = ['Research', 'Website development', 'Technology', 'Branding', 'Design', 'Content creation', 'Business strategy']
FOUNDERS = [
    {'name': 'Aarav Gupta', 'photo': '', 'links': [],
     'bio': 'Aarav is a student and co-founder of Quantera Research. He is passionate about investing and believes students should have better opportunities to learn how financial markets and businesses work. With his twin brother Aryan, he works on every part of Quantera, from the research to the platform itself.'},
    {'name': 'Aryan Gupta', 'photo': '', 'links': [],
     'bio': 'Aryan is a student and co-founder of Quantera Research. He shares his twin brother Aarav’s passion for investing and the belief that students deserve a clearer way into financial markets and the businesses behind them. The two build Quantera together and share its responsibilities rather than dividing them.'},
]
PILLARS = [
    ('Independent research', 'Studies of companies and how markets react to the news, with every figure traced to its source.'),
    ('Financial analytics', 'Statements, valuation and comparison tools built on primary data such as SEC filings.'),
    ('Interactive technology', 'Charts, screeners and practice tools you can use, not just read about.'),
    ('Accessible education', 'Lessons and explanations that start from real companies and real events.'),
]


def founder_card(f):
    e = html.escape
    n = e(f['name'])
    initials = ''.join(w[0] for w in f['name'].split())
    pic = (f'<img src="{e(f["photo"])}" alt="Portrait of {n}" width="800" height="600" loading="lazy" decoding="async">' if f['photo']
           else f'<span class="mono" aria-hidden="true">{e(initials)}</span>')
    links = (('<p class="qfo-ln">' + ''.join(f'<a href="{e(u)}" target="_blank" rel="noopener">{e(l)}<span class="vh"> profile of {n} (opens in a new tab)</span></a>' for l, u in f['links']) + '</p>')
             if f['links'] else '')
    tags = ''.join(f'<li>{e(c)}</li>' for c in CONTRIBUTES)
    return (f'<article class="qfo-card"><div class="qfo-ph{"" if f["photo"] else " empty"}">{pic}</div><div class="qfo-bd">'
            f'<h3>{n}</h3><p class="qfo-t">Co-Founder</p><p class="qfo-bio">{e(f["bio"])}</p>'
            f'<p class="qfo-k">Contributes to</p><ul class="qfo-tags" aria-label="{n} contributes to">{tags}</ul>{links}</div></article>')


FOUNDERS_HTML = ('<div class="qab"><section class="qfo" id="founders" aria-labelledby="qfo-h"><p class="qfo-ey">The founders</p><h2 id="qfo-h">Who we are</h2>\n'
                 '<p>Quantera was founded by twin brothers <b>Aarav Gupta</b> and <b>Aryan Gupta</b>, who are students. They research, write, design and build Quantera together, and its responsibilities are shared rather than formally divided.</p>\n'
                 '<div class="qfo-grid">' + ''.join(founder_card(f) for f in FOUNDERS) + '</div>\n'
                 '<p>Quantera is an independent initiative: we are not a bank, broker, investment adviser or research firm, and we have no outside investors or institutional partners.</p></section>\n'
                 '<section class="qfo-vis" aria-labelledby="qfo-v"><p class="qfo-ey">Our vision</p><h2 id="qfo-v">What we’re building</h2>\n'
                 '<p>Our long-term aim is one platform that connects four things that are usually kept apart:</p>\n<ol class="qfo-pl">'
                 + ''.join(f'<li><span class="n" aria-hidden="true">0{i + 1}</span><b>{t}</b><p>{d}</p></li>' for i, (t, d) in enumerate(PILLARS))
                 + '</ol>\n<p class="qfo-note">This is an ambition we are working toward, not a finished product. Some of it is on the site today; much of it is still being built.</p></section></div>')


RULES = """<li><b>Primary sources first.</b> Company filings with the SEC, official releases and exchange data come before news coverage or opinion.</li>
<li><b>No source, no number.</b> If we can’t verify a figure, we say it wasn’t found rather than estimate it.</li>
<li><b>Facts apart from interpretation.</b> What happened is labeled separately from what it might mean. Things that happen at the same time are never presented as cause and effect.</li>
<li><b>Checked before publishing.</b> Every calculation is re-run independently, and every study states its limits.</li>
<li><b>Dated and corrected.</b> Every study shows when it was published. When newer results or events change the picture, we add a dated update note at the top rather than silently rewriting it.</li>"""

ABOUT = f"""
<p><b>Quantera Research is a student-led financial research, education and technology initiative.</b> We study how companies and markets react to the news, publish what we find with every source shown, and build free tools so anyone can check the work.</p>
<h2>Why we started</h2>
<p>Quantera was founded by twin brothers Aarav Gupta and Aryan Gupta, who share a passion for investing and financial markets.</p>
<p>We believed that students should have better opportunities to understand businesses, financial markets and the reasoning behind financial decisions. We started building Quantera to bring independent research, accessible financial education and useful analytical tools together in one platform.</p>
<p>Financial news tells you what happened. It rarely explains why the same story moves one company 5% and another 25%, how unusual a move really was, or what the numbers in a company’s filings actually say. The tools that join all of this up are built for professionals and cost thousands a year, and much of what is free is scattered, full of jargon or unsourced.</p>
<p>We wanted one place where the research comes first, every number shows where it came from, and learning is built in rather than bolted on.</p>
{FOUNDERS_HTML}
<h2>How we research</h2>
<ul>{RULES}</ul>
<p>More on our <a href="/methodology">data sources and methodology</a>.</p>
<h2>What you’ll find here</h2>
<ul><li><a href="/research">Research</a>: our published studies of companies, earnings and market events.</li>
<li><a href="/insights">Insights</a>: how we compare the way different companies react to the same news, measured against the market and each stock’s normal day.</li>
<li><a href="/stocks">Company research</a>: financial statements from SEC filings, valuation, competitors and earnings history for US stocks.</li>
<li><a href="/learn">Academy</a>: short lessons and exercises, from reading a chart to valuing a company.</li>
<li><a href="/#/trade">Practice</a>: paper trading with $100,000 of virtual money, always labeled as practice. Nothing real is ever bought.</li></ul>
<h2>Our educational mission</h2>
<p>Learning finance should start from real companies and real events, not abstract definitions. Every lesson links to a company you can open, every ratio explains how it is calculated, and the Academy includes exercises where you interpret what actually happened before seeing the answer.</p>
<h2>What’s next</h2>
<p>Our long-term research question is how companies of different sizes react to comparable events: how large the moves are, how long they last and how they recover. We are building that dataset one study at a time, and we hope to open it to other students who want to research with us.</p>
<h2 id="contact">Get in touch</h2>
<p>Email us at {EMAIL}, or follow and message us on Instagram at {INSTAGRAM}. If you spot an error in our research, please tell us: we correct it and note the change.</p>
<p>Everything on Quantera is for education. It is not investment advice or a recommendation to buy or sell any security.</p>
"""

METHOD = f"""
<div class="toc"><a href="#sources">Where the data comes from</a><a href="#delay">How current it is</a><a href="#figures">How figures are worked out</a><a href="#research">How we research</a><a href="#ai">AI content</a><a href="#corrections">Corrections</a></div>
<p>This page lists who supplies the data on Quantera, how current it is, and how we turn it into research. Quantera isn’t affiliated with or endorsed by any of these providers.</p>
<h2 id="sources">Where the data comes from</h2>
<table><tr><th>Data</th><th>Source</th><th>Good to know</th></tr>
<tr><td>Financial statements and filings</td><td>SEC EDGAR</td><td>Figures US-listed companies report to the US Securities and Exchange Commission. Each column links to the filing it came from.</td></tr>
<tr><td>Stock and fund prices</td><td>Finnhub, Yahoo Finance and Twelve Data; Alpha Vantage as a fallback</td><td>Can be delayed by 15 minutes or more. Pages show the source and the time of the price.</td></tr>
<tr><td>World indexes, currencies and commodities</td><td>Yahoo Finance</td><td>Delayed.</td></tr>
<tr><td>Company profiles, key ratios and analyst estimates</td><td>Yahoo Finance and Finnhub</td><td>Estimates are other people’s forecasts, not facts and not ours.</td></tr>
<tr><td>Economic data and release dates</td><td>FRED, Federal Reserve Bank of St. Louis</td><td>Official US series, linked to the original.</td></tr>
<tr><td>News</td><td>Marketaux, Finnhub and Yahoo Finance</td><td>Every story names its publisher and links to the original.</td></tr>
<tr><td>Private company valuations</td><td>Forge Global, through Yahoo Finance</td><td>Estimates based on funding rounds and reported deals. Not market prices.</td></tr></table>
<h2 id="delay">How current it is</h2>
<ul><li><b>Prices aren’t real time.</b> They can be delayed by 15 minutes or more, and outside market hours you see the last available price.</li>
<li><b>If a source is down,</b> we may show the last figure we received, for up to 24 hours. The site says when prices may be out of date.</li>
<li><b>Company financials</b> change only when a company files. Trailing ratios mix past results with today’s price.</li></ul>
<p>Don’t use Quantera for a decision that depends on a live price. Check it with your broker or the exchange.</p>
<h2 id="figures">How figures are worked out</h2>
<ul><li><b>Ratios</b> show their formula and inputs on the <a href="/#/ratios">ratio calculator</a> and beside the figure on company pages.</li>
<li><b>Valuations</b> use a discounted cash flow model on filed figures. Every assumption is visible and you can change it. A small change can move the result a lot, so treat it as a range.</li>
<li><b>Reactions to news</b> compare a stock’s move with the market’s and with its own normal day. The method and its limits are on the <a href="/insights">Insights</a> page.</li></ul>
<h2 id="research">How we research</h2>
<ul>{RULES}</ul>
<p>Published studies are in the <a href="/research">research library</a>. Each lists its sources and limits.</p>
<h2 id="ai">AI content</h2>
<p>Answers and reports written by AI are marked as AI. They can be wrong, so check important facts against the sources listed with them. More in our <a href="/terms#ai">terms</a>.</p>
<h2 id="corrections">Corrections</h2>
<p>If a number looks wrong, use <a href="/#/settings/help">Send feedback</a> or email {EMAIL}. Tell us which figure, and where you saw the right one. When we correct a study, we note the change.</p>
<p>Quantera is for education and research. It isn’t <a href="/terms#advice">investment advice</a>.</p>
"""

PAGES = [
    ('about', 'About Quantera Research', 'Who runs Quantera Research, why it exists, how its research is checked and what you can do on the site.', ABOUT),
    ('methodology', 'Data sources and methodology', 'Who supplies the data on Quantera, how delayed it can be, how figures are worked out and how we research.', METHOD),
    ('privacy', 'Privacy policy', 'What Quantera collects, why, who it is shared with, how long it is kept and how to remove it.', PRIVACY),
    ('terms', 'Terms of use', 'The rules for using Quantera: education not advice, data limits, AI content, prices and refunds.', TERMS),
    ('cookies', 'Cookies and storage', 'Quantera sets no cookies unless you accept Google Analytics. What it stores in your browser, and why.', COOKIES),
    ('accessibility', 'Accessibility', 'How Quantera works for everyone, its known limitations and how to report a problem.', ACCESS),
]

if __name__ == '__main__':
    for slug, title, desc, body in PAGES:
        with open(os.path.join(OUT, slug + '.html'), 'w') as f:
            f.write(page(slug, title, desc, body.strip()))
        print('wrote', slug + '.html')
