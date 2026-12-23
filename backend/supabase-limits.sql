-- Size and range limits for data the browser writes. Run in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again. Nothing here deletes data. Reverse statements are at the bottom.
--
-- 1. user_data.data (watchlists, practice trades, alerts, settings) is limited to 256 KB of JSON text per account, so
--    one account can't fill the database. The site already keeps only the last 300 practice trades, and refuses to
--    send more than the limit (it then tells the person what to clear).
-- 2. Leaderboard XP: at most 5,000 XP a week (doing every lesson, quiz and challenge in one week comes to about
--    3,900 today) and 1,000,000 in total. These are sanity limits: XP is still counted in each learner's browser.

-- STEP 1, check first: the largest saved row today, in bytes. It must be well under 262144 before step 2.
select max(octet_length(data::text)) as largest_bytes, count(*) as accounts from public.user_data;

-- STEP 2: the limits. NOT VALID means rows saved before today are left alone; new saves must fit.
alter table public.user_data drop constraint if exists user_data_size;
alter table public.user_data add constraint user_data_size check (octet_length(data::text) <= 262144) not valid;

alter table public.leaderboard drop constraint if exists leaderboard_xp_week_range;
alter table public.leaderboard add constraint leaderboard_xp_week_range check (xp_week between 0 and 5000) not valid;
alter table public.leaderboard drop constraint if exists leaderboard_xp_total_range;
alter table public.leaderboard add constraint leaderboard_xp_total_range check (xp_total between 0 and 1000000) not valid;

-- Check: three rows, all present.
select conname, pg_get_constraintdef(oid) from pg_constraint
 where conname in ('user_data_size', 'leaderboard_xp_week_range', 'leaderboard_xp_total_range') order by conname;

-- Reverse (back to the earlier limits):
-- alter table public.user_data drop constraint if exists user_data_size;
-- alter table public.leaderboard drop constraint if exists leaderboard_xp_week_range;
-- alter table public.leaderboard add constraint leaderboard_xp_week_range check (xp_week between 0 and 100000);
-- alter table public.leaderboard drop constraint if exists leaderboard_xp_total_range;
-- alter table public.leaderboard add constraint leaderboard_xp_total_range check (xp_total between 0 and 10000000);
