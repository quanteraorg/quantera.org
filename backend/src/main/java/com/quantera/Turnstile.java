package com.quantera;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import static com.quantera.Support.*;

/**
 * Cloudflare Turnstile (free bot check) for the feedback and newsletter forms. Off unless both TURNSTILE_SITE_KEY
 * (public, sent to the browser through /api/health) and TURNSTILE_SECRET_KEY (server only) are set.
 * When on: a missing or rejected token gets a 400 and nothing is stored. If Cloudflare itself can't be reached, the
 * message is accepted (the rate limits and honeypot still apply), so a Cloudflare outage never blocks real people.
 */
final class Turnstile {
    private Turnstile() {}

    static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();

    static boolean on() { return siteKey() != null && cfg("TURNSTILE_SECRET_KEY", null) != null; }

    /** The public site key, or null when Turnstile is off. */
    static String siteKey() {
        String k = cfg("TURNSTILE_SITE_KEY", null);
        return k != null && k.trim().matches("[0-9A-Za-z_-]{10,100}") && cfg("TURNSTILE_SECRET_KEY", null) != null ? k.trim() : null;
    }

    /** Throws a 400 unless the token in body.turnstile passes (no-op while Turnstile is off). */
    static void require(Object body, String ip) {
        if (!on()) return;
        Object t = body instanceof Map<?, ?> m ? m.get("turnstile") : null;
        String token = t instanceof String s ? s.trim() : "";
        if (token.isEmpty() || token.length() > 2048) throw new UpstreamException("Please complete the anti-spam check and try again.", 400);
        String form = "secret=" + enc(cfg("TURNSTILE_SECRET_KEY", "")) + "&response=" + enc(token) + (ip == null || ip.isBlank() ? "" : "&remoteip=" + enc(ip));
        HttpResponse<String> r;
        try {
            r = HTTP.send(HttpRequest.newBuilder(URI.create(cfg("TURNSTILE_VERIFY_URL", "https://challenges.cloudflare.com/turnstile/v0/siteverify")))
                    .timeout(Duration.ofSeconds(5)).header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form)).build(), HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            System.out.println("Turnstile unreachable, accepting: " + e.getClass().getSimpleName());
            return;
        }
        if (r.statusCode() / 100 != 2) { System.out.println("Turnstile answered " + r.statusCode() + ", accepting"); return; }
        Object ok;
        try { ok = map(Json.parse(r.body())).get("success"); } catch (RuntimeException e) { System.out.println("Turnstile answer unreadable, accepting"); return; }
        if (!Boolean.TRUE.equals(ok)) throw new UpstreamException("The anti-spam check didn't pass. Please try again.", 400);
    }

    private static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }
}
