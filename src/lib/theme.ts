export function applyTheme(theme: string) {
  localStorage.setItem('neur-theme', theme)
  const root = document.documentElement

  // Remove all theme attributes first
  root.removeAttribute('data-theme')

  if (theme === 'light') {
    root.setAttribute('data-theme', 'light')
  } else if (theme === 'system') {
    const prefersDark = window.matchMedia(
      '(prefers-color-scheme: dark)'
    ).matches
    if (!prefersDark) {
      root.setAttribute('data-theme', 'light')
    }
  }
  // 'dark' = no attribute needed, CSS defaults to dark
}

export function initTheme() {
  const saved = localStorage.getItem('neur-theme')
  // If no saved theme OR saved is dark, ensure dark
  if (!saved || saved === 'dark') {
    localStorage.setItem('neur-theme', 'dark')
    document.documentElement.removeAttribute('data-theme')
    return
  }
  applyTheme(saved)
}
