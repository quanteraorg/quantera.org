# Quantera API (Java 21, no dependencies)

Serves live market data, news, calendars, the waitlist and the Claude-powered AI to the Quantera website.
Keys stay on this server. The browser never sees them.

## Run locally
    ./test.sh                                   # 108 checks against fake providers (no keys needed)
    ./build.sh
    ALPHAVANTAGE_API_KEY=... MARKETAUX_API_TOKEN=... ANTHROPIC_API_KEY=... java -cp out com.quantera.Main
    curl localhost:8080/api/health
To run the website and API together on one origin (mock data when no keys are set):

    STATIC_DIR=../frontend/public java -cp out com.quantera.Main   # then open http://localhost:8080

## Endpoints
GET /api/health · /api/markets · /api/quote?symbol= · /api/quotes?symbols=A,B · /api/history?symbol=&full=1 · /api/intraday?symbol=&interval=5min|15min|1h|4h (20 sessions, New York time, Twelve Data) · /api/overview?symbol= · /api/search?q= (US first, then every other country) · GET /api/world (44 countries by region with live index levels) · /api/world/country?c=in&kind=stocks|etfs|indexes&sector=&sort=cap|gainers|losers|active&page= · /api/news?symbols= or ?q= · /api/calendar?type=earnings|ipo · POST /api/ai {"messages":[{"role","content"}]} · POST /api/waitlist {"email","interest","source"} · POST /api/events {"name"} · GET /api/article?id=<uuid> (story, per-company passages, related stories) · GET /api/snapshot (every warm quote with sector, ~125 symbols) · GET /api/directory?q=&type=stock|etf|adr&page= (every US-listed stock/ETF/ADR) · POST /api/explain {"lens","title","summary","symbols"} (AI explanations: tldr, eli5, matters, sides, five_w, numbers, questions)

## Waitlist and usage events (Supabase)
1. Create a free project at supabase.com and run supabase-waitlist.sql and supabase-events.sql in its SQL editor
   (both are safe to run again). Row level security with no policies keeps both tables closed to the public; the server
   uses the service key. The other tables have their own files: supabase-user-data.sql, supabase-leaderboard.sql,
   supabase-feedback.sql, supabase-push-alerts.sql and supabase-reaction-events.sql.
3. For sign-in sync (watchlist, paper trades, settings), run supabase-user-data.sql. It creates `user_data` with row level security so each person can only read and write their own row, and ends with a check that every Quantera table has row level security on.
2. Set SUPABASE_URL (Project Settings -> API -> Project URL) and SUPABASE_SERVICE_KEY (the service_role key) on the server.
3. /api/health then reports "storage":true. Without them, /api/waitlist answers 503 and events are dropped.
4. To check row level security still isolates people, paste supabase-rls-check.sql into the SQL editor and run it. It works
   inside one transaction that ends in ROLLBACK (no data is left behind) and finishes with "RLS check passed", or stops
   with an error naming what leaked. Signing in as one user it confirms they see and change only their own rows; as the
   public key, that only the leaderboard is readable.
5. Deleting an account (Settings) removes its saved data, leaderboard row, waitlist and feedback rows for the verified
   email, this browser's price alerts, then the login itself.

## Live quotes (Finnhub, recommended)
Set FINNHUB_API_KEY (free at finnhub.io: 60 calls/minute, no daily cap). Quotes, the markets board and the
"AAPL +0.25%" moves on news headlines then come from Finnhub; Alpha Vantage (25 calls/day free) is only used for
charts and company profiles.

## Chart history (Twelve Data, recommended)
Set TWELVEDATA_API_KEY (free at twelvedata.com: 800 calls/day). With Finnhub + Twelve Data set, nothing depends on
Alpha Vantage: Finnhub serves quotes, movers, company profiles, search, calendars, crypto and news; Twelve Data serves charts.

## AI provider (Gemini free tier now, Claude later)
Set GEMINI_API_KEY (free from aistudio.google.com) to run the AI chat and story explanations on Gemini. To move to Claude,
set a working ANTHROPIC_API_KEY and AI_PROVIDER=anthropic (or remove GEMINI_API_KEY). /api/health/detail reports "aiProvider".
AI_DAILY_LIMIT caps AI requests across the whole server per UTC day (default 400; 0 turns AI off), so traffic or abuse
can never run up an unbounded bill, and AI_GLOBAL_PER_MIN (default 30) caps them per minute so a burst can't use the day up
at once. Both count only requests that reach the AI provider (cached answers are free) and don't depend on the visitor's
address. Also set a budget alert for the key in Google Cloud.
Rate limits apply per visitor (first X-Forwarded-For entry, set by Vercel) and, with a ceiling ten times higher, per
connecting address (CF-Connecting-IP), which a client calling the API server directly cannot fake. A flood of new
addresses never resets the limiter: it forgets idle and lightly used addresses first.

