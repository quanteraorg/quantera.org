# Content Security Policy: why `script-src` still allows `'unsafe-inline'`

The site's CSP (in `frontend/vercel.json`) is strict everywhere except one place: `script-src` still contains
`'unsafe-inline'`. Removing it today would break most buttons on the site. This file records exactly why, so the
work can be done step by step, with tests.

## What `'unsafe-inline'` currently allows

1. **Inline event handlers in HTML that the app builds as strings.** `frontend/public/app.js` creates about 150
   `onclick="…"` attributes (plus a few `onchange`, `oninput` and `onmouseenter`). A few more come from
   `src/engage.ts`, `src/experience.ts`, `src/states.ts` and `public/index.html`.
   - A CSP hash or nonce **cannot** allow an inline event handler. Only `'unsafe-hashes'` (with one hash per handler
     text) or `'unsafe-inline'` can.
   - Removing `'unsafe-inline'` therefore means rewriting each handler as `data-` attributes plus one delegated
     `addEventListener` per page.
2. **Inline `<script>` blocks.**
   - `public/index.html` has four: privacy choices, Sentry set-up, the Web Analytics queue, and the analytics loader.
     There is also one JSON-LD block, which CSP doesn't treat as script.
   - Each legal and info page (`about`, `accessibility`, `cookies`, `insights`, `privacy`, `terms`) has one.
   - The server-built search-engine pages (`backend/.../Seo.java`) carry the same small privacy and analytics snippet.
   - These blocks could move to files or get hashes. On their own that gains nothing while the handlers above still
     need `'unsafe-inline'`.

## Sentry

Error reporting loads from `js.sentry-cdn.com` / `browser.sentry-cdn.com`, and its set-up is one of the inline blocks
in `index.html`. When that block moves to a file, keep both hosts in `script-src`. Keep the ingest host in
`connect-src`, or error reports stop arriving.

## The path to removing it

1. Move the inline `<script>` blocks into `/js/*.js` files, or give each a SHA-256 hash in `script-src`. Hashes must be
   recomputed whenever a block changes; the CI smoke test would catch a mismatch as a console CSP error.
2. Replace the inline handlers, page by page, with delegated listeners (`data-act="…"` plus one listener on the page
   root). Interaction tests (`frontend/tests/interact.mjs`) already click every button on every page, so a missed
   handler shows up as a failing click.
3. Ship `Content-Security-Policy-Report-Only` without `'unsafe-inline'` for a week, alongside the real policy. Check
   the browser console in the tests for violations.
4. Only then remove `'unsafe-inline'` from the real `script-src`.

`style-src 'unsafe-inline'` is a separate, lower-risk item: inline styles can't run code. It stays for now.
