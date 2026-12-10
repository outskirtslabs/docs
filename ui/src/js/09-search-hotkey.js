import {
  collectSearchHits,
  escapeRegExp,
  filterHitsByCurrentVersion,
  getComponentHeaderText,
  isNewTabEnter,
  nextActiveResultIndex,
  resolveModuleUrl,
  sortHits,
  tokenizeQuery,
} from './lib/pagefind-core.js'
import { rocket } from './vendor/datastar-rocket.min.js'

const ACTIVE_RESULT_CLASS = 'search-result-document-hit--active'
const RESULT_LIMIT = 25

function appendHighlightedText(doc, target, text, terms) {
  const source = String(text || '')
  if (!source) return

  const uniqueTerms = Array.from(new Set((terms || []).map((term) => String(term || '').trim()).filter(Boolean)))
  if (!uniqueTerms.length) {
    target.appendChild(doc.createTextNode(source))
    return
  }

  uniqueTerms.sort((a, b) => b.length - a.length)
  const pattern = uniqueTerms.map(escapeRegExp).join('|')
  if (!pattern) {
    target.appendChild(doc.createTextNode(source))
    return
  }

  const regex = new RegExp(`(${pattern})`, 'ig')
  let lastIndex = 0
  let match

  while ((match = regex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      target.appendChild(doc.createTextNode(source.slice(lastIndex, match.index)))
    }
    const mark = doc.createElement('span')
    mark.classList.add('search-result-highlight')
    mark.textContent = match[0]
    target.appendChild(mark)
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < source.length) {
    target.appendChild(doc.createTextNode(source.slice(lastIndex)))
  }
}

function appendSafeExcerptNodes(doc, target, node) {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) {
      target.appendChild(doc.createTextNode(child.textContent || ''))
    } else if (child.nodeType === 1) {
      if (child.tagName === 'MARK') {
        const span = doc.createElement('span')
        span.classList.add('search-result-highlight')
        span.textContent = child.textContent || ''
        target.appendChild(span)
      } else {
        appendSafeExcerptNodes(doc, target, child)
      }
    }
  }
}

function appendExcerpt(doc, target, excerptHtml) {
  const html = String(excerptHtml || '')
  if (!html) return
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  appendSafeExcerptNodes(doc, target, parsed.body)
}

function createSearchResultItem(doc, hit, terms, index) {
  const item = doc.createElement('div')
  item.classList.add('search-result-item')

  const title = doc.createElement('div')
  title.classList.add('search-result-document-title')
  appendHighlightedText(doc, title, hit.pageTitle, terms)

  const documentHit = doc.createElement('div')
  documentHit.classList.add('search-result-document-hit')
  documentHit.id = `search-result-option-${index}`
  documentHit.setAttribute('role', 'option')
  documentHit.setAttribute('aria-selected', 'false')

  const link = doc.createElement('a')
  link.href = hit.url
  if (hit.sectionTitle) {
    const section = doc.createElement('div')
    section.classList.add('search-result-section-title')
    appendHighlightedText(doc, section, hit.sectionTitle, terms)
    link.appendChild(section)
  }
  appendExcerpt(doc, link, hit.excerpt)
  documentHit.appendChild(link)

  item.appendChild(title)
  item.appendChild(documentHit)
  item.addEventListener('mousedown', (evt) => evt.preventDefault())

  return item
}

function renderSearchResults(doc, container, hits, terms) {
  container.replaceChildren()
  if (!hits.length) return

  const dataset = doc.createElement('div')
  dataset.classList.add('search-result-dataset')
  let currentHeader = null

  hits.forEach((hit, index) => {
    const headerText = getComponentHeaderText(hit)
    if (headerText && headerText !== currentHeader) {
      const header = doc.createElement('div')
      header.classList.add('search-result-component-header')
      header.textContent = headerText
      dataset.appendChild(header)
      currentHeader = headerText
    }
    dataset.appendChild(createSearchResultItem(doc, hit, terms, index))
  })

  container.appendChild(dataset)
}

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

