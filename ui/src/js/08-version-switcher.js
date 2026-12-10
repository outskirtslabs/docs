import {
  doesProjectMatch,
  doesVersionMatch,
  matchesQuery,
  nextVersionNav,
  OLDER_GRID_COLS,
} from './lib/version-switcher-core.js'
import { rocket } from './vendor/datastar-rocket.min.js'

function attachBackdropFallback(dialog, onClose, cleanup) {
  if (typeof window.HTMLDialogElement === 'undefined' || 'closedBy' in window.HTMLDialogElement.prototype) {
    return
  }
  let pressedOutside = false
  const isOutside = (evt) => {
    const rect = dialog.getBoundingClientRect()
    return evt.clientX < rect.left || evt.clientX > rect.right || evt.clientY < rect.top || evt.clientY > rect.bottom
  }
  const onPointerDown = (evt) => {
    pressedOutside = isOutside(evt)
  }
  const onPointerUp = (evt) => {
    const shouldClose = pressedOutside && isOutside(evt)
    pressedOutside = false
    if (shouldClose) onClose()
  }
  dialog.addEventListener('pointerdown', onPointerDown)
  dialog.addEventListener('pointerup', onPointerUp)
  cleanup(() => {
    dialog.removeEventListener('pointerdown', onPointerDown)
    dialog.removeEventListener('pointerup', onPointerUp)
  })
}

