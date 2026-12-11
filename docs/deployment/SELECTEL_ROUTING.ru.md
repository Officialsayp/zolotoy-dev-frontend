# Контракт маршрутизации Selectel staging

[English](SELECTEL_ROUTING.md) · **Русский**

> Перевод исходного документа; технические идентификаторы и границы контракта сохранены.

> **2026-12-09:** одобрен вывод public staging. Это исторический route contract и isolated fixtures, не инструкция возрождения live staging. [Retirement](SELECTEL_STAGING.ru.md).

Reference: built src/edge/worker.ts + wrangler.jsonc, Cloudflare ASSETS, локально Wrangler. Caddy сохраняет route/body/MIME/cache contract ниже. Конечный corpus регрессий, не тождество всех malformed requests/transport.

На исходном этапе Cloudflare production неизменен. Staging origin.zolotoy.dev; каждый ответ включая redirects/errors содержит X-Robots-Tag: noindex,nofollow. HTML сохраняет production canonical/hreflang. Header строже indexable portfolio или noindex,follow demo.

## Маршрутизация и приоритет

| Класс запроса | Reference behavior |
| --- | --- |
| `/`, `/architecture/`, `/services/{order,auth,notification,url-shortener}/` и шесть `/ru/` | 200 exact prerendered HTML page/locale |
| Public без slash, `.html`, `/index`, `/index.html` | 307 canonical trailing slash; /index и /index.html → / |
| Public `.html/`, `/index.html/` | Genuine 404, не aliases |
| `/demo`, exact `/demo/index.html` | 308 → /demo/, query retained |
| `/demo.html` | ASSETS alias 307 → /demo/ |
| Demo whitelist DEMO_ROUTE_PATTERNS | 200 demo/index.html, не unrestricted SPA fallback |
| `/demo/index`, `/demo/index/`, `/demo//index`, `/demo//index.html` | 200 shell через ASSETS, compatibility aliases beyond router whitelist |
| `/demo/mockServiceWorker.js` | Реальный JS, scope /demo/, не portfolio HTML |
| Unknown /demo/* incl missing files | 404 plain text Not found |
| Valid legacy /orders,/auth,/notifications,/shortener | 308 соответствующий /demo/..., raw ID encoding/query retained |
| Invalid legacy, unknown public, missing root asset | 404 EN HTML, без успешного shell fallback |
| Unknown /ru/* incl /ru/assets/missing.js | 404 RU HTML nearest error doc |
| `/404`, `/ru/404` | 200 error doc, .html,/ ,/index,/index.html aliases 307 |
| Existing static incl /.vite/manifest.json | 200 same bytes; manifest public Cloudflare too |
| HEAD | GET status/routing, empty body |
| POST/OPTIONS | 405; Worker Method not allowed, native empty body |

Worker matches raw paths до ASSETS normalization. Demo matcher игнорирует empty segments, repeated slashes допустимы. Param one nonempty raw segment: /demo/orders/a.js и /demo/orders/a%2Fb valid. Literal names остаются encoded: /demo/%6frders/123, /demo/auth/log%69n →404. Notification ID также /demo/notifications/events.

Legacy redirects remove exactly one trailing slash nested, other separators retained: /orders///123/// → /demo/orders///123//. /auth/%6cogin fails raw pattern, native307 /auth/login затем legacy308.

Вне Worker ASSETS decodes valid percent encoding и collapses repeated slashes: /%61rchitecture/→/architecture/, /no%2Fsuch→/no/such→404. Encoded roots не match raw run_worker_first: /%6frders/a%2Fb→/orders/a/b. Caddy raw original URI для Worker matching, потом native normalization.

## Cache и HTTP

Исторически no _headers override. Normal static incl fingerprinted JS/CSS/worker: Cache-Control: public, max-age=0, must-revalidate. Immutable отдельно. Native public/static omit header при Authorization/Range. ASSETS ignores Range, full200. Own ETag→304. Demo Worker новый ASSETS request URL drops incoming headers: shell/service worker default cache/full200 для этих случаев.

ETag/date/server/transfer/compression/header order implementation-specific. Сравнение own ETag revalidation, не literal values. MIME ignores charset formatting, accepts application/javascript/text/javascript и image/x-icon/image/vnd.microsoft.icon. Assert body/default cache/status/redirect path-query/HEAD empty. Redirect absolute/relative, same serving origin. Caddy omits Content-Type on304, Cloudflare repeats; allowed difference без representation. Other statuses MIME equality.

Sitemap Content-Type: application/xml, Worker both macOS/Linux. Linux MIME otherwise text/xml, caught before upload. Missing XML и /sitemap.xml/ HTML404. Verify Selectel routing PR workflow Linux HTTP/TLS for routing changes before deploy.

 /_health intentional staging GET/HEAD200, ok, no-store. HTTP listener308 exact HTTPS host path/query. Fixtures не certificate issuance/real VPS/ownership/activation. Malformed escapes, invalid UTF-8, parser rejection, arbitrary conditionals, transport range/compression outside corpus.

## Запуск corpus

После normal mock build:

```sh
node scripts/check-selectel.mjs
```

Pinned local Caddy CADDY_BIN/default scripts/selectel-servers.mjs. Isolated loopback Wrangler/Caddy same dist; public/aliases/demo patterns/legacy/negative encoded/static/GET HEAD/method/cache/health/HTTP upgrades. Assert expected + differential, matching bug not silently pass. Children stopped finally, no service/DNS/deploy/trust changes. test-results/selectel-routing.json, failure nonzero.

[Cloudflare HTML handling](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/), [ASSETS](https://developers.cloudflare.com/workers/static-assets/binding/), [headers](https://developers.cloudflare.com/workers/static-assets/headers/). Checked-in runtime/HTTP evidence supersede examples; native aliases307 not Worker308.
