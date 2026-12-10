'use strict'

const TABLE_TAG_RX = /<(\/?)table\b([^>]*)>/gi
const TABLEBLOCK_CLASS_RX = /\bclass\s*=\s*(?:"[^"]*\btableblock\b[^"]*"|'[^']*\btableblock\b[^']*')/i

function wrapTables (input) {
  if (!input) return input
  const html = Buffer.isBuffer(input) ? input.toString('utf8') : input
  if (typeof html !== 'string' || !html.includes('tableblock')) return html

  let out = ''
  let lastIndex = 0
  let wrapDepth = 0
  let wrappedStart = -1

  TABLE_TAG_RX.lastIndex = 0
  let match
  while ((match = TABLE_TAG_RX.exec(html)) !== null) {
    const isClose = match[1] === '/'
    const attrs = match[2] || ''

    if (!isClose) {
      if (wrapDepth > 0) {
        wrapDepth += 1
      } else if (TABLEBLOCK_CLASS_RX.test(attrs)) {
        const before = html.slice(Math.max(0, match.index - 64), match.index)
        if (!/<div\b[^>]*\btablecontainer\b[^>]*>\s*$/i.test(before)) {
          out += html.slice(lastIndex, match.index)
          wrappedStart = match.index
          wrapDepth = 1
        }
      }
    } else if (wrapDepth > 0) {
      wrapDepth -= 1
      if (wrapDepth === 0) {
        const tableEnd = match.index + match[0].length
        const tableHtml = html.slice(wrappedStart, tableEnd)
        out += `<div class="tablecontainer" tabindex="0" role="region" aria-label="Scrollable table">${tableHtml}</div>`
        lastIndex = tableEnd
        wrappedStart = -1
      }
    }
  }

  if (lastIndex === 0) return html
  return out + html.slice(lastIndex)
}

module.exports = wrapTables
