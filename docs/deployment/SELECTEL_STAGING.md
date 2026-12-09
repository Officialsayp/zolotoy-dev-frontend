# Selectel staging retirement

**Decision 2026-12-09:** retire the dedicated public mock staging environment at
`origin.zolotoy.dev`. Production is independent: `zolotoy.dev` uses its own
deployment identity, release root, exact-artifact pipeline and rollback.
The last successful staging publication was 2026-10-18 (run 39130464671).

This change removes the manual remote staging workflow and its client/server
activation scripts and tests. The production pipeline, local Caddy/Worker/Nginx
fixtures, shared artifact packager and embedded smoke script remain supported.
Some fixture names still say staging; those tests bind loopback and do not require
the public staging host. Do not remove them merely because the public environment
is retired.

## Operational retirement (separate authorized host transaction)

1. Wait for this change and its CI to pass and merge. Confirm no staging
   publication is in flight. Preserve the final staging release and operational
   metadata in a root-only recovery archive. Retain normal production backups.
2. On the existing VPS, identify exact staging HTTP/HTTPS virtual hosts, the
   separate `zolotoydeploy` key/account, staging directory and standalone
   Certbot certificate. Verify no dependencies from production, recovery,
   shared backup or pruning. Review the infrastructure repository recovery rules.
3. Disable only the staging virtual hosts and SSH authorization, validate
   `nginx -t`, reload gracefully, then verify both production sites and
   `origin.maxzolotoy.com`. Guard against unmatched SNI serving another site.
4. Remove only the staging DNS record; preserve apex, mail and verification
   records. Remove the staging certificate through Certbot after no live Nginx
   config references it. Quarantine the staging tree and account data outside
   the web root before any irreversible deletion.
5. Disable/remove the now-unused GitHub Environment `selectel-staging` and
   dedicated credentials after host access is revoked. Do not change
   `selectel-production` or its secrets.
6. Verify public DNS, production release identity, Markdown/SEO, TLS,
   backup/restore and the absence of the staging service. Record evidence in
   the infrastructure runbook. Do not treat this repository change as proof
   that the live host or DNS has already been retired.

Historical deployment instructions remain in
[the pre-retirement revision](https://github.com/Officialsayp/zolotoy-dev-frontend/blob/329c4635869c8c94cc7aa2a1503a4e18c36866cf/docs/deployment/SELECTEL_STAGING.md).
They must not be executed against the live VPS after retirement.
