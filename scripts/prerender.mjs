#!/usr/bin/env node
/**
 * Static generation for the public portfolio layer (bilingual EN/RU).
 *
 * Inputs: the built client bundle (dist/) with the SSR manifest, and the
 * server entry built into .prerender/ (ignored, outside dist).
 *
 * Outputs (into dist/):
 *  - one index.html per public route per locale (six EN + six RU documents);
 *  - one index.md per public HTML document, plus llms.txt;
 *  - a static noindex 404.html;
 *  - sitemap.xml with all 12 canonical URLs and hreflang alternates.
 *
 * Titles/descriptions derive from the routing manifest (titleRu/descriptionRu
 * fields) — single source of truth. Run by `npm run build`; requires no browser.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { SITE, markdownPath, renderMarkdown, renderLlmsTxt } from './machine-content.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = join(root, 'dist')
const ssrDir = join(root, '.prerender')

if (!existsSync(ssrDir)) {
  console.error('prerender: .prerender/ missing — build the SSR entry first')
  process.exit(1)
}

const { renderPublicPage, publicRoutePaths } = await import(
  // pathToFileURL is the canonical Windows-safe file URL; a hand-built
  // 'file://' + path string breaks on spaces and does not satisfy the
  // explicit-globals lint policy for scripts.
  pathToFileURL(join(ssrDir, 'entry-server.js')).href
)

const PERSON_ID = 'https://maxzolotoy.com/#maxim-zolotoy'
const WEBSITE_ID = SITE + '/#website'
// The project ID is exactly the ID already emitted by saypix PR #51/main.
const PROJECT_ID = SITE + '#software-source-code'
const ORDER_CODE_ID = SITE + '/services/order/#software-source-code'
const PERSON_ALIASES = ['Максим Золотой', 'Макс Золотой', 'Maxim Zolotoy', 'Max Zolotoy', 'maxzolotoy', '@max_zolotoy', 'Officialsayp']

/**
 * Page metadata per route and locale. EN/RU copy mirrors the manifest's
 * title/titleRu and description/descriptionRu — checked by check-site.
 */
