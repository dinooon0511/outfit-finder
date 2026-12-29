# P:CLO — security & private photo storage
Production project: pclo.pages.dev / Supabase style-os0511.

## Rollout
- Private bucket `pclo-photos` (1 MiB/file; JPEG/PNG/WebP; 420 objects and conservative 24 MiB/account). No public URL, no client overwrite or deletion. References are account-relative SHA-256 names.
- On the next active account load or save, upload existing inline photos first, verify references with the database, and write the new payload transactionally using revision checks. Failures leave the original JSON untouched. Do not remove legacy inline data before a successful upload + save. Older inactive accounts migrate after renewal.
- Downloads are user-authenticated, lazy for wardrobe tiles, memory-only blob URLs, cleared on account switch/expiry. No cross-account URLs. New photos compressed while retaining existing 768 px max; old photos transferred without recompression.
- DB validates owner, version, shape, reference existence; 20 successful writes/account/min. Test renewal limited to one year ahead. **Real payments are not connected.** Before billing launch, disable test renewal and issue subscription entitlement only from verified payment webhooks.
- Old empty public tables retained but browser grants revoked. Confirmation-transfer UID index.
- Edge cleanup runs every 15 min, tombstones and row locks prevent reuse of claimed objects. Orphans older than 24h, and expired account photos after the existing 14d grace, are deleted through Storage API only. No secrets in code; Vault-generated token.
- Pages CSP hashes computed from actual built inline scripts (no script unsafe-inline/eval); restrictive headers and explicit external destinations. Existing inline CSS retained. Creator model CDN remains allowed.
- Worker: aggregate scan cap plus route-specific abuse budgets (write 20/min, expensive scan 60/min, browser 12/min per IP/Cloudflare location); GET shares limited; cached batch responses skip extra expensive budget. New bindings must exist on deployed Worker; check /health limitsReady. Not a global DDoS guarantee. 
- Turnstile frontend prepared; no test site key. Create managed Cloudflare widget for pclo.pages.dev, set **public** site key in Pages env PCLO_TURNSTILE_SITE_KEY, build & verify, then enable Supabase Auth CAPTCHA with **secret** key in dashboard. Keep secrets out of repo. Test sign-up, login, reset and resend in preview before enabling.
- GitHub production branch: require platform CI; disallow force pushes/deletion, protect admin account with MFA/passkeys, protect deployment credentials, retain emergency rollback. GitHub admin access required to activate.
- Monitoring task: daily aggregate DB/storage quota + cron health + Cloudflare public health; account dashboard metrics need authorized access.

## Backup (not yet a running external backup)
Use a trusted private host with disk encryption, PostgreSQL 17 pg_dump or compatible newer client, age, Python 3 and tar. Set these env variables locally using a secret manager: PCLO_DATABASE_URL (session or direct SSL connection), PCLO_SUPABASE_URL, PCLO_SUPABASE_SERVICE_KEY, PCLO_BACKUP_AGE_RECIPIENT (public key only), PCLO_BACKUP_DIR (private dedicated directory mode 700 on a **separate** storage destination). Run `python3 scripts/backup_pclo.py`. Never save the key, dump, credentials, or photos to this public repository. Script encrypts database and object files in a single archive; temporary files have access restricted to the trusted host. A backup may contain credentials and personal information. Schedule daily, set short explicit retention consistent with privacy disclosures, monitor success, and test restore in isolated infrastructure. Supabase-native database backups do not contain actual Storage files; export both. For production upgrades use Pro daily database backups in addition to independent encrypted copies. Verify restoration of auth schema, application grants/migrations, and photo objects using official Storage API; do not insert/delete storage.objects metadata directly.

## QA
- Synthetic accounts created for live storage test then deleted: owner upload/download & valid ref save; foreign read/upload/ref/delete and anonymous read denied. No real user data accessed in test.
- SQL transaction verified owner RPC, foreign owner denial, inaccessible legacy and maintenance functions. Cleanup invocation returned HTTP 200.
- Node scanner, Tilda, pagination, outfit, capsule, stylist, photo migration and Worker budget tests.
