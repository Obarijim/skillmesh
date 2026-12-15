import { useEffect, useState } from 'react'

// Dark/light mode: a theme is just the string 'light' or 'dark', stored in
// localStorage and mirrored onto <html data-theme="..."> so tokens.css's
// :root[data-theme='dark'] overrides pick it up. applyTheme/getInitialTheme
// are exported separately (not just the hook) so main.jsx can set the
// theme on <html> synchronously, before React ever renders - without that,
// a returning dark-mode user would see a flash of the light theme on every
// page load while React mounts and the hook's effect runs.

const STORAGE_KEY = 'skillmesh-theme'

// Always starts on light unless the person has explicitly clicked the
// toggle before (and it's remembered in localStorage from then on) - no
// auto-switching based on the visitor's OS/browser dark-mode setting, so
// the site never looks dark to someone who never touched the toggle.
export function getInitialTheme() {
  if (typeof window === 'undefined') return 'light'
  const stored = window.localStorage.getItem(STORAGE_KEY)
  if (stored === 'light' || stored === 'dark') return stored
  return 'light'
}

export function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme)
  // Lets the browser's own UI (native form controls, scrollbars) match too.
  document.documentElement.style.colorScheme = theme
}

export function useTheme() {
  const [theme, setTheme] = useState(getInitialTheme)

  useEffect(() => {
    applyTheme(theme)
    window.localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])

  function toggleTheme() {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  }

  return [theme, toggleTheme]
}