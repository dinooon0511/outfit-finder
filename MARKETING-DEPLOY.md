# Marketing HQ — deployment

Production frontend: https://outfit-finder-9pu.pages.dev/
Dashboard: /marketing.html
Worker: https://outfit-finder.pleskunindimooon.workers.dev

1. Deploy the latest main branch to the existing outfit-finder Worker, not a new Worker.
2. Ensure the SHARED_LOOKS KV binding points to the existing namespace if one already exists. Never replace an existing namespace with an empty one.
3. Ensure MARKETING_DB is bound to the D1 database outfit-finder-marketing. Current Wrangler supports automatic provisioning; if the build uses an older version, create resources in the dashboard and enter their actual IDs in the configuration.
4. In Worker Settings > Variables and Secrets add MARKETING_ADMIN_TOKEN as a secret, using a long random value (at least 32 characters). Never commit it, put it in a URL, or share it in chat.
5. Redeploy the frontend to Cloudflare Pages. Preserve the Admitad verification code.
6. Open /health on the Worker: shareReady, marketingReady and adminReady must all be true.
7. Test a new short link from Pages, open it in a private window, save the look, and check that older links still open.
8. Opt in to analytics on a test device, generate a look and open a product. Enter the admin secret at /marketing.html and verify actual counts.
9. Publish one authorized test look through HQ, open it in the public collections tab and then remove it.

The marketing tables initialize on first API use. No user-account records are stored in D1. Events are anonymous daily counts, not unique visitors, are opt-in, and use UTC dates. A visit is one browser session (not an individual). Ad blockers and rejected consent reduce coverage. Store click counts do not represent purchases. The admin key is only held in page memory. Public collection data and shared looks are intended for public access. Public collections are empty until explicitly published. Only publish authorized merchant assets.

If storage is unavailable, normal outfit generation and local favorites continue, long share links remain available, and analytics requests fail silently. Do not mark the deployment verified until live checks pass.
