package com.quantera;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;

import static com.quantera.Support.*;

/** Claude chat with server-side tools. The API key never leaves the server. */
final class Anthropic {
    private Anthropic() {}

    /** Ask AI and the news explanations never give personal recommendations (the "impact" lens has its own, stricter line). */
    static final String NO_ADVICE = "Never tell the user to buy, sell or hold a specific investment, never suggest how much to invest or how to split their money, and never say a price will go up or down. If asked, say you can't give personal recommendations, then explain the factors and the lessons that would help them decide for themselves.";

    static final String SYSTEM = "You are Quantera AI inside a finance education and research app. Explain in plain English for beginners. "
            + "Use the tools for every price, figure or headline and never invent data; if a tool fails or finds nothing, say so. Prices are end-of-day or delayed. "
            + "After each figure, cite its source and date in brackets, for example (SEC 10-K, FY2026), (Yahoo Finance, last 12 months) or (Finnhub, Nov 11). "
            + "Copy figures exactly as the tools give them (rounding is fine) rather than working out new ones; if you calculate something, say so and show the inputs. "
            + "Prefer get_financial_statements for revenue, profit, cash flow and balance-sheet figures: it comes straight from SEC filings. Say clearly when something is a forecast. "
            + "Keep answers under 180 words. When analyzing, use three labeled parts: **Data** (what the tools returned), **Analysis** (what it shows), "
            + "**Interpretation** (what it might mean, noting this is not investment advice). End with helpful links using exactly these tokens: [[asset:SYMBOL]] or [[lesson:ID]] "
            + "with ids ratios, cashflow, peg, capm, rsi, options101, bs, sharpe, kelly, var, wacc, duration, compound, pe, fees, divers, bond, dcf. "
            + NO_ADVICE;

    private static Map<String, Object> tool(String name, String desc, Map<String, Object> props, String... required) {
        return Json.obj("name", name, "description", desc, "input_schema", Json.obj("type", "object", "properties", props, "required", List.of(required)));
    }

    static final List<Object> TOOLS = List.of(
            tool("get_quote", "Latest end-of-day quote for a ticker.", Json.obj("symbol", Json.obj("type", "string")), "symbol"),
            tool("get_price_stats", "Return, high, low and worst drop for a ticker over N trading days (max 1000).", Json.obj("symbol", Json.obj("type", "string"), "days", Json.obj("type", "number")), "symbol"),
            tool("get_company", "Company profile and key fundamentals for a ticker.", Json.obj("symbol", Json.obj("type", "string")), "symbol"),
            tool("search_symbols", "Find tickers by company name or keyword.", Json.obj("query", Json.obj("type", "string")), "query"),
            tool("get_news", "Recent headlines, optionally for tickers (comma-separated).", Json.obj("symbols", Json.obj("type", "string"))),
            tool("get_financial_statements", "Income statement, balance sheet and cash flow lines from a US company's SEC filings (10-K/10-Q), with the filing for each period. period: annual (last 5 years) or quarterly (last 4 quarters).",
                    Json.obj("symbol", Json.obj("type", "string"), "period", Json.obj("type", "string", "enum", List.of("annual", "quarterly"))), "symbol"),
            tool("get_competitors", "A company's competitors with valuation, growth and margin ratios side by side (peer list from Finnhub, figures from Yahoo Finance, last 12 months).", Json.obj("symbol", Json.obj("type", "string")), "symbol"),
            tool("get_technicals", "Technical analysis from daily prices: moving averages, MACD, RSI, stochastic, momentum, support and resistance, 52-week range, volatility, each signal with its rule, and an overall technical rating.", Json.obj("symbol", Json.obj("type", "string")), "symbol"),
            tool("get_earnings", "Recent quarterly earnings per share: actual versus analysts' expectations, the next report date, and the analysts' average price target (a forecast).", Json.obj("symbol", Json.obj("type", "string")), "symbol"));

