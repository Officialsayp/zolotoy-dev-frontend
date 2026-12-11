# Архитектура портфолио — zolotoy.dev

[English](PORTFOLIO_ARCHITECTURE.md) · **Русский**

> Русский перевод исходного документа; технические идентификаторы, команды и ограничения сохранены.

Документ владеет архитектурой public/demo продукта frontend. При расхождениях заменяет прежние topology/SEO утверждения MASTER_FRONTEND_PLAN.md; domain constraints, API-contract rules и TBD register master plan остаются авторитетными для контрактов.

## Архитектура продукта

Один репозиторий, одно развёртывание (исторический план Cloudflare Workers + static assets; текущий production Nginx описан в [deployment](../deployment/NGINX.ru.md)):

1. **Public portfolio layer** — шесть statically generated indexable документов:

   | Route | Документ |
   | --- | --- |
   | / | Главная |
   | /architecture/ | Архитектура системы |
   | /services/order/ | Order case study |
   | /services/auth/ | Auth case study |
   | /services/notification/ | Notification case study |
   | /services/url-shortener/ | URL shortener case study |

   Build-time native Vite SSR (vue/server-renderer) через src/portfolio/entry-server.ts → scripts/prerender.mjs. Нет runtime SSR, Nuxt, SSG framework. Public navigation — обычные anchors (полная навигация документа, без второго Vue Router).

2. **Interactive demo SPA** — существующее Vue-приложение /demo/ (createWebHistory('/demo/'), internal paths unchanged). Все четыре модуля, MSW, TanStack Query, Pinia session/theme и fail-closed mock boundary сохраняют поведение.

src/shared/routing/site-routes.ts — pure routing manifest: public paths, demo patterns, legacy namespaces и derived helpers. Demo router, Edge Worker и build tooling читают один manifest.

## Единый источник контента

src/content/** — типизированный слой: service cases, claims, evidence, roadmap, architecture. Карточки главной, case studies, metadata, JSON-LD и sitemap производны от него.

- implementationStatus: planned | in-development | implemented (факт backend).
- demoMode: mock | mixed | live (только видимый demo flow).
- runtime: not-deployed | local | public-demo (доступность backend).
- Claim categories: current (подтверждено кодом), target (план/spec), measured (воспроизводимый artifact). Изначально measurements пусты; не выдумывать benchmarks/coverage.

## Локализация EN/RU

Статические шесть EN в root paths и шесть RU в /ru/... — 12 indexable документов с canonical, hreflang en/ru/x-default и bilingual sitemap.
src/shared/i18n/ владеет strict Locale, dictionaries (EN source, RU parity unit test) и demo locale store (?lang= → zolotoy.locale → EN).
Typed content содержит { en, ru } рядом с неизменными техническими данными (IDs, evidence paths, revisions). Даты/числа — locale-aware Intl, protocol values и code identifiers не переводятся.
Неизвестные /ru/... отдают русский 404; demo noindex в обоих языках.

## Build pipeline

npm run build:

1. vue-tsc --build (type-check);
2. client build (index.html public template, demo/index.html);
3. SSR entry build в .prerender/ (ignored, вне dist);
4. scripts/prerender.mjs — рендер шести public documents, 404.html (static noindex), sitemap.xml (ровно шесть canonical URLs, без lastmod — исходное описание до расширения локализации);
5. scripts/check-site.mjs — built-output invariants (npm run check).

Page CSS определяется из Vite build manifest (SSR manifest closure) и включается как <link> до hydration. Metadata, OG/Twitter и JSON-LD создаются по route из manifest + content layer.
OG image public/og/portfolio.png 1200×630 — committed source asset. Перегенерировать осознанно npm run og:generate (Playwright Chromium); normal build не запускает browser.

## Cloudflare routing (reference)

wrangler.jsonc сохраняет main: ./src/edge/worker.ts, assets.directory: ./dist, assets.binding: ASSETS, **selective run_worker_first**:

```
/demo, /demo/*, /orders, /orders/*, /auth, /auth/*,
/notifications, /notifications/*, /shortener, /shortener/*
```

Обоснование (проверено local Wrangler):

- Шесть prerendered public documents обслуживаются нативно html_handling: "auto-trailing-slash" — без Worker invocation и redirect chains.
- Unknown public paths и missing assets попадают в not_found_handling: "404-page" → dist/404.html с HTTP 404.
- Только demo и legacy namespaces требуют Worker logic: demo shell с X-Robots-Tag: noindex,follow, legacy 308, unknown demo-pattern 404. Fingerprinted assets не вызывают Worker.

Worker src/edge/worker.ts, document GET/HEAD only: legacy 308 (полные segments, query/encoded segments preserved), demo shell для известных patterns, passthrough реальных static files /demo/ (mockServiceWorker.js), настоящие 404 для неизвестных patterns/non-GET/HEAD. Нет API proxy, runtime HTML, external fetches.

## Demo compatibility

- MSW worker перенесён в public/demo/mockServiceWorker.js (scope /demo/); msw:init пишет туда.
- src/shared/browser/retire-legacy-mock-worker.ts unregister только известной legacy root-scoped /mockServiceWorker.js registration (exact same-origin URL). Вызывается demo bootstrap и public client entry; без reload loop/storage clearing.
- Demo остаётся noindex,follow после hydration (updateRobotsMeta больше не исключает overview).
- Login redirect targets нормализуются normalizeDemoRedirectTarget (guards.ts): снимает один /demo prefix, ограничивает внутренними patterns, отклоняет external/protocol-relative URLs, backslash tricks и login/register loops. Не создаёт /demo/demo/.
- Runtime badge показывает Data source: Mock / Data source: Live API; network health отдельно.

## Локальная проверка

- npm run dev — dev server mock mode, site plugin рендерит public documents через ssrLoadModule (только dev).
- npm run build — type-check + client + SSR build + prerender + checks.
- npm run preview — production-like wrangler dev над built Worker/dist (не vite preview, который не проверяет Worker routing).
- E2E npm run test:e2e против wrangler dev.

Локальный workerd из wrangler может отставать от compatibility_date в wrangler.jsonc; dev/E2E pin supported date. Cloudflare production runtime учитывает заданную дату, deploys не затронуты.

## Развёртывание

npm run deploy / npm run deploy:preview — явные внешние публикации, не часть verification. CI .github/workflows/verify.yml запускает lint, unit, full build и E2E без deployment side effects в описанном исходном контексте. Действующий Selectel pipeline описан отдельно.

## Обновление контента/статуса

1. Обновить service record в src/content/services/*.ts (claims + evidence).
2. Обновить src/content/roadmap.ts при изменении milestone state.
3. Metadata scripts/prerender.mjs только при смене title/description (route URLs из site-routes.ts).
4. npm run build; check-site отклоняет нарушенные invariants.
5. Не менять статус обратно-несовместимо без доказательств; planned services не получают source/OpenAPI/observability links до наличия backend implementation.
