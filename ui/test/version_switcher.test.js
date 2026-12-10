'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')

const versionTree = require('../src/helpers/versionTree')
const { doesProjectMatch, doesVersionMatch, nextVersionNav } = require('../src/js/lib/version-switcher-core')

const sampleComponents = {
  home: {
    name: 'home',
    title: 'Home',
    url: '/',
    latest: { displayVersion: 'default', url: '/' },
    versions: [{ displayVersion: 'default', url: '/' }],
  },
  'ol.vips': {
    name: 'ol.vips',
    title: 'ol.vips',
    url: '/ol.vips/0.3.0/',
    latest: { displayVersion: '0.3.0', url: '/ol.vips/0.3.0/' },
    versions: [
      { displayVersion: 'next', url: '/ol.vips/next/' },
      { displayVersion: '0.3.0', url: '/ol.vips/0.3.0/' },
      { displayVersion: '0.2.0', url: '/ol.vips/0.2.0/' },
      { displayVersion: '0.1.0', url: '/ol.vips/0.1.0/' },
    ],
  },
  'ol.clast': {
    name: 'ol.clast',
    title: 'ol.clast',
    url: '/ol.clast/next/',
    latest: { displayVersion: 'next', url: '/ol.clast/next/' },
    versions: [{ displayVersion: 'next', url: '/ol.clast/next/' }],
  },
  'ol.sfv': {
    name: 'ol.sfv',
    title: 'ol.sfv',
    url: '/ol.sfv/0.2/',
    latest: { displayVersion: '0.2', url: '/ol.sfv/0.2/' },
    versions: [
      { displayVersion: '0.2', url: '/ol.sfv/0.2/' },
      { displayVersion: '0.1', url: '/ol.sfv/0.1/' },
    ],
  },
}

test('filters out Home component and pins current project first', () => {
  const page = {
    component: { name: 'ol.vips', title: 'ol.vips' },
    componentVersion: { displayVersion: '0.3.0' },
    versions: [
      { displayVersion: '0.3.0', url: '/ol.vips/0.3.0/guide' },
      { displayVersion: '0.2.0', url: '/ol.vips/0.2.0/guide' },
    ],
  }

  const items = versionTree(sampleComponents, page)
  assert.deepEqual(
    items.map((item) => item.name),
    ['ol.vips', 'ol.clast', 'ol.sfv']
  )
  assert.equal(items[0].isCurrent, true)
  assert.equal(items[0].isFocused, true)
  assert.equal(items[1].isFocused, false)
})

test('pins latest stable and dev next at top and preserves current page URLs', () => {
  const page = {
    component: { name: 'ol.vips', title: 'ol.vips' },
    componentVersion: { displayVersion: '0.3.0' },
    versions: [
      { displayVersion: '0.3.0', url: '/ol.vips/0.3.0/guide' },
      { displayVersion: '0.2.0', url: '/ol.vips/0.2.0/guide' },
    ],
  }

  const [vips, clast, sfv] = versionTree(sampleComponents, page)

  assert.equal(vips.latestLabel, '0.3.0')
  assert.equal(vips.latestIsDev, false)
  assert.deepEqual(
    vips.pinned.map((p) => [p.displayVersion, p.kind, p.isCurrent, p.url]),
    [
      ['0.3.0', 'latest', true, '/ol.vips/0.3.0/guide'],
      ['next', 'dev', false, '/ol.vips/next/'],
    ]
  )
  assert.deepEqual(
    vips.older.map((o) => [o.displayVersion, o.url]),
    [
      ['0.2.0', '/ol.vips/0.2.0/guide'],
      ['0.1.0', '/ol.vips/0.1.0/'],
    ]
  )

  assert.equal(clast.latestLabel, 'next')
  assert.equal(clast.latestIsDev, true)
  assert.equal(clast.hasSinglePinned, true)
  assert.equal(clast.older.length, 0)

  assert.equal(sfv.latestLabel, '0.2')
  assert.equal(sfv.latestIsDev, false)
  assert.equal(sfv.hasSinglePinned, true)
  assert.deepEqual(
    sfv.older.map((o) => o.displayVersion),
    ['0.1']
  )
})

test('filters projects and versions case-insensitively', () => {
  assert.equal(doesProjectMatch('ol.vips', 'next 0.3.0 0.2.0', 'VIPS'), true)
  assert.equal(doesProjectMatch('ol.vips', 'next 0.3.0 0.2.0', '0.2'), true)
  assert.equal(doesProjectMatch('ol.vips', 'next 0.3.0 0.2.0', 'busker'), false)

  assert.equal(doesVersionMatch('ol.vips', '0.2.0', 'vips'), true)
  assert.equal(doesVersionMatch('ol.vips', '0.2.0', '0.2'), true)
  assert.equal(doesVersionMatch('ol.vips', '0.3.0', '0.2'), false)
})

test('focuses first project when current page belongs to excluded ROOT component', () => {
  const page = {
    component: { name: 'ROOT', title: 'Home' },
    componentVersion: { displayVersion: 'default' },
  }
  const items = versionTree(sampleComponents, page)
  assert.equal(items[0].name, 'ol.clast')
  assert.equal(items[0].isCurrent, false)
  assert.equal(items[0].isFocused, true)
  assert.equal(items[1].isFocused, false)
})

test('navigates spatially across pinned pair, 3-col older grid, and pane boundaries', () => {
  // 2 pinned (0, 1) + 5 older (2, 3, 4 / 5, 6)
  assert.deepEqual(nextVersionNav(0, 2, 5, 'ArrowRight', 3), { index: 1 })
  assert.equal(nextVersionNav(1, 2, 5, 'ArrowRight', 3), null)
  assert.deepEqual(nextVersionNav(1, 2, 5, 'ArrowLeft', 3), { index: 0 })
  assert.deepEqual(nextVersionNav(0, 2, 5, 'ArrowLeft', 3), { pane: 'projects' })
  assert.deepEqual(nextVersionNav(0, 2, 5, 'ArrowUp', 3), { pane: 'filter' })

  // Pinned -> Older grid row 0
  assert.deepEqual(nextVersionNav(0, 2, 5, 'ArrowDown', 3), { index: 2 })
  assert.deepEqual(nextVersionNav(1, 2, 5, 'ArrowDown', 3), { index: 3 })

  // Within 3-col Older grid
  assert.deepEqual(nextVersionNav(2, 2, 5, 'ArrowRight', 3), { index: 3 })
  assert.deepEqual(nextVersionNav(2, 2, 5, 'ArrowLeft', 3), { pane: 'projects' })
  assert.deepEqual(nextVersionNav(3, 2, 5, 'ArrowLeft', 3), { index: 2 })
  assert.deepEqual(nextVersionNav(4, 2, 5, 'ArrowDown', 3), { index: 6 }) // clamps to last item on partial row
  assert.deepEqual(nextVersionNav(5, 2, 5, 'ArrowUp', 3), { index: 2 })
  assert.deepEqual(nextVersionNav(3, 2, 5, 'ArrowUp', 3), { index: 1 })
})
