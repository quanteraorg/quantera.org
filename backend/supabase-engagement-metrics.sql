-- Engagement metrics from the anonymous usage counts (public.events: name, created_at; no visitor ID).
-- Read-only queries: paste one into Supabase SQL Editor and Run. Nothing here changes data.
--
-- How the counts work (frontend/src/progress.ts): each browser sends at most one active_day a day and one active_week a
-- week, plus ret_d1 when it was also active the day before and ret_w1 when it was also active the week before. So:
--   DAU = active_day per day; WAU = active_week per week; next-day return rate = ret_d1 / previous day's active_day.
-- Limits: a person on two devices counts twice; visitors who turned statistics off (or send Global Privacy Control or Do
-- Not Track) aren't counted; events are sent in batches every 30 seconds, so a visit closed within seconds can be missed.
-- Counting started when the engagement release went live; earlier days have none of these names.

-- 1. Daily active browsers and next-day returns, last 30 days
select created_at::date as day,
       count(*) filter (where name = 'active_day') as dau,
       count(*) filter (where name = 'ret_d1') as returned_from_yesterday
from public.events
where created_at >= now() - interval '30 days' and name in ('active_day', 'ret_d1')
group by 1 order by 1 desc;

-- 2. Weekly active browsers and week-over-week returns, last 12 weeks
select date_trunc('week', created_at)::date as week_of,
       count(*) filter (where name = 'active_week') as wau,
       count(*) filter (where name = 'ret_w1') as returned_from_last_week
from public.events
where created_at >= now() - interval '12 weeks' and name in ('active_week', 'ret_w1')
group by 1 order by 1 desc;

-- 3. Onboarding funnel, last 30 days (started, finished, skipped) and the goals people chose
select name, count(*) from public.events
where created_at >= now() - interval '30 days' and (name in ('onboarding_start', 'onboarding_done', 'onboarding_skip') or name like 'onb_goal_%' or name like 'onb_size_%')
group by 1 order by 2 desc;

-- 4. Learning completions per day: lessons, daily and concept challenges, research checks, achievements
select created_at::date as day, name, count(*) from public.events
where created_at >= now() - interval '30 days'
  and (name in ('lesson_done', 'daily_done', 'research_check_right', 'research_check_wrong', 'concept_challenge_right', 'concept_challenge_wrong', 'streak_freeze_used', 'share_card')
       or name like 'ach_%' or name like 'quiz_%')
group by 1, 2 order by 1 desc, 3 desc;

-- 5. Update (notification) choices: turned on or off, by type, and dismissals
select name, count(*) from public.events
where created_at >= now() - interval '90 days' and (name like 'notif_%')
group by 1 order by 1;

-- 6. A/B tests: browsers counted per variant per day (exp_<test>_<variant>); compare against the outcome counts above
select created_at::date as day, name, count(*) from public.events
where created_at >= now() - interval '30 days' and name like 'exp_%'
group by 1, 2 order by 1 desc, 2;
