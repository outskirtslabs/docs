import { nextThemeByKey, normalizeTheme, themePillPos } from './lib/ui-helpers.js'
import { rocket } from './vendor/datastar-rocket.min.js'

rocket('ol-theme-switch', {
  mode: 'light',
  props: ({ oneOf }) => ({
    theme: oneOf('light', 'dark', 'system').default('system'),
  }),
  manifest: {
    events: [
      {
        name: 'theme-change',
        kind: 'custom-event',
        bubbles: true,
        composed: true,
        description: 'Dispatched when the user selects a theme mode with { theme }.',
      },
    ],
  },
  setup({ $$, props, observeProps, action, host }) {
    $$.theme = normalizeTheme(props.theme)
    $$.pillPos = () => themePillPos($$.theme)

    observeProps(() => {
      $$.theme = normalizeTheme(props.theme)
    }, 'theme')

    const emitChange = (value) => {
      const next = normalizeTheme(value)
      host.dispatchEvent(
        new CustomEvent('theme-change', {
          detail: { theme: next },
          bubbles: true,
          composed: true,
        })
      )
    }

    action('select', (_ctx, value) => {
      emitChange(value)
    })

    action('keydown', ({ evt }) => {
      if (!evt) return
      const next = nextThemeByKey($$.theme, evt.key)
      if (!next) return
      evt.preventDefault()
      emitChange(next)
      host.querySelector(`[data-theme-value="${next}"]`)?.focus()
    })
  },
})
