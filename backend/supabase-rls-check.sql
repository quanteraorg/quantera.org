-- Row level security regression check. Paste into Supabase: SQL Editor -> New query -> Run.
-- Everything happens inside one transaction that ends in ROLLBACK, so it leaves no data behind.
-- Success: the run finishes with "RLS check passed" (as a NOTICE). Any failure stops with an exception naming the problem.
-- Checks: a signed-in user sees and changes only their own saved data and leaderboard row (no update, insert or delete
-- of someone else's); the public (anon) key can read the leaderboard through leaderboard_public (no account IDs) but
-- can't select user_id from the leaderboard table or write to it, and can neither read nor add rows in user_data,
-- waitlist, feedback, events, push_alerts or reaction_events. Browser roles hold no TRUNCATE, TRIGGER or REFERENCES on
-- user_data or leaderboard, and anon holds nothing on user_data.
-- Needs supabase-leaderboard-public.sql and supabase-grants-tighten.sql (Dec 2026); before they run, it stops at the
-- first of those checks.
begin;

-- Two throwaway users (rolled back at the end)
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-check-a@invalid.test', now(), now()),
       ('00000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-check-b@invalid.test', now(), now());
insert into public.user_data (user_id, data) values
  ('00000000-0000-4000-8000-00000000000a', '{"who":"a"}'),
  ('00000000-0000-4000-8000-00000000000b', '{"who":"b"}');
insert into public.leaderboard (user_id, nickname) values ('00000000-0000-4000-8000-00000000000b', 'rls-check-b');

-- Act as user A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare n int;
begin
  select count(*) into n from public.user_data;
  if n <> 1 or not exists (select 1 from public.user_data where user_id = '00000000-0000-4000-8000-00000000000a') then
    raise exception 'RLS: user A can see % user_data rows (expected only their own)', n;
  end if;

  update public.user_data set data = '{"who":"hacked"}' where user_id = '00000000-0000-4000-8000-00000000000b';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS: user A changed user B''s saved data'; end if;

  update public.leaderboard set ret_pct = 999 where user_id = '00000000-0000-4000-8000-00000000000b';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS: user A changed user B''s leaderboard row'; end if;

  delete from public.leaderboard where user_id = '00000000-0000-4000-8000-00000000000b';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS: user A deleted user B''s leaderboard row'; end if;

  begin
    insert into public.leaderboard (user_id, nickname) values ('00000000-0000-4000-8000-00000000000c', 'imposter');
    raise exception 'RLS: user A inserted a leaderboard row for someone else';
  exception when insufficient_privilege then null; -- expected: blocked by the policy
  end;

  begin
    insert into public.user_data (user_id, data) values ('00000000-0000-4000-8000-00000000000b', '{}');
    raise exception 'RLS: user A inserted saved data for user B';
  exception when insufficient_privilege or unique_violation then null; -- expected
  end;

  -- leaderboard: the table shows a signed-in user only their own row; everyone's row comes from the view, without IDs
  select count(*) into n from public.leaderboard where user_id <> '00000000-0000-4000-8000-00000000000a';
  if n <> 0 then raise exception 'RLS: user A can read % other leaderboard row(s) from the table, account IDs included', n; end if;
  select count(*) into n from public.leaderboard_public where nickname = 'rls-check-b' and not is_me;
  if n <> 1 then raise exception 'RLS: user A can''t see user B on leaderboard_public (or B is marked as A''s own row)'; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'leaderboard_public' and column_name = 'user_id') then
    raise exception 'RLS: leaderboard_public has a user_id column';
  end if;
end $$;

-- Act as the public (anon) key
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare n int; t text;
begin
  select count(*) into n from public.leaderboard_public;
  if n < 1 then raise exception 'RLS: anon can''t read the public leaderboard (leaderboard_public)'; end if;
  select count(*) into n from public.leaderboard_public where is_me;
  if n <> 0 then raise exception 'RLS: leaderboard_public marks a row as the anon visitor''s own'; end if;
  begin
    perform user_id from public.leaderboard limit 1;
    raise exception 'RLS: anon can select user_id from leaderboard (account IDs are public)';
  exception when insufficient_privilege then null; -- expected: anon has no select on the table
  end;
  foreach t in array array['user_data', 'waitlist', 'feedback', 'events', 'push_alerts', 'reaction_events'] loop
    if to_regclass('public.' || t) is null then continue; end if; -- table not created on this project
    begin
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then raise exception 'RLS: anon can read % row(s) of %', n, t; end if;
    exception when insufficient_privilege then null; -- blocked outright: also fine
    end;
  end loop;

  -- anon can't add rows anywhere it shouldn't (blocked by RLS or by revoked privileges: both raise insufficient_privilege)
  begin
    insert into public.waitlist (email) values ('rls-check-anon@invalid.test');
    raise exception 'RLS: anon added a waitlist row';
  exception when insufficient_privilege or undefined_table then null;
  end;
  begin
    insert into public.events (name) values ('rls_check');
    raise exception 'RLS: anon added an events row';
  exception when insufficient_privilege or undefined_table then null;
  end;
  begin
    insert into public.feedback (kind, message) values ('other', 'rls check message');
    raise exception 'RLS: anon added a feedback row';
  exception when insufficient_privilege or undefined_table then null;
  end;
  begin
    insert into public.push_alerts (endpoint, p256dh, auth, symbol, op, price) values ('https://fcm.googleapis.com/fcm/send/rls-check', 'x', 'x', 'AAPL', '>', 1);
    raise exception 'RLS: anon added a push alert';
  exception when insufficient_privilege or undefined_table then null;
  end;
  begin
    insert into public.leaderboard (user_id, nickname) values ('00000000-0000-4000-8000-00000000000a', 'anon-imposter');
    raise exception 'RLS: anon added a leaderboard row';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leaderboard set ret_pct = 999 where user_id = '00000000-0000-4000-8000-00000000000b';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'RLS: anon changed a leaderboard row'; end if;
  exception when insufficient_privilege then null; -- no privilege at all: also fine
  end;
  begin
    delete from public.leaderboard where user_id = '00000000-0000-4000-8000-00000000000b';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'RLS: anon deleted a leaderboard row'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;

-- Grants (S3): browser roles hold only what the site uses
reset role;
do $$
declare r text; t text; p text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    foreach t in array array['user_data', 'leaderboard'] loop
      foreach p in array array['truncate', 'trigger', 'references'] loop
        if has_table_privilege(r, 'public.' || t, p) then raise exception 'Grants: % still has % on %', r, upper(p), t; end if;
      end loop;
    end loop;
  end loop;
  foreach p in array array['select', 'insert', 'update', 'delete'] loop
    if has_table_privilege('anon', 'public.user_data', p) then raise exception 'Grants: anon still has % on user_data', upper(p); end if;
    if has_table_privilege('anon', 'public.leaderboard', p) then raise exception 'Grants: anon still has % on leaderboard', upper(p); end if;
  end loop;
  raise notice 'RLS check passed';
end $$;

rollback;
