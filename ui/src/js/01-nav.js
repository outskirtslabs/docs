import { clampNavWidth } from './lib/ui-helpers.js'
import { rocket } from './vendor/datastar-rocket.min.js'

const SECT_CLASS_RX = /^sect(\d)$/

rocket('ol-nav-resize', {
  mode: 'light',
  props: ({ number }) => ({
    minWidth: number.min(100).default(250),
    maxWidth: number.min(200).default(600),
  }),
  manifest: {
    events: [
      {
        name: 'nav-width-change',
        kind: 'custom-event',
        bubbles: true,
        composed: true,
        description: 'Emitted while dragging or releasing the sidebar resize handle with { width, commit }.',
      },
    ],
  },
  onFirstRender({ host, props, cleanup }) {
    const getCurrentWidth = () => {
      const parsed = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-width'))
      return clampNavWidth(Number.isFinite(parsed) ? parsed : props.minWidth, props.minWidth, props.maxWidth)
    }

    let dragging = false
    let lastWidth = getCurrentWidth()
    host.setAttribute('aria-valuenow', String(lastWidth))

    const emit = (width, commit) => {
      host.setAttribute('aria-valuenow', String(width))
      host.dispatchEvent(
        new CustomEvent('nav-width-change', {
          detail: { width, commit },
          bubbles: true,
          composed: true,
        })
      )
    }

    const onPointerMove = (evt) => {
      if (!dragging) return
      lastWidth = clampNavWidth(evt.clientX, props.minWidth, props.maxWidth)
      emit(lastWidth, false)
    }

    const stopDragging = (evt) => {
      if (!dragging) return
      dragging = false
      if (evt && typeof host.releasePointerCapture === 'function' && host.hasPointerCapture?.(evt.pointerId)) {
        host.releasePointerCapture(evt.pointerId)
      }
      emit(lastWidth, true)
    }

    const onPointerDown = (evt) => {
      if (evt.button !== 0) return
      dragging = true
      lastWidth = clampNavWidth(evt.clientX, props.minWidth, props.maxWidth)
      if (typeof host.setPointerCapture === 'function') {
        host.setPointerCapture(evt.pointerId)
      }
      evt.preventDefault()
    }

    const onKeyDown = (evt) => {
      const step = evt.shiftKey ? 40 : 16
      let next = null
      if (evt.key === 'ArrowRight' || evt.key === 'ArrowUp') {
        next = clampNavWidth(getCurrentWidth() + step, props.minWidth, props.maxWidth)
      } else if (evt.key === 'ArrowLeft' || evt.key === 'ArrowDown') {
        next = clampNavWidth(getCurrentWidth() - step, props.minWidth, props.maxWidth)
      } else if (evt.key === 'Home') {
        next = props.minWidth
      } else if (evt.key === 'End') {
        next = props.maxWidth
      }
      if (next === null) return
      evt.preventDefault()
      lastWidth = next
      emit(next, true)
    }

    host.addEventListener('pointerdown', onPointerDown)
    host.addEventListener('pointermove', onPointerMove)
    host.addEventListener('pointerup', stopDragging)
    host.addEventListener('pointercancel', stopDragging)
    host.addEventListener('keydown', onKeyDown)

    cleanup(() => {
      host.removeEventListener('pointerdown', onPointerDown)
      host.removeEventListener('pointermove', onPointerMove)
      host.removeEventListener('pointerup', stopDragging)
      host.removeEventListener('pointercancel', stopDragging)
      host.removeEventListener('keydown', onKeyDown)
    })
  },
})

