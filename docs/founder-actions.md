# Founder actions

These are the steps only the owner can take: they need a dashboard login, a decision, or both. Nothing here needs a
paid plan. No keys or passwords belong in this file or anywhere else in the repository: paste them only into the
dashboards named below.

Dashboards change their menus from time to time. If a menu item named here has moved, search the dashboard's settings
for the feature name.

## 1. Leaderboard privacy (database)

The site already works either way. These steps stop the public seeing anyone's account ID on the leaderboard.

1. Supabase → your project → **SQL Editor** → **New query**. Paste all of `backend/supabase-leaderboard-public.sql` and click **Run**.
2. Do the same with `backend/supabase-grants-tighten.sql`.
3. Do the same with `backend/supabase-rls-check.sql`. It must end with the notice **RLS check passed**. It undoes its own test rows.
4. Supabase's security advisor will then list `leaderboard_public` as a "security definer view". That is expected:
   the view shows nicknames and returns but never account IDs (see the comment at the top of the first file).

5. Then `backend/supabase-limits.sql`: run the first query on its own and check the largest saved account is well
   under 262,144 bytes, then run the rest. It caps each account's saved data at 256 KB and leaderboard XP at 5,000 a
   week. Rows saved before then are left alone.

Each file ends with reverse statements, in case a step ever has to be undone.

## 2. Leaked-password protection

Supabase → **Authentication** → **Providers** → **Email** (in some versions: **Authentication → Settings → Password
security**) → turn on **Prevent use of leaked passwords**.

If the switch is greyed out, your plan doesn't include it. Leave it off; no paid plan is needed for anything else here.

## 3. Spend and usage alerts

The aim: no surprise bills, and an email before any free limit runs out.

- **Vercel:** dashboard → **Settings** → **Billing**.
  - On the free (Hobby) plan nothing is charged. Going over a limit pauses the site instead, so look at **Usage** once a week.
  - On a paid plan, open **Spend Management**, set a monthly amount and turn on the email alert.
- **Render:** dashboard → **Billing**. Check that no payment method has upgraded the server to a paid instance. Free
  instance hours are shown under usage. If an alert option is offered, set it to email you.
- **Supabase:** organisation → **Billing** → **Usage**. On the free plan you get emails when you're near a quota.
  - If you ever move to a paid plan, keep **Spend cap** switched on.

## 4. Vercel Firewall

In Vercel, open the project, then **Firewall**.

1. **Attack Challenge Mode:** leave it off normally. Turn it on only during an attack: visitors then get a short browser
   check before the site loads. Turn it off again afterwards.
2. **Rate limit rule**, if your plan offers one:
   1. Open **Rules** and click **Add rule**.
   2. Condition: *Request path starts with `/api/`*.
   3. Action: **Rate limit**, about **120 requests per minute per IP**, responding **429**.
   4. Save and publish. The server has its own per-visitor limits too. This rule stops floods before they reach it.

## 5. Turnstile (free bot check on forms)

The site already has the code. It stays switched off until both keys exist. **Order matters:** do these steps in
sequence. If the Supabase step comes before the server keys, sign-up and log-in stop working.

1. Create a free Cloudflare account, then open **Turnstile** → **Add widget**.
   - Hostname: `quanteraorg.vercel.app`.
   - Widget mode: **Managed**.
   - Copy the **Site Key** and the **Secret Key**.
2. Render → the API service → **Environment**. Add `TURNSTILE_SITE_KEY` (the site key) and `TURNSTILE_SECRET_KEY`
   (the secret key), then save. The server restarts.
3. Check: open the site's contact form and send a test message. It should go through.
4. Supabase → **Authentication** → **Attack Protection** (or **Bot and Abuse Protection**) → enable **CAPTCHA**, choose
   **Turnstile**, paste the **secret key**, save.
5. Check: sign up with a test email address and log in. Both should work.

To switch it off: undo step 4 first, then remove the two keys from Render.

## 6. Approve merges and deploys

Claude sessions open pull requests and run the checks, but nothing is merged or deployed until you type the go-ahead
in the session building it. Each pull request says what changed and how it was tested.

## 7. If the server misbehaves

Every background job on the server can be switched off without a code change:

1. Render → the API service → **Environment**.
2. Add `JOBS_OFF` with a comma-separated list of job names, or `all`. The names are:
   - `quote-warmer`, `sparkline-warmer`, `news-warmer`, `economy-warmer`, `world-private-warmer`;
   - `sec-tickers`, `listed-sweep`, `markets-refresh`;
   - `price-alerts`, `reaction-tracker`, `retention`, `keep-awake`.
3. Save, then remove it again once things are calm.

Visitors' requests keep working with jobs off. Pages may just be a little slower to fill on first load.

## Decisions on record

- **Paper trading stays in the browser.** Practice balances and trades are saved in the browser and in the person's
  own account, not computed on the server. It is practice money, and the leaderboard has database limits (CHECK
  constraints) that reject impossible values.
  - If cheating on the leaderboard ever becomes a real problem, the fix is to compute leaderboard returns on the server.
- **No text messages (SMS)** anywhere on the site.
- **No paid plans** are assumed by any of the work above.
