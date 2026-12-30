package com.quantera;

import com.quantera.Support.*;
import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Pattern;

import static com.quantera.Support.*;

/** Quantera API server. Zero dependencies: JDK HttpServer + java.net.http. Run: java -cp out com.quantera.Main */
public final class Main {
    interface Handler { Object handle(Req r) throws Exception; }
    record Req(String method, Map<String, String> query, Object body) {}
    /** Strict status for uptime monitors: 200 when every configured part works, 503 naming what's broken. /api/health stays lenient because Render uses it to decide whether the server is alive. */
    static Object status() {
        List<String> bad = new ArrayList<>();
        String k = Store.keyProblem(); if (k != null && Store.on()) bad.add(k);
        String p = Store.pingProblem(); if (p != null) bad.add(p);
        // cleared by the next successful AI call. The public text names the part only; the provider's own message (which key,
        // which setting) is on the admin-only /api/health/detail as aiProblem.
        if (Anthropic.AI_PROBLEM != null) bad.add("AI: the AI provider is refusing requests (configuration)");
        if (Push.on() && System.currentTimeMillis() - Push.STARTED > 5 * 60_000 && System.currentTimeMillis() - Push.LAST_OK > 5 * 60_000) bad.add("price alerts have not run successfully in the last 5 minutes" + (Push.LAST_ERR == null ? "" : " (" + Push.LAST_ERR.replaceAll("^[0-9T:\\-]+ ", "") + ")"));
        if (!bad.isEmpty()) throw new UpstreamException("Degraded: " + String.join("; ", bad), 503);
        return Json.obj("ok", true, "storage", Store.on(), "ai", Providers.aiOn(), "alerts", Push.on());
    }

    /** Public status: on/off flags, and the date of the latest US trading day. The site reads ok, market, news, ai, intraday and marketOpen to switch to live data.
     *  "ai" is false while the AI provider has recently refused its key (see Anthropic.aiHealthy), not just whether a key is set. */
    static Map<String, Object> health() {
        return Json.obj("ok", true, "market", Providers.marketOn(), "news", Providers.newsOn(), "ai", Providers.aiOn() && Anthropic.aiHealthy(), "storage", Store.on(),
                "intraday", Providers.twelveOn() || Yahoo.on(), "marketOpen", Providers.usMarketOpen(), "session", MarketCalendar.session(java.time.ZonedDateTime.now(Reaction.NY)).toString(), "global", Yahoo.on(), "pushAlerts", Push.on(),
                "economyKey", cfg("FRED_API_KEY", null) != null, "edge", EDGE_SEEN.get(), "edgeHeader", EDGE_KIND.get(), "turnstile", Turnstile.siteKey());
    }

    /** Everything /api/health used to show, including which providers are in use and their last errors: /api/health/detail, admin only. */
    static Map<String, Object> healthDetail() {
        return Json.obj("ok", true, "market", Providers.marketOn(), "news", Providers.newsOn(), "ai", Providers.aiOn(), "storage", Store.on(), "quotes", Providers.finnhubOn() ? "finnhub" : "alphavantage", "charts", Providers.twelveOn() ? "twelvedata" : "alphavantage", "aiProvider", Anthropic.provider(), "intraday", Providers.twelveOn() || Yahoo.on(), "marketOpen", Providers.usMarketOpen(), "global", Yahoo.on(), "pushAlerts", Push.on(), "economyKey", cfg("FRED_API_KEY", null) != null, "lastPushError", Push.LAST_ERR, "lastProviderError", Providers.LAST_ERR, "lastGlobalError", Yahoo.LAST_ERR, "aiUsedToday", AiBudget.usedToday(), "aiProblem", Anthropic.AI_PROBLEM, "aiDailyLimit", AiBudget.limit(),
                "alertsLastRun", Push.LAST_OK > 0 ? java.time.Instant.ofEpochMilli(Push.LAST_OK).toString() : null, "alertsChecked", Push.LAST_CHECKED < 0 ? null : Push.LAST_CHECKED, "retention", Retention.health(), "load", load(), "jobs", Jobs.health(), "stalls", Jobs.STALLS, "lastStallMs", Jobs.LAST_STALL_MS);
    }

    /** True when the request carries X-Admin-Token equal to ADMIN_TOKEN (constant-time compare). No ADMIN_TOKEN set means nobody. */
    static boolean admin(HttpExchange ex) {
        String want = cfg("ADMIN_TOKEN", null), got = ex.getRequestHeaders().getFirst("X-Admin-Token");
        if (want == null || want.isBlank() || got == null) return false;
        return java.security.MessageDigest.isEqual(want.trim().getBytes(StandardCharsets.UTF_8), got.trim().getBytes(StandardCharsets.UTF_8));
    }

    record Route(Handler h, int ttlSec, int maxPerMin) {}
    /** Optional numeric screener filter; empty means no filter. */
    private static Double screenNum(Req r, String k) {
        String v = r.query().getOrDefault(k, "").trim();
        if (v.isEmpty()) return null;
        try { double d = Double.parseDouble(v); if (d >= 0 && d < 1e16) return d; } catch (NumberFormatException ignored) {}
        throw new UpstreamException("Bad filter: " + k, 400);
    }

    static final Map<String, Route> ROUTES = new LinkedHashMap<>();
    static final RateLimiter LIMITER = new RateLimiter();
    static final Pattern NEWS_SYMBOLS = Pattern.compile("^[A-Z0-9.,\\-]{1,80}$"), NEWS_TEXT = Pattern.compile("^[\\p{L}\\p{M}\\p{N}_\\s.,&'’\\-]{1,60}$");
    static final List<String> INDEX = List.of("SPY", "QQQ", "DIA", "IWM"); // ETFs tracking the S&P 500, Nasdaq 100, Dow and Russell 2000

    static String symbol(Req r) {
        String s = r.query().getOrDefault("symbol", "").trim().toUpperCase();
        if (!SYM.matcher(s).matches()) throw new UpstreamException("Bad symbol", 400);
        return s;
    }