## Global markets (Yahoo Finance, no key)
Index levels (S&P 500, FTSE 100, Nikkei 225…), every country's stocks and ETFs (by sector, paged), non-US quotes, charts, intraday bars,
profiles and worldwide search come from Yahoo Finance's public endpoints. Symbols use Yahoo's suffixes (7203.T, RELIANCE.NS, SHEL.L, ^GSPC).
Prices outside the US are delayed about 15 minutes. It is unofficial and unlicensed: fine for a prototype, but before a public or commercial
launch move to a licensed feed (e.g. EODHD). Set YAHOO_ENABLED=0 to turn it off; /api/health reports "global", /api/health/detail "lastGlobalError".

## Economy dashboard (FRED)
Set FRED_API_KEY (free at fred.stlouisfed.org/docs/api/api_key.html). /api/macro then serves 16 US series (inflation, jobs, GDP, rates,
housing, sentiment) with plain-English explanations, cached 30 minutes. Without a key the page says it is being set up.

## SEC filings and financials (EDGAR, no key)
/api/filings and /api/financials read SEC EDGAR for US-listed companies: recent 10-K/10-Q/8-K/insider filings with links, and 5 years of
revenue, profit, EPS and free cash flow from XBRL. Set SEC_USER_AGENT to "Quantera you@yourdomain.com": the SEC blocks requests without a contact.

## Background price alerts (Web Push)
1. Run supabase-push-alerts.sql in the Supabase SQL editor (needs SUPABASE_URL / SUPABASE_SERVICE_KEY).
2. Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (base64url P-256 keys) and VAPID_SUBJECT. Keep the private key secret.
3. The server checks active alerts every 60 s and sends an encrypted push (RFC 8291/8292, no libraries). It only runs while the server
   is awake: on Render's free plan add an uptime pinger hitting /api/health every 5 minutes, or use a paid instance.
iPhone/iPad users must add the site to the Home Screen before notifications work. /api/health reports "pushAlerts", /api/health/detail "lastPushError".
Subscriptions are accepted only for the browsers' push services (fcm.googleapis.com, *.push.services.mozilla.com,
*.notify.windows.com, web.push.apple.com), never IP addresses or other hosts, so the server can't be made to call anything else.

## Rate-limit safety (free plans)
- Finnhub (60/min): the quote warmer uses ~40/min in session and ~10/min outside it. Any 429 makes every caller back off for 30 s and serve the warm snapshot instead.
- Twelve Data (8/min, 800/day): a sparkline warmer refreshes one daily series every SPARK_WARM_SEC (default 20 s) for ~52 symbols, only when older than 6 h (~210 calls/day). Any 429 backs everything off for 60 s.
- Search is answered from the in-memory US directory once it has loaded, so typing in the search box costs no quota.
- Index levels (^GSPC etc.) that the plan does not include are remembered for 6 h instead of being retried on every markets refresh.

## Search-friendly pages
The app lives behind #/ URLs, which Google does not treat as separate pages. These plain HTML pages exist for search engines and link previews; Vercel rewrites the public URLs to them (frontend/vercel.json):
- /stock/AAPL -> /seo/stock/AAPL, /private-company/anthropic -> /seo/private/anthropic, /stocks and /private-companies (directories), /sitemap-markets.xml.
- Lesson pages are static files in frontend/public/learn, built from frontend/scripts/lessons.json. Re-run node frontend/scripts/build-learn.cjs after changing lessons.
Set SITE_URL if the site moves to a custom domain (also update robots.txt and the sitemaps in frontend/public). Prices are delayed Yahoo Finance data: move to a licensed feed before a commercial launch.

## Scheduled market refresh
Set MARKET_REFRESH_SEC (60 or more, e.g. 300) to rebuild /api/markets in the background on a fixed schedule.
Upstream calls then stay flat however many visitors arrive. Leave it unset on a free Alpha Vantage key:
each refresh makes 7 calls, and the free key allows about 25 a day.

## Deploy
Any host that runs Docker or Java 21: Render (New Web Service -> Docker), Fly.io, Railway, AWS, etc.
1. Push this folder to GitHub, create a Web Service from it, choose the Dockerfile.
2. Add the environment variables from .env.example.
3. Open https://YOUR-HOST/api/health  -> {"ok":true,"market":true,"news":true,"ai":true,"storage":true}
4. In the frontend project, put that host name into vercel.json (see ../frontend/README.md).
Note: Vercel itself does not run long-lived Java servers, which is why the API is hosted separately.