const ROUTE_META = {
  home: {
    en: {
      title: 'zolotoy.dev — Go backend portfolio',
      description:
        'Maxim Zolotoy’s Go backend engineering portfolio: four service case studies with honest current-vs-target architecture and an interactive demo.',
      ogType: 'website',
    },
    ru: {
      title: 'zolotoy.dev — портфолио Go-бэкендера',
      description:
        'Портфолио Go-бэкенд-инженера Максима Золотого: четыре технических кейса с честным разделением current/target и интерактивным демо.',
      ogType: 'website',
    },
  },
  architecture: {
    en: {
      title: 'System architecture — zolotoy.dev',
      description:
        'Current and target system architecture of the zolotoy.dev Go backend portfolio: service boundaries, data ownership, integration contracts and runtime modes.',
      ogType: 'article',
      articleTitle: 'System architecture — zolotoy.dev',
      articleDescription: 'Current and target architecture of the zolotoy.dev Go backend portfolio.',
    },
    ru: {
      title: 'Архитектура системы — zolotoy.dev',
      description:
        'Текущая и целевая архитектура Go-бэкенд-портфолио zolotoy.dev: границы сервисов, владение данными, интеграционные контракты и режимы рантайма.',
      ogType: 'article',
      articleTitle: 'Архитектура системы — zolotoy.dev',
      articleDescription: 'Текущая и целевая архитектура Go-бэкенд-портфолио zolotoy.dev.',
    },
  },
  order: {
    en: {
      title: 'Order service case study — zolotoy.dev',
      description:
        'Order service case study: HTTP validation and service boundaries today, state machines, idempotency, optimistic concurrency and transactional outbox as the target.',
      ogType: 'article',
      articleTitle: 'Order service case study — zolotoy.dev',
      articleDescription:
        'HTTP validation and service boundaries today; state machines, idempotency, optimistic concurrency and transactional outbox as the target.',
      softwareSourceCode: true,
    },
    ru: {
      title: 'Кейс Order-сервиса — zolotoy.dev',
      description:
        'Кейс Order-сервиса: сегодня — HTTP-валидация и границы сервиса; цель — машина состояний, идемпотентность, оптимистичная конкурентность и transactional outbox.',
      ogType: 'article',
      articleTitle: 'Кейс Order-сервиса — zolotoy.dev',
      articleDescription:
        'Сегодня — HTTP-валидация и границы сервиса; цель — машина состояний, идемпотентность, оптимистичная конкурентность и transactional outbox.',
      softwareSourceCode: true,
    },
  },
  auth: {
    en: {
      title: 'Auth service case study — zolotoy.dev',
      description:
        'Auth service case study: planned Argon2id credentials, rotating refresh sessions, reuse detection, RBAC and rate limiting for the zolotoy.dev Go portfolio.',
      ogType: 'article',
      articleTitle: 'Auth service case study — zolotoy.dev',
      articleDescription:
        'Planned Argon2id credentials, rotating refresh sessions, reuse detection, RBAC and rate limiting.',
    },
    ru: {
      title: 'Кейс Auth-сервиса — zolotoy.dev',
      description:
        'Кейс Auth-сервиса (план): учётные данные Argon2id, ротация refresh-сессий, обнаружение повторного использования, RBAC и rate limiting.',
      ogType: 'article',
      articleTitle: 'Кейс Auth-сервиса — zolotoy.dev',
      articleDescription:
        'План: учётные данные Argon2id, ротация refresh-сессий, обнаружение повторного использования, RBAC и rate limiting.',
    },
  },
  notification: {
    en: {
      title: 'Notification service case study — zolotoy.dev',
      description:
        'Notification service case study: planned at-least-once event processing, durable inbox, retry with backoff and recovery for the zolotoy.dev Go portfolio.',
      ogType: 'article',
      articleTitle: 'Notification service case study — zolotoy.dev',
      articleDescription:
        'Planned at-least-once event processing, durable inbox, retry with backoff and recovery.',
    },
    ru: {
      title: 'Кейс Notification-сервиса — zolotoy.dev',
      description:
        'Кейс Notification-сервиса (план): обработка событий at-least-once, durable inbox, ретраи с backoff и восстановление.',
      ogType: 'article',
      articleTitle: 'Кейс Notification-сервиса — zolotoy.dev',
      articleDescription:
        'План: обработка событий at-least-once, durable inbox, ретраи с backoff и восстановление.',
    },
  },
  shortener: {
    en: {
      title: 'URL shortener case study — zolotoy.dev',
      description:
        'URL shortener case study: planned redirect hot path, Redis cache-aside with bounded fallback, per-instance singleflight and reproducible benchmarks.',
      ogType: 'article',
      articleTitle: 'URL shortener case study — zolotoy.dev',
      articleDescription:
        'Planned redirect hot path, Redis cache-aside with bounded fallback, per-instance singleflight and reproducible benchmarks.',
    },
    ru: {
      title: 'Кейс URL-сокращателя — zolotoy.dev',
      description:
        'Кейс URL-сокращателя (план): redirect hot path, Redis cache-aside с ограниченным фолбэком, per-instance singleflight и воспроизводимые бенчмарки.',
      ogType: 'article',
      articleTitle: 'Кейс URL-сокращателя — zolotoy.dev',
      articleDescription:
        'План: redirect hot path, Redis cache-aside с ограниченным фолбэком, per-instance singleflight и воспроизводимые бенчмарки.',
    },
  },
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (ch) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
    return map[ch] ?? ch
  })
}

/** Serialize JSON-LD with protection against </script> injection. */
function jsonLdScript(value) {
  const json = JSON.stringify(value).replace(/</g, '\\u003c')
  return `<script type="application/ld+json">${json}</script>`
}

/** Read the client SSR manifest to resolve CSS for a page. */
function loadSsrManifest() {
  const manifestPath = join(distDir, '.vite', 'manifest.json')
  if (!existsSync(manifestPath)) return null
  return JSON.parse(readFileSync(manifestPath, 'utf8'))
}