    /** Runs a task and returns its result, or null if it failed (used so one failing provider call doesn't sink a whole page). */
    static <T> CompletableFuture<Optional<T>> settle(Callable<T> c, List<Throwable> errors) {
        return CompletableFuture.supplyAsync(() -> {
            try { return Optional.ofNullable(c.call()); } catch (Throwable t) { errors.add(t); return Optional.<T>empty(); }
        });
    }

    /**
     * Everything a stock page needs in one request (quote, overview, full history, fundamentals, statements, filings),
     * fetched in parallel so a page view is one call through the website instead of six. A failing part is null with
     * its message in errors (and its status in codes); the whole request fails only when both quote and history do.
     */
    static Map<String, Object> asset(String s) {
        Map<String, Callable<Object>> jobs = new LinkedHashMap<>();
        jobs.put("quote", () -> Providers.quote(s, 60_000));
        jobs.put("overview", () -> Providers.overview(s));
        jobs.put("history", () -> Providers.history(s, true));
        jobs.put("fundamentals", () -> Yahoo.fundamentals(s));
        jobs.put("statements", () -> Statements.of(s));
        jobs.put("filings", () -> Sec.filings(s));
        Map<String, Object> b = bundle(jobs);
        @SuppressWarnings("unchecked") Map<String, Object> parts = (Map<String, Object>) b.get("parts"), errors = (Map<String, Object>) b.get("errors"), codes = (Map<String, Object>) b.get("codes");
        if (parts.get("quote") == null && parts.get("history") == null) {
            int code = (int) codes.getOrDefault("history", codes.getOrDefault("quote", 502));
            if (Integer.valueOf(404).equals(codes.get("quote")) || Integer.valueOf(404).equals(codes.get("history"))) code = 404;
            throw new UpstreamException(String.valueOf(errors.getOrDefault("history", errors.getOrDefault("quote", "Couldn't load " + s))), code);
        }
        return Json.obj("symbol", s, "parts", parts, "errors", errors, "codes", codes);
    }

    /** Runs named provider calls in parallel. A failing part is null, with its message in errors and its status in codes. */
    static Map<String, Object> bundle(Map<String, Callable<Object>> jobs) {
        Map<String, CompletableFuture<Object>> f = new LinkedHashMap<>();
        for (var e : jobs.entrySet()) f.put(e.getKey(), CompletableFuture.supplyAsync(() -> { try { return e.getValue().call(); } catch (Exception x) { throw new CompletionException(x); } }));
        Map<String, Object> parts = new LinkedHashMap<>(), errors = new LinkedHashMap<>(), codes = new LinkedHashMap<>();
        for (var e : f.entrySet()) {
            try { parts.put(e.getKey(), e.getValue().get(30, TimeUnit.SECONDS)); }
            catch (Exception x) {
                Throwable c = x instanceof ExecutionException || x instanceof CompletionException ? x.getCause() : x;
                if (c instanceof CompletionException && c.getCause() != null) c = c.getCause();
                int code = c instanceof UpstreamException u ? u.code : 502;
                String msg = c instanceof UpstreamException ? c.getMessage() : "Couldn't load " + e.getKey();
                parts.put(e.getKey(), null); errors.put(e.getKey(), msg); codes.put(e.getKey(), code);
            }
        }
        return Json.obj("parts", parts, "errors", errors, "codes", codes);
    }