    /** Key lines from the SEC statements, trimmed for the model: each value labelled with its period and filing. */
    static Map<String, Object> statementsForAi(String s, boolean quarterly) {
        Map<String, Object> st = Statements.of(s), b = map(st.get(quarterly ? "quarterly" : "annual"));
        List<Object> per = list(b.get("periods"));
        int from = Math.max(0, per.size() - (quarterly ? 4 : 5));
        List<Object> periods = new ArrayList<>();
        for (Object o : per.subList(from, per.size())) { Map<String, Object> p = map(o); periods.add(Json.obj("period", p.get("label"), "ends", p.get("end"), "filing", p.get("form"), "link", p.get("filing"))); }
        Map<String, Object> lines = new LinkedHashMap<>();
        for (String part : List.of("income", "balance", "cashflow", "ratios"))
            for (Object o : list(b.get(part))) {
                Map<String, Object> l = map(o);
                List<Object> v = list(l.get("values"));
                lines.put(String.valueOf(l.get("label")), v.subList(Math.min(from, v.size()), v.size()));
            }
        return Json.obj("company", st.get("name"), "source", "SEC EDGAR filings", "isBankOrInsurer", st.get("financial"), "periods", periods, "lines", lines,
                "note", "Values are in US dollars (ratios as fractions); null means not reported.");
    }

    private static String sym(Object x) {
        String s = String.valueOf(x == null ? "" : x).toUpperCase();
        if (!SYM.matcher(s).matches()) throw new UpstreamException("Bad symbol", 400);
        return s;
    }

    static Object runTool(String name, Map<String, Object> in, Set<String> used) {
        try {
            switch (name) {
                case "get_quote": { String s = sym(in.get("symbol")); used.add("Quote " + s); return Providers.quote(s, 60_000); }
                case "get_price_stats": {
                    String s = sym(in.get("symbol")); used.add("Price history " + s);
                    Double dd = num(in.get("days"));
                    int days = (int) Math.min(dd == null || dd < 1 ? 252 : dd, 1000);
                    List<Object> all = list(Providers.history(s, true).get("bars"));
                    List<Object> bars = all.subList(Math.max(0, all.size() - days), all.size());
                    double first = num(map(bars.get(0)).get("c")), last = num(map(bars.get(bars.size() - 1)).get("c")), hi = -1e18, lo = 1e18, pk = 0, dd2 = 0;
                    for (Object b : bars) {
                        double c = num(map(b).get("c"));
                        hi = Math.max(hi, num(map(b).get("h"))); lo = Math.min(lo, num(map(b).get("l")));
                        pk = Math.max(pk, c); dd2 = Math.min(dd2, c / pk - 1);
                    }
                    return Json.obj("symbol", s, "days", bars.size(), "returnPct", Math.round((last / first - 1) * 1000) / 10.0, "high", hi, "low", lo, "worstDropPct", Math.round(dd2 * 1000) / 10.0);
                }
                case "get_company": { String s = sym(in.get("symbol")); used.add("Company " + s); return Providers.overview(s); }
                case "search_symbols": {
                    String t = String.valueOf(in.getOrDefault("query", "")); t = t.length() > 40 ? t.substring(0, 40) : t;
                    used.add("Search “" + t + "”"); return Providers.search(t);
                }
                case "get_news": {
                    String s = String.valueOf(in.getOrDefault("symbols", "")).toUpperCase().replaceAll("[^A-Z0-9.,\\-]", "");
                    used.add("News"); return Providers.news(s.length() > 80 ? s.substring(0, 80) : s, "", 5);
                }
                case "get_financial_statements": {
                    String s = sym(in.get("symbol")); boolean q = "quarterly".equals(in.get("period"));
                    used.add("SEC filings " + s + (q ? " (quarterly)" : " (annual)")); return statementsForAi(s, q);
                }
                case "get_technicals": { String s = sym(in.get("symbol")); used.add("Technicals " + s); return Research.technicals(s); }
                case "get_competitors": { String s = sym(in.get("symbol")); used.add("Competitors of " + s); return Peers.of(s); }
                case "get_earnings": {
                    String s = sym(in.get("symbol")); used.add("Earnings " + s);
                    Map<String, Object> f = Yahoo.fundamentals(s);
                    return Json.obj("symbol", s, "source", "Yahoo Finance", "quarters", f.get("earnings"), "nextReport", f.get("nextEarnings"), "analysts", f.get("analysts"),
                            "note", "Expected figures and price targets are analysts' forecasts, not results.");
                }
                default: return Json.obj("error", "Unknown tool");
            }
        } catch (RuntimeException e) { return Json.obj("error", e.getMessage()); }
    }

