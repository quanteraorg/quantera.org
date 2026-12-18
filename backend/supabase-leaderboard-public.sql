-- Leaderboard privacy (Dec 2026 audit S2): the public can see nicknames and returns, but no longer anyone's account ID.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run (owner only). Safe to run again.
-- Run this BEFORE supabase-grants-tighten.sql, and after the site version that reads leaderboard_public is live
-- (older pages read the table itself, and anon can no longer do that once this runs). The newer site reads the table
-- without user_id until this view exists, so it can go live first.
--
-- What it does:
--   1. A view, leaderboard_public, with every column the site shows except user_id, plus is_me (true only on the
--      signed-in person's own row). The view runs with its owner's rights, so it can list every player while the
--      browser roles can't read the table's user_id column at all. Supabase's advisor flags views like this
--      ("security definer view"); here that is the point: it exposes exactly these columns and nothing else.
--   2. The table's "leaderboard is public" read policy is replaced by "users read their own row" (signed-in users need
--      their own row to update or leave the leaderboard), and the public (anon) key loses select on the table.
--   3. Signed-in users keep insert, update and delete on their own row (the existing policies are unchanged).
--
-- Check afterwards: supabase-rls-check.sql (it now also checks that anon can't select user_id from leaderboard).

begin;

create or replace view public.leaderboard_public as
  select nickname, ret_pct, week_pct, trades, updated_at,
         coalesce(user_id = (select auth.uid()), false) as is_me
  from public.leaderboard;

comment on view public.leaderboard_public is 'Public leaderboard without account IDs; is_me marks the signed-in person''s own row.';

revoke all on public.leaderboard_public from public, anon, authenticated;
grant select on public.leaderboard_public to anon, authenticated;

drop policy if exists "leaderboard is public" on public.leaderboard;
drop policy if exists "users read their own row" on public.leaderboard;
create policy "users read their own row" on public.leaderboard for select to authenticated using ((select auth.uid()) = user_id);

revoke select on public.leaderboard from anon;

commit;

-- ---------------------------------------------------------------------------------------------------------------------
-- REVERSE (only if this has to be undone; it brings back the public read of the whole table, user_id included).
-- Deploy the older site first if you undo this, or the leaderboard page will show "missing".
--
-- begin;
-- drop policy if exists "users read their own row" on public.leaderboard;
-- drop policy if exists "leaderboard is public" on public.leaderboard;
-- create policy "leaderboard is public" on public.leaderboard for select using (true);
-- grant select on public.leaderboard to anon;
-- drop view if exists public.leaderboard_public;
-- commit;
