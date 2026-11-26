import { useEffect, useRef } from 'react'
import { useApp } from './app/AppContext.jsx'
import { go, useRoute } from './app/router.js'
import { TABS, allowed, groupsFor, home, isBoss } from './app/roles.js'
import { getAttention } from './data/index.js'
import { useData } from './hooks/useData.js'
import { Icon } from './components/ui.jsx'
import Login from './screens/Login.jsx'
import Home, { Attention } from './screens/Home.jsx'
import More from './screens/More.jsx'
import Tasks, { Check, Inspector, TemplateEditor } from './screens/Tasks.jsx'
import Shift, { Handover } from './screens/Shift.jsx'
import Stock, { Count, Product } from './screens/Stock.jsx'
import MyBuy, { Forgot, Request, Suppliers } from './screens/Buy.jsx'
import StopList, { Menu } from './screens/Stops.jsx'
import Staff, { Employee, PointTypes } from './screens/Staff.jsx'
import Money from './screens/Money.jsx'
import { DemoPanel, Discipline, Losses, Notes, Profile, Reports } from './screens/Other.jsx'
import Banquets, { Banquet, BanquetEdit } from './screens/Banquets.jsx'
import { Rules, Station, Stations, Todos } from './screens/Team.jsx'
import Admin from './screens/Admin.jsx'
import Sells from './screens/Sell.jsx'
import Expenses, { Expense } from './screens/Expenses.jsx'
import { chime, unlockSound } from './lib/sound.js'
import { getNotifications } from './data/index.js'

const SCREENS = {
  home: Home, attention: Attention, more: More, tasks: Tasks, template: TemplateEditor, inspector: Inspector, check: Check,
  shift: Shift, handover: Handover, stock: Stock, product: Product, count: Count, buy: MyBuy, request: Request, forgot: Forgot,
  suppliers: Suppliers, stop: StopList, menu: Menu, staff: Staff, emp: Employee, points: PointTypes, money: Money,
  notes: Notes, reports: Reports, losses: Losses, discipline: Discipline, profile: Profile,
  banquets: Banquets, banquet: Banquet, 'banquet-edit': BanquetEdit, sell: Sells, todos: Todos, stations: Stations, station: Station,
  rules: Rules, admin: Admin, expenses: Expenses, expense: Expense,
}
const BY_PATH = ['emp', 'product', 'template', 'banquet', 'banquet-edit', 'station', 'expense', 'admin']

export default function App() {
  const { role, sheet, close, toast } = useApp()
  const { parts, path } = useRoute()
  const name = parts[0]
  const ok = role && SCREENS[name] && allowed(role, name)
  const sheetRef = useRef()

  useEffect(() => {
    if (role && !ok) go(home(role))
  }, [role, ok, name])

  useEffect(() => { window.scrollTo(0, 0) }, [name, parts[1]])

  useEffect(() => {
    document.body.style.overflow = sheet ? 'hidden' : ''
    if (sheet) sheetRef.current?.focus({ preventScroll: true })
  }, [sheet])

  useSignal(role)

  if (!role) return <Login />
  const View = ok ? SCREENS[name] : null
  return (
    <div className="shell">
      <Sidebar path={path} />
      <div className="view">
        {View && <View key={BY_PATH.includes(name) ? path : name} />}
        {sheet && (
          <>
            <button type="button" className="scrim fade" aria-label="Закрыть" onClick={close} />
            <div className="sheet rise" role="dialog" aria-modal="true" tabIndex={-1} ref={sheetRef}><span className="grab" />{sheet}</div>
          </>
        )}
        {toast && (
          <div className="toast rise" role="status" key={toast.id}>
            <Icon name="okc" /><span>{toast.text}</span>
            {toast.undo && <button type="button" onClick={toast.undo}>Отменить</button>}
          </div>
        )}
      </div>
    </div>
  )
}

/** Меню слева: только на компьютере */
function Sidebar({ path }) {
  const { role, me, nav } = useApp()
  const at = useData(getAttention)
  const boss = isBoss(role)
  const top = boss ? TABS[role].filter((t) => t[0] !== '/more' && t[0] !== '/stock') : TABS[role]
  const groups = boss ? groupsFor(role) : []
  const all = [...top, ...groups.flatMap((g) => g[1])].map((x) => x[0])
  // самый длинный подходящий адрес считается текущим
  const cur = all.filter((p) => path === p || path.startsWith(`${p}/`)).sort((a, b) => b.length - a.length)[0]
  const item = ([p, label, icon]) => (
    <button key={p} type="button" className={`nav ${p === cur ? 'on' : ''}`} aria-current={p === cur ? 'page' : undefined} onClick={() => nav(p)}>
      <Icon name={icon} />{label}
      {p === '/home' && at && at.total > 0 && <em>{at.total}</em>}
    </button>
  )
  return (
    <aside className="side">
      <div className="brand"><span className="logo"><Icon name="logo" /></span><div className="bn"><b>Порядок</b><span>{me.title}</span></div></div>
      {top.map(item)}
      {groups.map(([title, rows]) => <div key={title}><h2>{title}</h2>{rows.map(item)}</div>)}
      {!boss && [['/rules', 'Правила кафе', 'book'], ['/profile', 'Профиль и демо', 'user']].map(([p, label, icon]) => <button key={p} type="button" className={`nav ${path === p ? 'on' : ''}`} onClick={() => nav(p)}><Icon name={icon} />{label}</button>)}
      <div className="demo"><DemoPanel compact /></div>
    </aside>
  )
}

/** Звук и вибрация для важных уведомлений: обед закончился, задерживается, банкет скоро */
function useSignal(role) {
  const { empId, say } = useApp()
  const seen = useRef(null)
  const list = useData(() => (role ? getNotifications(role, empId) : Promise.resolve([])), [role, empId])
  useEffect(() => {
    const on = () => unlockSound()
    window.addEventListener('pointerdown', on)
    return () => window.removeEventListener('pointerdown', on)
  }, [])
  useEffect(() => { seen.current = null }, [role])
  useEffect(() => {
    if (!list) return
    if (seen.current == null) { seen.current = new Set(list.map((n) => n.id)); return }
    const fresh = list.filter((n) => !seen.current.has(n.id))
    fresh.forEach((n) => seen.current.add(n.id))
    const loud = fresh.find((n) => n.sound && !n.read)
    if (loud) {
      chime(loud.kind === 'late')
      say(loud.text ? `${loud.title}: ${loud.text}` : loud.title)
    }
  }, [list, say])
}
