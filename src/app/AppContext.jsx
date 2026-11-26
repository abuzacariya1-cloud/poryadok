import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ROLES } from './roles.js'
import { go, toRoot } from './router.js'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

const store = {
  box: (tab) => (tab ? sessionStorage : localStorage),
  get(k, tab) { try { return this.box(tab).getItem(k) } catch { return null } },
  set(k, v, tab) { try { v == null ? this.box(tab).removeItem(k) : this.box(tab).setItem(k, v) } catch { /* приватный режим */ } },
}

export function AppProvider({ children }) {
  // роль живёт во вкладке: в двух окнах можно открыть две роли и показать связь
  const [role, setRole] = useState(() => {
    const r = store.get('poryadok.role', true)
    return ROLES[r] ? r : null
  })
  const [theme, setThemeState] = useState(() => store.get('poryadok.theme') || 'light')
  const [solid, setSolidState] = useState(() => store.get('poryadok.solid') === '1')
  const [sheet, setSheet] = useState(null)
  const [toast, setToast] = useState(null)
  const timer = useRef()

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.solid = solid ? '1' : '0'
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#0B1415' : '#FFFFFF')
    store.set('poryadok.theme', theme)
    store.set('poryadok.solid', solid ? '1' : '0')
  }, [theme, solid])

  const login = useCallback((r) => {
    store.set('poryadok.role', r, true)
    setRole(r)
    setSheet(null)
    setToast(null)
    toRoot()
    window.scrollTo(0, 0)
  }, [])

  /** Показать сообщение. Если есть undo — на 5 секунд появится «Отменить» */
  const say = useCallback((text, undo) => {
    clearTimeout(timer.current)
    setToast({ text, undo, id: Math.random() })
    timer.current = setTimeout(() => setToast(null), undo ? 5000 : 2200)
  }, [])

  /** Выполнить действие с данными, закрыть шторку и предложить отмену */
  const run = useCallback(async (promise, text, { keepSheet } = {}) => {
    const res = await promise
    if (!keepSheet) setSheet(null)
    if (text) {
      say(typeof text === 'function' ? text(res.result) : text, async () => {
        await res.undo()
        say('Отменили')
      })
    }
    return res.result
  }, [say])

  const open = useCallback((node) => setSheet(node), [])
  const close = useCallback(() => setSheet(null), [])
  const nav = useCallback((p) => { setSheet(null); go(p) }, [])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setSheet(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const value = useMemo(() => ({
    role, me: role ? ROLES[role] : null, empId: role ? ROLES[role].empId : null,
    by: role === 'owner' ? 'owner' : role ? ROLES[role].empId : null,
    byName: role ? ROLES[role].person.split(' ')[0] : '',
    login, logout: () => login(null), theme, setTheme: setThemeState, solid, setSolid: setSolidState,
    sheet, open, close, toast, say, run, nav,
  }), [role, login, theme, solid, sheet, open, close, toast, say, run, nav])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