rocket('ol-search-modal', {
  mode: 'light',
  props: ({ bool, string, number }) => ({
    open: bool,
    siteRoot: string.trim,
    currentComponent: string.trim,
    currentVersion: string.trim,
    excerptLength: number.min(10).default(30),
  }),
  manifest: {
    events: [
      {
        name: 'search-close',
        kind: 'custom-event',
        bubbles: true,
        composed: true,
        description: 'Dispatched when the search modal closes.',
      },
    ],
  },
  setup({ $$ }) {
    $$.query = ''
    $$.status = 'idle'
    $$.searched = false
    $$.resultCount = 0
    $$.activeDescendant = ''

    $$.countText = () => (String($$.query || '').trim() && $$.searched ? `${$$.resultCount} results` : '')
    $$.showPlaceholder = () => {
      const trimmed = String($$.query || '').trim()
      if ($$.status === 'error') return true
      if (!trimmed) return true
      return $$.searched && $$.resultCount === 0
    }
    $$.placeholderTitle = () => {
      if ($$.status === 'error') return 'Search unavailable'
      const trimmed = String($$.query || '').trim()
      if (!trimmed) {
        return $$.status === 'loading' ? 'Loading search index...' : 'Start typing to search docs'
      }
      return `No results for "${trimmed}"`
    }
    $$.placeholderHint = () => {
      if ($$.status === 'error') return 'Could not load the local search index.'
      const trimmed = String($$.query || '').trim()
      if (!trimmed) return 'Results appear as you type.'
      return 'Try another keyword.'
    }
  },
  onFirstRender({ host, refs, $$, props, observeProps, effect, action, cleanup }) {
    const dialog = refs.dialog
    const input = refs.input
    const resultsContainer = refs.results
    if (!dialog || !input || !resultsContainer) return

    let pagefindPromise = null
    let searchToken = 0
    let activeResultIndex = -1

    const getHitElements = () => Array.from(resultsContainer.querySelectorAll('.search-result-document-hit'))

    const clearActiveResult = () => {
      for (const hit of resultsContainer.querySelectorAll(`.${ACTIVE_RESULT_CLASS}`)) {
        hit.classList.remove(ACTIVE_RESULT_CLASS)
        hit.setAttribute('aria-selected', 'false')
      }
      $$.activeDescendant = ''
    }

    const resetActiveResult = () => {
      activeResultIndex = -1
      clearActiveResult()
    }

    const setActiveResult = (index, shouldScroll = true) => {
      const hits = getHitElements()
      clearActiveResult()
      if (index < 0 || index >= hits.length) {
        activeResultIndex = -1
        return null
      }
      const hit = hits[index]
      const link = hit.querySelector('a[href]')
      activeResultIndex = index
      hit.classList.add(ACTIVE_RESULT_CLASS)
      hit.setAttribute('aria-selected', 'true')
      $$.activeDescendant = hit.id || ''
      if (shouldScroll && link) {
        link.scrollIntoView?.({ block: 'nearest' })
      }
      return link
    }

    const clearResults = () => {
      resultsContainer.replaceChildren()
      resetActiveResult()
      $$.resultCount = 0
      $$.searched = false
    }

    const ensurePagefind = async () => {
      if (!pagefindPromise) {
        $$.status = 'loading'
        const modulePath = resolveModuleUrl(props.siteRoot, 'pagefind/pagefind.js', window.location.href)
        pagefindPromise = import(modulePath)
          .then((mod) => (mod && mod.default ? mod.default : mod))
          .then(async (api) => {
            await api.options({ excerptLength: props.excerptLength })
            await api.init()
            $$.status = 'ready'
            return api
          })
          .catch((error) => {
            pagefindPromise = null
            $$.status = 'error'
            throw error
          })
      }
      return pagefindPromise
    }

    const executeSearch = async () => {
      const trimmed = String($$.query || '').trim()
      const token = ++searchToken
      if (!trimmed) {
        clearResults()
        return
      }

      try {
        const api = await ensurePagefind()
        if (token !== searchToken) return

        const searchResult = await api.search(trimmed)
        if (token !== searchToken || !searchResult) return

        const pageResults = Array.isArray(searchResult.results) ? searchResult.results : []
        const loadedResults = await Promise.all(
          pageResults.slice(0, RESULT_LIMIT).map(async (result, rank) => ({
            score: result.score,
            rank,
            data: await result.data(),
          }))
        )
        if (token !== searchToken) return

        let hits = collectSearchHits(loadedResults)
        hits = filterHitsByCurrentVersion(hits, props.currentComponent, props.currentVersion)
        hits = sortHits(hits, props.currentComponent)

        renderSearchResults(document, resultsContainer, hits, tokenizeQuery(trimmed))
        resetActiveResult()
        $$.resultCount = hits.length
        $$.searched = true
      } catch (error) {
        if (token !== searchToken) return
        clearResults()
        console.error('Pagefind search failed', error)
      }
    }

    const syncOpenState = () => {
      if (props.open && !dialog.open) {
        dialog.showModal()
        resetActiveResult()
        input.focus()
        ensurePagefind().catch((error) => {
          console.error('Failed to initialize Pagefind', error)
        })
      } else if (!props.open && dialog.open) {
        dialog.close()
      }
    }

    const onDialogClose = () => {
      ++searchToken
      $$.query = ''
      clearResults()
      host.dispatchEvent(
        new CustomEvent('search-close', {
          bubbles: true,
          composed: true,
        })
      )
    }

    action('close', () => {
      if (dialog.open) dialog.close()
    })

    action('search', () => {
      executeSearch()
    })

    action('keydown', ({ evt }) => {
      if (!evt || !dialog.open) return

      if (evt.key === 'ArrowDown') {
        evt.preventDefault()
        const nextIndex = nextActiveResultIndex(activeResultIndex, getHitElements().length, 1)
        if (nextIndex !== -1) setActiveResult(nextIndex, true)
        return
      }

      if (evt.key === 'ArrowUp') {
        evt.preventDefault()
        const nextIndex = nextActiveResultIndex(activeResultIndex, getHitElements().length, -1)
        if (nextIndex !== -1) setActiveResult(nextIndex, true)
        return
      }

      if (evt.key === 'Home' && getHitElements().length > 0 && input.selectionStart === 0 && input.selectionEnd === 0) {
        evt.preventDefault()
        setActiveResult(0, true)
        return
      }

      if (
        evt.key === 'End' &&
        getHitElements().length > 0 &&
        input.selectionStart === input.value.length &&
        input.selectionEnd === input.value.length
      ) {
        evt.preventDefault()
        setActiveResult(getHitElements().length - 1, true)
        return
      }

      if (evt.key === 'Enter') {
        const hits = getHitElements()
        if (activeResultIndex < 0 || activeResultIndex >= hits.length) return
        const link = hits[activeResultIndex].querySelector('a[href]')
        if (!link?.href) return
        evt.preventDefault()
        if (isNewTabEnter(evt)) {
          window.open(link.href, '_blank', 'noopener')
        } else {
          window.location.assign(link.href)
        }
      }
    })

    effect(() => {
      if (!String($$.query || '').trim()) {
        ++searchToken
        clearResults()
      }
    })

    observeProps(syncOpenState, 'open')
    syncOpenState()

    dialog.addEventListener('close', onDialogClose)
    cleanup(() => dialog.removeEventListener('close', onDialogClose))
    attachBackdropFallback(dialog, () => dialog.open && dialog.close(), cleanup)
  },
})
