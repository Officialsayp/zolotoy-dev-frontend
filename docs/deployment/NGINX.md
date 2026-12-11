# Nginx routing and deployment contract

The Nginx profile is in `deploy/nginx/zolotoy-routes.conf` and
`deploy/nginx/zolotoy-routes.js`. Production uses `zolotoy.dev`. Historical staging hostname handling remains
in the shared router for isolated CI fixtures, not as a required public deployment. Nginx serves the files; njs preserves raw demo/legacy
matching, public canonical redirects, and short error responses. The headers-more
module removes demo request conditionals to preserve the existing Worker behavior.
Keep the router compatible with the deployed njs engine: njs 0.9.4 does not
support optional catch bindings or `for...of`. Node syntax checks alone are not
a substitute for loading the module with Nginx.

The administrator installs both files byte-for-byte as root-owned, non-writable
by group/others files in `/etc/nginx/`. Each HTTPS server includes
`/etc/nginx/zolotoy-routes.conf` and supplies its own `root`, `server_name`, TLS,
and listen directives. Production root is
`/var/www/zolotoy-dev-production/current`. Do not recreate the retired staging
root or public origin virtual host during recovery. The wrapper and certificates remain
administrator-managed. Do not expose private certificate keys to deploy users.

Required Ubuntu packages are `nginx`, `libnginx-mod-http-js`, and
`libnginx-mod-http-headers-more-filter`. After changing the installed profile,
the administrator runs `nginx -t`, isolated routing tests, and an authorized
reload. Copying a profile alone does not prove it is active. A routing change requires the reviewed repository profile to match the live
files. The legacy remote staging SSH transaction is no longer an operational
publication path; production retains its independent exact-artifact transaction.

The production deployment helper is web-server independent; it continues using
the same site root and endpoint contracts. Historical Caddy profiles and their
differential/browser checks remain as a reference; those checks alone do not
verify Nginx. `verify-nginx.yml` adds distribution Nginx/njs syntax validation and
release transaction tests. It does not yet replace the Caddy browser fixture or
provide the complete Worker-versus-Nginx HTTP corpus in CI.

Local checks:

```bash
bash -n scripts/selectel/deploy-production.sh scripts/check-nginx.sh
python3 -B -m unittest discover -s scripts/selectel -p 'test_*.py' -v
bash scripts/check-nginx.sh  # Linux with the three packages installed
```

This repository change does not install files, deploy releases, or publish a PR.
Live migration evidence and rollback instructions are maintained in the separate
infrastructure migration report. Check live state before operational actions.

## Markdown and llms.txt (coordinated with saypix PR #51)

The build adds `/llms.txt` and twelve locale-specific `index.md` files at the public HTML routes. The exact public-path whitelist routes these files to `@zd_markdown` with UTF-8 `text/markdown` and an HTTP `Link: <canonical HTML URL>; rel="canonical"`. Existing HTML, aliases, demo/noindex, TLS, caching and the local fixture's noindex policy are unchanged. The Worker and historical Caddy reference have matching Markdown contracts.

**Release gate:** content deployment does not install the Nginx files. Before merging a PR that changes these profiles, confirm the exact current host configuration and backup; install the two reviewed profiles together using the administrator's established migration/reload procedure, verify `nginx -t`, and reload only if valid. Do not copy the saypix routing profile into zolotoy.dev or change TLS/listener/ACME configuration. If live verification is unavailable, keep the PR open.

After content publication, verify the production release identity and public host. For example:

```sh
curl -fsSI https://zolotoy.dev/llms.txt
curl -fsSI https://zolotoy.dev/index.md
curl -fsSI https://zolotoy.dev/ru/services/order/index.md
curl -fsSI -H 'Accept: text/markdown' https://zolotoy.dev/ru/
```

Expect 200 and text/plain for llms.txt; text/markdown with charset and the locale-specific canonical Link for Markdown; text/html for canonical HTML even when the request prefers Markdown. The isolated staging-host fixture must remain noindex,nofollow; it does not require public DNS. Confirm all 12 Markdown documents and their exact contents, missing resource 404s, and unchanged /_health, /_release, demo and sitemap before declaring the audit findings resolved.

## Baseline security response headers (C3)

The production HTTPS Nginx profile sets exactly one value for each of
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: strict-origin-when-cross-origin` and
`Permissions-Policy: camera=(), microphone=(), geolocation=()` using the
existing headers-more module at server scope. This covers public documents,
assets, demo/MSW, operational endpoints, redirects and native/njs error
responses in the included HTTPS server, including 304 and 416. The previous
416-only njs nosniff assignment is removed. No CSP, HSTS, CORS or HTTP wrapper
change is introduced. Frame embedding of the site is intentionally denied;
same-origin demo routing and MSW remain supported.

The Worker and historical Caddy profile remain routing/body/MIME/cache
reference fixtures; these four production-origin hardening headers are an
intentional additional Nginx policy, not a change to the reference routing
contract or a reason to reactivate staging. Isolated Nginx tests assert raw
header cardinality and values, GET/HEAD Markdown, redirect, error, conditional,
range, health, release and demo worker behavior. Existing Worker/Caddy E2E and
differential checks must still pass.

As above, validate the reviewed two-file profile in an isolated fixture and
on the real wrapper, install together with a root-only backup and automatic
rollback, verify exact bytes and all live routes, and only then merge the PR.
The content deployment does not install these files.

**2026-12-12 MSK, HSTS stage 1:** production HTTPS now sends `max-age=604800` after successful controlled certificate renewal. No `includeSubDomains` or `preload`; HTTP/ACME is unchanged. Observe for seven days before the next approved increase. Fully unattended issuance remains a separate future observation. See the [operational acceptance index](https://github.com/Officialsayp/zolotoy-dev-infra/blob/main/docs/runbooks/operational-acceptance.md).
