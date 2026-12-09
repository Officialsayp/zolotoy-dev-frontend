#!/usr/bin/env node
/**
 * Built-output invariants for the static portfolio layer (npm run check).
 * Validates the 12 prerendered documents (six EN + six RU), 404 documents and
 * the bilingual sitemap — without a browser.
 */
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderMarkdown, markdownPath } from './machine-content.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = resolve(root, 'dist')

let failures = 0
function check(condition, message) {
  if (!condition) {
    console.error(`FAIL: ${message}`)
    failures += 1
  }
}

const PUBLIC_ROUTES = [
  { path: '/', file: 'index.html', routeId: 'home' },
  { path: '/architecture/', file: 'architecture/index.html', routeId: 'architecture' },
  { path: '/services/order/', file: 'services/order/index.html', routeId: 'order' },
  { path: '/services/auth/', file: 'services/auth/index.html', routeId: 'auth' },
  { path: '/services/notification/', file: 'services/notification/index.html', routeId: 'notification' },
  { path: '/services/url-shortener/', file: 'services/url-shortener/index.html', routeId: 'shortener' },
]

const CANONICALS = {
  home: 'https://zolotoy.dev/',
  architecture: 'https://zolotoy.dev/architecture/',
  order: 'https://zolotoy.dev/services/order/',
  auth: 'https://zolotoy.dev/services/auth/',
  notification: 'https://zolotoy.dev/services/notification/',
  shortener: 'https://zolotoy.dev/services/url-shortener/',
}

/** Distinct title/description per document — no cross-document duplicates. */
const seenTitles = new Map()
const seenDescriptions = new Map()

function metaContent(html, name, attribute = 'name') {
  const m = html.match(
    new RegExp(`<meta ${attribute}="${name}" content="([^"]*)"`, 'i'),
  )
  return m ? m[1] : null
}

function jsonLdBlocks(html) {
  const blocks = []
  const re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g
  for (const m of html.matchAll(re)) {
    try {
      blocks.push(JSON.parse(m[1].replace(/\\u003c/g, '<')))
    } catch {
      blocks.push(null)
    }
  }
  return blocks
}

function stripTags(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
}

/**
 * Extract the visible text of one markup fragment. This is a build-check
 * heuristic, NOT HTML sanitization — the input is our own prerendered output
 * and the result is never rendered. Tag-like spans (`<` + non-`>` + `>`) are
 * removed repeatedly until a fixed point, so a single pass can never leave
 * residue on nested or malformed markup ('<<b>x</b>>' -> '<x>'):
 * every non-final iteration strictly shortens the string (each match consumes
 * at least '<' + one char + '>'), so the loop terminates in at most
 * length/3 iterations.
 */
function extractText(markup) {
  let text = markup
  for (;;) {
    const next = text.replace(/<[^>]+>/g, '')
    if (next === text) return text.trim()
    text = next
  }
}

function pageHasText(html, text) {
  return stripTags(html).includes(text)
}

