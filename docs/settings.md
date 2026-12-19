# Settings page (Remap Phase 3)

`#/settings` shows two panes: a pill menu on the left and grouped sections on the right. `frontend/src/settings.ts`
rearranges the panels that `PAGES.settings` in `public/app.js` and other modules already render. It doesn't rebuild
them, so export, delete account, password change, alerts, chart and trading settings keep their own code and behaviour.

| Section | Contents |
|---|---|
| Profile | Name, avatar, leaderboard nickname |
| Appearance | Theme, Student/Professional, install, **Motion and effects** (new), Sounds |
| Charts and trading | Chart and trading panels, unchanged |
| Notifications | Price alert notifications, unchanged |
| Privacy and data | Download your data, the privacy choice, **Delete account** in its own card |
| Security | Password change, log out, **Sign out everywhere** (new) |
| About and legal | Links only: About, Privacy, Cookies, Terms, Accessibility |

## New preferences

These are stored in localStorage and synced to the account like other settings.

- `q_rmo` (Reduce motion): `1` adds `html.q-rm`, which stops CSS animations and transitions and sets the motion
  tokens to 0. The device's `prefers-reduced-motion` setting still applies either way.
- `q_3d` (3D effects): `0` adds `html.q-no3d`, which removes hover lift and magnetic buttons. The Phase 4 landing
  scene reads it through `effects3d()`.
- `q_snd` (Sounds): now **off by default**. It plays only when it's been switched on.

## Security: what the browser can and can't do

The site talks to Supabase Auth from the browser with the publishable key only.

- **Change password:** `PUT /auth/v1/user` with the user's token (the existing flow, moved here).
- **Sign out everywhere:** `POST /auth/v1/logout?scope=global` with the user's token. This revokes every refresh
  token for the user. It has a two-step confirm and signs out this browser too.
- **List active sessions:** left out. Supabase Auth has no endpoint for listing a user's sessions with the
  publishable key; it would need the service-role key on the server.

## Destructive actions

Delete account keeps its existing confirm dialog (type DELETE) and its existing request to `/api/account/delete`.
Only its position on the page changed.
