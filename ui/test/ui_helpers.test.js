'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')

const {
  normalizeTheme,
  themePillPos,
  nextThemeByKey,
  isValidHash,
  buildVersionedUrl,
  clampNavWidth,
} = require('../src/js/lib/ui-helpers')

test('normalizeTheme falls back to system for unknown values', () => {
  assert.equal(normalizeTheme('light'), 'light')
  assert.equal(normalizeTheme('dark'), 'dark')
  assert.equal(normalizeTheme('system'), 'system')
  assert.equal(normalizeTheme('sepia'), 'system')
  assert.equal(normalizeTheme(null), 'system')
})

test('themePillPos maps light/dark/system to 0/1/2', () => {
  assert.equal(themePillPos('light'), '0')
  assert.equal(themePillPos('dark'), '1')
  assert.equal(themePillPos('system'), '2')
  assert.equal(themePillPos('invalid'), '2')
})

test('nextThemeByKey cycles radiogroup with arrows, Home, and End', () => {
  assert.equal(nextThemeByKey('light', 'ArrowRight'), 'dark')
  assert.equal(nextThemeByKey('dark', 'ArrowDown'), 'system')
  assert.equal(nextThemeByKey('system', 'ArrowRight'), 'light')
  assert.equal(nextThemeByKey('light', 'ArrowLeft'), 'system')
  assert.equal(nextThemeByKey('system', 'ArrowUp'), 'dark')
  assert.equal(nextThemeByKey('system', 'Home'), 'light')
  assert.equal(nextThemeByKey('light', 'End'), 'system')
  assert.equal(nextThemeByKey('light', 'Enter'), null)
})

test('isValidHash accepts safe fragments and rejects injection payloads', () => {
  assert.equal(isValidHash('#section-1.2_a'), true)
  assert.equal(isValidHash(''), false)
  assert.equal(isValidHash('#'), false)
  assert.equal(isValidHash('#foo"><script>'), false)
  assert.equal(isValidHash('section-1'), false)
})

test('buildVersionedUrl appends only safe hashes', () => {
  assert.equal(
    buildVersionedUrl('https://docs.outskirtslabs.com/ol.busker/0.0.7/', '#api'),
    'https://docs.outskirtslabs.com/ol.busker/0.0.7/#api'
  )
  assert.equal(
    buildVersionedUrl('https://docs.outskirtslabs.com/ol.busker/0.0.7/', '#bad<tag>'),
    'https://docs.outskirtslabs.com/ol.busker/0.0.7/'
  )
  assert.equal(buildVersionedUrl('', '#api'), '')
})

test('clampNavWidth clamps numeric widths to min and max bounds', () => {
  assert.equal(clampNavWidth(100, 250, 600), 250)
  assert.equal(clampNavWidth(320.6, 250, 600), 321)
  assert.equal(clampNavWidth(900, 250, 600), 600)
  assert.equal(clampNavWidth(Number.NaN, 250, 600), 250)
})