function checkPage(route, locale) {
  const file = locale === 'ru' ? join('ru', route.file) : route.file
  const urlPath = locale === 'ru' ? '/ru' + (route.path === '/' ? '/' : route.path) : route.path
  const filePath = join(distDir, file)
  if (!existsSync(filePath)) {
    check(false, `${urlPath}: document exists`)
    return null
  }
  const html = readFileSync(filePath, 'utf8')
  const canonical =
    locale === 'ru'
      ? 'https://zolotoy.dev/ru' + (route.path === '/' ? '/' : route.path)
      : CANONICALS[route.routeId]

  // html lang matches the locale.
  check(
    html.includes(`<html lang="${locale}">`),
    `${urlPath}: <html lang="${locale}">`,
  )

  // Exactly one meaningful H1 in the rendered app body.
  const bodyStart = html.indexOf('<div id="app">')
  const body = bodyStart >= 0 ? html.slice(bodyStart) : html
  const h1s = [...body.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) =>
    extractText(m[1]),
  )
  check(h1s.length === 1, `${urlPath}: exactly one H1 (found ${h1s.length})`)
  check(h1s.length > 0 && h1s[0].length > 3, `${urlPath}: H1 is meaningful`)
  // Real headings never carry raw angle brackets (text is HTML-escaped), so
  // any residue after tag extraction means a malformed H1 in our own output.
  check(
    h1s.every((t) => !/[<>]/.test(t)),
    `${urlPath}: H1 text has no raw markup residue`,
  )

  // Unique title/description across ALL 12 documents.
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1]
  check(!!title && title.length > 10, `${urlPath}: title present`)
  if (title) {
    check(!seenTitles.has(title), `${urlPath}: title unique (duplicate of ${seenTitles.get(title) ?? '?'})`)
    seenTitles.set(title, urlPath)
  }
  const description = metaContent(html, 'description')
  check(!!description && description.length > 30, `${urlPath}: meta description present`)
  if (description) {
    check(
      !seenDescriptions.has(description),
      `${urlPath}: description unique (duplicate of ${seenDescriptions.get(description) ?? '?'})`,
    )
    seenDescriptions.set(description, urlPath)
  }

  // Canonical self-reference.
  const canonicalEl = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1]
  check(
    canonicalEl === canonical,
    `${urlPath}: canonical is ${canonical} (got ${canonicalEl})`,
  )

  // hreflang trio points at both locale variants + x-default → EN.
  check(html.includes(`hreflang="en"`), `${urlPath}: hreflang en`)
  check(html.includes(`hreflang="ru"`), `${urlPath}: hreflang ru`)
  check(html.includes(`hreflang="x-default"`), `${urlPath}: hreflang x-default`)
  check(
    html.includes(`hreflang="x-default" href="${CANONICALS[route.routeId]}"`),
    `${urlPath}: x-default points at the EN URL`,
  )

  // OG/Twitter basics.
  check(metaContent(html, 'og:title', 'property') !== null, `${urlPath}: og:title`)
  check(metaContent(html, 'og:url', 'property') === canonical, `${urlPath}: og:url`)
  check(metaContent(html, 'og:image', 'property') !== null, `${urlPath}: og:image`)
  check(metaContent(html, 'twitter:card', 'name') === 'summary_large_image', `${urlPath}: twitter:card`)
  check(metaContent(html, 'robots') === 'index,follow', `${urlPath}: robots index,follow`)

  // Parseable JSON-LD.
  const blocks = jsonLdBlocks(html)
  check(blocks.length > 0 && blocks.every((b) => b !== null), `${urlPath}: JSON-LD parses`)
  // JSON-LD declares the page language.
  const hasLang = blocks.some((b) => JSON.stringify(b).includes(`"inLanguage":"${locale}"`))
  check(hasLang, `${urlPath}: JSON-LD inLanguage=${locale}`)

  // One stable, self-contained identity graph (same identity as saypix).
  const nodes = blocks.flatMap(block => block?.['@graph'] ?? (block ? [block] : []))
  const people = nodes.filter(node => node['@type'] === 'Person')
  const person = people[0]
  const identity = 'https://maxzolotoy.com/#maxim-zolotoy'
  check(people.length === 1 && person?.['@id'] === identity, urlPath + ': exactly one shared Person')
  check(person?.name === (locale === 'ru' ? 'Максим Золотой' : 'Maxim Zolotoy'), urlPath + ': localized person name')
  check(person?.url === 'https://maxzolotoy.com/', urlPath + ': primary author website')
  check(JSON.stringify(person?.sameAs) === JSON.stringify(['https://github.com/Officialsayp', 'https://t.me/max_zolotoy']), urlPath + ': sameAs matches saypix')
  const website = nodes.find(node => node['@type'] === 'WebSite')
  check(website?.['@id'] === 'https://zolotoy.dev/#website' && website?.author?.['@id'] === identity, urlPath + ': distinct website with shared author')
  check(JSON.stringify(website?.inLanguage) === JSON.stringify(['en', 'ru']), urlPath + ': stable bilingual WebSite')
  const webpage = nodes.find(node => node['@type'] === 'WebPage')
  check(webpage?.url === canonical && webpage?.inLanguage === locale && webpage?.isPartOf?.['@id'] === website?.['@id'], urlPath + ': canonical localized WebPage')
  check(!nodes.some(node => ['Organization', 'ProfilePage'].includes(node['@type'])), urlPath + ': technical site is not an organization or profile page')
  if (route.routeId !== 'home') {
    const article = nodes.find(node => node['@type'] === 'TechArticle')
    check(article?.author?.['@id'] === identity && article?.mainEntityOfPage?.['@id'] === webpage?.['@id'] && webpage?.mainEntity?.['@id'] === article?.['@id'], urlPath + ': article and author graph links')
  } else {
    check(webpage?.mainEntity?.['@id'] === 'https://zolotoy.dev#software-source-code', urlPath + ': same project ID as saypix')
  }
  check(!nodes.some(node => node['@type'] === 'SoftwareSourceCode') || ['home', 'order'].includes(route.routeId), urlPath + ': no invented source-code entities for planned services')

  const mdPath = markdownPath(urlPath)
  const mdUrl = 'https://zolotoy.dev' + mdPath
  check(html.includes('rel="alternate" type="text/markdown" href="' + mdUrl + '"'), urlPath + ': Markdown discovery')
  check(html.includes('rel="describedby" href="https://zolotoy.dev/llms.txt"'), urlPath + ': llms.txt discovery')
  const mdFile = join(distDir, mdPath.slice(1))
  check(existsSync(mdFile), urlPath + ': Markdown file exists')
  if (existsSync(mdFile)) {
    const md = readFileSync(mdFile, 'utf8')
    check(md === renderMarkdown(html, canonical, locale), urlPath + ': Markdown matches canonical main content')
    check((md.match(/^# /gm) ?? []).length === 1, urlPath + ': one Markdown H1')
    check(md.includes('(' + canonical + ')'), urlPath + ': Markdown identifies original HTML')
    check(md.includes('https://maxzolotoy.com/' + locale + '/'), urlPath + ': author profile in Markdown')
    check(!/<(?:script|style|html|iframe)\b/i.test(md), urlPath + ': no raw runtime markup')
    if (locale === 'ru') check(/[А-Яа-яЁё]/.test(md), urlPath + ': localized Markdown')
  }

  // Meaningful complete body before JS.
  check(
    body.includes('portfolio-section') || body.includes('portfolio-hero'),
    `${urlPath}: rendered body present`,
  )
  check(
    (body.match(/<div id="app">/g) ?? []).length === 1,
    `${urlPath}: single app root`,
  )

  // CSS linked.
  check(/<link rel="stylesheet" href="\/assets\//.test(html), `${urlPath}: CSS linked`)

  // Internal fragment links resolve.
  const anchors = [...body.matchAll(/href="(#[a-zA-Z0-9-]+)"/g)].map((m) => m[1])
  for (const fragment of anchors) {
    check(body.includes(`id="${fragment.slice(1)}"`), `${urlPath}: fragment ${fragment} target exists`)
  }

  // Current and Target readable on case-study pages (both locales).
  if (route.routeId !== 'home') {
    check(
      pageHasText(body, 'Current') && pageHasText(body, 'Target'),
      `${urlPath}: Current and Target readable`,
    )
  }

  // No demo runtime leakage.
  check(!html.includes('/assets/demo-'), `${urlPath}: no demo entry chunk reference`)
  check(!html.includes('mockServiceWorker'), `${urlPath}: no MSW reference`)

  // RU documents contain Cyrillic body copy; EN documents must not leak RU copy
  // into their H1.
  if (locale === 'ru') {
    check(/[А-Яа-яЁё]/.test(body), `${urlPath}: body contains Russian text`)
  } else {
    check(!/[А-Яа-яЁё]/.test(h1s[0] ?? ''), `${urlPath}: EN H1 has no Cyrillic`)
  }

  return html
}

for (const route of PUBLIC_ROUTES) {
  checkPage(route, 'en')
}
for (const route of PUBLIC_ROUTES) {
  checkPage(route, 'ru')
}

// Sitemap: exactly the 12 canonical URLs with hreflang alternates, no lastmod.
const sitemapPath = join(distDir, 'sitemap.xml')
check(existsSync(sitemapPath), 'sitemap.xml exists')
if (existsSync(sitemapPath)) {
  const sitemap = readFileSync(sitemapPath, 'utf8')
  const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1])
  const expected = PUBLIC_ROUTES.flatMap((r) => [
    CANONICALS[r.routeId],
    'https://zolotoy.dev/ru' + (r.path === '/' ? '/' : r.path),
  ])
  check(
    JSON.stringify(locs) === JSON.stringify(expected),
    `sitemap contains exactly the 12 canonical URLs (got ${locs.length})`,
  )
  check(!/lastmod/.test(sitemap), 'sitemap has no invented lastmod')
  check(
    (sitemap.match(/hreflang="ru"/g) ?? []).length >= 12,
    'sitemap has hreflang alternates',
  )
}

// llms.txt lists exactly the twelve public Markdown variants, never demo/404.
const llmsPath = join(distDir, 'llms.txt')
check(existsSync(llmsPath), 'llms.txt exists')
if (existsSync(llmsPath)) {
  const llms = readFileSync(llmsPath, 'utf8')
  check(/^# .+\n\n> /.test(llms), 'llms.txt: H1 and summary')
  const urls = [...llms.matchAll(/\((https:\/\/zolotoy\.dev\/[^)]*index\.md)\)/g)].map(match => match[1])
  const expected = PUBLIC_ROUTES.flatMap(route => [
    'https://zolotoy.dev' + markdownPath(route.path),
    'https://zolotoy.dev' + markdownPath('/ru' + route.path),
  ])
  check(urls.length === expected.length && new Set(urls).size === expected.length && expected.every(url => urls.includes(url)), 'llms.txt: exactly all 12 localized Markdown URLs')
  check(llms.includes('(https://maxzolotoy.com/en/)') && llms.includes('(https://maxzolotoy.com/ru/)'), 'llms.txt: real primary profile pages')
}
check(!existsSync(join(distDir, 'demo', 'index.md')), 'demo has no Markdown version')
check(!existsSync(join(distDir, '404.md')), '404 has no Markdown version')

// 404 documents: noindex.
const notFoundPath = join(distDir, '404.html')
check(existsSync(notFoundPath), '404.html exists')
if (existsSync(notFoundPath)) {
  const nf = readFileSync(notFoundPath, 'utf8')
  check(metaContent(nf, 'robots') === 'noindex', '404.html is noindex')
  check(nf.includes('<html lang="en">'), '404.html is EN')
}
const notFoundRuPath = join(distDir, 'ru', '404.html')
check(existsSync(notFoundRuPath), 'ru/404.html exists')
if (existsSync(notFoundRuPath)) {
  const nf = readFileSync(notFoundRuPath, 'utf8')
  check(metaContent(nf, 'robots') === 'noindex', 'ru/404.html is noindex')
  check(nf.includes('<html lang="ru">'), 'ru/404.html is RU')
  check(/[А-Яа-яЁё]/.test(nf), 'ru/404.html contains Russian copy')
}

// OG image asset present.
check(existsSync(join(distDir, 'og', 'portfolio.png')), 'og/portfolio.png exists')

process.exitCode = failures > 0 ? 1 : 0
if (failures === 0) console.log('check-site: all invariants passed')
