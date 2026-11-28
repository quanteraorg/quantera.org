-- Server-only tables: take away the public (anon) and signed-in (authenticated) roles' table privileges entirely.
-- Row level security with no policies already blocks them; this removes the grants as a second lock, so a future
-- policy added by mistake can't open these tables to the browser. The API server uses the service role, which is
-- unaffected. Safe to run again. Run in Supabase: SQL Editor -> New query -> paste -> Run (owner only).
do $$
declare t text;
begin
  foreach t in array array['events', 'feedback', 'push_alerts', 'reaction_events', 'waitlist'] loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke all on table public.%I from anon, authenticated', t);
      raise notice 'revoked anon/authenticated privileges on %', t;
    end if;
  end loop;
end $$;