rocket('ol-version-switcher', {
  mode: 'light',
  props: ({ bool, string }) => ({
    open: bool,
    currentComponent: string.trim,
    currentVersion: string.trim,
  }),
  manifest: {
    events: [
      {
        name: 'switcher-close',
        kind: 'custom-event',
        bubbles: true,
        composed: true,
        description: 'Dispatched when the version switcher dialog closes.',
      },
    ],
  },
  setup({ $$ }) {
    $$.query = ''
    $$.mobileTab = 'versions'
    $$.focusedTitle = ''
    $$.noProjects = false
    $$.noVersions = false
  },
  onFirstRender({ host, refs, $$, props, observeProps, effect, action, cleanup }) {
    const dialog = refs.dialog
    const filterInput = refs.filter
    if (!dialog) return

    const projItems = Array.from(dialog.querySelectorAll('[data-vm-proj-item]'))
    const panels = Array.from(dialog.querySelectorAll('[data-vm-panel]'))
    const fallbackComponent = projItems[0]?.getAttribute('data-vm-proj-item') || ''
    let focusedComponent = fallbackComponent

    const isMobileViewport = () =>
      typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches

    const findPanel = (name) => panels.find((panel) => panel.getAttribute('data-vm-panel') === name) || null

    const getInitialComponent = () => {
      if (props.currentComponent && findPanel(props.currentComponent)) return props.currentComponent
      return fallbackComponent
    }

    const getVisibleVersionLinks = (panel) => {
      if (!panel || panel.hidden) return []
      return Array.from(panel.querySelectorAll('[data-vm-version]:not([hidden])'))
    }

    const syncVersionTabStops = (panel, preferredLink) => {
      const links = getVisibleVersionLinks(panel)
      if (!links.length) return null
      let target = preferredLink && links.includes(preferredLink) ? preferredLink : null
      if (!target) {
        target = links.find((link) => link.classList.contains('is-current')) || links[0]
      }
      for (const link of links) {
        link.setAttribute('tabindex', link === target ? '0' : '-1')
      }
      return target
    }

    const applyVersionFilter = (panel, query) => {
      if (!panel) {
        $$.noVersions = true
        return 0
      }
      const projTitle = panel.getAttribute('data-search-title') || ''
      const links = Array.from(panel.querySelectorAll('[data-vm-version]'))
      let visibleCount = 0

      for (const link of links) {
        const ver = link.getAttribute('data-vm-version') || ''
        const matched = doesVersionMatch(projTitle, ver, query)
        link.hidden = !matched
        if (matched) visibleCount++
      }

      const pinnedGroup = panel.querySelector('[data-vm-pinned-group]')
      if (pinnedGroup) {
        const pinnedVisible = pinnedGroup.querySelectorAll('[data-vm-version]:not([hidden])').length
        pinnedGroup.hidden = pinnedVisible === 0
        pinnedGroup.classList.toggle('is-single', pinnedVisible === 1)
      }

      const olderGroup = panel.querySelector('[data-vm-older-group]')
      if (olderGroup) {
        const olderVisible = olderGroup.querySelectorAll('[data-vm-version]:not([hidden])').length
        olderGroup.hidden = olderVisible === 0
      }

      syncVersionTabStops(panel)
      $$.noVersions = visibleCount === 0
      return visibleCount
    }

    const focusProject = (name, query = $$.query) => {
      focusedComponent = name
      let titleText = name

      for (const item of projItems) {
        const btn = item.querySelector('[data-vm-proj]')
        if (!btn) continue
        const selected = item.getAttribute('data-vm-proj-item') === name
        btn.classList.toggle('is-focused', selected)
        btn.setAttribute('aria-selected', String(selected))
        btn.setAttribute('tabindex', selected ? '0' : '-1')
        if (selected) {
          titleText = btn.getAttribute('data-vm-proj-title') || name
        }
      }

      let activePanel = null
      for (const panel of panels) {
        const match = panel.getAttribute('data-vm-panel') === name
        panel.hidden = !match
        if (match) activePanel = panel
      }

      $$.focusedTitle = titleText
      applyVersionFilter(activePanel, query)
    }

    const applyFilter = (query) => {
      const visibleNames = []
      for (const item of projItems) {
        const title = item.getAttribute('data-search-title') || ''
        const versionsText = item.getAttribute('data-search-versions') || ''
        const matched = doesProjectMatch(title, versionsText, query)
        item.hidden = !matched
        if (matched) visibleNames.push(item.getAttribute('data-vm-proj-item'))
      }

      $$.noProjects = visibleNames.length === 0

      if (visibleNames.length === 0) {
        for (const panel of panels) panel.hidden = true
        $$.noVersions = true
        return
      }

      const nextFocus = visibleNames.includes(focusedComponent) ? focusedComponent : visibleNames[0]
      focusProject(nextFocus, query)

      if (isMobileViewport() && query.trim()) {
        const activePanel = findPanel(nextFocus)
        const trimmed = query.trim().toLowerCase()
        const versionDirectMatch =
          activePanel &&
          Array.from(activePanel.querySelectorAll('[data-vm-version]')).some((link) =>
            matchesQuery(link.getAttribute('data-vm-version'), trimmed)
          )
        if (!versionDirectMatch) {
          $$.mobileTab = 'projects'
        }
      }
    }

    const resetState = () => {
      $$.query = ''
      for (const item of projItems) item.hidden = false
      $$.noProjects = false
      focusProject(getInitialComponent(), '')
      $$.mobileTab = 'versions'
    }

    const setMobileTab = (tab) => {
      $$.mobileTab = tab
      dialog.setAttribute('data-mobile-tab', tab)
    }

    const focusFocusedProjectButton = () => {
      if (isMobileViewport()) setMobileTab('projects')
      const focusedBtn = dialog.querySelector('[data-vm-proj].is-focused')
      if (focusedBtn) {
        focusedBtn.focus()
        focusedBtn.scrollIntoView?.({ block: 'nearest' })
      }
    }

    const focusActiveVersionLink = () => {
      if (isMobileViewport()) setMobileTab('versions')
      const target = syncVersionTabStops(findPanel(focusedComponent))
      if (target) {
        target.focus()
        target.scrollIntoView?.({ block: 'nearest' })
      }
    }

    const moveProjectSelection = (delta, moveDomFocus) => {
      const visible = projItems.filter((item) => !item.hidden)
      if (!visible.length) return
      const currentIdx = visible.findIndex((item) => item.getAttribute('data-vm-proj-item') === focusedComponent)
      const nextIdx = currentIdx === -1 ? 0 : (currentIdx + delta + visible.length) % visible.length
      const nextName = visible[nextIdx].getAttribute('data-vm-proj-item')
      focusProject(nextName)
      const nextBtn = visible[nextIdx].querySelector('[data-vm-proj]')
      if (nextBtn) {
        if (moveDomFocus) nextBtn.focus()
        nextBtn.scrollIntoView?.({ block: 'nearest' })
      }
    }

    const selectEdgeProject = (toEnd, moveDomFocus) => {
      const visible = projItems.filter((item) => !item.hidden)
      if (!visible.length) return
      const item = toEnd ? visible[visible.length - 1] : visible[0]
      focusProject(item.getAttribute('data-vm-proj-item'))
      const btn = item.querySelector('[data-vm-proj]')
      if (btn) {
        if (moveDomFocus) btn.focus()
        btn.scrollIntoView?.({ block: 'nearest' })
      }
    }

    const syncOpenState = () => {
      if (props.open && !dialog.open) {
        resetState()
        dialog.showModal()
        if (filterInput && !isMobileViewport()) {
          filterInput.focus()
        }
      } else if (!props.open && dialog.open) {
        dialog.close()
      }
    }

    const onDialogClose = () => {
      resetState()
      host.dispatchEvent(
        new CustomEvent('switcher-close', {
          bubbles: true,
          composed: true,
        })
      )
    }

    action('close', () => {
      if (dialog.open) dialog.close()
    })

    action('selectTab', (_ctx, tab) => {
      if (tab === 'versions' || tab === 'projects') {
        $$.mobileTab = tab
      }
    })

    action('tabKeydown', ({ evt }, currentTab) => {
      if (!evt || (evt.key !== 'ArrowLeft' && evt.key !== 'ArrowRight')) return
      evt.preventDefault()
      const nextTab = currentTab === 'versions' ? 'projects' : 'versions'
      $$.mobileTab = nextTab
      dialog.querySelector(`[data-vm-tab="${nextTab}"]`)?.focus()
    })

    action('selectProject', (_ctx, name) => {
      if (!name) return
      focusProject(name)
      if (isMobileViewport()) {
        const rawQuery = String($$.query || '')
          .trim()
          .toLowerCase()
        const panel = findPanel(name)
        const keepsVersionFilter =
          Boolean(rawQuery) &&
          Boolean(panel) &&
          Array.from(panel.querySelectorAll('[data-vm-version]')).some((link) =>
            matchesQuery(link.getAttribute('data-vm-version'), rawQuery)
          )
        if ($$.query && !keepsVersionFilter) {
          $$.query = ''
          applyFilter('')
          focusProject(name, '')
        }
        $$.mobileTab = 'versions'
      }
    })

    action('filterKeydown', ({ evt }) => {
      if (!evt) return
      if (evt.key === 'ArrowDown') {
        evt.preventDefault()
        moveProjectSelection(1, false)
      } else if (evt.key === 'ArrowUp') {
        evt.preventDefault()
        moveProjectSelection(-1, false)
      } else if (evt.key === 'ArrowRight') {
        const atEnd =
          !filterInput ||
          typeof filterInput.selectionStart !== 'number' ||
          (filterInput.selectionStart === filterInput.value.length &&
            filterInput.selectionEnd === filterInput.value.length)
        if (atEnd) {
          evt.preventDefault()
          focusActiveVersionLink()
        }
      } else if (evt.key === 'Enter') {
        evt.preventDefault()
        const links = getVisibleVersionLinks(findPanel(focusedComponent))
        if (links.length === 1) {
          links[0].click()
        } else if (links.length > 1) {
          focusActiveVersionLink()
        }
      }
    })

    action('leftKeydown', ({ evt }) => {
      if (!evt) return
      if (evt.key === 'ArrowDown') {
        evt.preventDefault()
        moveProjectSelection(1, true)
      } else if (evt.key === 'ArrowUp') {
        evt.preventDefault()
        moveProjectSelection(-1, true)
      } else if (evt.key === 'Home') {
        evt.preventDefault()
        selectEdgeProject(false, true)
      } else if (evt.key === 'End') {
        evt.preventDefault()
        selectEdgeProject(true, true)
      } else if (evt.key === 'ArrowRight' || evt.key === 'Enter') {
        evt.preventDefault()
        const activeLinks = getVisibleVersionLinks(findPanel(focusedComponent))
        if (evt.key === 'Enter' && activeLinks.length === 1 && !isMobileViewport()) {
          activeLinks[0].click()
        } else {
          focusActiveVersionLink()
        }
      }
    })

    action('rightKeydown', ({ evt }) => {
      if (!evt) return
      if (
        evt.key !== 'ArrowLeft' &&
        evt.key !== 'ArrowRight' &&
        evt.key !== 'ArrowUp' &&
        evt.key !== 'ArrowDown' &&
        evt.key !== 'Home' &&
        evt.key !== 'End'
      ) {
        return
      }
      const panel = findPanel(focusedComponent)
      const links = getVisibleVersionLinks(panel)
      if (!links.length) return

      const activeLink = document.activeElement?.closest?.('[data-vm-version]') || null
      const currentIdx = links.indexOf(activeLink)
      if (currentIdx === -1) {
        evt.preventDefault()
        focusActiveVersionLink()
        return
      }

      let pinnedCount = 0
      for (const link of links) {
        if (link.getAttribute('data-vm-kind') === 'pinned') pinnedCount++
      }
      const olderCount = links.length - pinnedCount
      const next = nextVersionNav(currentIdx, pinnedCount, olderCount, evt.key, OLDER_GRID_COLS)
      if (!next) return

      evt.preventDefault()
      if (next.pane === 'projects') {
        focusFocusedProjectButton()
        return
      }
      if (next.pane === 'filter') {
        filterInput?.focus()
        return
      }
      const target = links[next.index]
      if (target) {
        syncVersionTabStops(panel, target)
        target.focus()
        target.scrollIntoView?.({ block: 'nearest' })
      }
    })

    focusProject(getInitialComponent(), '')
    effect(() => {
      applyFilter(String($$.query || ''))
    })
    observeProps(syncOpenState, 'open')
    syncOpenState()

    dialog.addEventListener('close', onDialogClose)
    cleanup(() => dialog.removeEventListener('close', onDialogClose))
    attachBackdropFallback(dialog, () => dialog.open && dialog.close(), cleanup)
  },
})
