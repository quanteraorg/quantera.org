package com.quantera;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/** Small shared helpers: config, errors, cache, rate limiter, safe type conversion. */
final class Support {
    private Support() {}

    static final Pattern SYM = Pattern.compile("^\\^?[A-Za-z0-9.=\\-]{1,20}$"); // also ^GSPC, RELIANCE.NS, EURUSD=X

    /** System property wins over environment variable (lets tests inject values). */
    static String cfg(String key, String def) {
        String v = System.getProperty(key);
        if (v == null) v = System.getenv(key);
        return v == null || v.isBlank() ? def : v;
    }

    static class UpstreamException extends RuntimeException {
        final int code;
        UpstreamException(String msg, int code) { super(msg); this.code = code; }
        UpstreamException(String msg) { this(msg, 502); }
    }

    /**
     * Time-based cache, bounded by entry count and by approximate memory. When a refresh fails because a provider is
     * rate limited or down, the last good value (up to a day old) is served instead.
     *
     * <p>It used to cap only the number of entries (3,000, whatever their size) and never dropped expired ones, so a
     * few hundred full price histories and SEC statements filled the small default heap and the server froze in GC.
     * Now each value is weighed once when stored (an estimate that errs high), the total stays under a budget
     * (CACHE_MB, default 80), the largest kinds of value have their own small limits, and entries past their useful
     * age are dropped. Least recently used entries go first. The directory and SEC company list are kept (they are
     * read without a refresh, by name lookups), but still count towards the budget.</p>
     */
    static final class Cache {
        private record E(long t, Object v, long w, String g, long ttl) {}
        static final long STALE_MS = 24 * 3600_000L;
        static final int MAX_ENTRIES = 3000;
        /** Kinds of large value, each with its own cap on entries: full price histories, SEC statements and filings, fundamentals. */
        private static final Map<String, Integer> GROUP_MAX = Map.of("hfull", 40, "secst", 30, "secx", 30, "secf", 30, "fnd", 60);
        private static final Set<String> PINNED = Set.of("dir", "secciks");
        private final long budget;
        private final java.util.function.LongSupplier clock;
        private final LinkedHashMap<String, E> m = new LinkedHashMap<>(256, 0.75f, true); // access order: eldest = least recently used
        private final Map<String, Integer> groups = new HashMap<>();
        private long total = 0, lastSweep = 0;

        Cache() { this(Long.parseLong(cfg("CACHE_MB", "80")) * 1_048_576L, System::currentTimeMillis); }
        Cache(long budgetBytes, java.util.function.LongSupplier clock) { this.budget = budgetBytes; this.clock = clock; }

        static String group(String key) {
            if (key.startsWith("secst")) return "secst";
            if (key.startsWith("secx")) return "secx";
            if (key.startsWith("secf")) return "secf";
            if (key.startsWith("fnd")) return "fnd";
            if (key.startsWith("h") && key.endsWith("1")) return "hfull"; // "h" + symbol + "1" = full history
            return "";
        }

        @SuppressWarnings("unchecked")
        <T> T get(String key, long ttlMs, Supplier<T> fn) {
            E e;
            synchronized (this) { e = m.get(key); }
            long now = clock.getAsLong();
            if (e != null && now - e.t < ttlMs) return (T) e.v;
            T v;
            try { v = fn.get(); } // never while holding the lock: this can be a slow upstream call
            catch (UpstreamException x) {
                if (e != null && now - e.t < STALE_MS && (x.code == 429 || x.code >= 500)) return (T) staleCopy(e);
                throw x;
            }
            store(key, v, ttlMs);
            return v;
        }
        /**
         * An old value served because the refresh failed: maps come back as a copy marked "stale": true with "asOf"
         * (when it was fetched), so the site can say the price may be out of date. The cached object is never changed.
         */
        private static Object staleCopy(E e) {
            if (!(e.v instanceof Map<?, ?> mv)) return e.v;
            Map<Object, Object> c = new LinkedHashMap<>(mv);
            c.put("stale", true);
            c.put("asOf", java.time.Instant.ofEpochMilli(e.t).toString());
            return c;
        }
        void put(String key, Object v) { store(key, v, 0); }