/** Collect the CSS files for a page from the SSR manifest entry closure. */
function cssForEntry(manifest, entryKey) {
  if (!manifest) return []
  const css = new Set()
  const seen = new Set()
  function walk(key) {
    if (seen.has(key)) return
    seen.add(key)
    const entry = manifest[key]
    if (!entry) return
    for (const file of entry.css ?? []) css.add(file)
    for (const imp of entry.imports ?? []) walk(imp)
  }
  walk(entryKey)
  return [...css]
}

const OG_IMAGE = {
  url: 'https://zolotoy.dev/og/portfolio.png',
  width: 1200,
  height: 630,
  alt: {
    en: 'zolotoy.dev — Go backend engineering portfolio by Maxim Zolotoy',
    ru: 'zolotoy.dev — портфолио Go-бэкенд-инженера Максима Золотого',
  },
}

/** hreflang alternates for a pair of documents. */
function hreflangLinks(enPath, ruPath) {
  const enUrl = SITE + (enPath === '/' ? '/' : enPath)
  const ruUrl = SITE + (ruPath === '/' ? '/' : ruPath)
  return [
    `<link rel="alternate" hreflang="en" href="${enUrl}" />`,
    `<link rel="alternate" hreflang="ru" href="${ruUrl}" />`,
    `<link rel="alternate" hreflang="x-default" href="${enUrl}" />`,
  ]
}

/** One identity across both domains; the technical site is not a ProfilePage. */
function portfolioJsonLd(routeId, locale, url) {
  const meta = ROUTE_META[routeId][locale]
  const author = { '@id': PERSON_ID }
  const name = locale === 'ru' ? 'Максим Золотой' : 'Maxim Zolotoy'
  const webpageId = url + '#webpage'
  const graph = [
    {
      '@type': 'Person',
      '@id': PERSON_ID,
      name,
      alternateName: PERSON_ALIASES.filter(alias => alias !== name),
      url: 'https://maxzolotoy.com/',
      // Same verified public profiles as the primary site's Person.
      sameAs: ['https://github.com/Officialsayp', 'https://t.me/max_zolotoy'],
    },
    {
      '@type': 'WebSite',
      '@id': WEBSITE_ID,
      name: 'zolotoy.dev',
      url: SITE + '/',
      inLanguage: ['en', 'ru'],
      author,
      creator: author,
    },
    {
      '@type': 'WebPage',
      '@id': webpageId,
      url,
      name: meta.title,
      description: meta.description,
      inLanguage: locale,
      isPartOf: { '@id': WEBSITE_ID },
      author,
      mainEntity: { '@id': routeId === 'home' ? PROJECT_ID : url + '#article' },
    },
  ]
  if (routeId === 'home') {
    // Identify the existing backend project, without asserting that all
    // planned services are implemented or publicly deployed.
    graph.push({
      '@type': 'SoftwareSourceCode',
      '@id': PROJECT_ID,
      name: 'zolotoy.dev',
      url: SITE,
      codeRepository: 'https://github.com/Officialsayp/zolotoy-dev-backend',
      programmingLanguage: ['Go'],
      author,
    })
  } else {
    graph.push({
      '@type': 'TechArticle',
      '@id': url + '#article',
      headline: meta.articleTitle ?? meta.title,
      description: meta.articleDescription ?? meta.description,
      inLanguage: locale,
      author,
      url,
      mainEntityOfPage: { '@id': webpageId },
      ...(meta.softwareSourceCode ? { about: { '@id': ORDER_CODE_ID } } : {}),
    })
  }
  if (meta.softwareSourceCode) {
    graph.push({
      '@type': 'SoftwareSourceCode',
      '@id': ORDER_CODE_ID,
      name: 'order-service',
      url: 'https://github.com/Officialsayp/zolotoy-dev-backend',
      codeRepository: 'https://github.com/Officialsayp/zolotoy-dev-backend',
      programmingLanguage: 'Go',
      author,
      isPartOf: { '@id': PROJECT_ID },
      description:
        locale === 'ru'
          ? 'Go HTTP-сервис заказов в разработке (POST /orders, GET /orders/{id}), веха Service Layer: валидация и границы сервиса, пока без персистентности.'
          : 'In-development Go order HTTP service (POST /orders, GET /orders/{id}) at the Service Layer milestone: validation and service boundaries, no persistence yet.',
    })
  }
  return { '@context': 'https://schema.org', '@graph': graph }
}

