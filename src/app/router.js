// Простая навигация через # в адресе: на GitHub Pages ничего не ломается при обновлении.
import { useEffect, useState } from 'react'

let depth = 0

export function go(path) {
  if (location.hash === `#${path}`) return
  depth += 1
  location.hash = path
}

/** Замена без записи в историю (для переключателей внутри экрана) */
export function swap(path) {
  history.replaceState(null, '', `#${path}`)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export function back(fallback = '/') {
  if (depth > 0) {
    depth -= 1
    history.back()
  } else location.hash = fallback
}

/** На первый экран роли (после входа и выхода) */
export function toRoot() {
  depth = 0
  location.hash = '/'
}

export function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const path = hash.replace(/^#/, '') || '/'
  return { path, parts: path.split('/').filter(Boolean).map(decodeURIComponent) }
}
