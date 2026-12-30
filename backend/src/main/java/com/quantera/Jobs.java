package com.quantera;

import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static com.quantera.Support.cfg;

/**
 * Every scheduled background job runs through here, so none of them can run away or crowd out visitors and the health check.
 * <ul>
 *   <li>Kill switch: JOBS_OFF=name,name (or "all") skips those jobs. The names are listed on /api/health/detail.</li>
 *   <li>Heavy jobs (building pages, parsing big upstream files) take turns: at most one runs at a time, and none starts
 *       while every heavy request slot is busy, so a burst of visitors gets the CPU first.</li>
 *   <li>A job that fails waits longer before its next run (doubling, capped at 30 minutes), so a broken upstream is not
 *       hammered; one success resets it.</li>
 *   <li>A stall watchdog logs one line when the whole process stops being scheduled for a few seconds (CPU starved or a
 *       long GC pause), naming the jobs that were running, so a failed health check can be traced in the logs.</li>
 * </ul>
 */
final class Jobs {
    private Jobs() {}

    static final class Job {
        final String name; final boolean heavy;
        final AtomicInteger fails = new AtomicInteger(), runs = new AtomicInteger(), skipped = new AtomicInteger();
        volatile long startedAt = 0, lastOk = 0, waitUntil = 0;
        volatile String lastError = null;
        Job(String name, boolean heavy) { this.name = name; this.heavy = heavy; }
    }

    static final Map<String, Job> ALL = new ConcurrentHashMap<>();
    /** One heavy background job at a time. */
    static final Semaphore HEAVY_TURN = new Semaphore(1);
    static final long MAX_BACKOFF_MS = 30 * 60_000L;

    /** True when JOBS_OFF names this job (or says "all"). Read on every run, so tests can set it as a system property. */
    static boolean off(String name) {
        String v = cfg("JOBS_OFF", "");
        if (v.isBlank()) return false;
        for (String s : v.split(",")) { s = s.trim(); if (s.equalsIgnoreCase("all") || s.equalsIgnoreCase(name)) return true; }
        return false;
    }

    /** Runs task every delay (after the previous run ends), starting after initialDelay. Light jobs only do a small network call. */
    static Job every(String name, boolean heavy, long initialDelay, long delay, TimeUnit unit, Runnable task) {
        Job j = new Job(name, heavy);
        ALL.put(name, j);
        // each job keeps its own scheduler (as before), so one slow job never delays another
        ScheduledExecutorService ex = Executors.newSingleThreadScheduledExecutor(Thread.ofVirtual().name("job-" + name).factory());
        ex.scheduleWithFixedDelay(() -> runOnce(j, unit.toMillis(delay), task), initialDelay, delay, unit);
        return j;
    }

