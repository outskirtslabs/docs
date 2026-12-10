'use strict'

const HTML_ENTITY_MAP = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
}

function decodeHtmlEntities(text) {
  return String(text || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    const lower = entity.toLowerCase()
    if (lower in HTML_ENTITY_MAP) return HTML_ENTITY_MAP[lower]
    if (lower.startsWith('#x')) {
      const code = Number.parseInt(lower.slice(2), 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    if (lower.startsWith('#')) {
      const code = Number.parseInt(lower.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    return match
  })
}

function extractAttr(attrs, name) {
  const rx = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
  const match = rx.exec(attrs || '')
  return match ? (match[1] ?? match[2] ?? match[3] ?? '') : ''
}

function hasClass(classAttr, className) {
  if (!classAttr) return false
  return classAttr.split(/\s+/).includes(className)
}

function matchesSectionStack(divStack, headingLevel) {
  if (headingLevel === 0) return divStack.length === 0
  if (headingLevel === 1) return divStack.length === 1 && hasClass(divStack[0], 'sect1')
  const expectedLength = headingLevel + 1
  if (divStack.length !== expectedLength) return false
  if (!hasClass(divStack[0], 'sect1') || !hasClass(divStack[1], 'sectionbody')) return false
  for (let l = 2; l <= headingLevel; l++) {
    if (!hasClass(divStack[l], `sect${l}`)) return false
  }
  return true
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, '')).trim()
}

function tocHeadings(contents, levelsArg) {
  if (!contents) return []
  const html = Buffer.isBuffer(contents) ? contents.toString('utf8') : contents
  if (typeof html !== 'string' || !html) return []

  const levels = Number.parseInt(levelsArg == null || levelsArg === '' ? 2 : levelsArg, 10)
  if (!Number.isFinite(levels) || levels < 0) return []

  const results = []
  const divStack = []
  let inPre = false

  const tokenRx = /<(\/?)(pre|div)\b([^>]*)>|<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\4>/gi
  let match
  while ((match = tokenRx.exec(html)) !== null) {
    if (match[2]) {
      const isClose = match[1] === '/'
      const tag = match[2].toLowerCase()
      if (tag === 'pre') {
        inPre = !isClose
      } else if (!inPre && tag === 'div') {
        if (!isClose) {
          divStack.push(extractAttr(match[3], 'class'))
        } else if (divStack.length > 0) {
          divStack.pop()
        }
      }
      continue
    }

    if (inPre) continue
    const hTagLevel = Number.parseInt(match[4], 10)
    const attrs = match[5] || ''
    const innerHtml = match[6] || ''
    const id = extractAttr(attrs, 'id')
    if (!id) continue

    const level = hTagLevel - 1
    if (level > levels) continue

    if (hTagLevel === 1 && !hasClass(extractAttr(attrs, 'class'), 'sect0')) {
      continue
    }

    if (!matchesSectionStack(divStack, level)) {
      continue
    }

    const text = stripTags(innerHtml)
    if (!text) continue

    results.push({ id, level, text })
  }

  return results
}

module.exports = tocHeadings
