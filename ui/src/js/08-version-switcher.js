'use strict'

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

function initVersionSwitcher(options) {
  var opts = options || {}
  var doc = opts.document || document
  var win = opts.window || window

  var modal = doc.getElementById('modal-versions')
  var trigger = doc.getElementById('browse-version')
  if (!modal || !trigger) return

  var filterInput = modal.querySelector('#vm-filter')
  var closeBtn = modal.querySelector('.vm-close-btn')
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

  function moveProjectSelection(delta) {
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
    if (nextBtn && typeof nextBtn.scrollIntoView === 'function') {
      nextBtn.scrollIntoView({ block: 'nearest' })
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
        moveProjectSelection(1)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        moveProjectSelection(-1)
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
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        moveProjectSelection(1)
        var focusedBtn = modal.querySelector('[data-vm-proj].is-focused')
        if (focusedBtn) focusedBtn.focus()
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        moveProjectSelection(-1)
        var prevBtn = modal.querySelector('[data-vm-proj].is-focused')
        if (prevBtn) prevBtn.focus()
      }
    })
  })

  mobileTabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setMobileTab(btn.getAttribute('data-vm-tab'))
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
    initVersionSwitcher: initVersionSwitcher,
  }
}