function buildHead(routeId, locale, canonicalPath, alternates) {
  const meta = ROUTE_META[routeId][locale]
  const url = SITE + (canonicalPath === '/' ? '/' : canonicalPath)
  const title = escapeHtml(meta.title)
  const description = escapeHtml(meta.description)
  const jsonLd = portfolioJsonLd(routeId, locale, url)

  const parts = [
    // Pre-paint theme restore (must match THEME_STORAGE_KEY in
    // src/shared/theme/theme-preference.ts): explicit light/dark preferences
    // are applied before the first paint so a saved choice survives reloads
    // without a flash; `system` keeps the CSS prefers-color-scheme behavior.
    `<script>try{var t=localStorage.getItem('zolotoy.dev:theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>`,
    `<meta charset="UTF-8" />`,
    `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`,
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="robots" content="index,follow" />`,
    `<link rel="canonical" href="${url}" />`,
    `<link rel="alternate" type="text/markdown" href="${SITE + markdownPath(canonicalPath)}" />`,
    `<link rel="describedby" href="${SITE}/llms.txt" />`,
    ...alternates,
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:site_name" content="zolotoy.dev" />`,
    `<meta property="og:locale" content="${locale === 'ru' ? 'ru_RU' : 'en_US'}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${OG_IMAGE.url}" />`,
    `<meta property="og:image:width" content="${OG_IMAGE.width}" />`,
    `<meta property="og:image:height" content="${OG_IMAGE.height}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(OG_IMAGE.alt[locale])}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE.url}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(OG_IMAGE.alt[locale])}" />`,
  ]

  parts.push(jsonLdScript(jsonLd))

  return parts
}

/** The EN path of a prerender route (RU paths are prefixed with /ru). */
function enPathOf(path) {
  return path === '/ru/' ? '/' : path.startsWith('/ru/') ? path.slice(3) : path
}

/** Pair each EN path with its RU counterpart for hreflang generation. */
function pathPairs() {
  return publicRoutePaths()
    .filter((p) => !p.startsWith('/ru'))
    .map((en) => ({ en, ru: '/ru' + (en === '/' ? '/' : en) }))
}

