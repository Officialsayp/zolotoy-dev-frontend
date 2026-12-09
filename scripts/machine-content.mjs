/**
 * Agent-facing documents generated from the same server-rendered main content
 * as the canonical public HTML. JSDOM is already a dev dependency; no browser,
 * network requests, runtime scripts or independently maintained content copies.
 */
import { JSDOM } from 'jsdom'
import { URL } from 'node:url'

export const SITE = 'https://zolotoy.dev'
export const AUTHOR_SITE = 'https://maxzolotoy.com'

export function markdownPath(path) {
  if (!path.startsWith('/') || !path.endsWith('/') || path.includes('?') || path.includes('#')) {
    throw new Error('Expected canonical public path: ' + path)
  }
  return path + 'index.md'
}

function text(value) {
  return String(value).replace(/\s+/g, ' ').replace(/[\\`*_[\]<>#]/g, '\\$&')
}

function link(label, href, canonical) {
  if (!href) return label
  try {
    const url = new URL(href, canonical)
    if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) return label
    return '[' + label + '](' + url.href.replace(/\(/g, '%28').replace(/\)/g, '%29') + ')'
  } catch {
    return label
  }
}

function code(value) {
  const ticks = Math.max(0, ...(value.match(/`+/g) ?? []).map(run => run.length))
  const fence = '`'.repeat(ticks + 1)
  const pad = /^`|`$|^ | $/.test(value) ? ' ' : ''
  return fence + pad + value + pad + fence
}

const containers = new Set(['MAIN', 'SECTION', 'ARTICLE', 'ASIDE', 'DIV', 'FIGURE', 'DETAILS'])
const blocks = new Set([
  ...containers, 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'UL', 'OL',
  'DL', 'DT', 'DD', 'PRE', 'BLOCKQUOTE', 'FIGCAPTION', 'HR', 'TABLE',
])

function inline(node, canonical) {
  if (node.nodeType === 3) return text(node.nodeValue ?? '')
  if (node.nodeType !== 1) return ''
  const tag = node.tagName
  if (tag === 'BR') return '  \n'
  if (tag === 'CODE') return code(node.textContent ?? '')
  if (tag === 'IMG') return text(node.getAttribute('alt') ?? '')
  const content = [...node.childNodes].map(child => inline(child, canonical)).join('')
  if (tag === 'A') return link(content.trim(), node.getAttribute('href') ?? '', canonical)
  if (tag === 'STRONG' || tag === 'B' || tag === 'EM' || tag === 'I') {
    const core = content.trim()
    if (!core) return content
    const marker = tag === 'STRONG' || tag === 'B' ? '**' : '*'
    return content.replace(core, marker + core + marker)
  }
  return content
}

function renderChildren(node, canonical) {
  // Vue may remove whitespace between adjacent styled inline nodes during
  // SSR. Preserve the architecture diagram's label/description semantics
  // and its planned flag instead of concatenating them as plain text.
  if (node.nodeType === 1 && node.tagName === 'LI' && node.parentElement?.classList.contains('arch-diagram__flow')) {
    const label = node.querySelector('.arch-diagram__node-label')
    const description = node.querySelector('.arch-diagram__node-desc')
    if (label && description) {
      const ru = new URL(canonical).pathname.startsWith('/ru/')
      const planned = node.classList.contains('is-planned') ? (ru ? ' (план)' : ' (planned)') : ''
      return '**' + inline(label, canonical).trim() + '**' + planned + ' — ' + inline(description, canonical).trim()
    }
  }
  // Action groups are visually spaced by CSS; use a Markdown link list.
  if (node.nodeType === 1 && (node.classList.contains('portfolio-hero__ctas') || node.classList.contains('portfolio-card__actions'))) {
    const children = [...node.children]
    if (children.length && children.every(child => child.tagName === 'A')) {
      return children.map(child => '- ' + inline(child, canonical).trim()).join('\n')
    }
  }
  const parts = []
  let pending = ''
  const flush = () => {
    if (pending.trim()) parts.push(pending.trim())
    pending = ''
  }
  for (const child of node.childNodes) {
    if (child.nodeType === 1 && blocks.has(child.tagName)) {
      flush()
      const block = renderBlock(child, canonical)
      if (block) parts.push(block)
    } else {
      pending += inline(child, canonical)
    }
  }
  flush()
  return parts.join('\n\n')
}

