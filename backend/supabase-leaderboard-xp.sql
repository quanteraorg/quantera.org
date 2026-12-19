-- Leaderboard: rank by learning XP earned this week, not by paper-trading returns (Dec 2026 engagement redesign).
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run (owner only). Safe to run again.
-- Run it after supabase-leaderboard-public.sql if you can (it also works on its own: it creates the view). The site version that ranks by XP can go live before or after this:
-- until this runs, the leaderboard page says the weekly ranking opens once the database update is done.
--
-- What it does:
--   1. Adds three columns to public.leaderboard: xp_week (XP earned this week), week (which week, e.g. 2026-W51)
--      and xp_total (all-time learning XP). XP only comes from finished lessons, quiz answers, daily and concept
--      challenges and research checks, counted in each player's browser.
--   2. Range checks, like supabase-leaderboard-checks.sql, so impossible values are refused by the database.
--   3. Clears the old return figures (ret_pct, week_pct, equity, trades): the leaderboard no longer shows or ranks by
--      portfolio returns, so it should not keep them. ret_pct stays as a column (it is NOT NULL in the original table)
--      and is set to 0.
--   4. Recreates leaderboard_public with the XP columns and no return columns. Still no user_id, is_me as before.
--
-- Check afterwards:
--   select nickname, week, xp_week, xp_total, is_me from public.leaderboard_public order by xp_week desc limit 5;

begin;

alter table public.leaderboard add column if not exists xp_week integer not null default 0;
alter table public.leaderboard add column if not exists week text;
alter table public.leaderboard add column if not exists xp_total integer not null default 0;

alter table public.leaderboard drop constraint if exists leaderboard_xp_week_range;
alter table public.leaderboard add constraint leaderboard_xp_week_range check (xp_week between 0 and 100000);
alter table public.leaderboard drop constraint if exists leaderboard_xp_total_range;
alter table public.leaderboard add constraint leaderboard_xp_total_range check (xp_total between 0 and 10000000);
alter table public.leaderboard drop constraint if exists leaderboard_week_format;
alter table public.leaderboard add constraint leaderboard_week_format check (week is null or week ~ '^[0-9]{4}-W[0-9]{2}$');

update public.leaderboard set ret_pct = 0, week_pct = null, equity = null, trades = 0;

drop view if exists public.leaderboard_public;
create view public.leaderboard_public as
  select nickname, week, xp_week, xp_total, updated_at,
         coalesce(user_id = (select auth.uid()), false) as is_me
  from public.leaderboard;

comment on view public.leaderboard_public is 'Public weekly learning-XP leaderboard without account IDs; is_me marks the signed-in person''s own row.';

revoke all on public.leaderboard_public from public, anon, authenticated;
grant select on public.leaderboard_public to anon, authenticated;

create index if not exists leaderboard_week_xp on public.leaderboard (week, xp_week desc);

commit;

-- ---------------------------------------------------------------------------------------------------------------------
-- REVERSE (only if this has to be undone). The old return figures cleared in step 3 do not come back; players' browsers
-- would send them again only with the older site version.
--
-- begin;
-- drop view if exists public.leaderboard_public;
-- create view public.leaderboard_public as
--   select nickname, ret_pct, week_pct, trades, updated_at, coalesce(user_id = (select auth.uid()), false) as is_me
--   from public.leaderboard;
-- revoke all on public.leaderboard_public from public, anon, authenticated;
-- grant select on public.leaderboard_public to anon, authenticated;
-- drop index if exists public.leaderboard_week_xp;
-- alter table public.leaderboard drop constraint if exists leaderboard_xp_week_range;
-- alter table public.leaderboard drop constraint if exists leaderboard_xp_total_range;
-- alter table public.leaderboard drop constraint if exists leaderboard_week_format;
-- alter table public.leaderboard drop column if exists xp_week;
-- alter table public.leaderboard drop column if exists week;
-- alter table public.leaderboard drop column if exists xp_total;
-- commit;
