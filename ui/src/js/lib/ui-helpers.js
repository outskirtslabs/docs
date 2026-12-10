'use strict'

const THEME_MODES = ['light', 'dark', 'system']
const THEME_POS = { light: '0', dark: '1', system: '2' }
const SAFE_HASH_RX = /^#[-.\w]+$/

function normalizeTheme(value) {
  return THEME_MODES.includes(value) ? value : 'system'
}

function themePillPos(theme) {
  return THEME_POS[normalizeTheme(theme)]
}

function nextThemeByKey(currentTheme, key) {
  const idx = THEME_MODES.indexOf(normalizeTheme(currentTheme))
  if (key === 'ArrowRight' || key === 'ArrowDown') {
    return THEME_MODES[(idx + 1) % THEME_MODES.length]
  }
  if (key === 'ArrowLeft' || key === 'ArrowUp') {
    return THEME_MODES[(idx - 1 + THEME_MODES.length) % THEME_MODES.length]
  }
  if (key === 'Home') return THEME_MODES[0]
  if (key === 'End') return THEME_MODES[THEME_MODES.length - 1]
  return null
}

function isValidHash(hash) {
  return typeof hash === 'string' && SAFE_HASH_RX.test(hash)
}

function buildVersionedUrl(baseUrl, hash) {
  const base = String(baseUrl || '').trim()
  if (!base) return ''
  return base + (isValidHash(hash) ? hash : '')
}

function clampNavWidth(width, minWidth, maxWidth) {
  const min = Number.isFinite(minWidth) ? minWidth : 250
  const max = Number.isFinite(maxWidth) ? maxWidth : 600
  const n = Math.round(Number(width))
  if (!Number.isFinite(n)) return min
  return Math.max(min, Math.min(max, n))
}

module.exports = {
  THEME_MODES,
  normalizeTheme,
  themePillPos,
  nextThemeByKey,
  isValidHash,
  buildVersionedUrl,
  clampNavWidth,
}