    /** Last configuration problem with the AI provider (bad key, no credits, wrong model) and when it happened, for /api/status. */
    static volatile String AI_PROBLEM = null;
    static volatile long AI_PROBLEM_AT = 0;
    /** Records the provider's own message for the owner (admin-only /api/health/detail, aiProblem) and gives visitors a plain
     *  one: which key or setting is wrong, and where to fix it, is configuration detail they don't need to see. */
    static final String AI_UNAVAILABLE = "The AI assistant is unavailable right now. Market data, research and the rest of the site still work.";
    static UpstreamException aiProblem(UpstreamException e) { AI_PROBLEM = e.getMessage(); AI_PROBLEM_AT = System.currentTimeMillis(); return new UpstreamException(AI_UNAVAILABLE, e.code); }
    /** False from a configuration problem (bad key, no credits, wrong model) until 30 minutes after it, or after the next planned
     *  check if that is later, so /api/health stops saying the AI works while it doesn't. A successful call clears the problem at once. */
    static boolean aiHealthy() { return AI_PROBLEM == null || System.currentTimeMillis() > Math.max(AI_PROBLEM_AT, AI_NEXT_CHECK) + 30 * 60_000L; }

    static volatile boolean AI_TESTED = false;
    /** While the provider keeps refusing, the checks spread out: 25 minutes, 50, 100, then every 3 hours, instead of an error in the log
     *  every 25 minutes. A new key needs a restart, which checks at once; added credits are noticed within 3 hours. */
    static volatile int AI_REFUSALS = 0;
    static volatile long AI_NEXT_CHECK = 0;
    static long aiCheckWait(int refusals) { return Math.min(180, 25L << Math.min(refusals - 1, 5)) * 60_000L; }
    /** Asks the AI provider one tiny question after a start, then again only while it is refusing requests, so /api/health can say
     *  "ai": false without a visitor hitting the error first, and turns true again soon after the owner fixes it. */
    static void startCheck() {
        if (!Providers.aiOn()) return;
        Jobs.every("ai-check", false, 20, 25 * 60, java.util.concurrent.TimeUnit.SECONDS, Anthropic::check);
    }
    static void check() {
        if (AI_TESTED && AI_PROBLEM == null) { AI_REFUSALS = 0; AI_NEXT_CHECK = 0; return; }
        if (System.currentTimeMillis() < AI_NEXT_CHECK) return;
        AI_TESTED = true;
        try { complete("Answer with one word.", "Say OK.", 64); } catch (UpstreamException e) { /* a refusal is recorded by aiProblem */ }
        if (AI_PROBLEM == null) { AI_REFUSALS = 0; AI_NEXT_CHECK = 0; }
        else AI_NEXT_CHECK = System.currentTimeMillis() + aiCheckWait(++AI_REFUSALS) - 60_000L; // a minute early, so the 25-minute timer doesn't just miss it
    }