async function main() {
  rmSync(join(distDir, '.prerender-out'), { recursive: true, force: true })
  const manifest = loadSsrManifest()

  // The client build template is overwritten by the home document below, so
  // capture the raw placeholder template once before the render loop.
  const rawTemplate = readFileSync(join(distDir, 'index.html'), 'utf8')
  if (rawTemplate.includes('rel="canonical"') || rawTemplate.includes('og:title')) {
    console.error(
      'prerender: dist/index.html already contains prerendered metadata — run a fresh client build first (npm run build-only)',
    )
    process.exit(1)
  }

  const pairs = pathPairs()
  const machinePages = []

  for (const path of publicRoutePaths()) {
    const rendered = await renderPublicPage(path)
    if (rendered === null) {
      console.error(`prerender: failed to render ${path}`)
      process.exit(1)
    }
    const enPath = enPathOf(path)
    const pair = pairs.find((p) => p.en === enPath)
    const alternates = pair ? hreflangLinks(pair.en, pair.ru) : []
    const headParts = buildHead(
      rendered.routeId,
      rendered.locale,
      rendered.canonicalPath ?? path,
      alternates,
    )
    const manifestKey = Object.keys(manifest ?? {}).find(
      (key) => manifest[key]?.isEntry === true && key === 'index.html',
    ) ?? 'index.html'
    const cssFiles = cssForEntry(manifest, manifestKey)
    for (const css of cssFiles) {
      headParts.push(`<link rel="stylesheet" href="/${css}" />`)
    }

    const html = rawTemplate
      .replace('</head>', headParts.join('\n    ') + '\n  </head>')
      .replace('<div id="app"></div>', `<div id="app">${rendered.html}</div>`)
      .replace('<html lang="en">', `<html lang="${rendered.locale}">`)

    const route = rendered.canonicalPath ?? path
    const outFile = join(
      distDir,
      route === '/' ? 'index.html' : route.slice(1).replace(/\/$/, '') + '/index.html',
    )
    mkdirSync(dirname(outFile), { recursive: true })
    writeFileSync(outFile, html)
    writeFileSync(join(dirname(outFile), 'index.md'), renderMarkdown(rendered.html, SITE + route, rendered.locale))
    const meta = ROUTE_META[rendered.routeId][rendered.locale]
    machinePages.push({ path: route, locale: rendered.locale, title: meta.title, description: meta.description })
    console.log(`prerender: ${path} → ${outFile.replace(root + '/', '')}`)
  }

  writeFileSync(join(distDir, 'llms.txt'), renderLlmsTxt(machinePages))

  // Static noindex 404 document (English; unknown paths have no locale).
  const notFoundHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <script>try{var t=localStorage.getItem('zolotoy.dev:theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
    <title>404 — Page not found · zolotoy.dev</title>
    <meta name="robots" content="noindex" />
    <link rel="icon" href="/favicon.ico?v=20260914" sizes="16x16 32x32 48x48" />
  </head>
  <body>
    <div id="app">
      <main style="max-width:640px;margin:12vh auto;padding:0 16px;font-family:system-ui,sans-serif;">
        <h1>404 — Page not found</h1>
        <p>This address does not match a public document or demo route.</p>
        <p><a href="/">Portfolio home</a> · <a href="/demo/">Open the demo</a></p>
      </main>
    </div>
  </body>
</html>
`
  writeFileSync(join(distDir, '404.html'), notFoundHtml)

  // RU 404 document (served by the Worker for unknown /ru/... paths).
  const notFoundRu = `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <script>try{var t=localStorage.getItem('zolotoy.dev:theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
    <title>404 — Страница не найдена · zolotoy.dev</title>
    <meta name="robots" content="noindex" />
    <link rel="icon" href="/favicon.ico?v=20260914" sizes="16x16 32x32 48x48" />
  </head>
  <body>
    <div id="app">
      <main style="max-width:640px;margin:12vh auto;padding:0 16px;font-family:system-ui,sans-serif;">
        <h1>404 — Страница не найдена</h1>
        <p>Этот адрес не соответствует публичному документу или демо-маршруту.</p>
        <p><a href="/ru/">Главная портфолио</a> · <a href="/demo/?lang=ru">Открыть демо</a></p>
      </main>
    </div>
  </body>
</html>
`
  writeFileSync(join(distDir, 'ru', '404.html'), notFoundRu)
  mkdirSync(join(distDir, 'ru'), { recursive: true })
  writeFileSync(join(distDir, 'ru', '404.html'), notFoundRu)

  // Sitemap: all 12 canonical URLs with hreflang alternates; no lastmod.
  const urlEntries = pairs
    .map(({ en, ru }) => {
      const enUrl = SITE + (en === '/' ? '/' : en)
      const ruUrl = SITE + (ru === '/' ? '/' : ru)
      return `  <url>
    <loc>${enUrl}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />
    <xhtml:link rel="alternate" hreflang="ru" href="${ruUrl}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${enUrl}" />
  </url>
  <url>
    <loc>${ruUrl}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />
    <xhtml:link rel="alternate" hreflang="ru" href="${ruUrl}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${enUrl}" />
  </url>`
    })
    .join('\n')
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlEntries}
</urlset>
`
  writeFileSync(join(distDir, 'sitemap.xml'), sitemap)
  console.log('prerender: 404.html + ru/404.html + sitemap.xml (12 URLs) written')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