        private void store(String key, Object v, long ttlMs) {
            long w = weigh(v, 0) + 64 + 2L * key.length();
            if (w > budget / 4 && !PINNED.contains(key)) { remove(key); return; } // one value this big would push out everything else: serve it, don't keep it
            String g = group(key);
            long now = clock.getAsLong();
            synchronized (this) {
                remove(key);
                m.put(key, new E(now, v, w, g, ttlMs));
                total += w;
                if (!g.isEmpty()) groups.merge(g, 1, Integer::sum);
                if (now - lastSweep > 60_000) { lastSweep = now; sweep(now); }
                Integer gmax = GROUP_MAX.get(g);
                if (gmax != null && groups.getOrDefault(g, 0) > gmax) evictEldest(g, key);
                while ((m.size() > MAX_ENTRIES || total > budget) && evictEldest(null, key)) { /* until under both limits */ }
            }
        }
        /** Drops entries no request can use any more: older than both their own time to live and the stale-if-error window. */
        private void sweep(long now) {
            for (Iterator<Map.Entry<String, E>> it = m.entrySet().iterator(); it.hasNext(); ) {
                Map.Entry<String, E> en = it.next(); E e = en.getValue();
                if (PINNED.contains(en.getKey()) || now - e.t <= Math.max(e.ttl, STALE_MS)) continue;
                it.remove(); forget(e);
            }
        }
        /** Removes the least recently used entry (of one group, or of any), never the one just stored or a pinned one. */
        private boolean evictEldest(String g, String keep) {
            for (Iterator<Map.Entry<String, E>> it = m.entrySet().iterator(); it.hasNext(); ) {
                Map.Entry<String, E> en = it.next();
                if (en.getKey().equals(keep) || PINNED.contains(en.getKey()) || (g != null && !g.equals(en.getValue().g))) continue;
                it.remove(); forget(en.getValue()); return true;
            }
            return false;
        }
        private synchronized void remove(String key) { E old = m.remove(key); if (old != null) forget(old); }
        private void forget(E e) { total -= e.w; if (!e.g.isEmpty()) groups.merge(e.g, -1, (a, b) -> a + b <= 0 ? null : a + b); }

        /** Cached value regardless of age (null if absent); never calls upstream. */
        @SuppressWarnings("unchecked")
        synchronized <T> T peek(String key) { E e = m.get(key); return e == null ? null : (T) e.v; }
        /** Age of a cached value in ms, or Long.MAX_VALUE if absent. */
        synchronized long age(String key) { E e = m.get(key); return e == null ? Long.MAX_VALUE : clock.getAsLong() - e.t; }
        synchronized void clear() { m.clear(); groups.clear(); total = 0; }
        synchronized int size() { return m.size(); }
        /** Approximate bytes held, for the stall log and tests. */
        synchronized long weight() { return total; }
        synchronized int groupSize(String g) { return groups.getOrDefault(g, 0); }

        /** Rough size in bytes of a JSON-like value (maps, lists, strings, numbers); errs high, since shared keys are counted every time. */
        static long weigh(Object o, int depth) {
            if (o == null) return 0;
            if (depth > 40) return 64;
            if (o instanceof String s) return 48 + 2L * s.length();
            if (o instanceof Number || o instanceof Boolean || o instanceof Character) return 24;
            if (o instanceof Map<?, ?> mp) { long w = 64 + 40L * mp.size(); for (Map.Entry<?, ?> en : mp.entrySet()) w += weigh(en.getKey(), depth + 1) + weigh(en.getValue(), depth + 1); return w; }
            if (o instanceof Collection<?> c) { long w = 48 + 8L * c.size(); for (Object x : c) w += weigh(x, depth + 1); return w; }
            if (o instanceof Object[] a) { long w = 24 + 8L * a.length; for (Object x : a) w += weigh(x, depth + 1); return w; }
            if (o instanceof byte[] b) return 24 + b.length;
            if (o instanceof double[] d) return 24 + 8L * d.length;
            if (o instanceof long[] l) return 24 + 8L * l.length;
            if (o instanceof int[] i) return 24 + 4L * i.length;
            if (o instanceof Record r) {
                long w = 32;
                try { for (var rc : r.getClass().getRecordComponents()) { rc.getAccessor().setAccessible(true); w += 8 + weigh(rc.getAccessor().invoke(r), depth + 1); } }
                catch (ReflectiveOperationException | RuntimeException ignored) { w += 256; }
                return w;
            }
            return 64;
        }
    }