    /** Turns an Anthropic error response into a clear message (logged too); never includes the key. */
    static UpstreamException apiError(HttpResponse<String> r) {
        String type = "", msg = "";
        try { Map<String, Object> e = map(map(Json.parse(r.body())).get("error")); type = String.valueOf(e.getOrDefault("type", "")); msg = String.valueOf(e.getOrDefault("message", "")); } catch (RuntimeException ignored) {}
        System.out.println("Anthropic API error " + r.statusCode() + " " + type + ": " + (msg.length() > 200 ? msg.substring(0, 200) : msg));
        String low = msg.toLowerCase();
        if (r.statusCode() == 429 || r.statusCode() == 529) return new UpstreamException("The AI is busy. Please try again shortly.", 429);
        if (r.statusCode() == 401 || type.equals("authentication_error")) return aiProblem(new UpstreamException("The AI service key is invalid. The site owner needs to update ANTHROPIC_API_KEY.", 503));
        if (low.contains("credit balance") || low.contains("billing")) return aiProblem(new UpstreamException("The AI service is out of credits. The site owner needs to add credits in the Anthropic Console.", 503));
        if (r.statusCode() == 403 || type.equals("permission_error")) return aiProblem(new UpstreamException("The AI service key does not have access to this model.", 503));
        if (r.statusCode() == 404 || type.equals("not_found_error")) return aiProblem(new UpstreamException("The AI model setting is not available. The site owner needs to update ANTHROPIC_MODEL.", 503));
        return new UpstreamException("AI provider error");
    }

    /** Ways to explain a news story (like Particle's lenses). Each answer must stay inside the story's own text. */
    static final Map<String, String> LENSES = Map.of(
            "impact", "Write three short sections with these bold headings. **What happened**: 2 to 3 sentences on the concrete facts of the story. "
                    + "**How it's moving the stock**: for each company, give its move from \"Today's price moves\" (if listed), say whether this news plausibly explains it and why "
                    + "(sales, costs, competition, regulation, demand, or just market mood), and say plainly when the move is more likely the whole market or sector. "
                    + "If the story is about war, conflict, sanctions, tariffs, elections, central banks or the economy rather than one company, use **How it's moving markets** instead: "
                    + "explain the usual channels (oil and commodities, gold and other safe havens, stocks and volatility, bond yields, the dollar, and the sectors most exposed such as defense, airlines, energy or importers) and compare with any moves given. "
                    + "**What to watch next**: 2 bullets. At most 200 words.",
            "tldr", "Give a TL;DR in exactly 3 short bullets: what happened, why it happened, what could happen next.",
            "eli5", "Explain it like the reader is 12: plain words, one everyday analogy, at most 110 words.",
            "matters", "Explain why it matters for investors: which listed companies or sectors could be affected, in which direction and why, and what to watch next. 3 to 5 bullets.",
            "sides", "Give two sides: **Bull case** (2 to 3 bullets) and **Bear case** (2 to 3 bullets), then one line on what would settle the debate.",
            "five_w", "Answer the 5 W's, one line each: **Who**, **What**, **When**, **Where**, **Why**. Add **How** only if the story says.",
            "numbers", "List the key numbers in the story and what each one means for a beginner. If the story has no numbers, say so in one line.",
            "questions", "Give 3 questions a smart investor would ask next, each with a one-line hint about where to find the answer.",
            "portfolio", "The reader wants to know how this story could affect their practice portfolio, listed under \"Reader's practice portfolio\". "
                    + "Write four short sections with these bold headings. **Directly affected**: holdings named in the story, what the news means for each and its share of the portfolio. "
                    + "**Indirectly affected**: holdings that are competitors, in the same industry, or in sectors this kind of news usually moves; explain each link in one line and say plainly that it is a typical pattern, not a certainty. "
                    + "**Probably not affected**: one line. **What to watch**: 2 bullets. Never predict prices or tell the reader to buy or sell. At most 220 words.");
    static final java.util.regex.Pattern HOLDING = java.util.regex.Pattern.compile("^[A-Z0-9][A-Z0-9.\\-^=]{0,11} \\d{1,3}(\\.\\d)?%$");
    static final String EXPLAIN_SYSTEM = "You explain financial news for Quantera, an education app for beginner investors. Use only the headline, summary, companies and price moves you are given: "
            + "never invent facts, figures, quotes or events, and if the story does not say something, say it is not in the story. Plain English, short sentences. "
            + "Format with '- ' bullets and **bold** labels only. Keep it under 170 words. This is education, not investment advice. " + NO_ADVICE;

