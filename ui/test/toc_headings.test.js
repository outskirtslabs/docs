'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')

const tocHeadings = require('../src/helpers/toc_headings')

test('extracts Antora sect1 and sect2 headings up to toclevels', () => {
  const html = `
    <h1 id="page-title" class="page">Busker</h1>
    <div class="sect1">
      <h2 id="usage"><a class="anchor" href="#usage"></a>Usage &amp; <code>Setup</code></h2>
      <div class="sectionbody">
        <div class="sect2">
          <h3 id="deps"><a class="anchor" href="#deps"></a>Dependencies</h3>
          <div class="sect3">
            <h4 id="deep"><a class="anchor" href="#deep"></a>Too Deep</h4>
          </div>
        </div>
        <div class="exampleblock">
          <div class="content">
            <h2 id="ignored-in-example">Ignored</h2>
          </div>
        </div>
      </div>
    </div>
  `

  assert.deepEqual(tocHeadings(html, 2), [
    { id: 'usage', level: 1, text: 'Usage & Setup' },
    { id: 'deps', level: 2, text: 'Dependencies' },
  ])

  assert.deepEqual(tocHeadings(html, 3), [
    { id: 'usage', level: 1, text: 'Usage & Setup' },
    { id: 'deps', level: 2, text: 'Dependencies' },
    { id: 'deep', level: 3, text: 'Too Deep' },
  ])
})

test('supports sect0 headings and negative toclevels', () => {
  const html = '<h1 id="part-1" class="sect0">Part One</h1><div class="sect1"><h2 id="s1">Section 1</h2></div>'
  assert.deepEqual(tocHeadings(html, 1), [
    { id: 'part-1', level: 0, text: 'Part One' },
    { id: 's1', level: 1, text: 'Section 1' },
  ])
  assert.deepEqual(tocHeadings(html, -1), [])
})

test('ignores headings inside pre blocks', () => {
  const html = '<pre><div class="sect1"><h2 id="fake">Fake</h2></div></pre><div class="sect1"><h2 id="real">Real</h2></div>'
  assert.deepEqual(tocHeadings(html, 2), [{ id: 'real', level: 1, text: 'Real' }])
})