## Source map
- Main.java       server, routes, validation, rate limiting, CORS, security headers, markets refresh, local static files
- Providers.java  Alpha Vantage + Marketaux clients, normalisation, caching, CSV parsing
- Anthropic.java  Claude chat with server-side tools (quote, history stats, company, search, news), story explanations, provider switch
- Gemini.java     the same chat tools and explanations on Google Gemini
- Store.java      waitlist and usage events in Supabase (REST, service key server-side only)
- Support.java    config, cache, rate limiter, helpers
- Yahoo.java      global markets: index levels, country stock/ETF lists, non-US quotes, charts, profiles, search
- Json.java       small JSON reader/writer
- src/test/.../TestMain.java  the 108 checks

## Website edge secret, retention and search indexing
- **EDGE_SECRET**: set the same long random value on Vercel (Production) and Render. The website's `frontend/middleware.js`
  sends it in `X-Quantera-Edge` with the visitor's address in `X-Quantera-Client-Ip`. With it set, the server trusts that
  address for rate limits only on requests carrying the secret; direct callers are limited by their real address and can't
  use `/api/ai`, `/api/explain` or `/api/research` (403). Unset, nothing changes. `/api/health` shows `"edge": true` when
  the request arrived with the header, so you can check the middleware works before setting the secret.
- **AI_PER_VISITOR_PER_MIN** (default 6): one visitor's share of the per-minute AI cap.
- **RETAIN_FEEDBACK_DAYS, RETAIN_EVENTS_DAYS, RETAIN_FIRED_ALERTS_DAYS, RETAIN_WAITLIST_DAYS**: a daily job deletes rows
  older than N days, per table, only when set (all off by default). `/api/health/detail` shows the periods and last run.
- **SEO_NOINDEX**=`stock`, `private` or both: those public pages get `noindex,follow` (meta and `X-Robots-Tag`) and leave
  the sitemap.
- Turning price alerts off in a browser calls `POST /api/push/clear`, which removes every alert for that browser.
- `supabase-revoke-server-only.sql` and `supabase-leaderboard-checks.sql` harden the database; the owner runs them.
  `scripts/hosts-check.sh` (in CI) fails if the server names an outside host missing from `docs/data-sources.md`.

## Load and bursts
- `GET /api/asset?symbol=` returns everything a stock page needs in one request (quote, overview, full history,
  fundamentals, statements, filings): `{symbol, parts, errors, codes}`. A failing part is null with its message; it
  fails only when both quote and history do. The site's fetch wrapper answers a stock page's own part requests from it.
- Usage events are sent in batches: `POST /api/events` takes `{name}` or `{names:[...]}` (1-50, all valid or none stored).
  The site queues them and sends every 30 s or when the page is hidden.
- The site retries GET requests that get 429 or 503 (after 1.5 s and 4 s) and shows "Busy, retrying…" meanwhile.
- Heavy work shares 2 slots: search-engine pages (`/seo/...`) and `/api/asset`, `/api/statements`, `/api/screen`,
  `/api/world/country`, `/api/peers`, `/api/reaction`, `/api/research`. Others wait up to 8 s, then get 503 with
  `Retry-After: 30` (never cached). On the free plan (0.15 CPU) a burst of 16 uncached pages starved `/api/health` past
  Render's 5 s health check and Render restarted the instance; memory stayed near half the 512 MB limit.
  `/api/health/detail` shows `load` (heap used/max, slots in use, requests turned away).
- Overview figures (dividend yield, beta, ROE, P/E, margins, revenue growth) come from Yahoo's fundamentals when
  available (`metricsSource`), so every page shows the same value. All yields and margins are fractions.

## Data sources
Every outside service the site reads from or sends data to, with where it's shown, caching and attribution: [docs/data-sources.md](../docs/data-sources.md).

## Honest limits
- Cache and rate limiter live in memory per instance. Use Redis if you run several instances.
- Not built yet: user accounts, Academy progress and Market Lab storage.
- Free Alpha Vantage / Marketaux plans are tiny; check their terms before showing data publicly.

## Uptime monitoring
- `/api/health` is lenient on purpose: Render uses it to decide whether the server is alive, so it stays 200 while the server runs. It shows on/off flags only.
- `/api/health/detail` adds which providers are in use, the last provider, Yahoo and push errors, today's AI usage, and when the price-alert checker last ran and how many active alerts it checked (it pages through all of them, 1,000 at a time). It needs the header `X-Admin-Token` equal to `ADMIN_TOKEN`; without it (or with ADMIN_TOKEN unset) it answers 404. Example: `curl -H "X-Admin-Token: $ADMIN_TOKEN" https://YOUR-HOST/api/health/detail`.
- `/api/status` is strict, for uptime monitors (e.g. Better Stack): 200 when everything configured works, 503 naming what's broken (malformed storage key, Supabase project paused or unreachable, AI key rejected or out of credits, price alerts not running). It never includes keys.
- Set `ALERTS_HEARTBEAT_URL` to a heartbeat URL and the price-alert checker pings it after every successful run (about once a minute), so a stopped checker raises an alert.
