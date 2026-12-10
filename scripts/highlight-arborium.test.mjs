import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { processSiteDirectory, transformHtml } from './highlight-arborium.mjs'

function wrapBlock ({ preClass = 'highlight', codeClass = '', dataLang = null, codeHtml = '' } = {}) {
  const classAttr = codeClass ? ` class="${codeClass}"` : ''
  const dataLangAttr = dataLang ? ` data-lang="${dataLang}"` : ''
  return `<pre class="${preClass}"><code${classAttr}${dataLangAttr}>${codeHtml}</code></pre>`
}

test('replaces supported code blocks with arborium html', () => {
  const calls = []
  const input = wrapBlock({
    codeClass: 'language-javascript',
    dataLang: 'javascript',
    codeHtml: 'const value = &quot;ok&quot;;',
  })

  const transformed = transformHtml(input, {
    highlight: (language, source) => {
      calls.push({ language, source })
      return { ok: true, html: '<a-k>const</a-k> value <a-o>=</a-o> <a-s>&quot;ok&quot;</a-s>;' }
    },
  })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].language, 'javascript')
  assert.equal(calls[0].source, 'const value = "ok";')
  assert.match(transformed.html, /<a-k>const<\/a-k>/)
  assert.equal(transformed.stats.highlighted, 1)
  assert.equal(transformed.stats.candidates, 1)
  assert.equal(transformed.stats.unsupported, 0)
})

test('normalizes shell alias to bash', () => {
  const calls = []
  const input = wrapBlock({
    codeClass: 'language-shell',
    dataLang: 'shell',
    codeHtml: '$ echo hi',
  })

  const transformed = transformHtml(input, {
    highlight: (language) => {
      calls.push(language)
      return { ok: true, html: '<a-o>$</a-o> <a-f>echo</a-f> hi' }
    },
  })

  assert.deepEqual(calls, ['bash'])
  assert.equal(transformed.stats.highlighted, 1)
})

test('leaves unsupported-language blocks unchanged', () => {
  const input = wrapBlock({
    codeClass: 'language-console',
    dataLang: 'console',
    codeHtml: '&gt; repl prompt',
  })

  const transformed = transformHtml(input, {
    highlight: () => ({ ok: false, kind: 'unsupported', message: 'unsupported language: console' }),
  })

  assert.equal(transformed.html, input)
  assert.equal(transformed.stats.highlighted, 0)
  assert.equal(transformed.stats.unsupported, 1)
  assert.equal(transformed.stats.candidates, 1)
})

test('caches highlighted blocks on disk across runs and invalidates on version change', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'arborium-cache-test-'))
  try {
    const siteDir = path.join(tmpDir, 'site')
    const cacheFile = path.join(tmpDir, '.arborium-cache.json')
    await fs.mkdir(siteDir, { recursive: true })

    const html = wrapBlock({
      codeClass: 'language-clojure',
      dataLang: 'clojure',
      codeHtml: '(+ 1 2)',
    })
    await fs.writeFile(path.join(siteDir, 'a.html'), html, 'utf8')
    await fs.writeFile(path.join(siteDir, 'b.html'), html, 'utf8')

    let calls = 0
    const stubHighlight = () => {
      calls += 1
      return { ok: true, html: '(<a-f>+</a-f> 1 2)' }
    }
    const silentLogger = { log () {}, warn () {} }

    const first = await processSiteDirectory(siteDir, {
      highlight: stubHighlight,
      logger: silentLogger,
      cacheFile,
      cacheVersion: 'arborium-1',
    })
    // Deduplicated across a.html and b.html within first run.
    assert.equal(calls, 1)
    assert.equal(first.cacheMisses, 1)
    assert.equal(first.cacheHits, 1)

    // Re-write unhighlighted files to simulate a fresh Antora rebuild.
    await fs.writeFile(path.join(siteDir, 'a.html'), html, 'utf8')
    await fs.writeFile(path.join(siteDir, 'b.html'), html, 'utf8')

    const second = await processSiteDirectory(siteDir, {
      highlight: stubHighlight,
      logger: silentLogger,
      cacheFile,
      cacheVersion: 'arborium-1',
    })
    assert.equal(calls, 1)
    assert.equal(second.cacheMisses, 0)
    assert.equal(second.cacheHits, 2)

    // Version bump invalidates cache.
    await fs.writeFile(path.join(siteDir, 'a.html'), html, 'utf8')
    const third = await processSiteDirectory(siteDir, {
      highlight: stubHighlight,
      logger: silentLogger,
      cacheFile,
      cacheVersion: 'arborium-2',
    })
    assert.equal(calls, 2)
    assert.equal(third.cacheMisses, 1)
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true })
  }
})