    /** Best-effort per-instance limiter. Use a shared store (Redis) if you run several instances. */
    static final class RateLimiter {
        static final int MAX_KEYS = 5000;
        private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();
        int size() { return hits.size(); }
        boolean limited(String ip, String route, int max) {
            long now = System.currentTimeMillis();
            if (hits.size() > MAX_KEYS) evict(now);
            Deque<Long> d = hits.computeIfAbsent(ip + "|" + route, k -> new ArrayDeque<>());
            synchronized (d) {
                while (!d.isEmpty() && now - d.peekFirst() > 60_000) d.pollFirst();
                d.addLast(now);
                return d.size() > max;
            }
        }
        /**
         * Makes room without ever resetting everyone at once (a flood of new addresses used to wipe every counter,
         * including those of clients already over their limit): drops keys with no hit in the last minute, which
         * can't be limited anyway, and only if still over the cap, the keys with the fewest recent hits (oldest first),
         * so a client already over its limit is the last to be forgotten.
         */
        private synchronized void evict(long now) {
            if (hits.size() <= MAX_KEYS) return;
            hits.entrySet().removeIf(e -> { Deque<Long> d = e.getValue(); synchronized (d) { Long last = d.peekLast(); return last == null || now - last > 60_000; } });
            int over = hits.size() - MAX_KEYS * 9 / 10;
            if (over <= 0) return;
            record K(String key, int n, long last) {}
            List<K> keys = new ArrayList<>();
            for (var e : hits.entrySet()) { Deque<Long> d = e.getValue(); synchronized (d) { Long last = d.peekLast(); keys.add(new K(e.getKey(), d.size(), last == null ? 0L : last)); } }
            keys.sort(Comparator.comparingInt(K::n).thenComparingLong(K::last));
            for (int i = 0; i < over && i < keys.size(); i++) hits.remove(keys.get(i).key());
        }
    }

    /** A provider figure sent in percent (0.3 = 0.3%) as a fraction (0.003), the unit used everywhere else. */
    static Double pctToFraction(Object v) { Double d = num(v); return d == null ? null : d / 100; }

    private static final Pattern SAFE_URL = Pattern.compile("(?i)^https?://[^\\s]+$");
    /** A provider link we're willing to put in an href or src: http(s) only (never javascript:, data: or the like), else null. */
    static String safeUrl(Object u) {
        if (u == null) return null;
        String s = String.valueOf(u).trim();
        return SAFE_URL.matcher(s).matches() ? s : null;
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> map(Object o) { return o instanceof Map ? (Map<String, Object>) o : new LinkedHashMap<>(); }

    @SuppressWarnings("unchecked")
    static List<Object> list(Object o) { return o instanceof List ? (List<Object>) o : new ArrayList<>(); }

    static String str(Object o) { return o == null ? null : String.valueOf(o); }

    /** Parses numbers the way vendors send them: "None", "-" and blanks become null. */
    static Double num(Object o) {
        if (o == null) return null;
        String s = String.valueOf(o).trim().replace("%", "");
        if (s.isEmpty() || s.equals("None") || s.equals("-")) return null;
        try { double d = Double.parseDouble(s); return Double.isNaN(d) ? null : d; } catch (NumberFormatException e) { return null; }
    }
}
