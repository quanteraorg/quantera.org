-- Browser-role grants on the two tables the browser uses (Dec 2026 audit S3). Defence in depth: row level security
-- already decides which rows each person can touch; this removes privileges the site never uses (TRUNCATE, TRIGGER,
-- REFERENCES and the rest), so a mistake in a future policy can't open more than the site needs.
-- Run in Supabase: SQL Editor -> New query -> paste -> Run (owner only). Safe to run again.
-- Run AFTER supabase-leaderboard-public.sql: from then on the public key reads the leaderboard through the
-- leaderboard_public view, so it needs nothing on the table itself.
--
-- What the site uses (frontend/public/app.js):
--   user_data   signed in: read own row (select), save (upsert = insert + update). Account deletion runs on the server
--               with the service role, which these grants don't affect. Public key: nothing.
--   leaderboard signed in: read own row, join or update (upsert), leave (delete). Public key: nothing (reads the view).

begin;

revoke all on table public.user_data from anon, authenticated;
grant select, insert, update on table public.user_data to authenticated;

revoke all on table public.leaderboard from anon, authenticated;
grant select, insert, update, delete on table public.leaderboard to authenticated;

commit;

-- Check: every line should say false except authenticated select, insert, update on user_data and select, insert,
-- update, delete on leaderboard.
-- select r, t, p, has_table_privilege(r, 'public.' || t, p)
-- from unnest(array['anon', 'authenticated']) r, unnest(array['user_data', 'leaderboard']) t,
--      unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'trigger', 'references']) p order by 1, 2, 3;

-- ---------------------------------------------------------------------------------------------------------------------
-- REVERSE (back to Supabase's default: every privilege for both browser roles; row level security still applies).
-- The public key's select on leaderboard is left to supabase-leaderboard-public.sql, so undoing this keeps the
-- account IDs private; undo that file too to bring the public read of the table back.
--
-- begin;
-- grant all on table public.user_data to anon, authenticated;
-- grant all on table public.leaderboard to authenticated;
-- grant insert, update, delete, truncate, references, trigger on table public.leaderboard to anon;
-- commit;