    /** One tick of a job: honours the kill switch, the back-off after failures and (for heavy jobs) the shared turn. */
    static boolean runOnce(Job j, long delayMs, Runnable task) {
        if (off(j.name)) { j.skipped.incrementAndGet(); return false; }
        if (System.currentTimeMillis() < j.waitUntil) { j.skipped.incrementAndGet(); return false; }
        boolean turn = false;
        if (j.heavy) {
            if (Main.SEO_BUILDS.availablePermits() == 0) { j.skipped.incrementAndGet(); return false; } // visitors first
            try { turn = HEAVY_TURN.tryAcquire(20, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            if (!turn) { j.skipped.incrementAndGet(); return false; }
        }
        j.startedAt = System.currentTimeMillis();
        try {
            task.run();
            j.fails.set(0); j.lastOk = System.currentTimeMillis(); j.lastError = null; j.waitUntil = 0;
            return true;
        } catch (Throwable t) {
            int f = j.fails.incrementAndGet();
            j.lastError = t.getClass().getSimpleName();
            j.waitUntil = System.currentTimeMillis() + Math.min(MAX_BACKOFF_MS, delayMs * (1L << Math.min(f, 16)));
            return false;
        } finally {
            j.runs.incrementAndGet();
            j.startedAt = 0;
            if (turn) HEAVY_TURN.release();
        }
    }

    /** Names of the jobs running right now, for the stall log. */
    static List<String> running() {
        List<String> out = new ArrayList<>();
        for (Job j : ALL.values()) {
            long started = j.startedAt; // read once: a job can start or finish while this runs
            if (started > 0) out.add(j.name + " " + Math.max(0, System.currentTimeMillis() - started) / 1000 + "s"); // the clock is read after startedAt, so never negative
        }
        return out;
    }

    /** Per-job state for the admin-only /api/health/detail. */
    static Map<String, Object> health() {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Job j : ALL.values()) {
            out.put(j.name, Json.obj("heavy", j.heavy, "off", off(j.name), "runs", j.runs.get(), "skipped", j.skipped.get(), "fails", j.fails.get(),
                    "lastOk", j.lastOk > 0 ? java.time.Instant.ofEpochMilli(j.lastOk).toString() : null, "lastError", j.lastError,
                    "backingOffUntil", j.waitUntil > System.currentTimeMillis() ? java.time.Instant.ofEpochMilli(j.waitUntil).toString() : null));
        }
        return out;
    }

    static volatile long STALLS = 0, LAST_STALL_MS = 0;

    /**
     * A platform thread that wakes every second. When a wake-up comes more than 2.5 s late, nothing in the process was
     * being scheduled (the CPU quota was used up, or a long GC pause): it logs one line with the gap, GC time in that
     * gap, heap, requests in flight and the jobs that were running.
     */
    static void startWatchdog() {
        Thread t = new Thread(() -> {
            long last = System.nanoTime(), gcLast = gcMillis();
            while (true) {
                try { Thread.sleep(1000); } catch (InterruptedException e) { return; }
                long now = System.nanoTime(), gapMs = (now - last) / 1_000_000 - 1000, gc = gcMillis();
                if (gapMs > 2500) {
                    STALLS++; LAST_STALL_MS = gapMs;
                    Runtime rt = Runtime.getRuntime();
                    System.out.println("[stall] process paused " + gapMs + " ms; GC " + (gc - gcLast) + " ms; heap " + (rt.totalMemory() - rt.freeMemory()) / 1_048_576 + "/" + rt.maxMemory() / 1_048_576
                            + " MB; cache " + Providers.CACHE.size() + " entries ~" + Providers.CACHE.weight() / 1_048_576 + " MB; requests in flight " + Main.IN_FLIGHT.get() + "; heavy slots busy " + (Main.SEO_MAX_BUILDS - Main.SEO_BUILDS.availablePermits()) + "; jobs " + running());
                }
                last = now; gcLast = gc;
            }
        }, "stall-watchdog");
        t.setDaemon(true);
        t.setPriority(Thread.MAX_PRIORITY);
        t.start();
    }

    /** Where the memory is, for the hourly log line and /api/health/detail. rssMB is what the container's limit counts (Linux only). */
    static java.util.Map<String, Object> memory() {
        long mb = 1_048_576, code = 0, direct = 0;
        for (var b : ManagementFactory.getMemoryPoolMXBeans()) if (b.getName().startsWith("Code")) code += b.getUsage().getCommitted();
        for (var b : ManagementFactory.getPlatformMXBeans(java.lang.management.BufferPoolMXBean.class)) direct += Math.max(0, b.getMemoryUsed());
        var mem = ManagementFactory.getMemoryMXBean();
        return Json.obj("rssMB", rssMb(), "heapUsedMB", mem.getHeapMemoryUsage().getUsed() / mb, "heapHeldMB", mem.getHeapMemoryUsage().getCommitted() / mb,
                "classesMB", (mem.getNonHeapMemoryUsage().getCommitted() - code) / mb, "codeMB", code / mb, "buffersMB", direct / mb,
                "threads", ManagementFactory.getThreadMXBean().getThreadCount(), "cacheMB", Providers.CACHE.weight() / mb, "cacheEntries", Providers.CACHE.size());
    }
    private static Long rssMb() {
        try { for (String l : java.nio.file.Files.readAllLines(java.nio.file.Path.of("/proc/self/status"))) if (l.startsWith("VmRSS:")) return Long.parseLong(l.replaceAll("\\D", "")) / 1024; }
        catch (java.io.IOException | RuntimeException ignored) { /* not Linux */ }
        return null;
    }

    static long gcMillis() {
        long sum = 0;
        for (GarbageCollectorMXBean b : ManagementFactory.getGarbageCollectorMXBeans()) sum += Math.max(0, b.getCollectionTime());
        return sum;
    }
}