    /** Which AI answers: AI_PROVIDER=anthropic|gemini wins; otherwise Gemini when its key is set, else Claude. */
    static boolean useGemini() {
        String p = cfg("AI_PROVIDER", "").toLowerCase();
        return p.equals("gemini") || (!p.equals("anthropic") && Gemini.on());
    }

    static String provider() { return useGemini() ? "gemini" : "anthropic"; }

    static Map<String, Object> explain(Object body) {
        String key = cfg("ANTHROPIC_API_KEY", null);
        if (!useGemini() && key == null) throw new UpstreamException("The AI is not configured", 503);
        Map<String, Object> b = map(body);
        String lens = String.valueOf(b.getOrDefault("lens", "")), title = String.valueOf(b.getOrDefault("title", "")).trim(), summary = String.valueOf(b.getOrDefault("summary", "")).trim();
        if (!LENSES.containsKey(lens) || title.isEmpty() || title.length() > 300 || summary.length() > 2000) throw new UpstreamException("Invalid request", 400);
        List<String> syms = new ArrayList<>();
        for (Object o : list(b.get("symbols"))) { String s = String.valueOf(o).toUpperCase(); if (SYM.matcher(s).matches() && syms.size() < 8) syms.add(s); }
        List<String> holdings = new ArrayList<>(); // "TICKER 12.5%" only: tickers and weights, nothing about the person
        for (Object o : list(b.get("holdings"))) { String h = String.valueOf(o).trim().toUpperCase(); if (HOLDING.matcher(h).matches() && holdings.size() < 15) holdings.add(h); }
        if (lens.equals("portfolio") && holdings.isEmpty()) throw new UpstreamException("Add holdings to explain portfolio impact", 400);
        return Providers.CACHE.get("x" + provider() + lens + "|" + title.hashCode() + "|" + summary.hashCode() + "|" + syms + "|" + holdings, 6 * 3600_000L, () -> {
            AiBudget.take();
            StringBuilder moves = new StringBuilder();
            for (String s : syms) {
                try { Map<String, Object> q = Providers.quote(s, 5 * 60_000L); Double c = num(q.get("changePct")); if (c != null) moves.append(s).append(' ').append(c >= 0 ? "+" : "").append(String.format("%.2f", c)).append("% today; "); }
                catch (RuntimeException e) { moves.append(s).append("; "); }
            }
            String prompt = "Headline: " + title + "\nSummary: " + (summary.isEmpty() ? "(none)" : summary) + "\nCompanies tagged: " + (syms.isEmpty() ? "none" : String.join(", ", syms))
                    + "\nToday's price moves: " + (moves.length() == 0 ? "not available" : moves)
                    + (holdings.isEmpty() ? "" : "\nReader's practice portfolio (ticker and share of the portfolio): " + String.join(", ", holdings))
                    + "\n\nTask: " + LENSES.get(lens);
            return Json.obj("lens", lens, "text", useGemini() ? Gemini.complete(EXPLAIN_SYSTEM, prompt, 600) : complete(EXPLAIN_SYSTEM, prompt, 450));
        });
    }

