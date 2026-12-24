# P:CLO — Cloudflare Pages release candidate

## Source snapshots (2026-12-24)
- `main`: `36847187cd3eaf7536f60e666b2ada89064788d7` (latest catalogs and images at merge time).
- `pclo-preview`: `1926ede53ddcfe2e0527d351ae465ca55b5270af` (P:CLO frontend).
- `production`: `15392f4023138f052ae8c449bd7695fc79176080` (older deployed branch; Pinterest tracking, verification, consultant lists).
- ChatGPT Sites version 18: `ef16147ca387db3c41e09d7393c8b87cda424273`. Its frontend and legacy server are copied into the release without changing the existing Site.

## Pages setup
- Project name: `pclo`
- Production branch: `pclo-cloudflare-release` (use this new candidate, not the old `production` branch)
- Framework preset: None
- Build command: `python3 scripts/build_pages.py`
- Build output directory: `dist`
- Root directory: repository root
- No environment variables needed for the static build. Never place service-role / admin keys in static assets.

The build only stages known public assets. It retains the existing public verification tag, removes the test-only noindex from the built homepage, and leaves the marketing page noindex and token-protected at the API. Confirm the new Admitad property verification tag before submitting. `404.html` prevents misleading SPA fallbacks for missing files.

## Required before promoting as the main application
1. Verify the Pages build and exact assigned hostname. Keep old Site and older Pages project active.
2. Add the new exact origin to the existing scanner/marketing/share Worker by deploying the reviewed `worker/index.mjs` candidate with its current bindings/secret configuration preserved. Existing CORS origins remain allowed. Do not provision replacement KV/D1 or override active configuration. Test read-only `/health`, collection load, short-link creation and retrieval, and permitted store scan. No live Worker deployment was done during candidate preparation.
3. In the existing Supabase project URL configuration, add `https://pclo.pages.dev/` and `https://pclo.pages.dev/?recovery=1` to authorized redirect URLs, and inspect the confirmation email template for its actual redirect query requirements. Keep old preview URL permitted until migration is verified. Test registration/confirmation ( including returning to the original browser), recovery and login against a controlled test account; then update Site URL if appropriate. No database or auth settings changed in preparation.
4. Personal currently uses Supabase `pclo_personal` RPC, not legacy Site `/api/state`. Existing migration files define Supabase cron expiry and confirmation cleanup. Verify scheduled jobs in Supabase; leave old Site maintenance in place until legacy D1/R2 state is audited. Do not copy or expose the legacy /api/maintenance endpoint on Pages.
5. Same-origin browser localStorage is isolated; existing guest favorites/settings and login sessions do not automatically cross hosts. Use existing export/import and sign in again; verify cloud wardrobe persists. Keep old links functional and do not redirect before validation.
6. Test mobile and desktop: catalog, five looks, capsules, favorites, replace/lock, profile, PRO trial and billing page. Actual payments are still test-only (no payment processor). Check public access from the target region and Admitad verification.
7. Ongoing catalog updates run on `main`; release branch includes snapshot above. Set up narrowly scoped, reviewed catalog synchronization from main (without overwriting frontend) before ongoing operation.

## Local verification
Build, asset checks, JS syntax, capsule, personal, stage2, stylist, platform, Tilda, scanner continuation and catalog tests run locally. Existing `test.js` fails on the winter-shirt assertion both on original pclo-preview and this candidate; no algorithm changes were made to hide it. Catalog report reveals some stores have no usable results, also requiring follow-up. Live network/auth/payment behavior is not verified by local tests.