rocket('ol-nav-tree', {
  mode: 'light',
  onFirstRender({ host, action, cleanup }) {
    const menuPanel = host.closest('[data-panel=menu]')
    const nav = host.closest('.nav')
    if (!menuPanel || !nav) return

    let currentPageItem = host.querySelector('.is-current-page')
    const originalPageItem = currentPageItem

    const syncExpandedAttributes = () => {
      for (const btn of host.querySelectorAll('.nav-item-toggle')) {
        const expanded = Boolean(btn.parentElement?.classList.contains('is-active'))
        btn.setAttribute('aria-expanded', String(expanded))
      }
    }

    const activateCurrentPath = (navItem) => {
      let ancestor = navItem.parentElement
      while (ancestor && ancestor !== host && !ancestor.classList.contains('nav-menu')) {
        if (ancestor.tagName === 'LI' && ancestor.classList.contains('nav-item')) {
          ancestor.classList.add('is-active', 'is-current-path')
        }
        ancestor = ancestor.parentElement
      }
      navItem.classList.add('is-active')
    }

    action('toggleItem', ({ el }) => {
      const li = el?.parentElement
      if (!li) return
      const expanded = li.classList.toggle('is-active')
      const btn = li.querySelector(':scope > .nav-item-toggle')
      if (btn) btn.setAttribute('aria-expanded', String(expanded))
      if (expanded) {
        const padding = Number.parseFloat(window.getComputedStyle(li).marginTop) || 0
        const rect = li.getBoundingClientRect()
        const menuPanelRect = menuPanel.getBoundingClientRect()
        const overflowY = Math.round(rect.bottom - menuPanelRect.top - menuPanelRect.height + padding)
        if (overflowY > 0) {
          menuPanel.scrollTop += Math.min(Math.round(rect.top - menuPanelRect.top - padding), overflowY)
        }
      }
    })

    const scrollItemToMidpoint = (el) => {
      if (!el) return
      const rect = menuPanel.getBoundingClientRect()
      let effectiveHeight = rect.height
      const navStyle = window.getComputedStyle(nav)
      if (navStyle.position === 'sticky') {
        effectiveHeight -= rect.top - Number.parseFloat(navStyle.top)
      }
      menuPanel.scrollTop = Math.max(0, (el.getBoundingClientRect().height - effectiveHeight) * 0.5 + el.offsetTop)
    }

    if (currentPageItem) {
      activateCurrentPath(currentPageItem)
      scrollItemToMidpoint(currentPageItem.querySelector('.nav-link'))
    } else {
      menuPanel.scrollTop = 0
    }
    syncExpandedAttributes()

    const currentActivePageItem = host.querySelector('.nav-item.is-current-page.is-active')
    const currentToggle = currentActivePageItem?.querySelector('.nav-item-toggle')
    const currentLink = currentActivePageItem?.querySelector('.nav-link')
    const onCurrentLinkClick = (evt) => {
      currentToggle.click()
      evt.preventDefault()
    }
    if (currentToggle && currentLink) {
      currentLink.addEventListener('click', onCurrentLinkClick)
      cleanup(() => currentLink.removeEventListener('click', onCurrentLinkClick))
    }

    const onHashChange = () => {
      let navLink = null
      let hash = window.location.hash
      if (hash) {
        if (hash.includes('%')) {
          try {
            hash = decodeURIComponent(hash)
          } catch {
            // Keep raw hash if malformed percent encoding
          }
        }
        for (const candidate of host.querySelectorAll('.nav-link[href^="#"]')) {
          if (candidate.getAttribute('href') === hash) {
            navLink = candidate
            break
          }
        }
        if (!navLink) {
          const targetNode = document.getElementById(hash.slice(1))
          if (targetNode) {
            let current = targetNode
            const ceiling = document.querySelector('article.doc')
            while ((current = current.parentNode) && current !== ceiling && current instanceof Element) {
              let id = current.id
              if (!id && SECT_CLASS_RX.test(current.className)) {
                id = current.firstElementChild?.id || ''
              }
              if (id) {
                const candidate = host.querySelector(`.nav-link[href="#${CSS.escape(id)}"]`)
                if (candidate) {
                  navLink = candidate
                  break
                }
              }
            }
          }
        }
      }

      let navItem = null
      if (navLink) {
        navItem = navLink.parentElement
      } else if (originalPageItem) {
        navItem = originalPageItem
        navLink = originalPageItem.querySelector('.nav-link')
      } else {
        return
      }

      if (!navItem || navItem === currentPageItem) return
      for (const el of host.querySelectorAll('.nav-item.is-active')) {
        el.classList.remove('is-active', 'is-current-path', 'is-current-page')
      }
      navItem.classList.add('is-current-page')
      currentPageItem = navItem
      activateCurrentPath(navItem)
      syncExpandedAttributes()
      scrollItemToMidpoint(navLink)
    }

    if (host.querySelector('.nav-link[href^="#"]')) {
      if (window.location.hash) onHashChange()
      window.addEventListener('hashchange', onHashChange)
      cleanup(() => window.removeEventListener('hashchange', onHashChange))
    }
  },
})
