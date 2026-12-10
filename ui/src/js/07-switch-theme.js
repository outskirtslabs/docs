;(function () {
  'use strict'

  var THEME_KEY = 'theme'
  var VALID = ['light', 'dark', 'system']
  var posMap = { light: '0', dark: '1', system: '2' }
  var mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  var currentSetting

  function getStoredTheme() {
    var stored = window.localStorage && window.localStorage.getItem(THEME_KEY)
    return VALID.indexOf(stored) !== -1 ? stored : 'system'
  }

  function saveTheme(value) {
    window.localStorage && window.localStorage.setItem(THEME_KEY, value)
  }

  function applyEffectiveTheme(dark) {
    document.documentElement.classList.toggle('dark-theme', dark)
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }

  function updateToggleUI(setting) {
    var containers = document.querySelectorAll('.theme-toggle')
    for (var c = 0; c < containers.length; c++) {
      var buttons = containers[c].querySelectorAll('.theme-toggle-btn')
      var pill = containers[c].querySelector('.theme-toggle-pill')
      for (var i = 0; i < buttons.length; i++) {
        var isSelected = buttons[i].getAttribute('data-theme-value') === setting
        buttons[i].classList.toggle('active', isSelected)
        buttons[i].setAttribute('aria-checked', String(isSelected))
        buttons[i].setAttribute('tabindex', isSelected ? '0' : '-1')
      }
      if (pill) {
        pill.setAttribute('data-pos', posMap[setting] || '2')
      }
    }
  }

  function onSystemChange(e) {
    if (currentSetting === 'system') {
      applyEffectiveTheme(e.matches)
    }
  }

  function applyTheme(setting) {
    currentSetting = setting
    if (setting === 'system') {
      applyEffectiveTheme(mediaQuery.matches)
    } else {
      applyEffectiveTheme(setting === 'dark')
    }
    updateToggleUI(setting)
  }

  // Listen for OS preference changes
  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener('change', onSystemChange)
  } else if (mediaQuery.addListener) {
    mediaQuery.addListener(onSystemChange)
  }

  // Initialize
  var initial = getStoredTheme()
  applyTheme(initial)

  // Bind click and keyboard handlers on all toggle instances
  var containers = document.querySelectorAll('.theme-toggle')
  for (var c = 0; c < containers.length; c++) {
    ;(function (buttons) {
      for (var i = 0; i < buttons.length; i++) {
        ;(function (index) {
          buttons[index].addEventListener('click', function () {
            var value = this.getAttribute('data-theme-value')
            saveTheme(value)
            applyTheme(value)
          })
          buttons[index].addEventListener('keydown', function (e) {
            var nextIndex = -1
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
              nextIndex = (index + 1) % buttons.length
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
              nextIndex = (index - 1 + buttons.length) % buttons.length
            } else {
              return
            }
            e.preventDefault()
            var target = buttons[nextIndex]
            var value = target.getAttribute('data-theme-value')
            saveTheme(value)
            applyTheme(value)
            target.focus()
          })
        })(i)
      }
    })(containers[c].querySelectorAll('.theme-toggle-btn'))
  }
})()