    /**
     * What the Compare page needs for up to five symbols in one request: quote, overview, full price history, key figures and
     * SEC statements for each, fetched in parallel. A symbol that fails keeps its slot with null parts and its errors.
     */
    static Map<String, Object> compare(String raw) {
        Set<String> list = new LinkedHashSet<>();
        for (String x : raw.toUpperCase().split(",")) if (!x.isBlank()) list.add(x.trim());
        if (list.isEmpty() || list.size() > 5 || list.stream().anyMatch(x -> !SYM.matcher(x).matches())) throw new UpstreamException("Provide 1 to 5 valid symbols", 400);
        Map<String, CompletableFuture<Map<String, Object>>> f = new LinkedHashMap<>();
        for (String s : list) {
            Map<String, Callable<Object>> jobs = new LinkedHashMap<>();
            jobs.put("quote", () -> Providers.quote(s, 60_000));
            jobs.put("overview", () -> Providers.overview(s));
            jobs.put("history", () -> Providers.history(s, true));
            jobs.put("fundamentals", () -> Yahoo.fundamentals(s));
            if (s.matches("[A-Z]{1,5}")) jobs.put("statements", () -> Statements.of(s)); // SEC filers only, as the page asks
            f.put(s, CompletableFuture.supplyAsync(() -> bundle(jobs)));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        for (var e : f.entrySet()) out.put(e.getKey(), e.getValue().join());
        return Json.obj("symbols", new ArrayList<>(list), "items", out);
    }

    static void routes() {
        ROUTES.put("/api/health", new Route(r -> health(), 30, 120));
        ROUTES.put("/api/asset", new Route(r -> asset(symbol(r)), 60, 60));
        ROUTES.put("/api/compare", new Route(r -> compare(r.query().getOrDefault("symbols", "")), 60, 30));
        ROUTES.put("/api/quote", new Route(r -> Providers.quote(symbol(r), 60_000), 60, 60));
        ROUTES.put("/api/history", new Route(r -> Providers.history(symbol(r), "1".equals(r.query().get("full"))), 3600, 60));
        ROUTES.put("/api/intraday", new Route(r -> Providers.intraday(symbol(r), r.query().getOrDefault("interval", "5min")), 60, 30));
        ROUTES.put("/api/overview", new Route(r -> Providers.overview(symbol(r)), 86400, 60));
        ROUTES.put("/api/search", new Route(r -> {
            String q = r.query().getOrDefault("q", "").trim();
            if (q.isEmpty() || q.length() > 40) throw new UpstreamException("Query must be 1 to 40 characters", 400);
            return Providers.search(q);
        }, 3600, 60));
        ROUTES.put("/api/quotes", new Route(r -> {
            Set<String> list = new LinkedHashSet<>();
            for (String s : r.query().getOrDefault("symbols", "").toUpperCase().split(",")) if (!s.isBlank()) list.add(s.trim());
            if (list.isEmpty() || list.size() > 25 || list.stream().anyMatch(s -> !SYM.matcher(s).matches())) throw new UpstreamException("Provide 1 to 25 valid symbols", 400);
            List<String> global = list.stream().filter(Yahoo::isGlobal).toList();
            if (Yahoo.on() && !global.isEmpty()) try { Yahoo.quotes(global); } catch (UpstreamException ignored) {} // one batch call warms them all
            List<Throwable> errs = new CopyOnWriteArrayList<>();
            Map<String, CompletableFuture<Optional<Map<String, Object>>>> f = new LinkedHashMap<>();
            for (String s : list) f.put(s, settle(() -> Providers.quote(s, 60_000), errs));
            List<Object> quotes = new ArrayList<>(), missing = new ArrayList<>();
            for (var e : f.entrySet()) { Optional<Map<String, Object>> o = e.getValue().join(); if (o.isPresent()) quotes.add(o.get()); else missing.add(e.getKey()); }
            if (quotes.isEmpty()) throw errs.get(0) instanceof RuntimeException re ? re : new UpstreamException("Market data provider error");
            return Json.obj("quotes", quotes, "missing", missing);
        }, 60, 60));
        ROUTES.put("/api/news", new Route(r -> {
            String symbols = r.query().getOrDefault("symbols", "").toUpperCase(), text = r.query().getOrDefault("q", "").trim();
            if (!symbols.isEmpty() && !NEWS_SYMBOLS.matcher(symbols).matches()) throw new UpstreamException("Bad symbols", 400);
            if (!text.isEmpty() && !NEWS_TEXT.matcher(text).matches()) throw new UpstreamException("Bad search text", 400);
            int limit = 6;
            try { limit = Integer.parseInt(r.query().getOrDefault("limit", "6")); } catch (NumberFormatException ignored) {}
            return Json.obj("articles", text.isEmpty() && "1".equals(r.query().get("lead")) ? Providers.leadNews(symbols, limit) : Providers.news(symbols, text, limit), "updated", java.time.Instant.now().toString());
        }, 20, 60));
        ROUTES.put("/api/article", new Route(r -> {
            String id = r.query().getOrDefault("id", "").trim().toLowerCase();
            if (id.matches("(fh\\d{1,15}|yh-[0-9a-f-]{1,40})")) return Providers.recentStory(id); // stories from the feeds without a lookup of their own
            if (!id.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")) throw new UpstreamException("Bad story id", 400);
            return Providers.article(id);
        }, 3600, 60));
        ROUTES.put("/api/calendar", new Route(r -> {
            String type = r.query().getOrDefault("type", "earnings");
            if (type.equals("economic")) { Map<String, Object> o = new LinkedHashMap<>(Macro.releases()); o.put("type", type); return o; }
            if (!type.equals("earnings") && !type.equals("ipo")) throw new UpstreamException("type must be earnings, ipo or economic", 400);
            List<Object> items = Providers.calendar(type);
            Set<String> src = new LinkedHashSet<>();
            for (Object o : items) if (o instanceof Map<?, ?> m && m.get("source") != null) src.add(String.valueOf(m.get("source")));
            return Json.obj("type", type, "items", items, "source", src.isEmpty() ? null : String.join(", ", src));
        }, 3600, 60));
        ROUTES.put("/api/markets", new Route(r -> {
            Map<String, Object> warm = MARKETS;
            return warm != null ? warm : markets();
        }, 60, 30));
        ROUTES.put("/api/world", new Route(r -> Yahoo.world(), 60, 30));
        ROUTES.put("/api/macro", new Route(r -> Macro.dashboard(), 1800, 30));
        ROUTES.put("/api/filings", new Route(r -> Sec.filings(symbol(r)), 3600, 30));
        ROUTES.put("/api/financials", new Route(r -> Sec.financials(symbol(r)), 21600, 30));
        ROUTES.put("/api/statements", new Route(r -> Statements.of(symbol(r)), 21600, 30));
        ROUTES.put("/api/technicals", new Route(r -> Research.technicals(symbol(r)), 3600, 30));
        ROUTES.put("/api/research", new Route(r -> { if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405); return Research.report(r.body()); }, 0, 6));
        ROUTES.put("/api/reaction/last", new Route(r -> Reaction.last(r.query().getOrDefault("symbol", "")), 3600, 30));
        ROUTES.put("/api/reaction/tracker", new Route(r -> Tracker.view(), 1800, 30));
        ROUTES.put("/api/reaction", new Route(r -> Reaction.of(r.query().getOrDefault("symbols", ""), r.query().getOrDefault("at", ""), r.query().getOrDefault("headline", "")), 3600, 20));
        ROUTES.put("/api/peers", new Route(r -> Peers.of(symbol(r)), 21600, 20));
        ROUTES.put("/api/push/key", new Route(r -> Push.key(), 3600, 30));
        ROUTES.put("/api/push/alerts", new Route(r -> { if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405); return Push.add(r.body()); }, 0, 30));
        ROUTES.put("/api/push/list", new Route(r -> { if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405); return Push.listFor(r.body()); }, 0, 30));
        ROUTES.put("/api/push/clear", new Route(r -> { if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405); return Push.clear(r.body()); }, 0, 10));
        ROUTES.put("/api/push/delete", new Route(r -> { if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405); return Push.remove(r.body()); }, 0, 30));
        ROUTES.put("/api/status", new Route(r -> status(), 0, 120));
        ROUTES.put("/api/account/delete", new Route(r -> { if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405); return Store.deleteAccount(r.body()); }, 0, 5));
        ROUTES.put("/api/push/test", new Route(r -> { if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405); return Push.test(r.body()); }, 0, 6));
        ROUTES.put("/api/screen", new Route(r -> {
            String c = r.query().getOrDefault("c", "us").toLowerCase(), sector = r.query().getOrDefault("sector", ""), sort = r.query().getOrDefault("sort", "cap");
            if (!c.matches("[a-z]{2}") || !(sector.isEmpty() || Yahoo.SECTORS.contains(sector)) || !sort.matches("cap|gainers|losers|active|pe|dividend")) throw new UpstreamException("Bad request", 400);
            int page = 1;
            try { page = Math.max(1, Math.min(Integer.parseInt(r.query().getOrDefault("page", "1")), 400)); } catch (NumberFormatException ignored) {}
            return Yahoo.screen(c, screenNum(r, "cap"), screenNum(r, "pe"), screenNum(r, "growth"), screenNum(r, "roe"), screenNum(r, "div"), sector, sort, page);
        }, 300, 30));
        ROUTES.put("/api/fundamentals", new Route(r -> Yahoo.fundamentals(symbol(r)), 900, 60));
        ROUTES.put("/api/private", new Route(r -> Yahoo.privates(), 600, 60));
        ROUTES.put("/api/listed", new Route(r -> {
            String n = r.query().getOrDefault("name", "").trim();
            if (n.length() < 2 || n.length() > 60 || !n.matches("[\\p{L}0-9 .&'\\-]+")) throw new UpstreamException("Provide a company name", 400);
            return Listed.of(n);
        }, 3600, 60));
        ROUTES.put("/api/private/company", new Route(r -> {
            String s = r.query().getOrDefault("symbol", "").toUpperCase();
            if (!Yahoo.PVT.matcher(s).matches()) throw new UpstreamException("symbol must look like ANTH.PVT", 400);
            return Yahoo.privateCompany(s);
        }, 1800, 60));
        ROUTES.put("/api/popular", new Route(r -> {
            String l = r.query().getOrDefault("list", "popular");
            if (!l.matches("popular|active|gainers|losers|trending")) throw new UpstreamException("list must be popular, active, gainers, losers or trending", 400);
            return Yahoo.popular(l);
        }, 60, 60));
        ROUTES.put("/api/world/country", new Route(r -> {
            String c = r.query().getOrDefault("c", "").toLowerCase(), kind = r.query().getOrDefault("kind", "stocks"), sector = r.query().getOrDefault("sector", ""), sort = r.query().getOrDefault("sort", "cap");
            if (!c.matches("[a-z]{2}") || !kind.matches("stocks|etfs|indexes") || !(sector.isEmpty() || Yahoo.SECTORS.contains(sector)) || !sort.matches("cap|gainers|losers|active")) throw new UpstreamException("Bad request", 400);
            int page = 1;
            try { page = Math.max(1, Math.min(Integer.parseInt(r.query().getOrDefault("page", "1")), 400)); } catch (NumberFormatException ignored) {}
            return Yahoo.country(c, kind, sector, page, sort);
        }, 120, 60));
        ROUTES.put("/api/snapshot", new Route(r -> Providers.snapshot(), 60, 30));
        ROUTES.put("/api/directory", new Route(r -> {
            String q = r.query().getOrDefault("q", "").trim(), type = r.query().getOrDefault("type", "").trim();
            if (q.length() > 40 || !q.matches("[\\w .&'-]*") || !type.matches("(?i)(|stock|etf|adr)")) throw new UpstreamException("Bad search", 400);
            int page = 1;
            try { page = Math.min(Integer.parseInt(r.query().getOrDefault("page", "1")), 1000); } catch (NumberFormatException ignored) {}
            return Providers.directory(q, type, page);
        }, 300, 60));
        ROUTES.put("/api/explain", new Route(r -> {
            if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405);
            return Anthropic.explain(r.body());
        }, 0, 20));
        ROUTES.put("/api/waitlist", new Route(r -> {
            if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405);
            Turnstile.require(r.body(), AiBudget.VISITOR.get());
            return Store.joinWaitlist(r.body());
        }, 0, 5));
        ROUTES.put("/api/feedback", new Route(r -> {
            if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405);
            Turnstile.require(r.body(), AiBudget.VISITOR.get());
            return Store.feedback(r.body());
        }, 0, 3));
        ROUTES.put("/api/events", new Route(r -> {
            if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405);
            return Store.event(r.body());
        }, 0, 60));
        ROUTES.put("/api/ai", new Route(r -> {
            if (!r.method().equals("POST")) throw new UpstreamException("Use POST", 405);
            List<Object> m = list(map(r.body()).get("messages"));
            if (m.isEmpty() || m.size() > 20 || !"user".equals(map(m.get(m.size() - 1)).get("role"))) throw new UpstreamException("Invalid messages", 400);
            List<Map<String, Object>> msgs = new ArrayList<>();
            for (Object o : m) {
                Map<String, Object> x = map(o);
                Object role = x.get("role"), content = x.get("content");
                if (!("user".equals(role) || "assistant".equals(role)) || !(content instanceof String c) || c.isBlank() || c.length() > 2000) throw new UpstreamException("Invalid messages", 400);
                msgs.add(Json.obj("role", role, "content", c));
            }
            return Anthropic.useGemini() ? Gemini.chat(msgs) : Anthropic.chat(msgs);
        }, 0, 12));
    }

    /** Latest markets snapshot from the background refresh (null when the refresh is off or has not run yet). */
    static volatile Map<String, Object> MARKETS;

    static Map<String, Object> markets() {
        List<Throwable> errs = new CopyOnWriteArrayList<>();
        var mv = settle(Providers::movers, errs);
        List<CompletableFuture<Optional<Map<String, Object>>>> ix = new ArrayList<>();
        for (String s : INDEX) ix.add(settle(() -> Providers.quote(s, 5 * 60_000), errs));
        var btc = settle(() -> Providers.fx("BTC", "USD"), errs);
        var eth = settle(() -> Providers.fx("ETH", "USD"), errs);
        Object movers = mv.join().orElse(null);
        List<Object> indices = new ArrayList<>(), crypto = new ArrayList<>();
        ix.forEach(f -> f.join().ifPresent(indices::add));
        // Real index levels where the data plan allows it (Finnhub index symbols); otherwise the cards show the tracking fund
        Map<String, String> lvl = Map.of("SPY", "SPX", "QQQ", "NDX", "DIA", "DJI", "IWM", "RUT");
        if (Providers.finnhubOn() || Yahoo.on()) for (int i = 0; i < indices.size(); i++) {
            Map<String, Object> e = new LinkedHashMap<>(map(indices.get(i)));
            String name = lvl.get(String.valueOf(e.get("symbol")));
            if (name == null) continue;
            try { Map<String, Object> iq = Providers.indexQuote(name); e.put("level", iq.get("price")); e.put("levelChange", iq.get("change")); e.put("levelChangePct", iq.get("changePct")); e.put("levelSymbol", Providers.INDEX_SYM.get(name)); indices.set(i, e); }
            catch (RuntimeException ignored) {}
            if (e.get("level") != null && Yahoo.on()) try { // the index's own 30-day line rather than its fund's
                List<Object> bars = list(Providers.history(Providers.INDEX_SYM.get(name), false).get("bars")), sp = new ArrayList<>();
                for (int k = Math.max(0, bars.size() - 30); k < bars.size(); k++) sp.add(map(bars.get(k)).get("c"));
                e.put("levelSpark", sp);
            } catch (RuntimeException ignored) {}
        }
        List<Object> world = new ArrayList<>();
        if (Yahoo.on()) try {
            String[][] w = {{"^FTSE", "FTSE 100"}, {"^GDAXI", "DAX"}, {"^FCHI", "CAC 40"}, {"^STOXX50E", "Euro Stoxx 50"}, {"^N225", "Nikkei 225"}, {"^HSI", "Hang Seng"}, {"000001.SS", "Shanghai"}, {"^NSEI", "Nifty 50"}, {"^KS11", "KOSPI"}, {"^AXJO", "ASX 200"}, {"^GSPTSE", "TSX"}, {"^BVSP", "Ibovespa"}};
            List<String> syms = new ArrayList<>();
            for (String[] x : w) syms.add(x[0]);
            Map<String, Map<String, Object>> q = Yahoo.quotes(syms);
            for (String[] x : w) if (q.containsKey(x[0])) { Map<String, Object> e = new LinkedHashMap<>(q.get(x[0])); e.put("name", x[1]); world.add(e); }
        } catch (RuntimeException ignored) {}
        for (int i = 0; i < indices.size(); i++) { Map<String, Object> e = new LinkedHashMap<>(map(indices.get(i))); e.put("spark", Providers.spark(String.valueOf(e.get("symbol")))); indices.set(i, e); }
        for (var f : List.of(btc, eth)) f.join().ifPresent(c -> { Map<String, Object> e = new LinkedHashMap<>(map(c)); e.put("spark", Providers.spark(e.get("from") + "-USD")); crypto.add(e); });
        if (movers == null && indices.isEmpty() && crypto.isEmpty()) throw errs.isEmpty() ? new UpstreamException("Market data provider error") : (RuntimeException) errs.get(0);
        List<Object> assets = new ArrayList<>();
        if (Yahoo.on()) try {
            String[][] a = {{"GC=F", "Gold"}, {"SI=F", "Silver"}, {"CL=F", "Crude oil (WTI)"}, {"BZ=F", "Brent oil"}, {"NG=F", "Natural gas"}, {"HG=F", "Copper"}, {"^TNX", "US 10-year yield"}, {"DX-Y.NYB", "US dollar index"}, {"EURUSD=X", "EUR/USD"}};
            List<String> syms = new ArrayList<>();
            for (String[] x : a) syms.add(x[0]);
            Map<String, Map<String, Object>> q = Yahoo.quotes(syms);
            for (String[] x : a) if (q.containsKey(x[0])) { Map<String, Object> e = new LinkedHashMap<>(q.get(x[0])); e.put("name", x[1]); assets.add(e); }
        } catch (RuntimeException ignored) {}
        return Json.obj("movers", movers, "indices", indices, "world", world, "assets", assets, "crypto", crypto, "updated", java.time.Instant.now().toString());
    }

    /** Refreshes markets on a fixed schedule so upstream usage stays flat however many visitors arrive. Off unless MARKET_REFRESH_SEC is set (60 or more). */
    static void startRefresh() {
        int sec;
        try { sec = Integer.parseInt(cfg("MARKET_REFRESH_SEC", "0")); } catch (NumberFormatException e) { sec = 0; }
        if (sec < 60 || !Providers.marketOn()) return;
        long ms = sec * 1000L;
        Jobs.every("markets-refresh", true, 0, ms, TimeUnit.MILLISECONDS, () -> {
            try { MARKETS = markets(); } catch (RuntimeException e) { System.out.println("Markets refresh failed: " + e.getMessage()); throw e; }
        });
        System.out.println("Markets refresh every " + sec + "s");
    }

    static final Map<String, String> TYPES = Map.of("html", "text/html; charset=utf-8", "js", "text/javascript", "css", "text/css", "json", "application/json", "mp4", "video/mp4", "png", "image/png", "svg", "image/svg+xml", "ico", "image/x-icon");

    /** Local development only: serves the frontend from STATIC_DIR so the site and API share one origin. */
    static boolean serveStatic(HttpExchange ex, String path) throws IOException {
        String dir = cfg("STATIC_DIR", "");
        if (dir.isEmpty() || path.startsWith("/api/") || !ex.getRequestMethod().equals("GET")) return false;
        java.nio.file.Path root = java.nio.file.Path.of(dir).toAbsolutePath().normalize(), f = root.resolve(path.equals("/") ? "index.html" : path.substring(1)).normalize();
        if (!f.startsWith(root) || !java.nio.file.Files.isRegularFile(f)) return false;
        String name = f.getFileName().toString();
        ex.getResponseHeaders().set("Content-Type", TYPES.getOrDefault(name.substring(name.lastIndexOf('.') + 1), "application/octet-stream"));
        byte[] b = java.nio.file.Files.readAllBytes(f);
        ex.sendResponseHeaders(200, b.length);
        try (OutputStream o = ex.getResponseBody()) { o.write(b); }
        return true;
    }

    static Map<String, String> parseQuery(String raw) {
        Map<String, String> m = new HashMap<>();
        if (raw == null || raw.isEmpty()) return m;
        for (String p : raw.split("&")) {
            int i = p.indexOf('=');
            try { m.put(URLDecoder.decode(i < 0 ? p : p.substring(0, i), StandardCharsets.UTF_8), i < 0 ? "" : URLDecoder.decode(p.substring(i + 1), StandardCharsets.UTF_8)); } catch (IllegalArgumentException ignored) {}
        }
        return m;
    }

    /** The site itself. quantera.org is deliberately absent: that domain isn't ours. */
    static final Set<String> CORS_SITE = Set.of("https://quanteraorg.vercel.app");
    static final Pattern CORS_LOCAL = Pattern.compile("http://(localhost|127\\.0\\.0\\.1)(:\\d{1,5})?");
    /**
     * Which browser origins may read API answers directly: the site, any exact origin in ALLOWED_ORIGIN (comma-separated),
     * and localhost for development, but only when the server isn't running on Render. Anything else gets no
     * Access-Control-Allow-Origin, so the browser refuses to hand the answer to that page. (The site itself calls the API
     * through its own domain, so it needs none of this; it matters for local development and anything added later.)
     */
    static boolean corsAllowed(String origin) {
        if (origin == null || origin.isBlank()) return false;
        if (CORS_SITE.contains(origin)) return true;
        for (String a : cfg("ALLOWED_ORIGIN", "").split(",")) if (!a.isBlank() && a.trim().equals(origin)) return true;
        return cfg("RENDER", null) == null && CORS_LOCAL.matcher(origin).matches();
    }

    static void send(HttpExchange ex, int code, Object body, int ttl) throws IOException {
        byte[] b = Json.write(body).getBytes(StandardCharsets.UTF_8);
        Headers h = ex.getResponseHeaders();
        h.set("Content-Type", "application/json; charset=utf-8");
        h.set("X-Content-Type-Options", "nosniff");
        h.set("Cache-Control", ttl > 0 && code == 200 ? "public, max-age=" + Math.min(ttl, 30) + ", s-maxage=" + ttl + ", stale-while-revalidate=" + ttl * 4 : "no-store");
        String origin = ex.getRequestHeaders().getFirst("Origin");
        h.set("Vary", "Origin");
        if (corsAllowed(origin)) {
            h.set("Access-Control-Allow-Origin", origin);
            h.set("Access-Control-Allow-Headers", "content-type"); h.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
        }
        if (ex.getRequestMethod().equals("HEAD")) { ex.sendResponseHeaders(code, -1); ex.close(); return; } // HEAD responses carry no body
        ex.sendResponseHeaders(code, b.length);
        try (OutputStream o = ex.getResponseBody()) { o.write(b); }
    }

    /** Search-friendly HTML: cached at the CDN for an hour, and kept available while it refreshes. */
    static void sendPage(HttpExchange ex, Seo.Page p) throws IOException {
        byte[] b = p.body().getBytes(StandardCharsets.UTF_8);
        Headers h = ex.getResponseHeaders();
        h.set("Content-Type", p.type());
        h.set("X-Content-Type-Options", "nosniff");
        h.set("Cache-Control", p.code() == 200 ? "public, s-maxage=3600, stale-while-revalidate=86400" : "public, s-maxage=300");
        if (p.type().startsWith("text/html") && p.body().contains("<meta name=\"robots\" content=\"noindex")) h.set("X-Robots-Tag", "noindex");
        if (ex.getRequestMethod().equals("HEAD")) { ex.sendResponseHeaders(p.code(), -1); ex.close(); return; }
        ex.sendResponseHeaders(p.code(), b.length);
        try (OutputStream o = ex.getResponseBody()) { o.write(b); }
    }

    /**
     * The visitor's address: the first X-Forwarded-For entry. Through the website this is set by Vercel, which
     * overwrites any value the browser sends; a client calling the API server directly can put anything there, so the
     * limits also apply to connectingIp().
     */
    static String clientIp(HttpExchange ex) {
        if (edgeSecret() != null && !fromEdge(ex)) return connectingIp(ex); // a direct caller: its X-Forwarded-For can't be trusted
        String v = edgeSecret() != null ? ex.getRequestHeaders().getFirst("X-Quantera-Client-Ip") : null;
        if (v != null && !v.isBlank()) return v.trim();
        String fwd = ex.getRequestHeaders().getFirst("X-Forwarded-For");
        return fwd != null && !fwd.isBlank() ? fwd.split(",")[0].trim() : ex.getRemoteAddress().getAddress().getHostAddress();
    }

    /** The secret the website's edge middleware sends in X-Quantera-Edge. Unset = trust X-Forwarded-For as before. */
    static String edgeSecret() { String s = cfg("EDGE_SECRET", null); return s == null || s.isBlank() ? null : s.trim(); }

    /** True when the request came through the website (Vercel middleware) with the right X-Quantera-Edge secret. */
    static boolean fromEdge(HttpExchange ex) {
        String want = edgeSecret(), got = ex.getRequestHeaders().getFirst("X-Quantera-Edge");
        if (want == null || got == null) return false;
        return java.security.MessageDigest.isEqual(want.getBytes(StandardCharsets.UTF_8), got.trim().getBytes(StandardCharsets.UTF_8));
    }

    /** Routes that spend the shared AI allowance: only the website may call them once EDGE_SECRET is set. */
    static final Set<String> AI_ROUTES = Set.of("/api/ai", "/api/explain", "/api/research");
    /** Whether this request arrived with the edge header (for /api/health "edge"; true once the middleware's header reaches the server). */
    static final ThreadLocal<Boolean> EDGE_SEEN = ThreadLocal.withInitial(() -> false);
    /**
     * What kind of edge header arrived, never its value: "none", "placeholder" (the middleware had no EDGE_SECRET and
     * sent "unset") or "value" (it sent a secret). Lets the owner see why "edge" is false after setting EDGE_SECRET.
     */
    static final ThreadLocal<String> EDGE_KIND = ThreadLocal.withInitial(() -> "none");

    /**
     * The address that actually connected to the API server: Cloudflare's CF-Connecting-IP (Render's edge sets it and
     * replaces any value a client sends), else the last X-Forwarded-For entry (added by the nearest proxy), else the
     * socket address. Requests through the website share Vercel's addresses here, so this limit is set well above the
     * per-visitor one.
     */
    static String connectingIp(HttpExchange ex) {
        String cf = ex.getRequestHeaders().getFirst("CF-Connecting-IP");
        if (cf != null && !cf.isBlank()) return cf.trim();
        String fwd = ex.getRequestHeaders().getFirst("X-Forwarded-For");
        if (fwd != null && !fwd.isBlank()) { String[] p = fwd.split(","); return p[p.length - 1].trim(); }
        return ex.getRemoteAddress().getAddress().getHostAddress();
    }

    /**
     * Heavy work (search-engine pages and the slowest API routes) shares a few slots. The free instance has 0.15 CPU:
     * on 30 Nov a burst of 16 uncached pages starved /api/health past Render's 5 s health check and Render restarted the
     * instance (its event log: "HTTP health check failed (timed out after 5 seconds)"; memory stayed near 257/512 MB).
     * Extra requests wait up to 8 s, then get a quick 503 with Retry-After: 30, never cached.
     */
    static final int SEO_MAX_BUILDS = 2; // was 4: on 0.15 CPU, 4 heavy builds plus start-up work still starved the 5 s health check (restart 30 Nov 06:49)
    static final java.util.concurrent.Semaphore SEO_BUILDS = new java.util.concurrent.Semaphore(SEO_MAX_BUILDS);
    static final Set<String> HEAVY = Set.of("/api/asset", "/api/compare", "/api/statements", "/api/screen", "/api/world/country", "/api/peers", "/api/reaction", "/api/reaction/last", "/api/research");
    static final java.util.concurrent.atomic.AtomicLong HEAVY_REJECTED = new java.util.concurrent.atomic.AtomicLong();
    static volatile long HEAVY_LAST_REJECT = 0, HEAVY_LAST_REJECT_HEAP = 0;
    static boolean heavySlot() {
        boolean got = false;
        try { got = SEO_BUILDS.tryAcquire(8, TimeUnit.SECONDS); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
        if (!got) { HEAVY_REJECTED.incrementAndGet(); HEAVY_LAST_REJECT = System.currentTimeMillis(); Runtime rt = Runtime.getRuntime(); HEAVY_LAST_REJECT_HEAP = rt.totalMemory() - rt.freeMemory(); }
        return got;
    }
    static void busy(HttpExchange ex) throws IOException {
        ex.getResponseHeaders().set("Retry-After", "30");
        send(ex, 503, Json.obj("error", "Busy, please try again shortly"), 0); // 503 is sent no-store, so the CDN never caches it
    }
    /** Memory and heavy-work slots, for /api/health/detail. */
    static Map<String, Object> load() {
        Runtime rt = Runtime.getRuntime();
        return Json.obj("memory", Jobs.memory(), "heapUsedMB", (rt.totalMemory() - rt.freeMemory()) / 1_048_576, "heapMaxMB", rt.maxMemory() / 1_048_576,
                "heavySlots", SEO_MAX_BUILDS, "heavyInUse", SEO_MAX_BUILDS - SEO_BUILDS.availablePermits(), "heavyRejected", HEAVY_REJECTED.get(),
                "lastRejectAt", HEAVY_LAST_REJECT > 0 ? java.time.Instant.ofEpochMilli(HEAVY_LAST_REJECT).toString() : null,
                "lastRejectHeapMB", HEAVY_LAST_REJECT_HEAP > 0 ? HEAVY_LAST_REJECT_HEAP / 1_048_576 : null);
    }

    /** Requests being handled right now (for the stall log). */
    static final java.util.concurrent.atomic.AtomicInteger IN_FLIGHT = new java.util.concurrent.atomic.AtomicInteger();
    /** Every request except the health check runs on its own virtual thread. */
    static final java.util.concurrent.ExecutorService WORK = Executors.newVirtualThreadPerTaskExecutor();

    /**
     * The front door. Render restarts the server when GET /api/health takes over 5 s, and 17 times between 5 and 18 Dec it
     * did, while virtual threads were busy with page builds and background jobs. So the server's executor is two
     * ordinary (OS-scheduled, top-priority) threads that answer the health check themselves: no lock, no rate-limiter
     * table, no upstream call, no queue behind other work. Everything else is handed straight to a virtual thread.
     */
    static void dispatch(HttpExchange ex) throws IOException {
        if (quickHealth(ex)) return;
        WORK.execute(() -> {
            IN_FLIGHT.incrementAndGet();
            try { handle(ex); } catch (IOException ignored) { /* client went away */ } finally { IN_FLIGHT.decrementAndGet(); }
        });
    }

    static boolean quickHealth(HttpExchange ex) throws IOException {
        if (!"/api/health".equals(ex.getRequestURI().getPath())) return false;
        String m = ex.getRequestMethod();
        if (!m.equals("GET") && !m.equals("HEAD")) return false;
        try {
            String eh = ex.getRequestHeaders().getFirst("X-Quantera-Edge");
            EDGE_SEEN.set(eh != null && !eh.isBlank() && (edgeSecret() == null || fromEdge(ex)));
            EDGE_KIND.set(eh == null || eh.isBlank() ? "none" : eh.trim().equals("unset") ? "placeholder" : "value");
            send(ex, 200, health(), 30);
        } finally { EDGE_SEEN.remove(); EDGE_KIND.remove(); }
        return true;
    }

    static void handle(HttpExchange ex) throws IOException {
        int ttl = 0;
        try {
            String method = ex.getRequestMethod(), path = ex.getRequestURI().getPath();
            if (method.equals("OPTIONS")) { send(ex, 204, Json.obj(), 0); return; }
            if (serveStatic(ex, path)) return;
            if (path.startsWith("/seo/")) {
                if (LIMITER.limited(clientIp(ex), "/seo", 120) || LIMITER.limited("conn:" + connectingIp(ex), "/seo", 1200)) { send(ex, 429, Json.obj("error", "Too many requests"), 0); return; }
                // Each page fetches provider data; a burst of uncached pages used to run the free instance out of memory.
                // At most SEO_MAX_BUILDS build at once; the rest wait up to 8 s, then get a quick 503 to retry later.
                if (!heavySlot()) { busy(ex); return; }
                Seo.Page pg;
                try { pg = Seo.route(path); } finally { SEO_BUILDS.release(); }
                if (pg != null) { sendPage(ex, pg); return; }
            }
            if (path.equals("/api/health/detail")) { // admin diagnostics: looks like any unknown path without the token
                if (LIMITER.limited(clientIp(ex), path, 10) || LIMITER.limited("conn:" + connectingIp(ex), path, 10)) { send(ex, 429, Json.obj("error", "Too many requests"), 0); return; }
                if (!admin(ex)) { send(ex, 404, Json.obj("error", "Not found"), 0); return; }
                send(ex, 200, healthDetail(), 0); return;
            }
            Route route = ROUTES.get(path);
            if (route == null) { send(ex, 404, Json.obj("error", "Not found"), 0); return; }
            if (!method.equals("GET") && !method.equals("POST")) { send(ex, 405, Json.obj("error", "Method not allowed"), 0); return; }
            String ip = clientIp(ex), conn = connectingIp(ex);
            String eh = ex.getRequestHeaders().getFirst("X-Quantera-Edge");
            EDGE_SEEN.set(eh != null && !eh.isBlank() && (edgeSecret() == null || fromEdge(ex)));
            EDGE_KIND.set(eh == null || eh.isBlank() ? "none" : eh.trim().equals("unset") ? "placeholder" : "value");
            if (edgeSecret() != null && AI_ROUTES.contains(path) && !fromEdge(ex)) { send(ex, 403, Json.obj("error", "Use quanteraorg.vercel.app"), 0); return; }
            // per visitor, plus a backstop on the address that actually connected, which a client can't fake
            if (LIMITER.limited(ip, path, route.maxPerMin()) || LIMITER.limited("conn:" + conn, path, Math.max(300, route.maxPerMin() * 10))) {
                send(ex, 429, Json.obj("error", "Too many requests"), 0); return;
            }
            Object body = null;
            if (method.equals("POST")) {
                byte[] raw = ex.getRequestBody().readNBytes(204_801);
                if (raw.length > 204_800) { send(ex, 413, Json.obj("error", "Request too large"), 0); return; }
                try { body = Json.parse(new String(raw, StandardCharsets.UTF_8)); } catch (IllegalArgumentException e) { send(ex, 400, Json.obj("error", "Invalid JSON"), 0); return; }
            }
            ttl = route.ttlSec();
            boolean heavy = HEAVY.contains(path);
            if (heavy && !heavySlot()) { busy(ex); return; }
            AiBudget.VISITOR.set(ip);
            Object out;
            try { out = route.h().handle(new Req(method, parseQuery(ex.getRequestURI().getRawQuery()), body)); }
            finally { if (heavy) SEO_BUILDS.release(); AiBudget.VISITOR.remove(); EDGE_SEEN.remove(); EDGE_KIND.remove(); }
            send(ex, 200, out, ttl);
        } catch (UpstreamException e) {
            send(ex, e.code, Json.obj("error", e.getMessage()), 0);
        } catch (Exception e) {
            e.printStackTrace();
            send(ex, 500, Json.obj("error", "Server error"), 0); // never leak internals or keys
        }
    }

    public static HttpServer start(int port) throws IOException {
        if (ROUTES.isEmpty()) routes();
        HttpServer s = HttpServer.create(new InetSocketAddress(port), 0);
        s.createContext("/", Main::dispatch);
        s.setExecutor(Executors.newFixedThreadPool(2, r -> { Thread t = new Thread(r, "front"); t.setDaemon(true); t.setPriority(Thread.MAX_PRIORITY); return t; }));
        s.start();
        return s;
    }

    public static void main(String[] args) throws IOException {
        int port = Integer.parseInt(cfg("PORT", "8080"));
        start(port);
        System.out.println("Quantera API listening on :" + port + " (market=" + Providers.marketOn() + ", news=" + Providers.newsOn() + ", ai=" + Providers.aiOn() + ", storage=" + Store.on() + ")");
        startRefresh();
        Providers.startWarmer(); Providers.startPageWarmer();
        if (Yahoo.on()) Listed.startSweep();
        Push.start();
        Tracker.start();
        Anthropic.startCheck();
        Retention.start();
        Jobs.startWatchdog();
        Jobs.every("memory-log", false, 300, 3600, TimeUnit.SECONDS, () -> System.out.println("[memory] " + Json.write(Jobs.memory()))); // hourly, so slow growth shows in the logs
    }
}
