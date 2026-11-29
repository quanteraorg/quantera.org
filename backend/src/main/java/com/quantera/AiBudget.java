package com.quantera;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;

import static com.quantera.Support.*;

/**
 * A server-wide daily ceiling on AI requests (Ask AI, story explanations, deep-research reports), so that no amount of
 * traffic or abuse can run up an unbounded AI bill. Counts each visitor request that reaches the AI provider (cached
 * answers don't count). Resets at midnight UTC. AI_DAILY_LIMIT sets the ceiling (default 400; 0 turns AI off).
 * AI_GLOBAL_PER_MIN (default 30) also caps those requests per rolling minute, whoever sends them, so a burst can't
 * spend the whole day's allowance at once. Neither depends on the visitor's address.
 * Per-instance: with several server instances, each has its own count.
 */
final class AiBudget {
    private AiBudget() {}

    private static volatile LocalDate day = LocalDate.now(ZoneOffset.UTC);
    private static final AtomicInteger used = new AtomicInteger();
    private static final java.util.ArrayDeque<Long> recent = new java.util.ArrayDeque<>();

    /** The visitor making the current request (set by Main.handle), for the per-visitor share of the minute. */
    static final ThreadLocal<String> VISITOR = new ThreadLocal<>();
    private static final java.util.Map<String, java.util.ArrayDeque<Long>> byVisitor = new java.util.concurrent.ConcurrentHashMap<>();

    /** AI_PER_VISITOR_PER_MIN (default 6): no single visitor can take the whole server-wide minute. */
    static int perVisitor() {
        try { return Math.max(0, Integer.parseInt(cfg("AI_PER_VISITOR_PER_MIN", "6").trim())); } catch (NumberFormatException e) { return 6; }
    }

    static int perMinute() {
        try { return Math.max(0, Integer.parseInt(cfg("AI_GLOBAL_PER_MIN", "30").trim())); } catch (NumberFormatException e) { return 30; }
    }

    static int limit() {
        try { return Math.max(0, Integer.parseInt(cfg("AI_DAILY_LIMIT", "400").trim())); } catch (NumberFormatException e) { return 400; }
    }

    /** Takes one request from today's allowance, or refuses with a clear message once it's used up. */
    static void take() {
        long now = System.currentTimeMillis();
        String who = VISITOR.get();
        java.util.ArrayDeque<Long> mine = null;
        if (who != null) {
            if (byVisitor.size() > 5000) byVisitor.entrySet().removeIf(e -> { synchronized (e.getValue()) { Long l = e.getValue().peekLast(); return l == null || now - l >= 60_000; } });
            mine = byVisitor.computeIfAbsent(who, k -> new java.util.ArrayDeque<>());
            synchronized (mine) {
                while (!mine.isEmpty() && now - mine.peekFirst() >= 60_000) mine.pollFirst();
                if (mine.size() >= perVisitor()) throw new UpstreamException("You’ve asked the AI a lot in the last minute. Please wait a moment and try again.", 429);
            }
        }
        synchronized (recent) {
            while (!recent.isEmpty() && now - recent.peekFirst() >= 60_000) recent.pollFirst();
            if (recent.size() >= perMinute()) throw new UpstreamException("Quantera’s AI is busy right now. Please try again in a minute.", 429);
            recent.addLast(now);
        }
        if (mine != null) synchronized (mine) { mine.addLast(now); }
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        if (!today.equals(day)) synchronized (AiBudget.class) { if (!today.equals(day)) { day = today; used.set(0); } }
        if (used.incrementAndGet() > limit()) {
            used.decrementAndGet();
            synchronized (recent) { recent.pollLast(); }
            if (mine != null) synchronized (mine) { mine.pollLast(); }
            throw new UpstreamException("Quantera’s AI has reached its daily limit. Please try again tomorrow; everything else on the site still works.", 429);
        }
    }

    static int usedToday() { return used.get(); }
    static void reset() { used.set(0); synchronized (recent) { recent.clear(); } byVisitor.clear(); }
}
