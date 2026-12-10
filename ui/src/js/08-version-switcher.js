'use strict'

var OLDER_GRID_COLS = 3

function matchesQuery(text, query) {
  if (!query) return true
  return String(text || '')
    .toLowerCase()
    .includes(query)
}

function doesProjectMatch(title, versionsText, rawQuery) {
  var query = String(rawQuery || '')
    .trim()
    .toLowerCase()
  if (!query) return true
  return matchesQuery(title, query) || matchesQuery(versionsText, query)
}

function doesVersionMatch(projectTitle, versionLabel, rawQuery) {
  var query = String(rawQuery || '')
    .trim()
    .toLowerCase()
  if (!query) return true
  if (matchesQuery(projectTitle, query)) return true
  return matchesQuery(versionLabel, query)
}

function nextVersionNav(currentIndex, pinnedCount, olderCount, key, cols) {
  var gridCols = cols || OLDER_GRID_COLS
  var total = pinnedCount + olderCount
  if (total <= 0) return null

  var inPinned = currentIndex < pinnedCount
  if (key === 'ArrowRight') {
    if (inPinned) {
      return currentIndex + 1 < pinnedCount ? { index: currentIndex + 1 } : null
    }
    var rightCol = (currentIndex - pinnedCount) % gridCols
    return rightCol < gridCols - 1 && currentIndex + 1 < total ? { index: currentIndex + 1 } : null
  }

  if (key === 'ArrowLeft') {
    if (inPinned) {
      return currentIndex > 0 ? { index: currentIndex - 1 } : { pane: 'projects' }
    }
    var leftCol = (currentIndex - pinnedCount) % gridCols
    return leftCol > 0 ? { index: currentIndex - 1 } : { pane: 'projects' }
  }

  if (key === 'ArrowDown') {
    if (inPinned) {
      if (olderCount <= 0) return null
      return { index: pinnedCount + Math.min(currentIndex, olderCount - 1) }
    }
    var olderIdx = currentIndex - pinnedCount
    if (olderIdx + gridCols < olderCount) {
      return { index: currentIndex + gridCols }
    }
    var curRow = Math.floor(olderIdx / gridCols)
    var lastRow = Math.floor((olderCount - 1) / gridCols)
    if (curRow < lastRow) {
      return { index: pinnedCount + olderCount - 1 }
    }
    return null
  }

  if (key === 'ArrowUp') {
    if (inPinned) {
      return { pane: 'filter' }
    }
    var upIdx = currentIndex - pinnedCount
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

function initVersionSwitcher(options) {
  var opts = options || {}
  var doc = opts.document || document
  var win = opts.window || window

  var modal = doc.getElementById('modal-versions')
  var trigger = doc.getElementById('browse-version')
  if (!modal || !trigger) return

  var filterInput = modal.querySelector('#vm-filter')
  var closeBtn = modal.querySelector('.vm-close-btn')
  var leftPane = modal.querySelector('.vm-pane-left')
  var rightPane = modal.querySelector('.vm-pane-right')
  var rightTitle = modal.querySelector('#vm-right-title')
  var mobileProjLabel = modal.querySelector('#vm-mobile-proj-label')
  var projEmpty = modal.querySelector('#vm-proj-empty')
  var verEmpty = modal.querySelector('#vm-ver-empty')
  var projItems = Array.prototype.slice.call(modal.querySelectorAll('[data-vm-proj-item]'))
  var panels = Array.prototype.slice.call(modal.querySelectorAll('[data-vm-panel]'))
  var mobileTabs = Array.prototype.slice.call(modal.querySelectorAll('[data-vm-tab]'))

  var currentComponent = modal.getAttribute('data-current-component') || ''
  var fallbackComponent = projItems[0] ? projItems[0].getAttribute('data-vm-proj-item') : ''
  var focusedComponent = fallbackComponent

  function isOpen() {
    return Boolean(modal.open)
  }

  function isMobileViewport() {
    return typeof win.matchMedia === 'function' && win.matchMedia('(max-width: 640px)').matches
  }

  function setMobileTab(tab) {
    modal.setAttribute('data-mobile-tab', tab)
    mobileTabs.forEach(function (btn) {
      var active = btn.getAttribute('data-vm-tab') === tab
      btn.classList.toggle('is-active', active)
      btn.setAttribute('aria-pressed', String(active))
    })
  }

  function findPanel(name) {
    for (var i = 0; i < panels.length; i++) {
      if (panels[i].getAttribute('data-vm-panel') === name) return panels[i]
    }
    return null
  }

  function getVisibleVersionLinks(panel) {
    if (!panel || panel.hidden) return []
    return Array.prototype.slice.call(panel.querySelectorAll('[data-vm-version]:not([hidden])'))
  }

  function syncVersionTabStops(panel, preferredLink) {
    var links = getVisibleVersionLinks(panel)
    if (!links.length) return null
    var target = preferredLink && links.indexOf(preferredLink) !== -1 ? preferredLink : null
    if (!target) {
      for (var i = 0; i < links.length; i++) {
        if (links[i].classList.contains('is-current')) {
          target = links[i]
          break
        }
      }
    }
    if (!target) target = links[0]
    links.forEach(function (link) {
      link.setAttribute('tabindex', link === target ? '0' : '-1')
    })
    return target
  }

  function applyVersionFilter(panel, query) {
    if (!panel) {
      if (verEmpty) verEmpty.hidden = false
      return 0
    }
    var projTitle = panel.getAttribute('data-search-title') || ''
    var links = Array.prototype.slice.call(panel.querySelectorAll('[data-vm-version]'))
    var visibleCount = 0

    links.forEach(function (link) {
      var ver = link.getAttribute('data-vm-version') || ''
      var matched = doesVersionMatch(projTitle, ver, query)
      link.hidden = !matched
      if (matched) visibleCount++
    })

    var pinnedGroup = panel.querySelector('[data-vm-pinned-group]')
    if (pinnedGroup) {
      var pinnedVisible = pinnedGroup.querySelectorAll('[data-vm-version]:not([hidden])').length
      pinnedGroup.hidden = pinnedVisible === 0
      pinnedGroup.classList.toggle('is-single', pinnedVisible === 1)
    }

    var olderGroup = panel.querySelector('[data-vm-older-group]')
    if (olderGroup) {
      var olderVisible = olderGroup.querySelectorAll('[data-vm-version]:not([hidden])').length
      olderGroup.hidden = olderVisible === 0
    }

    syncVersionTabStops(panel)
    if (verEmpty) verEmpty.hidden = visibleCount > 0
    return visibleCount
  }

  function focusProject(name) {
    focusedComponent = name
    var titleText = name

    projItems.forEach(function (item) {
      var btn = item.querySelector('[data-vm-proj]')
      if (!btn) return
      var selected = item.getAttribute('data-vm-proj-item') === name
      btn.classList.toggle('is-focused', selected)
      btn.setAttribute('aria-selected', String(selected))
      btn.setAttribute('tabindex', selected ? '0' : '-1')
      if (selected) {
        titleText = btn.getAttribute('data-vm-proj-title') || name
      }
    })

    var activePanel = null
    panels.forEach(function (panel) {
      var match = panel.getAttribute('data-vm-panel') === name
      panel.hidden = !match
      if (match) activePanel = panel
    })

    if (rightTitle) rightTitle.textContent = titleText
    if (mobileProjLabel) mobileProjLabel.textContent = titleText

    applyVersionFilter(activePanel, filterInput ? filterInput.value : '')
  }

  function focusFocusedProjectButton() {
    if (isMobileViewport()) setMobileTab('projects')
    var focusedBtn = modal.querySelector('[data-vm-proj].is-focused')
    if (focusedBtn) {
      focusedBtn.focus()
      if (typeof focusedBtn.scrollIntoView === 'function') {
        focusedBtn.scrollIntoView({ block: 'nearest' })
      }
    }
  }

  function focusActiveVersionLink() {
    if (isMobileViewport()) setMobileTab('versions')
    var panel = findPanel(focusedComponent)
    var target = syncVersionTabStops(panel)
    if (target) {
      target.focus()
      if (typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ block: 'nearest' })
      }
    }
  }

  function applyFilter() {
    var query = filterInput ? filterInput.value : ''
    var visibleNames = []

    projItems.forEach(function (item) {
      var title = item.getAttribute('data-search-title') || ''
      var versionsText = item.getAttribute('data-search-versions') || ''
      var matched = doesProjectMatch(title, versionsText, query)
      item.hidden = !matched
      if (matched) {
        visibleNames.push(item.getAttribute('data-vm-proj-item'))
      }
    })

    if (projEmpty) projEmpty.hidden = visibleNames.length > 0

    if (visibleNames.length === 0) {
      panels.forEach(function (panel) {
        panel.hidden = true
      })
      if (verEmpty) verEmpty.hidden = false
      return
    }

    var nextFocus = visibleNames.indexOf(focusedComponent) !== -1 ? focusedComponent : visibleNames[0]
    focusProject(nextFocus)

    if (isMobileViewport() && query.trim()) {
      var activePanel = findPanel(nextFocus)
      var versionDirectMatch =
        activePanel &&
        Array.prototype.slice.call(activePanel.querySelectorAll('[data-vm-version]')).some(function (link) {
          return matchesQuery(link.getAttribute('data-vm-version'), query.trim().toLowerCase())
        })
      if (!versionDirectMatch) {
        setMobileTab('projects')
      }
    }
  }

  function getInitialComponent() {
    if (currentComponent && findPanel(currentComponent)) return currentComponent
    return fallbackComponent
  }

  focusedComponent = getInitialComponent()

  function resetState() {
    if (filterInput) filterInput.value = ''
    projItems.forEach(function (item) {
      item.hidden = false
    })
    if (projEmpty) projEmpty.hidden = true
    focusProject(getInitialComponent())
    setMobileTab('versions')
  }

  function openModal() {
    if (isOpen()) return
    resetState()
    modal.showModal()
    if (filterInput && !isMobileViewport()) {
      filterInput.focus()
    }
  }

  function closeModal() {
    if (isOpen()) modal.close()
  }

  function moveProjectSelection(delta, moveDomFocus) {
    var visible = projItems.filter(function (item) {
      return !item.hidden
    })
    if (!visible.length) return
    var currentIdx = -1
    for (var i = 0; i < visible.length; i++) {
      if (visible[i].getAttribute('data-vm-proj-item') === focusedComponent) {
        currentIdx = i
        break
      }
    }
    var nextIdx = currentIdx === -1 ? 0 : (currentIdx + delta + visible.length) % visible.length
    var nextName = visible[nextIdx].getAttribute('data-vm-proj-item')
    focusProject(nextName)
    var nextBtn = visible[nextIdx].querySelector('[data-vm-proj]')
    if (nextBtn) {
      if (moveDomFocus) nextBtn.focus()
      if (typeof nextBtn.scrollIntoView === 'function') {
        nextBtn.scrollIntoView({ block: 'nearest' })
      }
    }
  }

  function selectEdgeProject(toEnd, moveDomFocus) {
    var visible = projItems.filter(function (item) {
      return !item.hidden
    })
    if (!visible.length) return
    var item = toEnd ? visible[visible.length - 1] : visible[0]
    focusProject(item.getAttribute('data-vm-proj-item'))
    var btn = item.querySelector('[data-vm-proj]')
    if (btn) {
      if (moveDomFocus) btn.focus()
      if (typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ block: 'nearest' })
      }
    }
  }

  trigger.addEventListener('click', function (e) {
    e.preventDefault()
    openModal()
  })

  if (closeBtn) {
    closeBtn.addEventListener('click', closeModal)
  }

  modal.addEventListener('close', resetState)

  if (filterInput) {
    filterInput.addEventListener('input', applyFilter)
    filterInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        moveProjectSelection(1, false)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        moveProjectSelection(-1, false)
      } else if (e.key === 'ArrowRight') {
        var atEnd =
          typeof filterInput.selectionStart !== 'number' ||
          (filterInput.selectionStart === filterInput.value.length &&
            filterInput.selectionEnd === filterInput.value.length)
        if (atEnd) {
          e.preventDefault()
          focusActiveVersionLink()
        }
      } else if (e.key === 'Enter') {
        e.preventDefault()
        var links = getVisibleVersionLinks(findPanel(focusedComponent))
        if (links.length === 1) {
          links[0].click()
        } else if (links.length > 1) {
          focusActiveVersionLink()
        }
      }
    })
  }

  if (leftPane) {
    leftPane.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        moveProjectSelection(1, true)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        moveProjectSelection(-1, true)
      } else if (e.key === 'Home') {
        e.preventDefault()
        selectEdgeProject(false, true)
      } else if (e.key === 'End') {
        e.preventDefault()
        selectEdgeProject(true, true)
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        var activeLinks = getVisibleVersionLinks(findPanel(focusedComponent))
        if (e.key === 'Enter' && activeLinks.length === 1 && !isMobileViewport()) {
          activeLinks[0].click()
        } else {
          focusActiveVersionLink()
        }
      }
    })
  }

  if (rightPane) {
    rightPane.addEventListener('keydown', function (e) {
      if (
        e.key !== 'ArrowLeft' &&
        e.key !== 'ArrowRight' &&
        e.key !== 'ArrowUp' &&
        e.key !== 'ArrowDown' &&
        e.key !== 'Home' &&
        e.key !== 'End'
      ) {
        return
      }
      var panel = findPanel(focusedComponent)
      var links = getVisibleVersionLinks(panel)
      if (!links.length) return

      var activeLink = doc.activeElement && doc.activeElement.closest ? doc.activeElement.closest('[data-vm-version]') : null
      var currentIdx = links.indexOf(activeLink)
      if (currentIdx === -1) {
        e.preventDefault()
        focusActiveVersionLink()
        return
      }

      var pinnedCount = 0
      for (var i = 0; i < links.length; i++) {
        if (links[i].getAttribute('data-vm-kind') === 'pinned') pinnedCount++
      }
      var olderCount = links.length - pinnedCount
      var next = nextVersionNav(currentIdx, pinnedCount, olderCount, e.key, OLDER_GRID_COLS)
      if (!next) return

      e.preventDefault()
      if (next.pane === 'projects') {
        focusFocusedProjectButton()
        return
      }
      if (next.pane === 'filter') {
        if (filterInput) filterInput.focus()
        return
      }
      var target = links[next.index]
      if (target) {
        syncVersionTabStops(panel, target)
        target.focus()
        if (typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ block: 'nearest' })
        }
      }
    })
  }

  projItems.forEach(function (item) {
    var btn = item.querySelector('[data-vm-proj]')
    if (!btn) return
    btn.addEventListener('click', function () {
      var name = btn.getAttribute('data-vm-proj')
      focusProject(name)
      if (isMobileViewport()) {
        var rawQuery = filterInput ? filterInput.value.trim().toLowerCase() : ''
        var panel = findPanel(name)
        var keepsVersionFilter =
          Boolean(rawQuery) &&
          Boolean(panel) &&
          Array.prototype.slice.call(panel.querySelectorAll('[data-vm-version]')).some(function (link) {
            return matchesQuery(link.getAttribute('data-vm-version'), rawQuery)
          })
        if (filterInput && filterInput.value && !keepsVersionFilter) {
          filterInput.value = ''
          applyFilter()
          focusProject(name)
        }
        setMobileTab('versions')
      }
    })
  })

  mobileTabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setMobileTab(btn.getAttribute('data-vm-tab'))
    })
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        var current = btn.getAttribute('data-vm-tab')
        var nextTab = current === 'versions' ? 'projects' : 'versions'
        setMobileTab(nextTab)
        var nextBtn = modal.querySelector('[data-vm-tab="' + nextTab + '"]')
        if (nextBtn) nextBtn.focus()
      }
    })
  })

  if (typeof win.HTMLDialogElement !== 'undefined' && !('closedBy' in win.HTMLDialogElement.prototype)) {
    var pressedOutside = false
    var isOutsideDialog = function (e) {
      var rect = modal.getBoundingClientRect()
      return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom
    }
    modal.addEventListener('pointerdown', function (e) {
      pressedOutside = isOutsideDialog(e)
    })
    modal.addEventListener('pointerup', function (e) {
      var shouldClose = pressedOutside && isOutsideDialog(e)
      pressedOutside = false
      if (shouldClose) closeModal()
    })
  }

  return {
    openModal: openModal,
    closeModal: closeModal,
    focusProject: focusProject,
    applyFilter: applyFilter,
    setMobileTab: setMobileTab,
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  initVersionSwitcher()
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    doesProjectMatch: doesProjectMatch,
    doesVersionMatch: doesVersionMatch,
    nextVersionNav: nextVersionNav,
    initVersionSwitcher: initVersionSwitcher,
  }
}
