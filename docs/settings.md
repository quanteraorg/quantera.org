# Settings page

`#/settings` has a grouped menu on the left and one section at a time on the right. Each section has its own address
(`#/settings/appearance`), so it can be linked and Back works. Up to 900 px wide, `#/settings` is the list of sections
and each section opens on its own with an "All settings" link.

`frontend/src/settings.ts` arranges the panels that `PAGES.settings` in `public/app.js` and other modules render. It
doesn't rebuild them. **The theme, experience, order review, avatar and candle color handlers are attached to app.js's
`.st` element, so that element must stay the parent of the panels.** An earlier version replaced it with a copy, and
those controls silently stopped working. `tests/interact.mjs` now checks that each choice is saved.

| Group | Section | Contents |
|---|---|---|
| Account | Profile | Sign-in state, display name, avatar, leaderboard nickname |
| Preferences | Appearance | Theme, reduce motion, 3D effects, Academy sounds, install the app |
| | Experience | Student / Professional, learning or research preferences, daily goal |
| | Charts and trading | Candle colors, indicator reset, review orders before placing |
| Notifications | Price alerts | The alerts you've set (remove them here), notifications on this device |
| | Updates | Dashboard notices by type, new research by email |
| Privacy and security | Privacy and data | Statistics and Google Analytics choices, download, delete account |
| | Security | Password, log out, sign out everywhere |
| Support | Help and feedback | Feedback form, report a number, email, common questions |
| | About and legal | About, founders, data sources and methodology, legal pages |

Old addresses (`look`, `trade`, `notify`, `lb`...) still open the right section.

## Not offered, because nothing is behind it yet

- **Market preferences** (home market, display currency): no page reads such a setting.
- **Product announcements**: none are sent.
- **Two-step verification**: not built.
- **List of signed-in devices**: Supabase Auth has no endpoint for it with the publishable key; it would need the
  service-role key on the server.

## Preferences stored by this page

In localStorage, and synced to the account like other settings.

- `q_rmo` (Reduce motion): `1` adds `html.q-rm`, which stops CSS animations and transitions and sets the motion tokens
  to 0. The device's `prefers-reduced-motion` setting applies either way.
- `q_3d` (3D effects): `0` adds `html.q-no3d`, which removes hover lift and magnetic buttons.
- `q_snd` (Sounds): off by default.

## Security: what the browser can and can't do

- **Change password:** `PUT /auth/v1/user` with the user's token.
- **Sign out everywhere:** `POST /auth/v1/logout?scope=global` with the user's token. Two-step confirm; signs out this
  browser too.
- **Delete account:** the existing confirm dialog (type DELETE) and request to `/api/account/delete`.
