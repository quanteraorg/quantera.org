package com.quantera;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;

import static com.quantera.Support.*;

/** Waitlist and usage events, stored in Supabase over its REST API (no database driver needed). The service key never leaves the server. */
final class Store {
    private Store() {}

    static final Pattern EMAIL = Pattern.compile("^[^\\s@]{1,64}@[^\\s@]{1,190}\\.[^\\s@]{2,}$"), EVENT = Pattern.compile("^[a-z0-9_]{1,40}$"), TAG = Pattern.compile("^[\\w \\-]{0,40}$");
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    static boolean on() { return !cfg("SUPABASE_URL", "").isEmpty() && !cfg("SUPABASE_SERVICE_KEY", "").isEmpty(); }

    /** Inserts rows into a table; duplicate rows (by unique constraint) are skipped. Returns the rows actually inserted. */
    private static List<Object> insert(String table, Map<String, Object> row) {
        if (!on()) throw new UpstreamException("Storage is not configured", 503);
        String key = cfg("SUPABASE_SERVICE_KEY", "").trim();
        // A key pasted from a masked display (dots, line breaks) is rejected here, without ever echoing it into logs
        if (!key.matches("[A-Za-z0-9._\\-]+")) { System.out.println("SUPABASE_SERVICE_KEY is malformed: copy the full key after revealing it"); throw new UpstreamException("Storage is not configured correctly", 503); }
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(cfg("SUPABASE_URL", "").replaceAll("/+$", "") + "/rest/v1/" + table))
                .timeout(Duration.ofSeconds(8))
                .header("apikey", key).header("Content-Type", "application/json")
                .header("Prefer", "return=representation,resolution=ignore-duplicates");
        if (key.startsWith("eyJ")) b.header("Authorization", "Bearer " + key); // legacy JWT service_role key; new sb_secret_ keys go in apikey only
        HttpRequest req = b.POST(HttpRequest.BodyPublishers.ofString(Json.write(List.of(row)))).build();
        try {
            HttpResponse<String> r = HTTP.send(req, HttpResponse.BodyHandlers.ofString());
            if (r.statusCode() / 100 != 2) throw new UpstreamException("Storage error");
            return list(Json.parse(r.body()));
        } catch (UpstreamException e) { throw e;
        } catch (Exception e) { throw new UpstreamException("Storage error"); }
    }

    /** Any Supabase REST call with the service key (server-side only): GET / POST / PATCH / DELETE on "table?filters". */
    static Object rest(String method, String pathAndQuery, Object body) {
        if (!on()) throw new UpstreamException("Storage is not configured", 503);
        String key = cfg("SUPABASE_SERVICE_KEY", "").trim();
        if (!key.matches("[A-Za-z0-9._\\-]+")) throw new UpstreamException("Storage is not configured correctly", 503);
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(cfg("SUPABASE_URL", "").replaceAll("/+$", "") + "/rest/v1/" + pathAndQuery))
                .timeout(Duration.ofSeconds(8)).header("apikey", key).header("Content-Type", "application/json").header("Prefer", "return=representation");
        if (key.startsWith("eyJ")) b.header("Authorization", "Bearer " + key);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        try {
            HttpResponse<String> r = HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
            if (r.statusCode() / 100 != 2) throw new UpstreamException("Storage error " + r.statusCode());
            return r.body() == null || r.body().isBlank() ? List.of() : Json.parse(r.body());
        } catch (UpstreamException e) { throw e;
        } catch (Exception e) { throw new UpstreamException("Storage error"); }
    }

    /** Inserts several rows, skipping any that already exist under the given unique columns (server-side only). */
    static void insertIgnore(String table, List<Object> rows, String onConflict) {
        if (!on()) throw new UpstreamException("Storage is not configured", 503);
        String key = cfg("SUPABASE_SERVICE_KEY", "").trim();
        if (!key.matches("[A-Za-z0-9._\\-]+")) throw new UpstreamException("Storage is not configured correctly", 503);
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(cfg("SUPABASE_URL", "").replaceAll("/+$", "") + "/rest/v1/" + table + "?on_conflict=" + onConflict))
                .timeout(Duration.ofSeconds(10)).header("apikey", key).header("Content-Type", "application/json")
                .header("Prefer", "return=minimal,resolution=ignore-duplicates");
        if (key.startsWith("eyJ")) b.header("Authorization", "Bearer " + key);
        try {
            HttpResponse<String> r = HTTP.send(b.POST(HttpRequest.BodyPublishers.ofString(Json.write(rows))).build(), HttpResponse.BodyHandlers.ofString());
            if (r.statusCode() / 100 != 2) throw new UpstreamException("Storage error " + r.statusCode());
        } catch (UpstreamException e) { throw e;
        } catch (Exception e) { throw new UpstreamException("Storage error"); }
    }

    static Map<String, Object> joinWaitlist(Object body) {
        Map<String, Object> b = map(body);
        String name = String.valueOf(b.getOrDefault("name", "")).replaceAll("[\\p{Cntrl}<>\"]", "").trim();
        if (name.length() > 40) name = name.substring(0, 40);
        if (!name.isEmpty() && !NAME.matcher(name).matches()) throw new UpstreamException("Please use letters only for your first name, or leave it blank.", 400);
        String email = String.valueOf(b.getOrDefault("email", "")).trim().toLowerCase(), interest = String.valueOf(b.getOrDefault("interest", "")).trim(), source = String.valueOf(b.getOrDefault("source", "")).trim();
        if (!EMAIL.matcher(email).matches()) throw new UpstreamException("Enter a valid email address.", 400);
        if (!TAG.matcher(interest).matches() || !TAG.matcher(source).matches()) throw new UpstreamException("Invalid request", 400);
        if (!on()) throw new UpstreamException("The waitlist is not connected yet. Please try again soon.", 503);
        List<Object> added = insert("waitlist", Json.obj("email", email, "interest", interest, "source", source, "first_name", name.isEmpty() ? null : name));
        return Json.obj("ok", true, "alreadyJoined", added.isEmpty());
    }

    static final Pattern NAME = Pattern.compile("^[\\p{L}][\\p{L}\\p{M} '\\-.]{0,39}$");
    static final java.util.Set<String> FEEDBACK_KINDS = java.util.Set.of("bug", "data", "idea", "other");
    static final Pattern PAGE = Pattern.compile("^[#/A-Za-z0-9._\\-?=&%]{0,200}$");

    /** Cleans and checks a feedback message. Pure: unit-tested. Returns the row to store, or null for a bot (hidden field filled). */
    static Map<String, Object> feedbackRow(Object body) {
        Map<String, Object> b = map(body);
        if (!String.valueOf(b.getOrDefault("website", "")).isEmpty()) return null; // honeypot: people never see this field
        String kind = String.valueOf(b.getOrDefault("kind", "")).trim(), page = String.valueOf(b.getOrDefault("page", "")).trim(),
                email = String.valueOf(b.getOrDefault("email", "")).trim().toLowerCase(),
                msg = String.valueOf(b.getOrDefault("message", "")).replaceAll("[\\p{Cntrl}&&[^\n\t]]", "").trim();
        if (!FEEDBACK_KINDS.contains(kind)) throw new UpstreamException("Choose what the feedback is about.", 400);
        if (msg.length() < 5) throw new UpstreamException("Please write a little more (at least 5 characters).", 400);
        if (msg.length() > 2000) throw new UpstreamException("Please keep it under 2,000 characters.", 400);
        if (!email.isEmpty() && !EMAIL.matcher(email).matches()) throw new UpstreamException("That email address doesn't look right. Leave it blank if you'd rather not reply.", 400);
        if (!PAGE.matcher(page).matches()) page = "";
        return Json.obj("kind", kind, "message", msg, "page", page, "email", email.isEmpty() ? null : email);
    }

    /** Feedback form: stored server-side only (table feedback, RLS on with no public policies), never shown back to anyone. */
    static Map<String, Object> feedback(Object body) {
        Map<String, Object> row = feedbackRow(body);
        if (row == null) return Json.obj("ok", true);
        if (!on()) throw new UpstreamException("Feedback isn't connected yet. Please try again soon.", 503);
        insert("feedback", row);
        return Json.obj("ok", true);
    }

    /** Usage events are best effort: without storage, or if storage fails, they are dropped quietly. */
    /**
     * Usage events: {name} (older pages) or {names:[...]} with 1-50 names, sent in batches by the site so a visit
     * doesn't make one request per page. Every name must be valid or nothing is stored. One insert for the batch.
     */
    static Map<String, Object> event(Object body) {
        Map<String, Object> b = map(body);
        List<String> names = new ArrayList<>();
        if (b.containsKey("names")) {
            List<Object> l = list(b.get("names"));
            if (l.isEmpty() || l.size() > 50) throw new UpstreamException("Invalid events", 400);
            for (Object o : l) names.add(String.valueOf(o));
        } else names.add(String.valueOf(b.getOrDefault("name", "")));
        for (String n : names) if (!EVENT.matcher(n).matches()) throw new UpstreamException("Invalid event", 400);
        if (on()) {
            List<Object> rows = new ArrayList<>();
            for (String n : names) rows.add(Json.obj("name", n));
            Thread.startVirtualThread(() -> { try { rest("POST", "events", rows); } catch (RuntimeException ignored) {} }); // one insert for the whole batch
        }
        return Json.obj("ok", true, "stored", names.size());
    }

    static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9._\\-]{20,4096}$"), UID = Pattern.compile("^[0-9a-fA-F-]{8,64}$");

    /** Supabase Auth call with the service key as apikey; bearer is either the user's own token (to verify it) or the service key (admin). */
    private static HttpResponse<String> auth(String method, String path, String bearer) {
        String key = cfg("SUPABASE_SERVICE_KEY", "").trim();
        if (!key.matches("[A-Za-z0-9._\\-]+")) throw new UpstreamException("Storage is not configured correctly", 503);
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(cfg("SUPABASE_URL", "").replaceAll("/+$", "") + "/auth/v1/" + path)).timeout(Duration.ofSeconds(8)).header("apikey", key);
        if (bearer != null) b.header("Authorization", "Bearer " + bearer);
        b.method(method, HttpRequest.BodyPublishers.noBody());
        try { return HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString()); } catch (Exception e) { throw new UpstreamException("Storage error"); }
    }

    /** Why storage can't work, or null if it looks fine: not configured, or a key pasted with extra characters. Never includes the key. */
    static String keyProblem() {
        if (!on()) return "storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_KEY)";
        return cfg("SUPABASE_SERVICE_KEY", "").trim().matches("[A-Za-z0-9._\\-]+") ? null : "SUPABASE_SERVICE_KEY is malformed: paste the full key again, with no quotes, spaces or line breaks";
    }
    private static volatile long pingAt = 0;
    private static volatile String pingProblem = null;
    static void resetPing() { pingAt = 0; pingProblem = null; }
    /** Asks Supabase Auth's health endpoint whether the project is up (catches a paused project). Cached for 60 seconds. */
    static String pingProblem() {
        if (keyProblem() != null) return null;
        if (System.currentTimeMillis() - pingAt < 60_000) return pingProblem;
        String p;
        try { int c = auth("GET", "health", null).statusCode(); p = c / 100 == 2 ? null : "the Supabase project is not answering (HTTP " + c + "); check it isn't paused"; }
        catch (UpstreamException e) { p = "the Supabase project can't be reached; check it isn't paused"; }
        pingProblem = p; pingAt = System.currentTimeMillis(); return p;
    }

    /** Deletes the signed-in person's account: verifies their own access token, removes their saved data and leaderboard row, then the login itself. */
    static Map<String, Object> deleteAccount(Object body) {
        String token = String.valueOf(map(body).getOrDefault("token", ""));
        if (!TOKEN.matcher(token).matches()) throw new UpstreamException("Please log in again, then try once more.", 401);
        if (!on()) throw new UpstreamException("Deleting accounts isn't available right now. Please try again later.", 503);
        HttpResponse<String> me = auth("GET", "user", token);
        if (me.statusCode() / 100 != 2) throw new UpstreamException("Please log in again, then try once more.", 401);
        Map<String, Object> user = map(Json.parse(me.body()));
        String id = String.valueOf(user.getOrDefault("id", "")), email = str(user.get("email"));
        if (!UID.matcher(id).matches()) throw new UpstreamException("Please log in again, then try once more.", 401);
        List<String> removed = new ArrayList<>(), failed = new ArrayList<>();
        for (String t : List.of("user_data", "leaderboard")) try { rest("DELETE", t + "?user_id=eq." + id, null); removed.add(t); } catch (UpstreamException ignored) { /* table may not exist on this project */ }
        // Everything else stored with the same verified email, and this browser's price alerts. Best effort: a failure is
        // logged by table name only (never the email) and the account is still deleted.
        if (email != null && !email.isBlank()) {
            String e = java.net.URLEncoder.encode(email.trim().toLowerCase(java.util.Locale.ROOT), java.nio.charset.StandardCharsets.UTF_8);
            for (String t : List.of("waitlist", "feedback")) {
                try { rest("DELETE", t + "?email=eq." + e, null); removed.add(t); }
                catch (UpstreamException x) { failed.add(t); System.out.println("account delete: couldn't clear " + t + " (" + x.code + ")"); }
            }
        }
        if (map(body).get("subscription") != null) {
            try {
                Push.Sub s = Push.sub(body);
                rest("DELETE", "push_alerts?endpoint=eq." + Push.enc(s.endpoint()), null); removed.add("push_alerts");
            } catch (UpstreamException x) { failed.add("push_alerts"); System.out.println("account delete: couldn't clear push_alerts (" + x.code + ")"); }
        }
        String key = cfg("SUPABASE_SERVICE_KEY", "").trim();
        HttpResponse<String> del = auth("DELETE", "admin/users/" + id, key.startsWith("eyJ") ? key : null);
        if (del.statusCode() / 100 != 2 && del.statusCode() != 404) throw new UpstreamException("Your account couldn't be deleted. Please try again.");
        return Json.obj("ok", true, "removed", removed, "failed", failed);
    }
}
