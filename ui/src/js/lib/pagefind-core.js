'use strict'

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function tokenizeQuery(query) {
  return String(query || '')
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.replace(/^[^a-z0-9._/-]+|[^a-z0-9._/-]+$/g, ''))
    .filter(Boolean)
}

function normalizeSiteRootPath(siteRootPath) {
  const root = String(siteRootPath || '').trim()
  if (!root || root === '/') return ''
  return root.replace(/\/+$/, '')
}

function resolveAssetPath(siteRootPath, assetPath) {
  const root = normalizeSiteRootPath(siteRootPath)
  const path = String(assetPath || '').replace(/^\/+/, '')
  if (!root) return `/${path}`
  return `${root}/${path}`
}

function resolveModuleUrl(siteRootPath, assetPath, pageHref) {
  const relativeOrRootPath = resolveAssetPath(siteRootPath, assetPath)
  if (pageHref) {
    return new URL(relativeOrRootPath, pageHref).href
  }
  return relativeOrRootPath
}

function filterHitsByCurrentVersion(hits, currentComponent, currentVersion) {
  if (!currentComponent || !currentVersion) return hits
  return hits.filter((hit) => {
    if (!hit || !hit.component) return true
    if (hit.component !== currentComponent) return true
    return String(hit.version || '') === String(currentVersion)
  })
}

function sortHits(hits, currentComponent) {
  const indexedHits = hits.map((hit, index) => ({ hit, index }))

  indexedHits.sort((a, b) => {
    const aPriority = currentComponent && a.hit.component === currentComponent ? 0 : 1
    const bPriority = currentComponent && b.hit.component === currentComponent ? 0 : 1
    if (aPriority !== bPriority) return aPriority - bPriority

    if (a.hit.rank !== b.hit.rank) return a.hit.rank - b.hit.rank

    const aScore = Number(a.hit.score || 0)
    const bScore = Number(b.hit.score || 0)
    if (aScore !== bScore) return bScore - aScore

    if (a.hit.subRank !== b.hit.subRank) return a.hit.subRank - b.hit.subRank

    return a.index - b.index
  })

  return indexedHits.map((entry) => entry.hit)
}

function collectSearchHits(resultsWithData) {
  const maxSubResultsPerPage = 3
  const hits = []

  resultsWithData.forEach((result, rank) => {
    const data = result && result.data ? result.data : null
    if (!data || !data.url) return

    const meta = data.meta || {}
    const pageTitle = meta.title || ''
    const baseHit = {
      component: meta.component || '',
      componentTitle: meta.component_title || meta.component || '',
      version: meta.version || '',
      displayVersion: meta.display_version || meta.version || '',
      pageTitle,
      score: Number(result.score || 0),
      rank: typeof result.rank === 'number' ? result.rank : rank,
    }

    const seenUrls = new Set()
    const subResults = Array.isArray(data.sub_results) ? data.sub_results : []
    const subResultHits = subResults
      .filter((subResult) => Boolean(subResult && subResult.url && subResult.excerpt))
      .filter((subResult) => {
        if (seenUrls.has(subResult.url)) return false
        seenUrls.add(subResult.url)
        return true
      })
      .slice(0, maxSubResultsPerPage)
      .map((subResult, subRank) => ({
        ...baseHit,
        subRank,
        sectionTitle: subResult.title && subResult.title !== pageTitle ? subResult.title : '',
        excerpt: subResult.excerpt || data.excerpt || '',
        url: subResult.url || data.url,
      }))

    if (subResultHits.length > 0) {
      hits.push(...subResultHits)
      return
    }

    hits.push({
      ...baseHit,
      subRank: 0,
      sectionTitle: '',
      excerpt: data.excerpt || '',
      url: data.url,
    })
  })

  return hits
}

function getComponentHeaderText(hit) {
  const title = hit.componentTitle || hit.component || 'Documentation'
  if (hit.displayVersion) return `${title} ${hit.displayVersion}`
  if (hit.version) return `${title} ${hit.version}`
  return title
}

function nextActiveResultIndex(currentIndex, itemCount, step) {
  if (!itemCount || itemCount < 1) return -1
  if (step > 0) {
    if (currentIndex < 0 || currentIndex >= itemCount) return 0
    return (currentIndex + 1) % itemCount
  }
  if (step < 0) {
    if (currentIndex < 0 || currentIndex >= itemCount) return itemCount - 1
    return (currentIndex - 1 + itemCount) % itemCount
  }
  return currentIndex >= 0 && currentIndex < itemCount ? currentIndex : -1
}

function isNewTabEnter(e) {
  return Boolean(e && e.key === 'Enter' && (e.ctrlKey || e.metaKey))
}

function isEditableTarget(target) {
  const tag = ((target && target.tagName) || '').toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target && target.isContentEditable)
}

module.exports = {
  escapeRegExp,
  tokenizeQuery,
  normalizeSiteRootPath,
  resolveAssetPath,
  resolveModuleUrl,
  filterHitsByCurrentVersion,
  sortHits,
  collectSearchHits,
  getComponentHeaderText,
  nextActiveResultIndex,
  isNewTabEnter,
  isEditableTarget,
}
