'use strict'

const OLDER_GRID_COLS = 3

function matchesQuery(text, query) {
  if (!query) return true
  return String(text || '')
    .toLowerCase()
    .includes(query)
}

function doesProjectMatch(title, versionsText, rawQuery) {
  const query = String(rawQuery || '')
    .trim()
    .toLowerCase()
  if (!query) return true
  return matchesQuery(title, query) || matchesQuery(versionsText, query)
}

function doesVersionMatch(projectTitle, versionLabel, rawQuery) {
  const query = String(rawQuery || '')
    .trim()
    .toLowerCase()
  if (!query) return true
  if (matchesQuery(projectTitle, query)) return true
  return matchesQuery(versionLabel, query)
}

function nextVersionNav(currentIndex, pinnedCount, olderCount, key, cols) {
  const gridCols = cols || OLDER_GRID_COLS
  const total = pinnedCount + olderCount
  if (total <= 0) return null

  const inPinned = currentIndex < pinnedCount
  if (key === 'ArrowRight') {
    if (inPinned) {
      return currentIndex + 1 < pinnedCount ? { index: currentIndex + 1 } : null
    }
    const rightCol = (currentIndex - pinnedCount) % gridCols
    return rightCol < gridCols - 1 && currentIndex + 1 < total ? { index: currentIndex + 1 } : null
  }

  if (key === 'ArrowLeft') {
    if (inPinned) {
      return currentIndex > 0 ? { index: currentIndex - 1 } : { pane: 'projects' }
    }
    const leftCol = (currentIndex - pinnedCount) % gridCols
    return leftCol > 0 ? { index: currentIndex - 1 } : { pane: 'projects' }
  }

  if (key === 'ArrowDown') {
    if (inPinned) {
      if (olderCount <= 0) return null
      return { index: pinnedCount + Math.min(currentIndex, olderCount - 1) }
    }
    const olderIdx = currentIndex - pinnedCount
    if (olderIdx + gridCols < olderCount) {
      return { index: currentIndex + gridCols }
    }
    const curRow = Math.floor(olderIdx / gridCols)
    const lastRow = Math.floor((olderCount - 1) / gridCols)
    if (curRow < lastRow) {
      return { index: pinnedCount + olderCount - 1 }
    }
    return null
  }

  if (key === 'ArrowUp') {
    if (inPinned) {
      return { pane: 'filter' }
    }
    const upIdx = currentIndex - pinnedCount
    if (upIdx >= gridCols) {
      return { index: currentIndex - gridCols }
    }
    if (pinnedCount > 0) {
      return { index: Math.min(upIdx, pinnedCount - 1) }
    }
    return { pane: 'filter' }
  }

  if (key === 'Home') return { index: 0 }
  if (key === 'End') return { index: total - 1 }

  return null
}

module.exports = {
  OLDER_GRID_COLS,
  matchesQuery,
  doesProjectMatch,
  doesVersionMatch,
  nextVersionNav,
}
