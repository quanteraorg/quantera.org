package com.quantera;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

import static com.quantera.Support.*;

/**
 * Daily clean-up of old rows, each table only when its keep-for period is set (in days). Every period is off until the
 * owner chooses one and states it on the privacy page:
 *   RETAIN_FEEDBACK_DAYS      feedback rows older than N days (by created_at)
 *   RETAIN_EVENTS_DAYS        usage-event rows older than N days (by created_at)
 *   RETAIN_FIRED_ALERTS_DAYS  price alerts that fired more than N days ago (by fired_at; active alerts are never touched)
 *   RETAIN_WAITLIST_DAYS      waitlist sign-ups older than N days (by created_at)
 * Unset or 0 = keep (no request is made). Logs counts only, never row contents.
 */
final class Retention {
    private Retention() {}

    record Rule(String env, String table, String column) {}
    static final List<Rule> RULES = List.of(
            new Rule("RETAIN_FEEDBACK_DAYS", "feedback", "created_at"),
            new Rule("RETAIN_EVENTS_DAYS", "events", "created_at"),
            new Rule("RETAIN_FIRED_ALERTS_DAYS", "push_alerts", "fired_at"),
            new Rule("RETAIN_WAITLIST_DAYS", "waitlist", "created_at"));

    static volatile long LAST_RUN = 0;
    static volatile String LAST_ERR = null;
    static volatile Map<String, Object> LAST_COUNTS = Map.of();

    static int days(Rule r) {
        try { return Math.max(0, Integer.parseInt(cfg(r.env(), "0").trim())); } catch (NumberFormatException e) { return 0; }
    }

    /** The periods in effect, for /api/health/detail: table -> days (0 = kept, no clean-up). */
    static Map<String, Object> periods() {
        Map<String, Object> m = new LinkedHashMap<>();
        for (Rule r : RULES) m.put(r.table() + (r.table().equals("push_alerts") ? " (fired)" : ""), days(r));
        return m;
    }

    /** One clean-up pass. Returns rows deleted per table (only tables with a period set). */
    static Map<String, Object> run() {
        Map<String, Object> counts = new LinkedHashMap<>();
        String err = null;
        for (Rule r : RULES) {
            int d = days(r);
            if (d <= 0) continue;
            String cutoff = Instant.now().minus(d, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS).toString();
            try {
                Object out = Store.rest("DELETE", r.table() + "?" + r.column() + "=lt." + cutoff, null);
                int n = list(out).size();
                counts.put(r.table(), n);
                System.out.println("retention: removed " + n + " row(s) from " + r.table() + " older than " + d + " days");
            } catch (RuntimeException e) {
                err = r.table() + ": " + e.getMessage();
                System.out.println("retention: couldn't clean " + r.table());
            }
        }
        LAST_RUN = System.currentTimeMillis(); LAST_ERR = err; LAST_COUNTS = counts;
        return counts;
    }

    /** Runs once a day while storage is set up (first pass ten minutes after start). */
    static void start() {
        if (!Store.on()) return;
        java.util.concurrent.Executors.newSingleThreadScheduledExecutor(Thread.ofVirtual().factory())
                .scheduleWithFixedDelay(() -> { try { run(); } catch (Throwable t) { LAST_ERR = "retention: " + t.getMessage(); } }, 10, 24 * 60, java.util.concurrent.TimeUnit.MINUTES);
    }

    static Map<String, Object> health() {
        return Json.obj("lastRun", LAST_RUN > 0 ? Instant.ofEpochMilli(LAST_RUN).toString() : null, "lastError", LAST_ERR, "lastDeleted", LAST_COUNTS, "periodsDays", periods());
    }
}
