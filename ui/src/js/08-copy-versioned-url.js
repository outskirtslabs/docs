import { buildVersionedUrl } from './lib/ui-helpers.js'
import { rocket } from './vendor/datastar-rocket.min.js'

rocket('ol-copy-url', {
  mode: 'light',
  props: ({ string, number }) => ({
    url: string.trim,
    resetMs: number.min(100).default(1500),
  }),
  manifest: {
    events: [
      {
        name: 'url-copied',
        kind: 'custom-event',
        bubbles: true,
        composed: true,
        description: 'Dispatched after copying the versioned URL with { url }.',
      },
      {
        name: 'url-copy-error',
        kind: 'custom-event',
        bubbles: true,
        composed: true,
        description: 'Dispatched if clipboard write fails with { error }.',
      },
    ],
  },
  setup({ $$, props, action, cleanup, host }) {
    $$.copied = false
    let timerId = 0

    action('copy', async () => {
      const targetUrl = buildVersionedUrl(props.url, window.location.hash)
      if (!targetUrl || !window.navigator?.clipboard) return
      try {
        await window.navigator.clipboard.writeText(targetUrl)
        $$.copied = true
        host.dispatchEvent(
          new CustomEvent('url-copied', {
            detail: { url: targetUrl },
            bubbles: true,
            composed: true,
          })
        )
        clearTimeout(timerId)
        timerId = window.setTimeout(() => {
          $$.copied = false
        }, props.resetMs)
      } catch (error) {
        host.dispatchEvent(
          new CustomEvent('url-copy-error', {
            detail: { error },
            bubbles: true,
            composed: true,
          })
        )
      }
    })

    cleanup(() => clearTimeout(timerId))
  },
})