function renderBlock(node, canonical) {
  const tag = node.tagName
  if (/^H[1-6]$/.test(tag)) {
    return '#'.repeat(Number(tag[1])) + ' ' + inline(node, canonical).trim()
  }
  if (tag === 'UL' || tag === 'OL') {
    const start = Number(node.getAttribute('start') ?? 1)
    return [...node.children].filter(child => child.tagName === 'LI').map((child, i) => {
      const prefix = tag === 'OL' ? (start + i) + '. ' : '- '
      const lines = renderChildren(child, canonical).split('\n')
      return prefix + lines.map((line, j) => j === 0 || !line ? line : ' '.repeat(prefix.length) + line).join('\n')
    }).join('\n')
  }
  if (tag === 'DL') return renderChildren(node, canonical)
  if (tag === 'DT') return '**' + inline(node, canonical).trim() + '**'
  if (tag === 'PRE') {
    const value = (node.textContent ?? '').replace(/\n$/, '')
    const fence = '`'.repeat(Math.max(3, 1 + Math.max(0, ...(value.match(/`+/g) ?? []).map(run => run.length))))
    return fence + '\n' + value + '\n' + fence
  }
  if (tag === 'BLOCKQUOTE') return renderChildren(node, canonical).split('\n').map(line => '> ' + line).join('\n')
  if (tag === 'HR') return '---'
  if (tag === 'TABLE') {
    // Preserve the text of tabular content without making assumptions about
    // colspans, rowspans or the first row being a header.
    return [...node.querySelectorAll('tr')].map(row =>
      '- ' + [...row.children].map(cell => inline(cell, canonical).trim()).join(' | '),
    ).join('\n')
  }
  return renderChildren(node, canonical)
}

export function renderMarkdown(html, canonical, locale) {
  if (!['en', 'ru'].includes(locale)) throw new Error('Unsupported locale: ' + locale)
  const main = JSDOM.fragment(html).querySelector('main#main-content')
  if (!main) throw new Error('Missing public main content: ' + canonical)
  // The actual technical diagrams are text/list markup, not SVG. Omit only
  // decorative SVG, repeated navigation/TOC and non-content controls.
  main.querySelectorAll('script,style,svg,template,noscript,nav,button,[hidden]').forEach(node => node.remove())
  const headings = main.querySelectorAll('h1')
  if (headings.length !== 1) throw new Error('Expected one public H1: ' + canonical)
  const h1 = inline(headings[0], canonical).trim()
  headings[0].remove()
  const ru = locale === 'ru'
  const author = AUTHOR_SITE + (ru ? '/ru/' : '/en/')
  return [
    '# ' + h1,
    (ru ? 'Оригинал страницы: ' : 'Canonical HTML: ') + link(canonical, canonical, canonical),
    (ru ? 'Автор: ' : 'Author: ') + link(ru ? 'Максим Золотой' : 'Maxim Zolotoy', author, canonical),
    renderChildren(main, canonical),
  ].join('\n\n').trimEnd() + '\n'
}

export function renderLlmsTxt(pages) {
  const lines = [
    '# zolotoy.dev — Go backend engineering portfolio', '',
    '> Bilingual technical portfolio by Maxim Zolotoy (Максим Золотой): four backend service case studies, architecture and an interactive mock demo.', '',
    'English and Russian are alternate languages of the same public content. Choose one language. The canonical HTML pages are the originals; Markdown is generated from their main content. Current implementation and target architecture are distinct. Demo flows use mocks and do not establish that backend APIs are deployed.', '',
  ]
  for (const locale of ['en', 'ru']) {
    lines.push(locale === 'en' ? '## English technical portfolio' : '## Русское техническое портфолио', '')
    for (const page of pages.filter(item => item.locale === locale)) {
      lines.push('- ' + link(text(page.title), SITE + markdownPath(page.path), SITE) + ': ' + text(page.description))
    }
    lines.push('')
  }
  lines.push(
    '## Author and source repositories', '',
    '- [Maxim Zolotoy — English profile](https://maxzolotoy.com/en/): Personal site, profile, projects and contacts.',
    '- [Максим Золотой — русское портфолио](https://maxzolotoy.com/ru/): Личный сайт, проекты и контакты.',
    '- [Primary portfolio index (llms.txt)](https://maxzolotoy.com/llms.txt): Machine-readable index of the author’s personal website.',
    '- [Go backend source](https://github.com/Officialsayp/zolotoy-dev-backend): Implementation and backend contracts.',
    '- [Frontend source](https://github.com/Officialsayp/zolotoy-dev-frontend): Public portfolio, mock demo and build tooling.',
    '- [GitHub profile](https://github.com/Officialsayp): Author’s public repositories.',
    '- [Sitemap](https://zolotoy.dev/sitemap.xml): Canonical HTML documents in both languages.',
    '',
  )
  return lines.join('\n')
}
