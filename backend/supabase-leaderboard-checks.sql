-- Leaderboard sanity limits. Rows are written by each player's browser, so these checks stop impossible values and
-- odd nicknames at the database. The site already keeps to the same bounds (LBCLAMP in app.js). Owner runs it in
-- Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again. It stops, changing nothing, if any existing row
-- would break a rule.
do $$
declare bad int;
begin
  select count(*) into bad from public.leaderboard
  where not (ret_pct between -100 and 100000)
     or not (week_pct is null or week_pct between -100 and 100000)
     or not (trades between 0 and 1000000)
     or not (equity is null or equity >= 0)
     or not (nickname ~ '^[A-Za-z0-9 _.\-]{2,24}$');
  if bad > 0 then
    raise exception 'Not applied: % leaderboard row(s) would break the new rules. Fix or remove them first (select * from public.leaderboard where not (...)).', bad;
  end if;

  alter table public.leaderboard drop constraint if exists leaderboard_ret_pct_range;
  alter table public.leaderboard add constraint leaderboard_ret_pct_range check (ret_pct between -100 and 100000);
  alter table public.leaderboard drop constraint if exists leaderboard_week_pct_range;
  alter table public.leaderboard add constraint leaderboard_week_pct_range check (week_pct is null or week_pct between -100 and 100000);
  alter table public.leaderboard drop constraint if exists leaderboard_trades_range;
  alter table public.leaderboard add constraint leaderboard_trades_range check (trades between 0 and 1000000);
  alter table public.leaderboard drop constraint if exists leaderboard_equity_nonneg;
  alter table public.leaderboard add constraint leaderboard_equity_nonneg check (equity is null or equity >= 0);
  alter table public.leaderboard drop constraint if exists leaderboard_nickname_chars;
  alter table public.leaderboard add constraint leaderboard_nickname_chars check (nickname ~ '^[A-Za-z0-9 _.\-]{2,24}$');
  raise notice 'leaderboard checks in place';
end $$;