    /** One-shot completion with whichever AI provider is active. */
    static String complete(String system, String prompt, int maxTokens) {
        if (useGemini()) return Gemini.complete(system, prompt, maxTokens);
        String key = cfg("ANTHROPIC_API_KEY", null);
        if (key == null) throw new UpstreamException("The AI is not configured", 503);
        String req = Json.write(Json.obj("model", cfg("ANTHROPIC_MODEL", "claude-sonnet-4-6"), "max_tokens", Math.min(maxTokens, 4000), "system", system, "messages", List.of(Json.obj("role", "user", "content", prompt))));
            HttpResponse<String> r;
            try {
                r = Providers.HTTP.send(HttpRequest.newBuilder(URI.create(cfg("ANTHROPIC_BASE_URL", "https://api.anthropic.com") + "/v1/messages")).timeout(Duration.ofSeconds(maxTokens > 1000 ? 120 : 40))
                        .header("x-api-key", key).header("anthropic-version", "2023-06-01").header("content-type", "application/json").POST(HttpRequest.BodyPublishers.ofString(req)).build(), HttpResponse.BodyHandlers.ofString());
            } catch (Exception e) { throw new UpstreamException("AI provider error"); }

            if (r.statusCode() != 200) throw apiError(r); AI_PROBLEM = null;
            StringBuilder t = new StringBuilder();
            try { for (Object o : list(map(Json.parse(r.body())).get("content"))) if ("text".equals(map(o).get("type"))) t.append(str(map(o).get("text"))); }
            catch (IllegalArgumentException e) { throw new UpstreamException("AI provider error"); }
            if (t.length() == 0) throw new UpstreamException("AI provider error");
            return t.toString();
    }

    static Map<String, Object> chat(List<Map<String, Object>> input) {
        String key = cfg("ANTHROPIC_API_KEY", null);
        if (key == null) throw new UpstreamException("The AI is not configured", 503);
        AiBudget.take();
        List<Object> msgs = new ArrayList<>(input);
        Set<String> used = new LinkedHashSet<>();
        List<Object> data = new ArrayList<>(), sources = new ArrayList<>();
        String text = "";
        for (int turn = 0; turn < 5; turn++) {
            String body = Json.write(Json.obj("model", cfg("ANTHROPIC_MODEL", "claude-sonnet-4-6"), "max_tokens", 900, "system", SYSTEM, "tools", TOOLS, "messages", msgs));
            HttpResponse<String> r;
            try {
                r = Providers.HTTP.send(HttpRequest.newBuilder(URI.create(cfg("ANTHROPIC_BASE_URL", "https://api.anthropic.com") + "/v1/messages")).timeout(Duration.ofSeconds(45))
                        .header("x-api-key", key).header("anthropic-version", "2023-06-01").header("content-type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
            } catch (Exception e) { throw new UpstreamException("AI provider error"); }

            if (r.statusCode() != 200) throw apiError(r); AI_PROBLEM = null;
            Map<String, Object> j;
            try { j = map(Json.parse(r.body())); } catch (IllegalArgumentException e) { throw new UpstreamException("AI provider error"); }
            List<Object> content = list(j.get("content"));
            StringBuilder t = new StringBuilder();
            for (Object b : content) if ("text".equals(map(b).get("type"))) { if (t.length() > 0) t.append('\n'); t.append(str(map(b).get("text"))); }
            text = t.toString();
            if (!"tool_use".equals(j.get("stop_reason"))) break;
            msgs.add(Json.obj("role", "assistant", "content", content));
            List<Object> results = new ArrayList<>();
            for (Object b : content) {
                Map<String, Object> blk = map(b);
                if (!"tool_use".equals(blk.get("type"))) continue;
                Object res = runTool(str(blk.get("name")), map(blk.get("input")), used);
                data.add(res); Grounding.addLinks(sources, Grounding.links(str(blk.get("name")), map(blk.get("input")), res));
                String out = Json.write(res);
                results.add(Json.obj("type", "tool_result", "tool_use_id", str(blk.get("id")), "content", out.length() > 6000 ? out.substring(0, 6000) : out));
            }
            msgs.add(Json.obj("role", "user", "content", results));
        }
        return answer(text, used, data, sources);
    }

    /** The chat reply: the answer, the tools used, clickable sources, and how many of its figures match the data. */
    static Map<String, Object> answer(String text, Set<String> used, List<Object> data, List<Object> sources) {
        if (text.isEmpty()) return Json.obj("text", "Sorry, I could not produce an answer. Please try again.", "used", new ArrayList<>(used), "sources", List.of());
        return Json.obj("text", text, "used", new ArrayList<>(used), "sources", sources, "check", data.isEmpty() ? null : Grounding.check(text, data));
    }
}
