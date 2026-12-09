import assert from 'node:assert/strict'
import { test } from 'node:test'
import { markdownPath, renderMarkdown, renderLlmsTxt } from './machine-content.mjs'

test('Markdown preserves the actual semantic main content, not navigation or scripts', () => {
  const html = '<header>Global navigation</header><main id="main-content"><section><p>Technical portfolio</p><h1>Order &amp; payment</h1><p>Current <strong>implementation</strong> and <code>POST /orders/{id}</code>.</p><nav>Repeated TOC</nav><h2>Target architecture</h2><ol><li>First<ul><li>Nested evidence: <a href="/ru/services/order/">Order</a></li></ul></li><li>Second</li></ol><dl><dt>Failure mode</dt><dd>Retry &lt; 5</dd></dl><figure><svg><title>Decorative</title></svg><figcaption>Actual flow</figcaption></figure><p><a href="#evidence">Evidence</a></p><script>doNotExecute()</script><button>Theme</button></section></main><footer>Footer</footer>'
  const output = renderMarkdown(html, 'https://zolotoy.dev/ru/', 'ru')
  assert.match(output, /^# Order & payment\n/)
  assert.ok(output.includes('Technical portfolio'))
  assert.ok(output.includes('**implementation**'))
  assert.ok(output.includes('`POST /orders/{id}`'))
  assert.ok(output.includes('## Target architecture'))
  assert.ok(output.includes('1. First'))
  assert.ok(output.includes('Nested evidence: [Order](https://zolotoy.dev/ru/services/order/)'))
  assert.ok(output.includes('2. Second'))
  assert.ok(output.includes('**Failure mode**'))
  assert.ok(output.includes('Retry \\< 5'))
  assert.ok(output.includes('Actual flow'))
  assert.ok(output.includes('[Evidence](https://zolotoy.dev/ru/#evidence)'))
  assert.ok(output.includes('[Максим Золотой](https://maxzolotoy.com/ru/)'))
  assert.doesNotMatch(output, /Global navigation|Repeated TOC|Decorative|doNotExecute|Theme|Footer/)
  assert.equal((output.match(/^# /gm) ?? []).length, 1)
})

test('absolute links, escaped labels, inline code and unsafe schemes', () => {
  const output = renderMarkdown('<main id="main-content"><h1>Example</h1><p><a href="../architecture/#flow">[Flow]</a> <a href="javascript:bad()">Unsafe</a> <code>a`b</code></p><pre>x &lt; y\n```\n</pre></main>', 'https://zolotoy.dev/ru/services/', 'en')
  assert.ok(output.includes('[\\[Flow\\]](https://zolotoy.dev/ru/architecture/#flow)'))
  assert.ok(output.includes('Unsafe'))
  assert.ok(output.includes('``a`b``'))
  assert.ok(output.includes('````\nx < y\n```\n````'))
  assert.doesNotMatch(output, /javascript:/)
})

test('fails closed for missing main, missing H1 and invalid paths', () => {
  assert.throws(() => renderMarkdown('<h1>x</h1>', 'https://zolotoy.dev/', 'en'))
  assert.throws(() => renderMarkdown('<main id="main-content">x</main>', 'https://zolotoy.dev/', 'en'))
  assert.throws(() => markdownPath('/demo'))
  assert.equal(markdownPath('/'), '/index.md')
  assert.equal(markdownPath('/ru/services/order/'), '/ru/services/order/index.md')
})

test('llms.txt follows the format and links both locales and the real author site', () => {
  const result = renderLlmsTxt([
    { locale: 'en', path: '/', title: 'Home', description: 'Public home' },
    { locale: 'ru', path: '/ru/', title: 'Главная', description: 'Описание' },
  ])
  assert.match(result, /^# .+\n\n> /)
  assert.ok(result.includes('[Home](https://zolotoy.dev/index.md): Public home'))
  assert.ok(result.includes('[Главная](https://zolotoy.dev/ru/index.md): Описание'))
  assert.ok(result.includes('(https://maxzolotoy.com/en/)'))
  assert.ok(result.includes('(https://maxzolotoy.com/ru/)'))
  assert.doesNotMatch(result, /\/demo\/index\.md|\/uslugi\/|\/kontakty\//)
})

test('diagram semantics and CSS-separated action links survive SSR whitespace removal', () => {
  const html = '<main id="main-content"><h1>Architecture</h1><figure><ul class="arch-diagram__flow"><li class="is-planned"><span class="arch-diagram__node-label">Kafka</span><span class="arch-diagram__node-desc">Event transport</span></li><li><span class="arch-diagram__node-label">Order</span><span class="arch-diagram__node-desc">HTTP</span></li></ul></figure><div class="portfolio-card__actions"><a href="/architecture/">Architecture</a><a href="/services/order/">Order</a></div></main>'
  const en = renderMarkdown(html, 'https://zolotoy.dev/', 'en')
  assert.ok(en.includes('- **Kafka** (planned) — Event transport'))
  assert.ok(en.includes('- **Order** — HTTP'))
  assert.ok(en.includes('- [Architecture](https://zolotoy.dev/architecture/)\n- [Order](https://zolotoy.dev/services/order/)'))
  const ru = renderMarkdown(html, 'https://zolotoy.dev/ru/', 'ru')
  assert.ok(ru.includes('- **Kafka** (план) — Event transport'))
})
