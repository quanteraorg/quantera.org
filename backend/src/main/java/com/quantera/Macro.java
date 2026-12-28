package com.quantera;

import com.quantera.Support.*;
import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;

import static com.quantera.Support.*;

/**
 * US economy dashboard from the Federal Reserve Bank of St. Louis (FRED): inflation, jobs, growth, rates, consumers and housing.
 * Uses FRED's public CSV download (no key). FRED_BASE_URL points it elsewhere (tests). Cached 6 hours; series update monthly or weekly.
 */
final class Macro {
    private Macro() {}

    static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).followRedirects(HttpClient.Redirect.NORMAL).build();
    static final Cache CACHE = Providers.CACHE;

    /** id, group, name, how to show it (level / yoy / mom / momPct), unit, plain-English meaning, which direction is "good" (up/down/none) */
    record S(String id, String group, String name, String how, String unit, String what, String good) {}
    static final List<S> SERIES = List.of(
        new S("CPIAUCSL", "Inflation", "Inflation (CPI)", "yoy", "%", "How much prices rose over the past year. The Fed aims for about 2%. Higher inflation usually means higher interest rates, which weighs on stocks and bonds.", "down"),
        new S("CPILFESL", "Inflation", "Core inflation", "yoy", "%", "Inflation without food and energy, which jump around. Central banks watch it to see the underlying trend.", "down"),
        new S("PCEPILFE", "Inflation", "Fed’s favorite inflation (core PCE)", "yoy", "%", "The inflation measure the Federal Reserve targets at 2%.", "down"),
        new S("UNRATE", "Jobs", "Unemployment rate", "level", "%", "Share of people who want a job but don’t have one. Rising unemployment can signal a slowdown.", "down"),
        new S("PAYEMS", "Jobs", "Jobs added last month", "mom", "k", "New jobs created in the month (thousands). Strong hiring supports spending, but very strong numbers can keep rates high.", "up"),
        new S("ICSA", "Jobs", "Weekly jobless claims", "level", "k", "People filing for unemployment benefits each week (thousands). A quick early warning for layoffs.", "down"),
        new S("A191RL1Q225SBEA", "Growth", "GDP growth (annualized)", "level", "%", "How fast the whole US economy grew last quarter, at a yearly pace. Two negative quarters in a row is a common recession rule of thumb.", "up"),
        new S("INDPRO", "Growth", "Industrial production", "yoy", "%", "Output of factories, mines and utilities compared with a year ago.", "up"),
        new S("RSAFS", "Growth", "Retail sales (monthly change)", "momPct", "%", "How much shoppers spent compared with the month before. Consumer spending is about two-thirds of the US economy.", "up"),
        new S("DFF", "Rates", "Fed funds rate", "level", "%", "The Federal Reserve’s key interest rate. It sets the cost of borrowing across the economy.", "none"),
        new S("DGS2", "Rates", "2-year Treasury yield", "level", "%", "What the US government pays to borrow for 2 years. It moves with expectations for the Fed.", "none"),
        new S("DGS10", "Rates", "10-year Treasury yield", "level", "%", "The benchmark long-term rate. Mortgages and stock valuations take their cue from it.", "none"),
        new S("T10Y2Y", "Rates", "Yield curve (10-year minus 2-year)", "level", "pts", "Below zero (\"inverted\") has often come before recessions.", "up"),
        new S("MORTGAGE30US", "Consumers & housing", "30-year mortgage rate", "level", "%", "The average rate on a new 30-year home loan.", "down"),
        new S("HOUST", "Consumers & housing", "Housing starts", "level", "k", "New homes started, at a yearly pace (thousands).", "up"),
        new S("UMCSENT", "Consumers & housing", "Consumer sentiment", "level", "", "How confident households feel (University of Michigan survey). Gloomy consumers tend to spend less.", "up"));

    /** Raw (date, value) observations from FRED's CSV, oldest first; "." (missing) rows skipped. */
    static List<double[]> fetch(String id) {
        return CACHE.get("fred" + id, 6 * 3600_000L, () -> {
            String from = LocalDate.now(ZoneOffset.UTC).minusYears(6).toString();
            String key = cfg("FRED_API_KEY", null);
            if (key != null) { // official API (free key from fred.stlouisfed.org); the CSV download below blocks most servers
                HttpResponse<String> r;
                try { r = HTTP.send(HttpRequest.newBuilder(URI.create(cfg("FRED_API_URL", "https://api.stlouisfed.org") + "/fred/series/observations?series_id=" + id + "&observation_start=" + from + "&file_type=json&api_key=" + java.net.URLEncoder.encode(key, java.nio.charset.StandardCharsets.UTF_8)))
                        .timeout(Duration.ofSeconds(15)).GET().build(), HttpResponse.BodyHandlers.ofString()); }
                catch (Exception e) { throw new UpstreamException("Economic data is unavailable right now"); }
                if (r.statusCode() == 400 || r.statusCode() == 403) throw new UpstreamException("The FRED API key is not valid", 503);
                if (r.statusCode() != 200) throw new UpstreamException("Economic data is unavailable right now");
                List<double[]> out = new ArrayList<>();
                for (Object o : list(map(Json.parse(r.body())).get("observations"))) {
                    Map<String, Object> x = map(o);
                    Double v = num(x.get("value"));
                    String d = str(x.get("date"));
                    if (v != null && d != null && d.matches("\\d{4}-\\d{2}-\\d{2}")) out.add(new double[]{LocalDate.parse(d).toEpochDay(), v});
                }
                if (out.isEmpty()) throw new UpstreamException("Economic data is unavailable right now");
                return out;
            }
            String u = cfg("FRED_BASE_URL", "https://fred.stlouisfed.org") + "/graph/fredgraph.csv?id=" + id + "&cosd=" + from;
            HttpResponse<String> r;
            try { r = HTTP.send(HttpRequest.newBuilder(URI.create(u)).timeout(Duration.ofSeconds(15)).header("User-Agent", "Quantera").GET().build(), HttpResponse.BodyHandlers.ofString()); }
            catch (Exception e) { throw new UpstreamException("Economic data is unavailable right now"); }
            if (r.statusCode() != 200) throw new UpstreamException("Economic data is unavailable right now");
            List<double[]> out = new ArrayList<>();
            for (String line : r.body().split("\n")) {
                String[] p = line.trim().split(",");
                if (p.length < 2 || !p[0].matches("\\d{4}-\\d{2}-\\d{2}")) continue;
                Double v = num(p[1]);
                if (v == null) continue;
                out.add(new double[]{LocalDate.parse(p[0]).toEpochDay(), v});
            }
            if (out.isEmpty()) throw new UpstreamException("Economic data is unavailable right now");
            return out;
        });
    }

    /** Turns raw observations into what the dashboard shows (level, year-over-year %, monthly change). */
    static List<double[]> transform(List<double[]> raw, String how) {
        List<double[]> out = new ArrayList<>();
        for (int i = 0; i < raw.size(); i++) {
            double[] o = raw.get(i);
            switch (how) {
                case "yoy" -> { if (i >= 12) out.add(new double[]{o[0], (o[1] / raw.get(i - 12)[1] - 1) * 100}); }
                case "mom" -> { if (i >= 1) out.add(new double[]{o[0], o[1] - raw.get(i - 1)[1]}); }
                case "momPct" -> { if (i >= 1) out.add(new double[]{o[0], (o[1] / raw.get(i - 1)[1] - 1) * 100}); }
                default -> out.add(o);
            }
        }
        return out;
    }

    static Map<String, Object> one(S s) {
        List<double[]> raw = fetch(s.id()), t = transform(raw, s.how());
        if (s.id().equals("ICSA")) { List<double[]> k = new ArrayList<>(); for (double[] o : t) k.add(new double[]{o[0], o[1] / 1000}); t = k; } // claims in thousands
        if (t.isEmpty()) throw new UpstreamException("Economic data is unavailable right now");
        // Daily and weekly series: one point per week for the sparkline
        boolean dense = t.size() > 400;
        List<Object> pts = new ArrayList<>();
        int step = dense ? 5 : 1, n = dense ? 60 : 36;
        for (int i = Math.max(0, t.size() - n * step); i < t.size(); i += step) pts.add(Math.round(t.get(i)[1] * 1000) / 1000.0);
        double[] last = t.get(t.size() - 1), prev = t.size() > (dense ? 5 : 1) ? t.get(t.size() - 1 - (dense ? 5 : 1)) : last;
        return Json.obj("id", s.id(), "group", s.group(), "name", s.name(), "unit", s.unit(), "what", s.what(), "good", s.good(), "value", Math.round(last[1] * 1000) / 1000.0,
                "prev", Math.round(prev[1] * 1000) / 1000.0, "change", Math.round((last[1] - prev[1]) * 1000) / 1000.0, "date", LocalDate.ofEpochDay((long) last[0]).toString(),
                "points", pts, "source", "https://fred.stlouisfed.org/series/" + s.id());
    }

    /** The whole dashboard; series that fail are left out rather than failing the page. */
    /** Major US releases tracked on the calendar: FRED release id, a keyword the official name must contain, and why markets care. */
    record Rel(int id, String must, String what) {}
    static final List<Rel> RELEASES = List.of(
            new Rel(10, "Consumer Price", "Inflation: how fast prices rise. A hot reading can mean higher interest rates for longer."),
            new Rel(50, "Employment", "Jobs report: hiring and unemployment. A key signal for the economy and the Fed."),
            new Rel(53, "Gross Domestic Product", "GDP: the size and growth of the whole economy."),
            new Rel(54, "Personal Income", "Consumer spending and the PCE price index, the Fed's preferred inflation measure."),
            new Rel(46, "Producer Price", "Producer prices: what businesses pay, often an early sign of consumer inflation."),
            new Rel(9, "Retail", "Retail sales: how much consumers are spending in shops and online."),
            new Rel(13, "Industrial Production", "Factory, mining and utility output."));

    /**
     * Upcoming official release dates for the next 60 days from FRED's release calendar. The release name shown is FRED's
     * own; the plain-English line is added only when that name matches what's expected for the release id, so a
     * changed id can never mislabel a release.
     */
    static Map<String, Object> releases() { return releases(LocalDate.now(ZoneId.of("America/Chicago"))); } // FRED is in St. Louis: its "today" starts 5 to 6 hours after UTC's

    /**
     * {items, note?}. FRED answering with no upcoming dates is not a failure: agencies publish next year's schedule late,
     * so in the last days of December there can be nothing to list. The page then says so (note). Only when a call
     * fails and nothing else came back is it an error, and the cache then serves the last good list (stale, asOf).
     */
    static Map<String, Object> releases(LocalDate today) {
        String key = cfg("FRED_API_KEY", null);
        if (key == null) throw new UpstreamException("The economic calendar is being set up. Check back soon.", 503);
        Map<String, Object> got = CACHE.get("fredrel", 6 * 3600_000L, () -> {
            List<Object> out = new ArrayList<>();
            int failed = 0;
            try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
                List<Future<List<Object>>> fs = new ArrayList<>();
                for (Rel rl : RELEASES) fs.add(ex.submit(() -> release(rl, key, today)));
                for (int i = 0; i < fs.size(); i++) {
                    try { out.addAll(fs.get(i).get(15, TimeUnit.SECONDS)); }
                    catch (Exception e) { // that release is left out; say why, but never the address (it holds the key)
                        failed++;
                        Throwable c = e instanceof ExecutionException && e.getCause() != null ? e.getCause() : e;
                        System.out.println("fred release " + RELEASES.get(i).id() + " left out: " + (c instanceof UpstreamException ? c.getMessage() : c.getClass().getSimpleName()));
                    }
                }
            }
            if (out.isEmpty() && failed > 0) throw new UpstreamException("Release dates are unavailable right now");
            out.sort(Comparator.comparing(o -> String.valueOf(map(o).get("date"))));
            return out.isEmpty() ? Json.obj("items", out, "note", "FRED, our source, has not published the next release dates yet. They will appear here as soon as it does.") : Json.obj("items", out);
        });
        // The list can be up to a day old when a refresh fails: a date that has passed since is no longer upcoming.
        Map<String, Object> r = new LinkedHashMap<>(got);
        r.put("items", list(got.get("items")).stream().filter(o -> String.valueOf(map(o).get("date")).compareTo(today.toString()) >= 0).toList());
        return r;
    }

    private static List<Object> release(Rel rl, String key, LocalDate today) throws Exception {
        String base = cfg("FRED_API_URL", "https://api.stlouisfed.org"), k = java.net.URLEncoder.encode(key, java.nio.charset.StandardCharsets.UTF_8);
        // The date list carries only ids and dates, so the official name comes from fred/release.
        HttpResponse<String> nr = HTTP.send(HttpRequest.newBuilder(URI.create(base + "/fred/release?release_id=" + rl.id() + "&file_type=json&api_key=" + k))
                .timeout(Duration.ofSeconds(10)).GET().build(), HttpResponse.BodyHandlers.ofString());
        if (nr.statusCode() != 200) throw new UpstreamException("name: HTTP " + nr.statusCode());
        List<Object> rels = list(map(Json.parse(nr.body())).get("releases"));
        String name = rels.isEmpty() ? null : str(map(rels.get(0)).get("name"));
        if (name == null) throw new UpstreamException("the answer has no name");
        HttpResponse<String> r = HTTP.send(HttpRequest.newBuilder(URI.create(base + "/fred/release/dates?release_id=" + rl.id()
                + "&realtime_start=" + today + "&realtime_end=9999-12-31&include_release_dates_with_no_data=true&sort_order=desc&limit=40&file_type=json&api_key=" + k))
                .timeout(Duration.ofSeconds(10)).GET().build(), HttpResponse.BodyHandlers.ofString());
        if (r.statusCode() != 200) throw new UpstreamException("dates: HTTP " + r.statusCode());
        List<String> all = dates(r.body()), next = upcoming(all, today);
        if (next.isEmpty()) System.out.println("fred release " + rl.id() + ": none of " + all.size() + " dates is in the next 60 days; newest " + all.stream().max(Comparator.naturalOrder()).orElse("none"));
        String what = name.toLowerCase().contains(rl.must().toLowerCase()) ? rl.what() : null;
        List<Object> rows = new ArrayList<>();
        for (String d : next) rows.add(Json.obj("date", d, "name", name, "what", what,
                "link", "https://fred.stlouisfed.org/releases/calendar", "source", "FRED (Federal Reserve Bank of St. Louis) release calendar"));
        return rows;
    }
    /** Every date in a fred/release/dates answer. An answer without the list is a failure, not "no dates". */
    static List<String> dates(String body) {
        if (!(map(Json.parse(body)).get("release_dates") instanceof List<?> l)) throw new UpstreamException("dates: the answer has no list");
        List<String> out = new ArrayList<>();
        for (Object o : l) { String d = str(map(o).get("date")); if (d != null) out.add(d); }
        return out;
    }
    static List<String> upcoming(List<String> dates, LocalDate today) {
        return dates.stream().filter(d -> { LocalDate ld = LocalDate.parse(d); return !ld.isBefore(today) && !ld.isAfter(today.plusDays(60)); }).toList();
    }

    static Map<String, Object> dashboard() { return dashboard(30 * 60_000L); }

    static Map<String, Object> dashboard(long ttlMs) {
        return CACHE.get("macro", ttlMs, () -> {
            Map<String, Future<Map<String, Object>>> f = new LinkedHashMap<>();
            try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
                for (S s : SERIES) f.put(s.id(), ex.submit(() -> one(s)));
                List<Object> items = new ArrayList<>();
                for (var e : f.entrySet()) try { items.add(e.getValue().get(20, TimeUnit.SECONDS)); } catch (Exception ignored) {}
                if (items.isEmpty()) throw new UpstreamException(cfg("FRED_API_KEY", null) == null ? "The economy dashboard is being set up. Check back soon." : "Economic data is unavailable right now", 503);
                return Json.obj("items", items, "source", "Federal Reserve Bank of St. Louis (FRED)", "updated", Instant.now().toString());
            }
        });
    }
}
